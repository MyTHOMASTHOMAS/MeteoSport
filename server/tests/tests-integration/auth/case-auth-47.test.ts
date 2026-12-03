/**
 * CASE-AUTH-47 — Sans confirmation valide, aucune suppression
 * (SPEC-AUTH-10 AC-3, REQ-019, ADR-004, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * trois confirmations invalides → `POST /api/moi/suppression`
 * (SRV-CTL-003 / SRV-SVC-014 / SRV-SVC-006) ; données inchangées
 * (hors compteur d'échecs) ; session toujours ouverte.
 * Hors portée : annulation UI (76), suppression OK (45), message (60),
 * blocage (60), compteur d'échecs (62).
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

/** Données CASE-AUTH-47. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);

const MDP_ERRONE = "Mauvais-2026";
const CLASSEMENT = Object.freeze(["peche", "trail"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/**
 * Confirmations essayées (Gherkin Exemples / Données) :
 * mot de passe erroné, vide, puis absent.
 */
const CONFIRMATIONS = Object.freeze([
  Object.freeze({
    libelle: "Mauvais-2026",
    corps: Object.freeze({ motDePasse: MDP_ERRONE }),
  }),
  Object.freeze({
    libelle: "vide",
    corps: Object.freeze({ motDePasse: "" }),
  }),
  Object.freeze({
    libelle: "absente",
    corps: Object.freeze({}),
  }),
] as const);

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  demandesRefusees: 3,
  comptesApresChaqueEssai: 1,
  donneesModifiees: 0,
  echecsAvantChaqueEssai: 0,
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

/** Empreinte du compte hors compteur d'échecs (hors portée AUTH-62). */
type EmpreinteCompte = {
  id: string;
  identifiant: string;
  hashMotDePasse: string;
  attestationAge: boolean | undefined;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
  consentement: boolean | undefined;
  classement: string[] | undefined;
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

function nombre(valeur: unknown): number | null {
  if (valeur === null || valeur === undefined) {
    return null;
  }
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : null;
  }
  return null;
}

function normaliserBooleen(valeur: unknown): boolean | undefined {
  if (typeof valeur === "boolean") {
    return valeur;
  }
  if (valeur === "t" || valeur === "true" || valeur === 1 || valeur === "1") {
    return true;
  }
  if (valeur === "f" || valeur === "false" || valeur === 0 || valeur === "0") {
    return false;
  }
  return undefined;
}

function normaliserClassement(valeur: unknown): string[] | undefined {
  if (valeur === null || valeur === undefined) {
    return undefined;
  }
  let brut: unknown = valeur;
  if (typeof valeur === "string") {
    try {
      brut = JSON.parse(valeur) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(brut)) {
    return undefined;
  }
  return brut.map((element) => {
    if (typeof element === "string") {
      return element === "pêche" ? "peche" : element;
    }
    if (element !== null && typeof element === "object") {
      const enregistre = element as Record<string, unknown>;
      const code = enregistre.code ?? enregistre.sport ?? enregistre.id;
      if (typeof code === "string") {
        return code === "pêche" ? "peche" : code;
      }
    }
    return String(element);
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
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

function suppressionRefusee(reponse: ReponseHttp): boolean {
  return !(reponse.statut >= 200 && reponse.statut < 300);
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

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function assurerSession(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  let session = await getJson(client, CHEMIN_SESSION);
  if (!estConnecte(session.corps)) {
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    session = await getJson(client, CHEMIN_SESSION);
  }
  expect(estConnecte(session.corps)).toBe(true);
}

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes`,
  );
  return Number(resultat.rows[0]?.total ?? 0);
}

async function lireEchecs(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT
       echecs_connexion,
       tentatives_echecs,
       compteur_echecs,
       failed_attempts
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
    ligne.echecs_connexion,
    ligne.tentatives_echecs,
    ligne.compteur_echecs,
    ligne.failed_attempts,
  ]) {
    if (typeof candidat === "number" && Number.isFinite(candidat)) {
      return candidat;
    }
    if (typeof candidat === "string" && candidat.trim().length > 0) {
      const parse = Number(candidat);
      if (Number.isFinite(parse)) {
        return parse;
      }
    }
  }
  return 0;
}

async function compteBloque(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT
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
  const flag =
    ligne.bloque === true ||
    ligne.bloque === "t" ||
    ligne.bloque === "true" ||
    ligne.bloque === 1 ||
    ligne.bloque === "1";
  const fin = ligne.bloque_jusqu_a ?? ligne.locked_until ?? ligne.fin_blocage;
  const parDate = fin !== null && fin !== undefined && String(fin).length > 0;
  return flag || parDate;
}

/**
 * Remet le compteur d'échecs à 0 (Données : échecs avant chaque essai = 0).
 * Hors assertions métier du CASE (AUTH-62).
 */
async function remettreCompteurEchecsAZero(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  await accesBdd.query(
    `UPDATE comptes SET
       echecs_connexion = 0,
       tentatives_echecs = 0,
       compteur_echecs = 0,
       failed_attempts = 0,
       bloque = false,
       bloque_jusqu_a = NULL,
       locked_until = NULL,
       fin_blocage = NULL
     WHERE identifiant = $1`,
    [identifiant],
  );
}

async function lireEmpreinteCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EmpreinteCompte> {
  const resultat = await accesBdd.query(
    `SELECT
       c.id,
       c.identifiant,
       c.mot_de_passe_hache,
       c.hash_mot_de_passe,
       c.password_hash,
       c.mot_de_passe,
       c.attestation_age,
       c.attestation_15_ans,
       p.age,
       p.poids,
       p.taille,
       p.vma,
       p.consentement_accorde,
       p.consentement,
       p.classement_sports
     FROM comptes c
     LEFT JOIN profils p ON p.compte_id = c.id
     WHERE c.identifiant = $1
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`empreinte impossible : compte absent (${identifiant})`);
  }

  let hashMotDePasse = "";
  for (const candidat of [
    ligne.mot_de_passe_hache,
    ligne.hash_mot_de_passe,
    ligne.password_hash,
    ligne.mot_de_passe,
  ]) {
    if (typeof candidat === "string" && candidat.length > 0) {
      hashMotDePasse = candidat;
      break;
    }
  }

  return gelerProfond({
    id: String(ligne.id),
    identifiant: String(ligne.identifiant),
    hashMotDePasse,
    attestationAge: normaliserBooleen(
      ligne.attestation_age ?? ligne.attestation_15_ans,
    ),
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    consentement: normaliserBooleen(
      ligne.consentement_accorde ?? ligne.consentement,
    ),
    classement: normaliserClassement(ligne.classement_sports),
  });
}

function empreintesIdentiques(a: EmpreinteCompte, b: EmpreinteCompte): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

describe("CASE-AUTH-47 — sans confirmation valide, aucune suppression", () => {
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

  it("test_CASE_AUTH_47_sans_confirmation_valide_aucune_suppression", async () => {
    // Étant donné Julien, connecté et non bloqué
    const client = creerClientTest(adresse);
    const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    await assurerSession(client, JULIEN);

    // Et son profil, son consentement et son classement enregistrés
    const profil = await putJson(client, CHEMIN_PROFIL, {
      age: JULIEN.age,
      poids: JULIEN.poids,
      taille: JULIEN.taille,
      vma: JULIEN.vma,
    });
    expect(profil.statut).toBeGreaterThanOrEqual(200);
    expect(profil.statut).toBeLessThan(300);

    expect(await compteBloque(accesBdd, JULIEN.identifiant)).toBe(false);

    const empreinteDepart = await lireEmpreinteCompte(
      accesBdd,
      JULIEN.identifiant,
    );
    expect(empreinteDepart.age).toBe(JULIEN.age);
    expect(empreinteDepart.poids).toBe(JULIEN.poids);
    expect(empreinteDepart.taille).toBe(JULIEN.taille);
    expect(empreinteDepart.vma).toBe(JULIEN.vma);
    expect(empreinteDepart.classement).toEqual([...CLASSEMENT]);
    expect(empreinteDepart.consentement).toBe(true);
    expect(empreinteDepart.attestationAge).toBe(true);

    expect(CONFIRMATIONS.length).toBe(RESULTAT_ATTENDU.demandesRefusees);

    let demandesRefusees = 0;

    for (const confirmation of CONFIRMATIONS) {
      // Rétablit compteur à zéro et session avant chaque essai (revue)
      await remettreCompteurEchecsAZero(accesBdd, JULIEN.identifiant);
      expect(await lireEchecs(accesBdd, JULIEN.identifiant)).toBe(
        RESULTAT_ATTENDU.echecsAvantChaqueEssai,
      );
      expect(await compteBloque(accesBdd, JULIEN.identifiant)).toBe(false);
      await assurerSession(client, JULIEN);

      // Quand — demande de suppression avec confirmation invalide seule
      const suppression = await postJson(
        client,
        CHEMIN_SUPPRESSION,
        confirmation.corps,
      );

      // Alors — suppression refusée
      expect(
        suppressionRefusee(suppression),
        `confirmation « ${confirmation.libelle} » doit être refusée`,
      ).toBe(true);
      demandesRefusees += 1;

      // Et — toutes les données inchangées (hors compteur d'échecs)
      expect(await compterComptes(accesBdd)).toBe(
        RESULTAT_ATTENDU.comptesApresChaqueEssai,
      );
      const empreinteApres = await lireEmpreinteCompte(
        accesBdd,
        JULIEN.identifiant,
      );
      expect(
        empreintesIdentiques(empreinteApres, empreinteDepart),
        `données modifiées après confirmation « ${confirmation.libelle} »`,
      ).toBe(true);

      let donneesModifiees = 0;
      if (!empreintesIdentiques(empreinteApres, empreinteDepart)) {
        donneesModifiees += 1;
      }
      expect(donneesModifiees).toBe(RESULTAT_ATTENDU.donneesModifiees);

      // Et — session toujours ouverte : consultation du profil avec la même session
      const session = await getJson(client, CHEMIN_SESSION);
      expect(
        estConnecte(session.corps),
        `session fermée après confirmation « ${confirmation.libelle} »`,
      ).toBe(true);

      const profilLu = await getJson(client, CHEMIN_PROFIL);
      expect(profilLu.statut).toBeGreaterThanOrEqual(200);
      expect(profilLu.statut).toBeLessThan(300);
    }

    expect(demandesRefusees).toBe(RESULTAT_ATTENDU.demandesRefusees);
  });
});
