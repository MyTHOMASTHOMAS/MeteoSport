/**
 * CASE-AUTH-45 — Suppression du compte : toutes les données personnelles effacées
 * (SPEC-AUTH-10 AC-1, REQ-019, REQ-105, ADR-004, ADR-011 point 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + deux `creerClientTest` (A/B) ;
 * suppression `POST /api/moi/suppression` (SRV-CTL-003 / SRV-SVC-014) ;
 * consentement accord → retrait → nouvel accord (SRV-SVC-012) ;
 * lien de réinitialisation non utilisé (SRV-SVC-008) ; 7 valeurs témoins
 * cherchées dans toutes les tables y compris sessions (SRV-LIB-009).
 * Hors portée : anciens identifiants (46), confirmation invalide (47),
 * autres appareils/navigateurs (48/54), réinscription (67), admin (79),
 * journaux/courriels/sauvegardes, ZO-26.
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

/** Horloge CASE : instants Réunion pour l'historique (accord / retrait / accord). */
const INSTANT_INSCRIPTION_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_INSCRIPTION_UTC = "2027-01-15T06:00:00.000Z";
const INSTANT_RETRAIT_ISO = "2027-01-16T10:00:00.000+04:00";
const INSTANT_NOUVEL_ACCORD_ISO = "2027-01-17T10:00:00.000+04:00";
const INSTANT_SARAH_ISO = "2027-01-18T10:00:00.000+04:00";
const INSTANT_SUPPRESSION_ISO = "2027-01-19T10:00:00.000+04:00";

/** Données CASE-AUTH-45. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  age: 52,
  poids: 64.6,
  taille: 166.2,
  vma: 12.8,
} as const);

const CLASSEMENT_JULIEN = Object.freeze(["peche", "trail"] as const);
const CLASSEMENT_SARAH = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  comptesApres: 1,
  evenementsConsentementJulien: 0,
  sessionsJulien: 0,
  sessionsSarah: 1,
  temoinsTrouves: 0,
  temoinsTotal: 7,
  donneesSarahModifiees: 0,
  evenementsConsentementJulienAvant: 3,
  sessionsJulienAvant: 2,
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type MessageCourriel = {
  to?: string | string[];
  destinataire?: string | string[];
  subject?: string;
  sujet?: string;
  text?: string;
  html?: string;
  texte?: string;
  corps?: string;
};

type TransportCourrielTest = {
  messages: MessageCourriel[];
};

type SnapshotSarah = {
  id: string;
  identifiant: string;
  hashMotDePasse: string;
  attestationAge: boolean | undefined;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
  classement: string[] | undefined;
  evenementsConsentement: number;
};

type TemoinsJulien = {
  identifiant: string;
  idInterne: string;
  hacheMotDePasse: string;
  empreinteLien: string;
  poids: number;
  taille: number;
  vma: number;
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

function texteMessage(message: MessageCourriel): string {
  return [
    message.text,
    message.html,
    message.texte,
    message.corps,
    message.subject,
    message.sujet,
  ]
    .filter((partie): partie is string => typeof partie === "string")
    .join("\n");
}

function extraireJetonReinitialisation(message: MessageCourriel): string {
  const texte = texteMessage(message);
  const motifs = [
    /\/api\/auth\/reinitialisation\/confirmation[^?\s"'<>]*\?[^?\s"'<>]*jeton=([A-Za-z0-9._~-]+)/i,
    /[?&](?:jeton|token)=([A-Za-z0-9._~-]+)/i,
    /reinitialisation\/([A-Za-z0-9._~-]{8,})/i,
  ];
  for (const motif of motifs) {
    const match = motif.exec(texte);
    if (match?.[1]) {
      return match[1];
    }
  }
  throw new Error("jeton de réinitialisation introuvable dans le courriel");
}

async function parseJson(reponse: Response): Promise<{
  statut: number;
  corps: unknown;
}> {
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
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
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
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function deleteJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(await client.fetch(chemin, { method: "DELETE" }));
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

async function lireIdCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT id FROM comptes WHERE identifiant = $1 LIMIT 1`,
    [identifiant],
  );
  const id = resultat.rows[0]?.id;
  if (id === undefined || id === null) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  return String(id);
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

/**
 * Empreinte du jeton de réinitialisation en base (SRV-LIB-023),
 * lien encore non utilisé.
 */
async function lireEmpreinteJeton(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<{ empreinte: string; utilise: boolean }> {
  const resultat = await accesBdd.query(
    `SELECT
       j.empreinte,
       j.jeton_hache,
       j.token_hash,
       j.hash,
       j.empreinte_jeton,
       j.utilise,
       j.used,
       j.utilise_le,
       j.used_at,
       j.consomme,
       j.consomme_le
     FROM jetons_reinitialisation j
     JOIN comptes c ON c.id = j.compte_id
     WHERE c.identifiant = $1
     ORDER BY j.cree_le DESC NULLS LAST, j.created_at DESC NULLS LAST
     LIMIT 1`,
    [identifiant],
  );

  let ligne = resultat.rows[0];
  if (!ligne) {
    const repli = await accesBdd.query(
      `SELECT
         jeton_reinitialisation_empreinte AS empreinte,
         jeton_reinitialisation_hash AS jeton_hache,
         reset_token_hash AS token_hash,
         jeton_utilise AS utilise,
         jeton_utilise_le AS utilise_le
       FROM comptes
       WHERE identifiant = $1
       LIMIT 1`,
      [identifiant],
    );
    ligne = repli.rows[0];
  }
  if (!ligne) {
    throw new Error(`jeton / empreinte introuvable pour ${identifiant}`);
  }

  let empreinte = "";
  for (const candidat of [
    ligne.empreinte,
    ligne.jeton_hache,
    ligne.token_hash,
    ligne.hash,
    ligne.empreinte_jeton,
  ]) {
    if (typeof candidat === "string" && candidat.length > 0) {
      empreinte = candidat;
      break;
    }
  }
  if (empreinte.length === 0) {
    throw new Error(`empreinte vide pour ${identifiant}`);
  }

  const utilise =
    ligne.utilise === true ||
    ligne.used === true ||
    ligne.consomme === true ||
    ligne.utilise === "t" ||
    ligne.utilise === "true" ||
    (ligne.utilise_le !== null && ligne.utilise_le !== undefined) ||
    (ligne.used_at !== null && ligne.used_at !== undefined) ||
    (ligne.consomme_le !== null && ligne.consomme_le !== undefined);

  return { empreinte, utilise };
}

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes`,
  );
  return Number(resultat.rows[0]?.total ?? 0);
}

/**
 * Historique du consentement rattaché au compte (SRV-LIB-010).
 * Compte les événements même si le compte a déjà disparu (recherche par id).
 */
async function compterEvenementsConsentement(
  accesBdd: AccesBdd,
  idOuIdentifiant: string,
): Promise<number> {
  const tentatives = [
    `SELECT COUNT(*)::int AS total
     FROM historique_consentement h
     JOIN comptes c ON c.id = h.compte_id
     WHERE c.identifiant = $1 OR CAST(c.id AS text) = $1`,
    `SELECT COUNT(*)::int AS total
     FROM consentement_evenements h
     JOIN comptes c ON c.id = h.compte_id
     WHERE c.identifiant = $1 OR CAST(c.id AS text) = $1`,
    `SELECT COUNT(*)::int AS total
     FROM evenements_consentement h
     JOIN comptes c ON c.id = h.compte_id
     WHERE c.identifiant = $1 OR CAST(c.id AS text) = $1`,
    `SELECT COUNT(*)::int AS total
     FROM historique_consentement
     WHERE CAST(compte_id AS text) = $1`,
    `SELECT COUNT(*)::int AS total
     FROM consentement_evenements
     WHERE CAST(compte_id AS text) = $1`,
    `SELECT COUNT(*)::int AS total
     FROM evenements_consentement
     WHERE CAST(compte_id AS text) = $1`,
  ];

  for (const sql of tentatives) {
    try {
      const resultat = await accesBdd.query(sql, [idOuIdentifiant]);
      return Number(resultat.rows[0]?.total ?? 0);
    } catch {
      // table candidate absente : essayer la suivante
    }
  }
  return 0;
}

/**
 * Sessions d'un compte (table connect-pg-simple / SRV-LIB-009) :
 * l'identifiant du compte est rangé dans le contenu JSON de la session.
 */
async function compterSessionsCompte(
  accesBdd: AccesBdd,
  idCompte: string,
): Promise<number> {
  const tablesSessions = ["session", "sessions"];
  let total = 0;

  for (const table of tablesSessions) {
    try {
      const resultat = await accesBdd.query(
        `SELECT COUNT(*)::int AS total
         FROM "${table}"
         WHERE CAST(sess AS text) LIKE $1
            OR CAST(sess AS text) LIKE $2
            OR CAST(sess AS text) LIKE $3
            OR CAST(sid AS text) LIKE $1`,
        [
          `%${idCompte}%`,
          `%"compteId":"${idCompte}"%`,
          `%"compte_id":"${idCompte}"%`,
        ],
      );
      total += Number(resultat.rows[0]?.total ?? 0);
    } catch {
      // table absente
    }
  }
  return total;
}

async function compterRolesCompte(
  accesBdd: AccesBdd,
  idCompte: string,
): Promise<number> {
  const tentatives = [
    `SELECT COUNT(*)::int AS total FROM comptes_roles WHERE CAST(compte_id AS text) = $1`,
    `SELECT COUNT(*)::int AS total FROM compte_roles WHERE CAST(compte_id AS text) = $1`,
    `SELECT COUNT(*)::int AS total FROM roles_comptes WHERE CAST(compte_id AS text) = $1`,
  ];
  for (const sql of tentatives) {
    try {
      const resultat = await accesBdd.query(sql, [idCompte]);
      return Number(resultat.rows[0]?.total ?? 0);
    } catch {
      // table candidate absente
    }
  }
  return 0;
}

async function compterJetonsCompte(
  accesBdd: AccesBdd,
  idCompte: string,
): Promise<number> {
  try {
    const resultat = await accesBdd.query(
      `SELECT COUNT(*)::int AS total
       FROM jetons_reinitialisation
       WHERE CAST(compte_id AS text) = $1`,
      [idCompte],
    );
    return Number(resultat.rows[0]?.total ?? 0);
  } catch {
    return 0;
  }
}

async function compteExiste(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes WHERE identifiant = $1`,
    [identifiant],
  );
  return Number(resultat.rows[0]?.total ?? 0) > 0;
}

async function profilExiste(
  accesBdd: AccesBdd,
  idCompte: string,
): Promise<boolean> {
  const tentatives = [
    `SELECT COUNT(*)::int AS total FROM profils WHERE CAST(compte_id AS text) = $1`,
    `SELECT COUNT(*)::int AS total FROM profil WHERE CAST(compte_id AS text) = $1`,
  ];
  for (const sql of tentatives) {
    try {
      const resultat = await accesBdd.query(sql, [idCompte]);
      return Number(resultat.rows[0]?.total ?? 0) > 0;
    } catch {
      // table candidate absente
    }
  }
  return false;
}

async function attestationPresente(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  try {
    const resultat = await accesBdd.query(
      `SELECT attestation_age, attestation_15_ans
       FROM comptes WHERE identifiant = $1 LIMIT 1`,
      [identifiant],
    );
    const ligne = resultat.rows[0];
    if (!ligne) {
      return false;
    }
    return (
      normaliserBooleen(ligne.attestation_age ?? ligne.attestation_15_ans) ===
      true
    );
  } catch {
    return false;
  }
}

async function classementPresent(
  accesBdd: AccesBdd,
  idCompte: string,
): Promise<boolean> {
  const tentatives = [
    `SELECT classement_sports FROM profils WHERE CAST(compte_id AS text) = $1 LIMIT 1`,
    `SELECT classement FROM classements_sports WHERE CAST(compte_id AS text) = $1 LIMIT 1`,
    `SELECT COUNT(*)::int AS total FROM classements_sports WHERE CAST(compte_id AS text) = $1`,
  ];
  for (const sql of tentatives) {
    try {
      const resultat = await accesBdd.query(sql, [idCompte]);
      const ligne = resultat.rows[0];
      if (!ligne) {
        continue;
      }
      if (ligne.total !== undefined) {
        return Number(ligne.total) > 0;
      }
      const classement = normaliserClassement(
        ligne.classement_sports ?? ligne.classement,
      );
      return Array.isArray(classement) && classement.length > 0;
    } catch {
      // table candidate absente
    }
  }
  return false;
}

async function lireSnapshotSarah(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<SnapshotSarah> {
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
       p.classement_sports
     FROM comptes c
     LEFT JOIN profils p ON p.compte_id = c.id
     WHERE c.identifiant = $1
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`snapshot Sarah impossible : compte absent`);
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

  const id = String(ligne.id);
  return gelerProfond({
    id,
    identifiant: String(ligne.identifiant),
    hashMotDePasse,
    attestationAge: normaliserBooleen(
      ligne.attestation_age ?? ligne.attestation_15_ans,
    ),
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    classement: normaliserClassement(ligne.classement_sports),
    evenementsConsentement: await compterEvenementsConsentement(
      accesBdd,
      identifiant,
    ),
  });
}

function snapshotsIdentiques(a: SnapshotSarah, b: SnapshotSarah): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Cherche une valeur témoin (chaîne ou décimale) dans toutes les tables
 * du schéma public, y compris celle des sessions (revue CASE-AUTH-45).
 */
async function compterOccurrencesTemoin(
  accesBdd: AccesBdd,
  temoin: string | number,
): Promise<number> {
  const colonnes = await accesBdd.query(
    `SELECT table_name, column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND data_type IN (
         'text',
         'character varying',
         'character',
         'json',
         'jsonb',
         'xml',
         'citext',
         'numeric',
         'double precision',
         'real',
         'decimal',
         'uuid',
         'integer',
         'bigint'
       )
     ORDER BY table_name, column_name`,
  );

  let occurrences = 0;
  const estNombre = typeof temoin === "number";

  for (const colonne of colonnes.rows) {
    const table = String(colonne.table_name);
    const champ = String(colonne.column_name);
    const type = String(colonne.data_type);

    try {
      let resultat;
      if (
        estNombre &&
        (type === "numeric" ||
          type === "double precision" ||
          type === "real" ||
          type === "decimal")
      ) {
        resultat = await accesBdd.query(
          `SELECT COUNT(*)::int AS total
           FROM "${table}"
           WHERE CAST("${champ}" AS double precision) = $1`,
          [temoin],
        );
      } else if (estNombre) {
        const texte = String(temoin);
        resultat = await accesBdd.query(
          `SELECT COUNT(*)::int AS total
           FROM "${table}"
           WHERE CAST("${champ}" AS text) LIKE $1
              OR CAST("${champ}" AS text) LIKE $2`,
          [`%${texte}%`, `%${texte.replace(".", ",")}%`],
        );
      } else {
        resultat = await accesBdd.query(
          `SELECT COUNT(*)::int AS total
           FROM "${table}"
           WHERE CAST("${champ}" AS text) LIKE $1`,
          [`%${temoin}%`],
        );
      }
      occurrences += Number(resultat.rows[0]?.total ?? 0);
    } catch {
      // colonne non interrogeable
    }
  }
  return occurrences;
}

/**
 * Compte combien des 7 valeurs témoins sont encore trouvables en base
 * (0 attendu après suppression).
 */
async function compterTemoinsPresents(
  accesBdd: AccesBdd,
  temoins: TemoinsJulien,
): Promise<number> {
  const liste: Array<string | number> = [
    temoins.identifiant,
    temoins.idInterne,
    temoins.hacheMotDePasse,
    temoins.empreinteLien,
    temoins.poids,
    temoins.taille,
    temoins.vma,
  ];
  expect(liste.length).toBe(RESULTAT_ATTENDU.temoinsTotal);

  let presents = 0;
  for (const temoin of liste) {
    const occurrences = await compterOccurrencesTemoin(accesBdd, temoin);
    if (occurrences > 0) {
      presents += 1;
    }
  }
  return presents;
}

describe("CASE-AUTH-45 — suppression efface toutes les données personnelles", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;

  function avancerHorloge(versIso: string): void {
    instantCourant = new Date(versIso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_INSCRIPTION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_INSCRIPTION_UTC);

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
    avancerHorloge(INSTANT_INSCRIPTION_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_45_suppression_efface_toutes_les_donnees", async () => {
    // Étant donné Julien — inscription avec consentement (1er accord)
    avancerHorloge(INSTANT_INSCRIPTION_ISO);
    const clientJulienA = creerClientTest(adresse);
    const inscriptionJulien = await postJson(
      clientJulienA,
      CHEMIN_INSCRIPTION,
      {
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT_JULIEN,
      },
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    // Et Julien retire son consentement (2e événement)
    avancerHorloge(INSTANT_RETRAIT_ISO);
    await assurerSession(clientJulienA, JULIEN);
    const retrait = await deleteJson(clientJulienA, CHEMIN_CONSENTEMENT);
    expect(retrait.statut).toBeGreaterThanOrEqual(200);
    expect(retrait.statut).toBeLessThan(300);

    // Et Julien redonne son consentement puis remplit son profil (3e événement)
    avancerHorloge(INSTANT_NOUVEL_ACCORD_ISO);
    await assurerSession(clientJulienA, JULIEN);
    const nouvelAccord = await putJson(clientJulienA, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });
    expect(nouvelAccord.statut).toBeGreaterThanOrEqual(200);
    expect(nouvelAccord.statut).toBeLessThan(300);

    const profilJulien = await putJson(clientJulienA, CHEMIN_PROFIL, {
      age: JULIEN.age,
      poids: JULIEN.poids,
      taille: JULIEN.taille,
      vma: JULIEN.vma,
    });
    expect(profilJulien.statut).toBeGreaterThanOrEqual(200);
    expect(profilJulien.statut).toBeLessThan(300);

    // Et Julien a un lien de réinitialisation non utilisé
    const demandeReinit = await postJson(clientJulienA, CHEMIN_REINIT, {
      identifiant: JULIEN.identifiant,
    });
    expect(demandeReinit.statut).toBeGreaterThanOrEqual(200);
    expect(demandeReinit.statut).toBeLessThan(300);
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);
    const jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    expect(jeton.length).toBeGreaterThan(0);
    const { empreinte, utilise } = await lireEmpreinteJeton(
      accesBdd,
      JULIEN.identifiant,
    );
    expect(empreinte.length).toBeGreaterThan(0);
    expect(utilise).toBe(false);

    // Et Julien a deux sessions ouvertes (appareils A et B)
    const clientJulienB = creerClientTest(adresse);
    const connexionB = await postJson(clientJulienB, CHEMIN_CONNEXION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    });
    expect(connexionB.statut).toBeGreaterThanOrEqual(200);
    expect(connexionB.statut).toBeLessThan(300);
    expect(estConnecte((await getJson(clientJulienA, CHEMIN_SESSION)).corps)).toBe(
      true,
    );
    expect(estConnecte((await getJson(clientJulienB, CHEMIN_SESSION)).corps)).toBe(
      true,
    );

    const idJulien = await lireIdCompte(accesBdd, JULIEN.identifiant);
    const hacheJulien = await lireHacheCompte(accesBdd, JULIEN.identifiant);
    expect(hacheJulien.length).toBeGreaterThan(0);

    const sessionsJulienAvant = await compterSessionsCompte(accesBdd, idJulien);
    expect(sessionsJulienAvant).toBe(RESULTAT_ATTENDU.sessionsJulienAvant);

    const evenementsAvant = await compterEvenementsConsentement(
      accesBdd,
      JULIEN.identifiant,
    );
    expect(evenementsAvant).toBe(
      RESULTAT_ATTENDU.evenementsConsentementJulienAvant,
    );

    const rolesAvant = await compterRolesCompte(accesBdd, idJulien);
    expect(rolesAvant).toBeGreaterThanOrEqual(1);

    const jetonsAvant = await compterJetonsCompte(accesBdd, idJulien);
    expect(jetonsAvant).toBeGreaterThanOrEqual(1);

    // Les sept valeurs témoins existent en base avant la suppression (revue)
    const temoins: TemoinsJulien = gelerProfond({
      identifiant: JULIEN.identifiant,
      idInterne: idJulien,
      hacheMotDePasse: hacheJulien,
      empreinteLien: empreinte,
      poids: JULIEN.poids,
      taille: JULIEN.taille,
      vma: JULIEN.vma,
    });
    const temoinsAvant = await compterTemoinsPresents(accesBdd, temoins);
    expect(temoinsAvant).toBe(RESULTAT_ATTENDU.temoinsTotal);

    // Et Sarah — profil, classement, attestation, une session
    avancerHorloge(INSTANT_SARAH_ISO);
    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(clientSarah, CHEMIN_INSCRIPTION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT_SARAH,
    });
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    await assurerSession(clientSarah, SARAH);
    const profilSarah = await putJson(clientSarah, CHEMIN_PROFIL, {
      age: SARAH.age,
      poids: SARAH.poids,
      taille: SARAH.taille,
      vma: SARAH.vma,
    });
    expect(profilSarah.statut).toBeGreaterThanOrEqual(200);
    expect(profilSarah.statut).toBeLessThan(300);

    const idSarah = await lireIdCompte(accesBdd, SARAH.identifiant);
    const snapshotSarahAvant = await lireSnapshotSarah(
      accesBdd,
      SARAH.identifiant,
    );
    expect(snapshotSarahAvant.age).toBe(SARAH.age);
    expect(snapshotSarahAvant.poids).toBe(SARAH.poids);
    expect(snapshotSarahAvant.taille).toBe(SARAH.taille);
    expect(snapshotSarahAvant.vma).toBe(SARAH.vma);
    expect(snapshotSarahAvant.classement).toEqual([...CLASSEMENT_SARAH]);
    expect(snapshotSarahAvant.attestationAge).toBe(true);

    const sessionsSarahAvant = await compterSessionsCompte(accesBdd, idSarah);
    expect(sessionsSarahAvant).toBe(RESULTAT_ATTENDU.sessionsSarah);

    expect(await compterComptes(accesBdd)).toBe(2);

    // Quand Julien confirme la suppression sur l'appareil A (fonction applicative)
    avancerHorloge(INSTANT_SUPPRESSION_ISO);
    await assurerSession(clientJulienA, JULIEN);
    const suppression = await postJson(clientJulienA, CHEMIN_SUPPRESSION, {
      motDePasse: JULIEN.motDePasse,
    });
    expect(suppression.statut).toBeGreaterThanOrEqual(200);
    expect(suppression.statut).toBeLessThan(300);

    // Alors — 1 compte restant (Sarah) ; Julien effacé (pas masqué)
    expect(await compterComptes(accesBdd)).toBe(RESULTAT_ATTENDU.comptesApres);
    expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(false);
    expect(await profilExiste(accesBdd, idJulien)).toBe(false);
    expect(await attestationPresente(accesBdd, JULIEN.identifiant)).toBe(false);
    expect(await classementPresent(accesBdd, idJulien)).toBe(false);

    // Et — historique de consentement de Julien : 0
    expect(
      await compterEvenementsConsentement(accesBdd, idJulien),
    ).toBe(RESULTAT_ATTENDU.evenementsConsentementJulien);
    expect(
      await compterEvenementsConsentement(accesBdd, JULIEN.identifiant),
    ).toBe(RESULTAT_ATTENDU.evenementsConsentementJulien);

    // Et — rôles, lien et deux sessions de Julien effacés
    expect(await compterRolesCompte(accesBdd, idJulien)).toBe(0);
    expect(await compterJetonsCompte(accesBdd, idJulien)).toBe(0);
    expect(await compterSessionsCompte(accesBdd, idJulien)).toBe(
      RESULTAT_ATTENDU.sessionsJulien,
    );

    // Et — aucune des 7 valeurs témoins dans aucune table (y compris sessions)
    const temoinsApres = await compterTemoinsPresents(accesBdd, temoins);
    expect(temoinsApres).toBe(RESULTAT_ATTENDU.temoinsTrouves);

    // Et — données et session de Sarah inchangées
    const snapshotSarahApres = await lireSnapshotSarah(
      accesBdd,
      SARAH.identifiant,
    );
    expect(snapshotsIdentiques(snapshotSarahApres, snapshotSarahAvant)).toBe(
      true,
    );
    expect(await compterSessionsCompte(accesBdd, idSarah)).toBe(
      RESULTAT_ATTENDU.sessionsSarah,
    );

    const sessionSarah = await getJson(clientSarah, CHEMIN_SESSION);
    expect(estConnecte(sessionSarah.corps)).toBe(true);

    const profilSarahApres = await getJson(clientSarah, CHEMIN_PROFIL);
    expect(profilSarahApres.statut).toBeGreaterThanOrEqual(200);
    expect(profilSarahApres.statut).toBeLessThan(300);

    let donneesSarahModifiees = 0;
    if (!snapshotsIdentiques(snapshotSarahApres, snapshotSarahAvant)) {
      donneesSarahModifiees += 1;
    }
    if (
      (await compterSessionsCompte(accesBdd, idSarah)) !==
      RESULTAT_ATTENDU.sessionsSarah
    ) {
      donneesSarahModifiees += 1;
    }
    if (!estConnecte(sessionSarah.corps)) {
      donneesSarahModifiees += 1;
    }
    expect(donneesSarahModifiees).toBe(RESULTAT_ATTENDU.donneesSarahModifiees);
  });
});
