/**
 * CASE-AUTH-46 — Anciens identifiants refusés après la suppression
 * (SPEC-AUTH-10 AC-2, REQ-019, ADR-004, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + trois `creerClientTest`
 * (appareils A / B / C) ; suppression `POST /api/moi/suppression`
 * (SRV-CTL-003 / SRV-SVC-014) ; connexion `POST /api/auth/connexion`
 * (SRV-CTL-001 / SRV-SVC-007) ; état `GET /api/session`.
 * Hors portée : message neutre (26), effacement données (45),
 * sessions déjà ouvertes (48), réinscription (67).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";
const INSTANT_FIXE_UTC = "2027-01-15T06:00:00.000Z";

/** Données CASE-AUTH-46. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);

/** Classement minimal requis à l'inscription (hors assertions de ce CASE). */
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  connexionJulienAvant: "acceptee",
  connexionJulienApres: "refusee",
  sessionBConnectee: false,
  connexionSarah: "acceptee",
  echecsAvantSuppression: 0,
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseHttp = {
  statut: number;
  corps: unknown;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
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
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

function connexionAcceptee(reponse: ReponseHttp): boolean {
  return (
    reponse.statut >= 200 &&
    reponse.statut < 300 &&
    estConnecte(reponse.corps)
  );
}

function connexionRefusee(reponse: ReponseHttp): boolean {
  if (reponse.statut >= 200 && reponse.statut < 300) {
    return false;
  }
  return !estConnecte(reponse.corps);
}

async function parseJson(reponse: Response): Promise<ReponseHttp> {
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseHttp> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return parseJson(
    await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

function corpsInscription(compte: {
  identifiant: string;
  motDePasse: string;
}) {
  return gelerProfond({
    identifiant: compte.identifiant,
    motDePasse: compte.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
}

/**
 * Compteur d'échecs / blocage lus en base (revue : 0 échec, non bloqué).
 */
async function lireEtatEchecs(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<{ echecs: number; bloque: boolean }> {
  const resultat = await accesBdd.query(
    `SELECT
       echecs_connexion,
       tentatives_echecs,
       compteur_echecs,
       failed_attempts,
       bloque,
       bloque_jusqu_a,
       locked_until,
       fin_blocage
     FROM comptes
     WHERE identifiant = $1
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }

  let echecs = 0;
  for (const candidat of [
    ligne.echecs_connexion,
    ligne.tentatives_echecs,
    ligne.compteur_echecs,
    ligne.failed_attempts,
  ]) {
    if (typeof candidat === "number" && Number.isFinite(candidat)) {
      echecs = candidat;
      break;
    }
    if (typeof candidat === "string" && candidat.trim().length > 0) {
      const parse = Number(candidat);
      if (Number.isFinite(parse)) {
        echecs = parse;
        break;
      }
    }
  }

  const bloqueFlag =
    ligne.bloque === true ||
    ligne.bloque === "t" ||
    ligne.bloque === "true" ||
    ligne.bloque === 1 ||
    ligne.bloque === "1";
  const finBlocage =
    ligne.bloque_jusqu_a ?? ligne.locked_until ?? ligne.fin_blocage;
  const bloqueParDate =
    finBlocage !== null &&
    finBlocage !== undefined &&
    String(finBlocage).length > 0;

  return { echecs, bloque: bloqueFlag || bloqueParDate };
}

describe("CASE-AUTH-46 — anciens identifiants refusés après suppression", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_FIXE_UTC);

    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;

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
  });

  it("test_CASE_AUTH_46_anciens_identifiants_refuses_apres_suppression", async () => {
    // Étant donné Julien et Sarah inscrits
    const clientInscriptionJulien = creerClientTest(adresse);
    const inscriptionJulien = await postJson(
      clientInscriptionJulien,
      CHEMIN_INSCRIPTION,
      corpsInscription(JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const clientInscriptionSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(
      clientInscriptionSarah,
      CHEMIN_INSCRIPTION,
      corpsInscription(SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Et Julien connecté avec ses identifiants sur l'appareil A
    // (prouve que les identifiants sont corrects — revue CASE)
    const clientA = creerClientTest(adresse);
    const connexionA = await postJson(clientA, CHEMIN_CONNEXION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    });
    expect(connexionAcceptee(connexionA)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionJulienAvant).toBe("acceptee");

    const sessionA = await getJson(clientA, CHEMIN_SESSION);
    expect(estConnecte(sessionA.corps)).toBe(true);

    // Compte sans échec ni blocage : seule la suppression explique le refus
    const etatJulien = await lireEtatEchecs(accesBdd, JULIEN.identifiant);
    expect(etatJulien.echecs).toBe(RESULTAT_ATTENDU.echecsAvantSuppression);
    expect(etatJulien.bloque).toBe(false);

    const etatSarah = await lireEtatEchecs(accesBdd, SARAH.identifiant);
    expect(etatSarah.echecs).toBe(RESULTAT_ATTENDU.echecsAvantSuppression);
    expect(etatSarah.bloque).toBe(false);

    // Quand Julien confirme la suppression de son compte sur A
    const suppression = await postJson(clientA, CHEMIN_SUPPRESSION, {
      motDePasse: JULIEN.motDePasse,
    });
    expect(suppression.statut).toBeGreaterThanOrEqual(200);
    expect(suppression.statut).toBeLessThan(300);

    // Et qu'une connexion est tentée avec ses anciens identifiants sur B
    // (appareil sans session avant l'essai)
    const clientB = creerClientTest(adresse);
    const sessionBAvant = await getJson(clientB, CHEMIN_SESSION);
    expect(estConnecte(sessionBAvant.corps)).toBe(false);

    const connexionB = await postJson(clientB, CHEMIN_CONNEXION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    });

    // Alors — connexion refusée et B n'est pas connecté
    expect(connexionRefusee(connexionB)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionJulienApres).toBe("refusee");

    const sessionB = await getJson(clientB, CHEMIN_SESSION);
    expect(estConnecte(sessionB.corps)).toBe(
      RESULTAT_ATTENDU.sessionBConnectee,
    );

    // Quand Sarah se connecte avec ses identifiants sur l'appareil C
    // (sans session avant l'essai)
    const clientC = creerClientTest(adresse);
    const sessionCAvant = await getJson(clientC, CHEMIN_SESSION);
    expect(estConnecte(sessionCAvant.corps)).toBe(false);

    const connexionC = await postJson(clientC, CHEMIN_CONNEXION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
    });

    // Alors — sa connexion est acceptée
    expect(connexionAcceptee(connexionC)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionSarah).toBe("acceptee");

    const sessionC = await getJson(clientC, CHEMIN_SESSION);
    expect(estConnecte(sessionC.corps)).toBe(true);
  });
});
