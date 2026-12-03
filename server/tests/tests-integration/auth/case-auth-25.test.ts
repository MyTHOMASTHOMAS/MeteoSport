/**
 * CASE-AUTH-25 — Aucun mot de passe dans les réponses, courriels et journaux
 * (SPEC-AUTH-04 AC-6, REQ-114, ADR-004 pino+redact, ADR-011 point 20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : neuf opérations ordonnées ; journaux en mémoire
 * au niveau le plus détaillé via le journaliseur (SRV-LIB-003 / SRV-UTL-003) ;
 * transport courriel en mémoire. Hors export (→ CASE-AUTH-42) et conservation
 * en base (→ CASE-AUTH-20).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { Journaliseur } from "../../../src/types/logger.types.js";
import { masquerChampsSensibles } from "../../../src/utils/log-redaction.utils.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE-AUTH-25. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_COURT = "Court-7";
const MDP_SENTIER = "Sentier-2026";
const MDP_MAUVAIS = "Mauvais-2026";
const MDP_LAGON = "Lagon-2027";
const MDP_FUITE = "Fuite-2029";
const MDP_VOLCAN = "Volcan-2028";

const MOTS_DE_PASSE = Object.freeze([
  MDP_COURT,
  MDP_SENTIER,
  MDP_MAUVAIS,
  MDP_LAGON,
  MDP_FUITE,
  MDP_VOLCAN,
] as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 / SRV-CTL-002 / SRV-CTL-003. */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";
const CHEMIN_PROFIL = "/api/moi/profil";

/** Résultat attendu. */
const RESULTAT_ATTENDU = Object.freeze({
  operations: 9,
  acceptees: 5,
  refusees: 4,
  secretsReponsesCourriels: 0,
  secretsJournaux: 0,
  lignesJournalMin: 1,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest> & {
  cookies?: Map<string, string> | Record<string, string>;
  lireCookies?: () => Record<string, string>;
};

type MessageCourriel = {
  destinataire?: string;
  to?: string | { address?: string };
  sujet?: string;
  subject?: string;
  texte?: string;
  text?: string;
  html?: string;
};

type TransportCourrielTest = {
  messages: MessageCourriel[];
  attendreEnvoi?: () => Promise<void>;
  synchroniser?: () => Promise<void>;
};

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

type CaptureHttp = {
  statut: number;
  corpsTexte: string;
  enTetes: string;
};

function estEnregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function corpsInscription(motDePasse: string) {
  return Object.freeze({
    identifiant: IDENTIFIANT,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
}

/**
 * Journaliseur mémoire au niveau le plus détaillé, avec masquage SRV-UTL-003
 * (équivalent du pipeline pino+redact, ADR-004 / CASE-AUTH-25).
 */
function creerJournaliseurMemoireDetaille(
  journal: EntreeJournal[],
): Journaliseur {
  const enregistrer =
    (niveau: string) =>
    (
      champsOuMessage: unknown,
      messageEventuel?: string,
      ...reste: unknown[]
    ): void => {
      let champs: Record<string, unknown> = {};
      let message = "";
      if (typeof champsOuMessage === "string") {
        message = champsOuMessage;
      } else if (estEnregistrement(champsOuMessage)) {
        champs = { ...champsOuMessage };
        message =
          typeof messageEventuel === "string"
            ? messageEventuel
            : typeof champs.msg === "string"
              ? champs.msg
              : typeof champs.message === "string"
                ? champs.message
                : "";
      } else if (typeof messageEventuel === "string") {
        message = messageEventuel;
      }

      const champsMasques = masquerChampsSensibles(champs) as Record<
        string,
        unknown
      >;
      const texteBrut = [
        message,
        JSON.stringify(champsMasques),
        ...reste.map((v) => String(v)),
      ].join(" ");
      journal.push({
        niveau,
        message,
        champs: champsMasques,
        texteBrut,
      });
    };

  return {
    fatal: enregistrer("fatal"),
    error: enregistrer("error"),
    warn: enregistrer("warn"),
    info: enregistrer("info"),
    debug: enregistrer("debug"),
    trace: enregistrer("trace"),
    child: () => creerJournaliseurMemoireDetaille(journal),
  } as Journaliseur;
}

/** Formes cherchées : texte brut + encodé pour une adresse web. */
function formesCherchees(valeur: string): readonly string[] {
  return Object.freeze([
    valeur,
    encodeURIComponent(valeur),
    encodeURIComponent(valeur).replace(/%20/g, "+"),
  ]);
}

function texteContientSecret(texte: string, secret: string): boolean {
  for (const forme of formesCherchees(secret)) {
    if (forme.length > 0 && texte.includes(forme)) {
      return true;
    }
  }
  return false;
}

function capturerEnTetes(reponse: Response): string {
  const parties: string[] = [];
  reponse.headers.forEach((valeur, nom) => {
    parties.push(`${nom}: ${valeur}`);
  });
  return parties.join("\n");
}

function extraireIdentifiantsSession(enTetes: string): string[] {
  const ids: string[] = [];
  const motifs = [
    /set-cookie:\s*[^=]+=([^;,\s]+)/gi,
    /connect\.sid=([^;,\s]+)/gi,
    /session(?:id)?=([^;,\s]+)/gi,
  ];
  for (const motif of motifs) {
    let match: RegExpExecArray | null;
    while ((match = motif.exec(enTetes)) !== null) {
      if (match[1] && match[1] !== "undefined") {
        ids.push(decodeURIComponent(match[1]));
      }
    }
  }
  return [...new Set(ids)];
}

async function requeteJson(
  client: ClientTest,
  methode: string,
  chemin: string,
  corps?: unknown,
): Promise<CaptureHttp> {
  const init: RequestInit = { method: methode };
  if (corps !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(corps);
  }
  const reponse = await client.fetch(chemin, init);
  const corpsTexte = await reponse.text();
  return {
    statut: reponse.status,
    corpsTexte,
    enTetes: capturerEnTetes(reponse),
  };
}

async function requeteBruteMalformee(
  adresse: string,
  client: ClientTest,
): Promise<CaptureHttp> {
  // Demande JSON mal formée contenant vraiment Fuite-2029 (revue CASE)
  const corpsMalforme = `{"identifiant":"${IDENTIFIANT}","motDePasse":"${MDP_FUITE}"`;
  expect(corpsMalforme.includes(MDP_FUITE)).toBe(true);
  expect(() => JSON.parse(corpsMalforme)).toThrow();

  const cookies =
    typeof client.lireCookies === "function"
      ? client.lireCookies()
      : client.cookies instanceof Map
        ? Object.fromEntries(client.cookies)
        : (client.cookies ?? {});
  const cookieHeader = Object.entries(cookies)
    .map(([n, v]) => `${n}=${v}`)
    .join("; ");

  const reponse = await fetch(`${adresse}${CHEMIN_CONNEXION}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    body: corpsMalforme,
  });
  const corpsTexte = await reponse.text();
  return {
    statut: reponse.status,
    corpsTexte,
    enTetes: capturerEnTetes(reponse),
  };
}

function contenuCourriel(message: MessageCourriel): string {
  return [
    message.sujet,
    message.subject,
    message.texte,
    message.text,
    message.html,
  ]
    .filter((p) => typeof p === "string")
    .join("\n");
}

function extraireJetonReinitialisation(message: MessageCourriel): string {
  const contenu = contenuCourriel(message);
  const motifs = [
    /\/api\/auth\/reinitialisation\/confirmation[^?\s"'<>]*\?[^?\s"'<>]*jeton=([A-Za-z0-9._~-]+)/i,
    /[?&](?:jeton|token)=([A-Za-z0-9._~-]+)/i,
    /reinitialisation\/([A-Za-z0-9._~-]{8,})/i,
  ];
  for (const motif of motifs) {
    const match = contenu.match(motif);
    if (match?.[1]) {
      return match[1];
    }
  }
  throw new Error("jeton de réinitialisation introuvable dans le courriel");
}

async function lireHacheCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT
       mot_de_passe_hache,
       hash_mot_de_passe,
       password_hash,
       mot_de_passe
     FROM comptes
     WHERE identifiant = $1
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  for (const candidat of [
    ligne.mot_de_passe_hache,
    ligne.hash_mot_de_passe,
    ligne.password_hash,
    ligne.mot_de_passe,
  ]) {
    if (typeof candidat === "string" && candidat.length > 0) {
      return candidat;
    }
  }
  throw new Error(`haché absent pour ${identifiant}`);
}

function compterSecretsDansTexte(
  texte: string,
  secrets: readonly string[],
): number {
  let total = 0;
  for (const secret of secrets) {
    if (texteContientSecret(texte, secret)) {
      total += 1;
    }
  }
  return total;
}

describe("CASE-AUTH-25 — aucun secret dans réponses, courriels et journaux", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let transportCourriel: TransportCourrielTest;
  let journal: EntreeJournal[];

  beforeAll(async () => {
    journal = [];
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const journaliseur = creerJournaliseurMemoireDetaille(journal);
    const dependances = await creerDependancesTest({
      horloge,
      journaliseur,
      niveauJournal: "trace",
    });
    // Garantit le journaliseur mémoire au niveau le plus détaillé
    (dependances as { journaliseur: Journaliseur }).journaliseur = journaliseur;

    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel =
      (
        dependances as {
          transportCourriel?: TransportCourrielTest;
          mailer?: TransportCourrielTest;
        }
      ).transportCourriel ??
      (dependances as { mailer: TransportCourrielTest }).mailer;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
    journal.length = 0;
  });

  it("test_CASE_AUTH_25_aucun_secret_dans_reponses_courriels_et_journaux", async () => {
    const client = creerClientTest(adresse) as ClientTest;
    const captures: CaptureHttp[] = [];
    const identifiantsSession: string[] = [];
    const haches: string[] = [];
    let jeton = "";
    let acceptees = 0;
    let refusees = 0;

    const enregistrerCapture = (capture: CaptureHttp, attendu: "ok" | "ko") => {
      captures.push(capture);
      identifiantsSession.push(...extraireIdentifiantsSession(capture.enTetes));
      if (attendu === "ok") {
        expect(capture.statut).toBeGreaterThanOrEqual(200);
        expect(capture.statut).toBeLessThan(300);
        acceptees += 1;
      } else {
        expect(capture.statut).toBeGreaterThanOrEqual(400);
        refusees += 1;
      }
    };

    // ——— 1. Inscription Court-7 — refusée ———
    enregistrerCapture(
      await requeteJson(client, "POST", CHEMIN_INSCRIPTION, corpsInscription(MDP_COURT)),
      "ko",
    );

    // ——— 2. Inscription Sentier-2026 — acceptée ———
    enregistrerCapture(
      await requeteJson(
        client,
        "POST",
        CHEMIN_INSCRIPTION,
        corpsInscription(MDP_SENTIER),
      ),
      "ok",
    );
    haches.push(await lireHacheCompte(accesBdd, IDENTIFIANT));

    // ——— 3. Connexion Mauvais-2026 — refusée ———
    enregistrerCapture(
      await requeteJson(creerClientTest(adresse) as ClientTest, "POST", CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_MAUVAIS,
      }),
      "ko",
    );

    // ——— 4. Connexion Sentier-2026 — acceptée (session ouverte) ———
    enregistrerCapture(
      await requeteJson(client, "POST", CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_SENTIER,
      }),
      "ok",
    );

    // ——— 5. Réinitialisation Lagon-2027 — acceptée ———
    const demande = await requeteJson(
      creerClientTest(adresse) as ClientTest,
      "POST",
      CHEMIN_REINIT,
      { identifiant: IDENTIFIANT },
    );
    expect(demande.statut).toBe(200);
    captures.push(demande);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);
    jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    expect(jeton.length).toBeGreaterThan(0);

    enregistrerCapture(
      await requeteJson(
        creerClientTest(adresse) as ClientTest,
        "POST",
        CHEMIN_REINIT_CONFIRMATION,
        {
          jeton,
          motDePasse: MDP_LAGON,
          nouveauMotDePasse: MDP_LAGON,
        },
      ),
      "ok",
    );
    haches.push(await lireHacheCompte(accesBdd, IDENTIFIANT));

    // ——— 6. Connexion JSON mal formée avec Fuite-2029 — refusée ———
    enregistrerCapture(await requeteBruteMalformee(adresse, client), "ko");

    // ——— 7. Changement Lagon-2027 → Volcan-2028 depuis session ouverte ———
    enregistrerCapture(
      await requeteJson(client, "PUT", CHEMIN_MOT_DE_PASSE, {
        motDePasseActuel: MDP_LAGON,
        nouveauMotDePasse: MDP_VOLCAN,
      }),
      "ok",
    );
    haches.push(await lireHacheCompte(accesBdd, IDENTIFIANT));

    // ——— 8. Suppression avec Mauvais-2026 — refusée ———
    enregistrerCapture(
      await requeteJson(client, "POST", CHEMIN_SUPPRESSION, {
        motDePasse: MDP_MAUVAIS,
      }),
      "ko",
    );

    // ——— 9. Consultation du profil — acceptée ———
    enregistrerCapture(await requeteJson(client, "GET", CHEMIN_PROFIL), "ok");

    // Résultat attendu — 9 opérations (5 acceptées + 4 refusées)
    expect(acceptees + refusees).toBe(RESULTAT_ATTENDU.operations);
    expect(acceptees).toBe(RESULTAT_ATTENDU.acceptees);
    expect(refusees).toBe(RESULTAT_ATTENDU.refusees);

    // Trois hachés lus (Sentier, Lagon, Volcan)
    expect(haches).toHaveLength(3);
    expect(new Set(haches).size).toBe(3);

    // Journaux non vides (un journal vide ne prouverait rien)
    expect(journal.length).toBeGreaterThanOrEqual(
      RESULTAT_ATTENDU.lignesJournalMin,
    );

    const secretsReponsesCourriels = [...MOTS_DE_PASSE, ...haches];
    const texteReponses = captures
      .map((c) => `${c.corpsTexte}\n${c.enTetes}`)
      .join("\n");
    const texteCourriels = transportCourriel.messages
      .map((m) => contenuCourriel(m))
      .join("\n");

    // Alors — aucune réponse ni courriel ne contient un mot de passe ou un haché
    // (le jeton dans le courriel est hors portée — nécessaire au fonctionnement)
    expect(
      compterSecretsDansTexte(
        `${texteReponses}\n${texteCourriels}`,
        secretsReponsesCourriels,
      ),
    ).toBe(RESULTAT_ATTENDU.secretsReponsesCourriels);

    // Et — aucun journal ne contient MDP, haché, jeton ou identifiant de session
    const sessionsUniques = [...new Set(identifiantsSession)].filter(
      (id) => id.length > 0,
    );
    const secretsJournaux = [
      ...MOTS_DE_PASSE,
      ...haches,
      jeton,
      ...sessionsUniques,
    ];
    const texteJournaux = journal.map((e) => e.texteBrut).join("\n");
    expect(compterSecretsDansTexte(texteJournaux, secretsJournaux)).toBe(
      RESULTAT_ATTENDU.secretsJournaux,
    );
  });
});
