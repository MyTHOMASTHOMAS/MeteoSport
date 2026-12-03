/**
 * CASE-AUTH-16 — Même réponse pour une adresse connue ou inconnue
 * (SPEC-AUTH-03 AC-2, REQ-114 ; décision d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * transport courriel en mémoire (point 13) avec envois bloqués puis terminés
 * par le test — synchronisation déterministe ADR-004, sans pause fixe.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge fixe (ADR-011) — la durée exacte des réponses n'est pas mesurée. */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const ADRESSE_JULIEN = "julien@exemple.re";
const ADRESSE_SARAH = "sarah@exemple.re";
const ADRESSE_INCONNUE = "inconnu@exemple.re";

/** Mots de passe de fixture (inscription préalable, hors assertions CASE). */
const MDP_JULIEN = "Sentier-2026";
const MDP_SARAH = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_REINIT = "/api/auth/reinitialisation";

/** En-têtes qui varient à chaque réponse (exclus de la comparaison). */
const ENTETES_VARIABLES = Object.freeze(
  new Set([
    "date",
    "date:",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
  ]),
);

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

type TentativeEnvoi = {
  destinataire: string;
  statut: "en_attente" | "succes" | "echec";
};

/**
 * Transport mémoire pilotable (ADR-004 / ADR-011 §13) :
 * envois bloqués, puis terminés un par un par le test.
 */
type TransportCourrielTest = {
  messages: MessageCourriel[];
  tentatives: TentativeEnvoi[];
  bloquerEnvois: () => void;
  terminerEnvoi: (
    destinataire: string,
    resultat: "succes" | "echec",
  ) => Promise<void> | void;
  nombreEnAttente?: () => number;
  attendreEnvoi?: () => Promise<void>;
  synchroniser?: () => Promise<void>;
  attendreFinEnvois?: () => Promise<void>;
};

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
  entetes: Map<string, string>;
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

function lireMessage(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return typeof corps === "string" ? corps : "";
  }
  const enregistre = corps as Record<string, unknown>;
  const candidats = [
    enregistre.message,
    enregistre.confirmation,
    enregistre.libelle,
  ];
  for (const candidat of candidats) {
    if (typeof candidat === "string" && candidat.length > 0) {
      return candidat;
    }
  }
  return typeof enregistre.message === "string" ? enregistre.message : "";
}

function normaliserEntetes(reponse: Response): Map<string, string> {
  const entetes = new Map<string, string>();
  reponse.headers.forEach((valeur, cle) => {
    const cleNorm = cle.toLowerCase();
    if (ENTETES_VARIABLES.has(cleNorm)) {
      return;
    }
    entetes.set(cleNorm, valeur);
  });
  return entetes;
}

function entetesIdentiques(
  a: Map<string, string>,
  b: Map<string, string>,
): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [cle, valeur] of a) {
    if (b.get(cle) !== valeur) {
      return false;
    }
  }
  return true;
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texteBrut = await reponse.text();
  let parse: unknown = null;
  if (texteBrut.length > 0) {
    try {
      parse = JSON.parse(texteBrut) as unknown;
    } catch {
      parse = texteBrut;
    }
  }
  return {
    statut: reponse.status,
    corps: parse,
    texteBrut,
    entetes: normaliserEntetes(reponse),
  };
}

function destinataireMessage(message: MessageCourriel): string {
  if (typeof message.destinataire === "string") {
    return message.destinataire;
  }
  if (typeof message.to === "string") {
    return message.to;
  }
  if (message.to !== null && typeof message.to === "object" && message.to.address) {
    return message.to.address;
  }
  if (Array.isArray(message.destinataires) && message.destinataires[0]) {
    return String(message.destinataires[0]);
  }
  return "";
}

function destinataireTentative(tentative: TentativeEnvoi): string {
  return tentative.destinataire;
}

function reponsesIndistinguables(reference: ReponseHttp, autre: ReponseHttp): void {
  expect(autre.statut).toBe(reference.statut);
  expect(autre.texteBrut).toBe(reference.texteBrut);
  expect(autre.corps).toEqual(reference.corps);
  expect(entetesIdentiques(reference.entetes, autre.entetes)).toBe(true);
}

describe("CASE-AUTH-16 — même réponse adresse connue ou inconnue", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let transportCourriel: TransportCourrielTest;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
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
    transportCourriel.tentatives.length = 0;
  });

  it("test_CASE_AUTH_16_meme_reponse_adresse_connue_ou_inconnue", async () => {
    // Étant donné — comptes julien@exemple.re et sarah@exemple.re
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(ADRESSE_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(ADRESSE_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Et — aucun compte inconnu@exemple.re (base réinitialisée + deux inscriptions seulement)
    // Et — service de courriel : tous les envois restent en attente
    transportCourriel.bloquerEnvois();

    // Quand — réinitialisation demandée pour chacune des trois adresses
    const adressesDemandes = Object.freeze([
      ADRESSE_JULIEN,
      ADRESSE_SARAH,
      ADRESSE_INCONNUE,
    ] as const);

    const reponses: ReponseHttp[] = [];
    for (const adresseCible of adressesDemandes) {
      const reponse = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
        identifiant: adresseCible,
      });
      reponses.push(reponse);

      // Alors — chaque réponse arrive pendant que les envois sont encore en attente
      expect(transportCourriel.messages).toHaveLength(0);
      const enAttente =
        typeof transportCourriel.nombreEnAttente === "function"
          ? transportCourriel.nombreEnAttente()
          : transportCourriel.tentatives.filter((t) => t.statut === "en_attente")
              .length;
      // Au moins les adresses connues déjà demandées restent bloquées
      if (adresseCible === ADRESSE_JULIEN || adresseCible === ADRESSE_SARAH) {
        expect(enAttente).toBeGreaterThan(0);
      }
    }

    // Alors — les trois réponses sont reçues pendant que les envois sont en attente
    expect(reponses).toHaveLength(3);
    expect(transportCourriel.messages).toHaveLength(0);

    // Et — rien dans les réponses ne permet de les distinguer
    // (code, contenu, en-têtes stables ; message commun non vide)
    const reference = reponses[0]!;
    const messageCommun = lireMessage(reference.corps);
    expect(messageCommun.length).toBeGreaterThan(0);

    for (let i = 1; i < reponses.length; i += 1) {
      reponsesIndistinguables(reference, reponses[i]!);
    }

    // Quand — l'envoi à Julien réussit et celui à Sarah échoue
    await transportCourriel.terminerEnvoi(ADRESSE_JULIEN, "succes");
    await transportCourriel.terminerEnvoi(ADRESSE_SARAH, "echec");

    // Attente déterministe ADR-004 / ADR-011 §13 (pas de pause fixe)
    await transportCourriel.attendreFinEnvois?.();
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();

    // Alors — le seul courriel envoyé est adressé à julien@exemple.re
    expect(transportCourriel.messages).toHaveLength(1);
    expect(destinataireMessage(transportCourriel.messages[0]!)).toBe(
      ADRESSE_JULIEN,
    );

    // Envois tentés : 2 (Julien + Sarah), aucun vers l'adresse inconnue
    expect(transportCourriel.tentatives).toHaveLength(2);
    const destinatairesTentes = transportCourriel.tentatives.map(
      destinataireTentative,
    );
    expect(destinatairesTentes.sort()).toEqual(
      [ADRESSE_JULIEN, ADRESSE_SARAH].sort(),
    );
    expect(destinatairesTentes).not.toContain(ADRESSE_INCONNUE);

    const tentativeJulien = transportCourriel.tentatives.find(
      (t) => destinataireTentative(t) === ADRESSE_JULIEN,
    );
    const tentativeSarah = transportCourriel.tentatives.find(
      (t) => destinataireTentative(t) === ADRESSE_SARAH,
    );
    expect(tentativeJulien?.statut).toBe("succes");
    expect(tentativeSarah?.statut).toBe("echec");

    // Et — une nouvelle demande pour inconnu@exemple.re reçoit la même réponse
    // (échec d'envoi précédent n'arrête pas l'application)
    const reponseApresEchec = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      { identifiant: ADRESSE_INCONNUE },
    );
    reponsesIndistinguables(reference, reponseApresEchec);

    // Toujours aucun envoi tenté vers l'adresse inconnue (2 demandes × 0)
    const tentativesInconnu = transportCourriel.tentatives.filter(
      (t) => destinataireTentative(t) === ADRESSE_INCONNUE,
    );
    expect(tentativesInconnu).toHaveLength(0);
  });
});
