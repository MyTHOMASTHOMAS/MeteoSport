/**
 * CASE-AUTH-21 — Blocage au seuil, puis levée et remise à zéro du compteur
 * (SPEC-AUTH-04 AC-2, REQ-114, ADR-004, ADR-011 point 20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée
 * (point 6), seuil/durée lus dans les paramètres (jamais écrits en dur),
 * deux clients = deux appareils (point 2), courriel en mémoire (point 13).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge injectée au départ — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_DEPART_ISO = "2027-01-15T10:00:00.000+04:00";

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;
const MINUTE_MS = 60_000;

/** Répartition des échecs de Julien avant blocage (Données / Gherkin). */
const ECHECS_JULIEN_APPAREIL_A = 3;
const ECHECS_JULIEN_APPAREIL_B = 2;

/** Décalages après 10h00 (minutes). */
const DECALAGE_ESSAI_ERRONE_PENDANT_BLOCAGE = 10;
const DECALAGE_BON_MDP_AVANT_LEVEE = 14;
const DECALAGE_FIN_BLOCAGE = 15;
const DECALAGE_REINIT_SARAH = 3;
const DECALAGE_CONNEXION_SARAH = 4;

/** Données CASE-AUTH-21. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const MDP_SARAH = "Mafate-2025";
const MDP_ERRONE = "Mauvais-2026";
const MDP_SARAH_NOUVEAU = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

const CLES_SEUIL = Object.freeze([
  "seuil_echecs_connexion",
  "auth.seuil_echecs",
  "connexion.seuil_echecs",
  "lockout.max_failures",
] as const);

const CLES_DUREE_BLOCAGE = Object.freeze([
  "duree_blocage_minutes",
  "auth.duree_blocage_minutes",
  "connexion.duree_blocage_minutes",
  "lockout.duration_minutes",
] as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type MessageCourriel = {
  destinataire?: string;
  to?: string | { address?: string };
  destinataires?: readonly string[];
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

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
};

function corpsInscription(identifiant: string, motDePasse: string) {
  return Object.freeze({
    identifiant,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
}

function estConnecte(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (typeof session.connecte === "boolean") {
    return session.connecte;
  }
  if (typeof session.estConnecte === "boolean") {
    return session.estConnecte;
  }
  return false;
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, { method: "GET" });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

function contenuMessage(message: MessageCourriel): string {
  return [message.texte, message.text, message.html, message.sujet, message.subject]
    .filter((partie) => typeof partie === "string")
    .join("\n");
}

function extraireJetonReinitialisation(message: MessageCourriel): string {
  const contenu = contenuMessage(message);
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

function extraireNombre(brut: unknown): number {
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    return Number(brut);
  }
  if (typeof brut === "object" && brut !== null && "valeur" in brut) {
    return Number((brut as { valeur: unknown }).valeur);
  }
  return Number.NaN;
}

async function lireParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
): Promise<number> {
  if (serviceParametres) {
    for (const cle of cles) {
      const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
      if (!lecteur) {
        break;
      }
      const nombre = extraireNombre(await lecteur.call(serviceParametres, cle));
      if (Number.isFinite(nombre)) {
        return nombre;
      }
    }
  }

  for (const cle of cles) {
    const resultat = await accesBdd.query(
      `SELECT valeur FROM parametres WHERE cle = $1 OR code = $1 OR nom = $1 LIMIT 1`,
      [cle],
    );
    const nombre = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

describe("CASE-AUTH-21 — blocage, levée et remise à zéro du compteur", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel =
      (
        dependances as {
          transportCourriel?: TransportCourrielTest;
          mailer?: TransportCourrielTest;
        }
      ).transportCourriel ??
      (dependances as { mailer: TransportCourrielTest }).mailer;
    serviceParametres = (
      dependances as { serviceParametres?: ServiceParametresTest }
    ).serviceParametres;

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  async function tenterConnexion(
    identifiant: string,
    motDePasse: string,
    client?: ClientTest,
  ): Promise<{ statut: number; acceptee: boolean }> {
    const appareil = client ?? creerClientTest(adresse);
    const connexion = await postJson(appareil, CHEMIN_CONNEXION, {
      identifiant,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(appareil, CHEMIN_SESSION);
      return { statut: connexion.statut, acceptee: estConnecte(session.corps) };
    }
    return { statut: connexion.statut, acceptee: false };
  }

  async function provoquerEchecs(
    identifiant: string,
    nombre: number,
    client: ClientTest,
  ): Promise<void> {
    for (let i = 0; i < nombre; i += 1) {
      const echec = await tenterConnexion(identifiant, MDP_ERRONE, client);
      expect(echec.acceptee).toBe(false);
    }
  }

  it("test_CASE_AUTH_21_blocage_levee_et_remise_a_zero_du_compteur", async () => {
    // Étant donné — seuil et durée lus dans les paramètres (ADR-011 §20)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    const dureeBlocageMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_BLOCAGE,
    );
    expect(seuilEchecs).toBe(SEUIL_ECHECS_ATTENDU);
    expect(dureeBlocageMinutes).toBe(DUREE_BLOCAGE_ATTENDUE);
    expect(ECHECS_JULIEN_APPAREIL_A + ECHECS_JULIEN_APPAREIL_B).toBe(
      seuilEchecs,
    );

    const instantDepart = new Date(INSTANT_DEPART_ISO);
    const instantEssaiErrone = new Date(
      instantDepart.getTime() +
        DECALAGE_ESSAI_ERRONE_PENDANT_BLOCAGE * MINUTE_MS,
    );
    const instantAvantLevee = new Date(
      instantDepart.getTime() + DECALAGE_BON_MDP_AVANT_LEVEE * MINUTE_MS,
    );
    const instantFinBlocage = new Date(
      instantDepart.getTime() + dureeBlocageMinutes * MINUTE_MS,
    );
    expect(instantFinBlocage.getTime()).toBe(
      instantDepart.getTime() + DECALAGE_FIN_BLOCAGE * MINUTE_MS,
    );

    // Et — comptes non bloqués de Julien et de Sarah
    avancerHorloge(instantDepart);
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // ——— Fin normale du blocage (Julien) ———

    // Quand — 3 connexions échouent sur l'appareil A, puis 2 sur l'appareil B
    const appareilA = creerClientTest(adresse);
    const appareilB = creerClientTest(adresse);
    await provoquerEchecs(
      IDENTIFIANT_JULIEN,
      ECHECS_JULIEN_APPAREIL_A,
      appareilA,
    );
    await provoquerEchecs(
      IDENTIFIANT_JULIEN,
      ECHECS_JULIEN_APPAREIL_B,
      appareilB,
    );

    // Alors — connexion avec le bon mot de passe refusée à 10h00
    const refusBon10h00 = await tenterConnexion(IDENTIFIANT_JULIEN, MDP_JULIEN);
    expect(refusBon10h00.acceptee).toBe(false);

    // Et — connexion avec un mot de passe erroné refusée à 10h10
    // (n'étend pas la durée, ne compte pas comme nouvel échec)
    avancerHorloge(instantEssaiErrone);
    const refusErrone10h10 = await tenterConnexion(
      IDENTIFIANT_JULIEN,
      MDP_ERRONE,
    );
    expect(refusErrone10h10.acceptee).toBe(false);

    // Et — connexion avec le bon mot de passe refusée à 10h14
    avancerHorloge(instantAvantLevee);
    const refusBon10h14 = await tenterConnexion(IDENTIFIANT_JULIEN, MDP_JULIEN);
    expect(refusBon10h14.acceptee).toBe(false);

    // Quand — 4 connexions échouent à 10h15 (après levée : compteur remis à 0)
    avancerHorloge(instantFinBlocage);
    const echecsApresLevee = seuilEchecs - 1;
    expect(echecsApresLevee).toBe(4);
    await provoquerEchecs(
      IDENTIFIANT_JULIEN,
      echecsApresLevee,
      creerClientTest(adresse),
    );

    // Alors — connexion avec le bon mot de passe acceptée à 10h15
    const acceptationJulien = await tenterConnexion(
      IDENTIFIANT_JULIEN,
      MDP_JULIEN,
    );
    expect(acceptationJulien.acceptee).toBe(true);
    expect(acceptationJulien.statut).toBeGreaterThanOrEqual(200);
    expect(acceptationJulien.statut).toBeLessThan(300);

    // ——— Levée par réinitialisation (Sarah), nouveau départ à 10h00 ———

    avancerHorloge(instantDepart);
    transportCourriel.messages.length = 0;

    // Quand — 5 connexions de Sarah échouent à 10h00
    await provoquerEchecs(
      IDENTIFIANT_SARAH,
      seuilEchecs,
      creerClientTest(adresse),
    );

    // Et — elle choisit Lagon-2027 par réinitialisation à 10h03
    const instantReinitSarah = new Date(
      instantDepart.getTime() + DECALAGE_REINIT_SARAH * MINUTE_MS,
    );
    avancerHorloge(instantReinitSarah);

    const demande = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT_SARAH,
    });
    expect(demande.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);

    const jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: MDP_SARAH_NOUVEAU,
        nouveauMotDePasse: MDP_SARAH_NOUVEAU,
      },
    );
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    // Et — 4 connexions échouent à 10h04 (compteur remis à zéro : 4 < 5)
    const instantConnexionSarah = new Date(
      instantDepart.getTime() + DECALAGE_CONNEXION_SARAH * MINUTE_MS,
    );
    expect(instantConnexionSarah.getTime()).toBeLessThan(
      instantFinBlocage.getTime(),
    );
    avancerHorloge(instantConnexionSarah);
    await provoquerEchecs(
      IDENTIFIANT_SARAH,
      echecsApresLevee,
      creerClientTest(adresse),
    );

    // Alors — connexion avec Lagon-2027 acceptée à 10h04
    const acceptationSarah = await tenterConnexion(
      IDENTIFIANT_SARAH,
      MDP_SARAH_NOUVEAU,
    );
    expect(acceptationSarah.acceptee).toBe(true);
    expect(acceptationSarah.statut).toBeGreaterThanOrEqual(200);
    expect(acceptationSarah.statut).toBeLessThan(300);
  });
});
