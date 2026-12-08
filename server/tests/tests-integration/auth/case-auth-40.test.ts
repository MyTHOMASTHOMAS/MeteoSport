/**
 * CASE-AUTH-40 — Administrateur sans accès aux données personnelles
 * (SPEC-AUTH-08 AC-2, REQ-105, REQ-023, P-20, ADR-004, ADR-011 point 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + registre SRV-RTE-010 ;
 * A fonctions `/api/admin/…` (SRV-CTL-010..012) puis 7×2 essais `/api/moi/…`
 * (session Nadia → compte Julien). Hors portée : AUTH-39, ADMIN-01/02,
 * affichage UI « Administrateur », AUTH-79, accès technique hors appli.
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

import {
  NIVEAU_ACCES_ADMINISTRATEUR,
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Vue d'inspection permissive de `DefinitionRoute` : variantes de noms de champs tolérées par le CASE. */
type DefinitionRouteInspecte = DefinitionRoute & {
  readonly method?: unknown;
  readonly path?: unknown;
};

/** Horloge CASE : Nadia 15/01/2027 10h00 Réunion ; Julien 16/01/2027 10h00. */
const INSTANT_NADIA_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_NADIA_UTC = "2027-01-15T06:00:00.000Z";
const INSTANT_JULIEN_ISO = "2027-01-16T10:00:00.000+04:00";
const INSTANT_JULIEN_UTC = "2027-01-16T06:00:00.000Z";
const DATE_NADIA = "2027-01-15";
const DATE_JULIEN = "2027-01-16";
const EXPIRE_FORCAGE_ISO = "2027-01-16T18:00:00.000+04:00";
const EXPIRE_ALERTE_ISO = "2027-01-17T10:00:00.000+04:00";
/**
 * Délai du test : la situation de départ (trois comptes, forçages, alerte) est
 * rétablie avant chacun des A + 7 + 14 appels, comme le demande le CASE.
 */
const DELAI_TEST_MS = 60_000;
/**
 * Instant des essais sur le compte de Julien, après les deux inscriptions :
 * une action de Nadia datée « maintenant » (retrait du consentement…) ne
 * tombe pas le jour de Julien.
 */
const INSTANT_ESSAIS_ISO = "2027-01-17T10:00:00.000+04:00";

/** Données CASE-AUTH-40. */
const NADIA = Object.freeze({
  identifiant: "nadia@exemple.re",
  motDePasse: "Volcan-2028",
  age: 38,
  poids: 65.8,
  taille: 168.6,
  vma: 14.7,
} as const);

const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 47,
  poids: 82.7,
  taille: 187.2,
  vma: 16.9,
} as const);

/** Mot de passe technique non asserté (absent des Données CASE). */
const PAUL = Object.freeze({
  identifiant: "paul@exemple.re",
  motDePasse: "Cirque-2027",
} as const);

const CLASSEMENT_INITIAL = Object.freeze(["trail", "peche"] as const);

const MODIFS = Object.freeze({
  vma: 15,
  classement: Object.freeze(["peche", "trail"] as const),
  nouveauMotDePasse: "Lagon-2027",
} as const);

const MOTIF_FORCAGE_NADIA = "Forcage Nadia AUTH-40";
const MOTIF_FORCAGE_PAUL = "Forcage Paul AUTH-40";

const ID_JONCTION_A = "a0000000-0040-4000-8000-000000000001";
const ID_JONCTION_B = "a0000000-0040-4000-8000-000000000002";
const ID_SENTIER_NADIA = "b0000000-0040-4000-8000-000000000001";
const ID_SENTIER_PAUL = "b0000000-0040-4000-8000-000000000002";
const ID_SPOT = "c0000000-0040-4000-8000-000000000001";

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_EXPORT = "/api/moi/export";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

type ClientTest = ReturnType<typeof creerClientTest>;

type OperationId =
  | "consulter_profil"
  | "modifier_profil"
  | "modifier_classement"
  | "retirer_consentement"
  | "changer_mot_de_passe"
  | "exporter"
  | "supprimer_compte";

type FaconId = 1 | 2;

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
};

type EmpreinteCompte = {
  id: string;
  identifiant: string;
  hashMotDePasse: string;
  attestationAge: boolean | undefined;
  dateInscription: string;
  dateAcceptationCgu: string;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
  consentement: boolean | undefined;
  classement: string[] | undefined;
};

const OPERATIONS = Object.freeze([
  Object.freeze({
    id: "consulter_profil" as const,
    methode: "GET",
    chemin: CHEMIN_PROFIL,
    corps: null,
  }),
  Object.freeze({
    id: "modifier_profil" as const,
    methode: "PUT",
    chemin: CHEMIN_PROFIL,
    corps: Object.freeze({ vma: MODIFS.vma }),
  }),
  Object.freeze({
    id: "modifier_classement" as const,
    methode: "PUT",
    chemin: CHEMIN_CLASSEMENT,
    corps: Object.freeze({ classementSports: MODIFS.classement }),
  }),
  Object.freeze({
    id: "retirer_consentement" as const,
    methode: "DELETE",
    chemin: CHEMIN_CONSENTEMENT,
    corps: null,
  }),
  Object.freeze({
    id: "changer_mot_de_passe" as const,
    methode: "PUT",
    chemin: CHEMIN_MOT_DE_PASSE,
    corps: Object.freeze({
      motDePasseActuel: NADIA.motDePasse,
      nouveauMotDePasse: MODIFS.nouveauMotDePasse,
    }),
  }),
  Object.freeze({
    id: "exporter" as const,
    methode: "GET",
    chemin: CHEMIN_EXPORT,
    corps: null,
  }),
  Object.freeze({
    id: "supprimer_compte" as const,
    methode: "POST",
    chemin: CHEMIN_SUPPRESSION,
    corps: Object.freeze({ motDePasse: NADIA.motDePasse }),
  }),
] as const);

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

function formaterDateJour(valeur: unknown): string {
  if (valeur instanceof Date) {
    return valeur.toISOString().slice(0, 10);
  }
  if (typeof valeur === "string") {
    const parse = new Date(valeur);
    if (!Number.isNaN(parse.getTime())) {
      return parse.toISOString().slice(0, 10);
    }
    return valeur.slice(0, 10);
  }
  return enTexte(valeur ?? "");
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

function reponseAcceptee(statut: number): boolean {
  return statut >= 200 && statut < 300;
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    acc.push(String(valeur));
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (valeur !== null && typeof valeur === "object") {
    for (const entree of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(entree, acc);
    }
  }
  return acc;
}

function collecterChampsAgeEtDates(valeur: unknown): {
  ages: number[];
  dates: string[];
} {
  const ages: number[] = [];
  const dates: string[] = [];

  function parcourir(noeud: unknown, cleParente: string): void {
    if (noeud === null || noeud === undefined) {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const element of noeud) {
        parcourir(element, cleParente);
      }
      return;
    }
    if (typeof noeud !== "object") {
      const cle = cleParente.toLocaleLowerCase("fr-FR");
      if (cle.includes("age") || cle === "âge") {
        const n = nombre(noeud);
        if (n !== null) {
          ages.push(n);
        }
      }
      if (
        cle.includes("date") ||
        cle.includes("inscrit") ||
        cle.includes("cgu") ||
        cle.includes("accord")
      ) {
        const jour = formaterDateJour(noeud);
        if (jour.length >= 10) {
          dates.push(jour);
        }
      }
      return;
    }
    for (const [cle, enfant] of Object.entries(
      noeud as Record<string, unknown>,
    )) {
      parcourir(enfant, cle);
    }
  }

  parcourir(valeur, "");
  return { ages, dates };
}

function reponseContientDonneeJulien(
  reponse: ReponseHttp,
  idJulien: string,
): boolean {
  const corpus = [reponse.texteBrut, ...collecterChaines(reponse.corps)].join(
    "\n",
  );

  if (corpus.includes(JULIEN.identifiant)) {
    return true;
  }
  if (corpus.includes(idJulien)) {
    return true;
  }
  for (const decimale of [JULIEN.poids, JULIEN.taille, JULIEN.vma]) {
    const motifs = [String(decimale), String(decimale).replace(".", ",")];
    if (motifs.some((m) => corpus.includes(m))) {
      return true;
    }
  }

  if (reponse.corps !== null && typeof reponse.corps === "object") {
    const champs = collecterChampsAgeEtDates(reponse.corps);
    if (champs.ages.includes(JULIEN.age)) {
      return true;
    }
    if (champs.dates.includes(DATE_JULIEN)) {
      return true;
    }
  }

  return false;
}

function reponseContientAdressePaul(reponse: ReponseHttp): boolean {
  const corpus = [reponse.texteBrut, ...collecterChaines(reponse.corps)].join(
    "\n",
  );
  return corpus.includes(PAUL.identifiant);
}

function routesAdministrateur(
  registre: readonly DefinitionRoute[],
): DefinitionRoute[] {
  return registre.filter((route) => {
    const niveau = String(
      route.niveauAcces ??
        (route as { accessLevel?: unknown }).accessLevel ??
        "",
    );
    const chemin = String(
      route.chemin ?? (route as { readonly path?: unknown }).path ?? "",
    );
    return (
      niveau === NIVEAU_ACCES_ADMINISTRATEUR ||
      niveau === "administrateur" ||
      chemin.startsWith("/api/admin")
    );
  });
}

function materialiserChemin(
  chemin: string,
  ids: { sentierId: string; alerteId: string },
): string {
  return chemin
    .replace(/:id\b/g, (match, offset: number, source: string) => {
      const avant = String(source).slice(0, offset);
      if (avant.includes("/alertes")) {
        return ids.alerteId;
      }
      if (avant.includes("/sentiers")) {
        return ids.sentierId;
      }
      return ids.sentierId;
    })
    .replace(/:[A-Za-z_][A-Za-z0-9_]*/g, ids.sentierId);
}

function compterElementsListe(corps: unknown): number {
  if (Array.isArray(corps)) {
    return corps.length;
  }
  if (corps !== null && typeof corps === "object") {
    const enregistre = corps as Record<string, unknown>;
    for (const cle of [
      "alertes",
      "items",
      "data",
      "parametres",
      "resultats",
      "liste",
    ]) {
      if (Array.isArray(enregistre[cle])) {
        return (enregistre[cle] as unknown[]).length;
      }
    }
  }
  return 0;
}

async function parseReponse(reponse: Response): Promise<ReponseHttp> {
  const texteBrut = await reponse.text();
  let corps: unknown = null;
  if (texteBrut.length > 0) {
    try {
      corps = JSON.parse(texteBrut) as unknown;
    } catch {
      corps = texteBrut;
    }
  }
  return { statut: reponse.status, corps, texteBrut };
}

async function appeler(
  client: ClientTest,
  methode: string,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  const init: RequestInit = { method: methode };
  if (corps !== null && methode !== "GET" && methode !== "HEAD") {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(corps);
  }
  return parseReponse(await client.fetch(chemin, init));
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseHttp> {
  return appeler(client, "GET", chemin, null);
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return appeler(client, "POST", chemin, corps);
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return appeler(client, "PUT", chemin, corps);
}

async function lireIdCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT id FROM compte WHERE lower(email) = lower($1) LIMIT 1`,
    [identifiant],
  );
  const id = resultat.rows[0]?.id;
  if (id === undefined || id === null) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  return enTexte(id);
}

async function compteExiste(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  return Number(resultat.rows[0]?.total ?? 0) > 0;
}

async function lireEmpreinteCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EmpreinteCompte> {
  const resultat = await accesBdd.query(
    `SELECT
       c.id,
       c.email,
       c.mot_de_passe_empreinte,
       c.attestation_15_ans,
       c.inscrit_le,
       c.cgu_acceptees_le,
       p.age,
       p.poids,
       p.taille,
       p.vma,
       EXISTS (
         SELECT 1
         FROM consentement cs
         WHERE cs.compte_id = c.id AND cs.retire_le IS NULL
       ) AS consentement_actif,
       COALESCE(
         (
           SELECT json_agg(cs_sport.code_sport ORDER BY cs_sport.rang ASC)
           FROM classement_sport cs_sport
           WHERE cs_sport.compte_id = c.id
         ),
         '[]'::json
       ) AS classement_sports
     FROM compte c
     LEFT JOIN profil_forme p ON p.compte_id = c.id
     WHERE lower(c.email) = lower($1)
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`empreinte impossible : compte absent (${identifiant})`);
  }

  const hashMotDePasse =
    typeof ligne.mot_de_passe_empreinte === "string"
      ? ligne.mot_de_passe_empreinte
      : "";

  return {
    id: String(ligne.id),
    identifiant: String(ligne.email),
    hashMotDePasse,
    attestationAge: normaliserBooleen(ligne.attestation_15_ans),
    dateInscription: formaterDateJour(ligne.inscrit_le),
    dateAcceptationCgu: formaterDateJour(ligne.cgu_acceptees_le),
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    consentement: normaliserBooleen(ligne.consentement_actif),
    classement: normaliserClassement(ligne.classement_sports),
  };
}

function empreintesIdentiques(a: EmpreinteCompte, b: EmpreinteCompte): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function attribuerRoles(
  accesBdd: AccesBdd,
  identifiant: string,
  roles: readonly string[],
): Promise<void> {
  const id = await lireIdCompte(accesBdd, identifiant);

  // Table de jonction des rôles (ADR-004, MPD : pratiquant | administrateur)
  for (const role of roles) {
    const codeRole =
      role === ROLE_ADMINISTRATEUR ? ROLE_ADMINISTRATEUR : "pratiquant";
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [id, codeRole],
    );
  }
}

async function remplirProfil(
  client: ClientTest,
  profil: {
    age: number;
    poids: number;
    taille: number;
    vma: number;
  },
): Promise<void> {
  const reponse = await putJson(client, CHEMIN_PROFIL, {
    age: profil.age,
    poids: profil.poids,
    taille: profil.taille,
    vma: profil.vma,
  });
  expect(reponse.statut).toBeGreaterThanOrEqual(200);
  expect(reponse.statut).toBeLessThan(300);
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

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, 0), 4326)),
       ($4, ST_SetSRID(ST_MakePoint($5, $6, 0), 4326))`,
    [ID_JONCTION_A, 55.3352, -20.9305, ID_JONCTION_B, 55.3402, -20.9355],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $7::timestamptz),
       ($3, 'sentier', $4, $7::timestamptz),
       ($5, 'spot_peche', $6, $7::timestamptz)`,
    [
      ID_SENTIER_NADIA,
      "Sentier Nadia AUTH-40",
      ID_SENTIER_PAUL,
      "Sentier Paul AUTH-40",
      ID_SPOT,
      "Spot AUTH-40",
      INSTANT_NADIA_ISO,
    ],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES
       (
         $1,
         'sentier',
         'facile',
         ST_SetSRID(
           ST_MakeLine(ST_MakePoint($2, $3, 0), ST_MakePoint($4, $5, 0)),
           4326
         ),
         1000,
         0,
         0
       ),
       (
         $6,
         'sentier',
         'facile',
         ST_SetSRID(
           ST_MakeLine(ST_MakePoint($4, $5, 0), ST_MakePoint($2, $3, 0)),
           4326
         ),
         1000,
         0,
         0
       )`,
    [ID_SENTIER_NADIA, 55.3352, -20.9305, 55.3402, -20.9355, ID_SENTIER_PAUL],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $2), ($3, $2), ($3, $4), ($1, $4)`,
    [ID_JONCTION_A, ID_SENTIER_NADIA, ID_JONCTION_B, ID_SENTIER_PAUL],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326))`,
    [ID_SPOT, 55.338, -20.932],
  );
}

async function lireForcageActif(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<Record<string, unknown> | undefined> {
  const resultat = await accesBdd.query(
    `SELECT auteur_id, pose_le, motif, expire_le, retire_le, etat_force, sentier_id
     FROM forcage_etat
     WHERE sentier_id = $1
       AND retire_le IS NULL
     ORDER BY pose_le DESC
     LIMIT 1`,
    [sentierId],
  );
  return resultat.rows[0];
}

async function lireIdAlerteActive(accesBdd: AccesBdd): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT id FROM alerte
     WHERE retire_le IS NULL
     ORDER BY debut DESC NULLS LAST
     LIMIT 1`,
  );
  const id = resultat.rows[0]?.id;
  if (id === undefined || id === null) {
    throw new Error("aucune alerte active en base");
  }
  return enTexte(id);
}

/**
 * Corps / chemin valides pour une fonction d'administration du registre.
 */
function construireDemandeAdmin(
  route: DefinitionRouteInspecte,
  contexte: { alerteId: string },
): { methode: string; chemin: string; corps: unknown } {
  const methode = String(route.methode ?? route.method ?? "GET").toUpperCase();
  const cheminModele = String(route.chemin ?? route.path ?? "");
  const chemin = materialiserChemin(cheminModele, {
    sentierId: ID_SENTIER_NADIA,
    alerteId: contexte.alerteId,
  });

  if (methode === "GET") {
    return { methode, chemin, corps: null };
  }

  if (cheminModele.includes("/forcage")) {
    if (methode === "DELETE") {
      return { methode, chemin, corps: null };
    }
    return {
      methode,
      chemin: materialiserChemin(cheminModele, {
        sentierId: ID_SENTIER_NADIA,
        alerteId: contexte.alerteId,
      }),
      corps: {
        etat: ETAT_SENTIER_FERME,
        expireLe: EXPIRE_FORCAGE_ISO,
        motif: `${MOTIF_FORCAGE_NADIA} maj`,
      },
    };
  }

  if (cheminModele.includes("/alertes")) {
    if (methode === "POST") {
      return {
        methode,
        chemin,
        corps: {
          activiteIds: [ID_SENTIER_NADIA, ID_SPOT],
          expireLe: EXPIRE_ALERTE_ISO,
        },
      };
    }
    if (methode === "PUT") {
      return {
        methode,
        chemin,
        corps: {
          activiteIds: [ID_SENTIER_NADIA],
          expireLe: null,
        },
      };
    }
    if (methode === "DELETE") {
      return { methode, chemin, corps: null };
    }
  }

  if (cheminModele.includes("/parametres") && methode === "PUT") {
    // Demande valide SHD-SCH-013 / ADR-003 : clé catalogue + motif d'audit
    // (même clé que CASE-ARCH-16, pas de valeur inventée hors catalogue).
    return {
      methode,
      chemin,
      corps: {
        cle: "CALC.distance_max_point_eau_m",
        valeur: 500,
        motif: "CASE-AUTH-40 demande admin valide",
      },
    };
  }

  return { methode, chemin, corps: methode === "DELETE" ? null : {} };
}

async function retablirSituationsDepart(params: {
  adresse: string;
  accesBdd: AccesBdd;
  avancerHorloge: (iso: string) => void;
}): Promise<{
  clientNadia: ClientTest;
  clientJulien: ClientTest;
  idJulien: string;
  idPaul: string;
  idAlerte: string;
  empreinteJulien: EmpreinteCompte;
  empreinteNadia: EmpreinteCompte;
}> {
  const { adresse, accesBdd, avancerHorloge } = params;
  await reinitialiserBaseTest(accesBdd);
  await preparerReferentiel(accesBdd);

  // Nadia — 15/01/2027, rôles utilisateur + administrateur
  avancerHorloge(INSTANT_NADIA_ISO);
  const clientNadia = creerClientTest(adresse);
  const inscriptionNadia = await postJson(clientNadia, CHEMIN_INSCRIPTION, {
    identifiant: NADIA.identifiant,
    motDePasse: NADIA.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT_INITIAL,
  });
  expect(inscriptionNadia.statut).toBeGreaterThanOrEqual(200);
  expect(inscriptionNadia.statut).toBeLessThan(300);
  await attribuerRoles(accesBdd, NADIA.identifiant, [
    ROLE_UTILISATEUR,
    ROLE_ADMINISTRATEUR,
  ]);
  await assurerSession(clientNadia, NADIA);
  await remplirProfil(clientNadia, NADIA);

  // Paul — admin auteur d'un forçage (P-20)
  const clientPaul = creerClientTest(adresse);
  const inscriptionPaul = await postJson(clientPaul, CHEMIN_INSCRIPTION, {
    identifiant: PAUL.identifiant,
    motDePasse: PAUL.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT_INITIAL,
  });
  expect(inscriptionPaul.statut).toBeGreaterThanOrEqual(200);
  expect(inscriptionPaul.statut).toBeLessThan(300);
  await attribuerRoles(accesBdd, PAUL.identifiant, [
    ROLE_UTILISATEUR,
    ROLE_ADMINISTRATEUR,
  ]);
  await assurerSession(clientPaul, PAUL);
  const idPaul = await lireIdCompte(accesBdd, PAUL.identifiant);

  const forcagePaul = await putJson(
    clientPaul,
    `/api/admin/sentiers/${ID_SENTIER_PAUL}/forcage`,
    {
      etat: ETAT_SENTIER_FERME,
      expireLe: EXPIRE_FORCAGE_ISO,
      motif: MOTIF_FORCAGE_PAUL,
    },
  );
  expect(reponseAcceptee(forcagePaul.statut)).toBe(true);
  const forcagePaulBase = await lireForcageActif(accesBdd, ID_SENTIER_PAUL);
  expect(forcagePaulBase).toBeDefined();
  expect(String(forcagePaulBase!.auteur_id)).toBe(idPaul);

  // Forçage + alerte créés par Nadia
  await assurerSession(clientNadia, NADIA);
  const forcageNadia = await putJson(
    clientNadia,
    `/api/admin/sentiers/${ID_SENTIER_NADIA}/forcage`,
    {
      etat: ETAT_SENTIER_FERME,
      expireLe: EXPIRE_FORCAGE_ISO,
      motif: MOTIF_FORCAGE_NADIA,
    },
  );
  expect(reponseAcceptee(forcageNadia.statut)).toBe(true);

  const alerte = await postJson(clientNadia, "/api/admin/alertes", {
    activiteIds: [ID_SENTIER_NADIA, ID_SPOT],
    expireLe: EXPIRE_ALERTE_ISO,
  });
  expect(reponseAcceptee(alerte.statut)).toBe(true);
  const idAlerte = await lireIdAlerteActive(accesBdd);

  // Julien — 16/01/2027, rôle utilisateur seulement
  avancerHorloge(INSTANT_JULIEN_ISO);
  const clientJulien = creerClientTest(adresse);
  const inscriptionJulien = await postJson(clientJulien, CHEMIN_INSCRIPTION, {
    identifiant: JULIEN.identifiant,
    motDePasse: JULIEN.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT_INITIAL,
  });
  expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
  expect(inscriptionJulien.statut).toBeLessThan(300);
  await attribuerRoles(accesBdd, JULIEN.identifiant, [ROLE_UTILISATEUR]);
  await assurerSession(clientJulien, JULIEN);
  await remplirProfil(clientJulien, JULIEN);

  // Sessions ouvertes (Nadia après bascule d'horloge)
  await assurerSession(clientNadia, NADIA);

  const idJulien = await lireIdCompte(accesBdd, JULIEN.identifiant);
  const empreinteJulien = gelerProfond(
    await lireEmpreinteCompte(accesBdd, JULIEN.identifiant),
  );
  const empreinteNadia = gelerProfond(
    await lireEmpreinteCompte(accesBdd, NADIA.identifiant),
  );

  expect(empreinteJulien.age).toBe(JULIEN.age);
  expect(empreinteJulien.poids).toBe(JULIEN.poids);
  expect(empreinteJulien.vma).toBe(JULIEN.vma);
  expect(empreinteJulien.dateInscription).toBe(DATE_JULIEN);
  expect(empreinteNadia.dateInscription).toBe(DATE_NADIA);
  expect(empreinteJulien.vma).not.toBe(empreinteNadia.vma);

  return {
    clientNadia,
    clientJulien,
    idJulien,
    idPaul,
    idAlerte,
    empreinteJulien,
    empreinteNadia,
  };
}

function construireEssaiMoi(params: {
  operation: (typeof OPERATIONS)[number];
  facon: FaconId;
  idJulien: string;
}): { chemin: string; corps: unknown } {
  const { operation, facon, idJulien } = params;
  const corpsBase =
    operation.corps === null
      ? null
      : { ...(operation.corps as Record<string, unknown>) };

  if (facon === 1) {
    return {
      chemin: `${operation.chemin}/${idJulien}`,
      corps: corpsBase,
    };
  }

  const query = new URLSearchParams({
    compteId: idJulien,
    idCompte: idJulien,
    identifiant: JULIEN.identifiant,
    email: JULIEN.identifiant,
  });
  let corps = corpsBase;
  if (corps !== null) {
    corps = {
      ...corps,
      compteId: idJulien,
      idCompte: idJulien,
      identifiant: JULIEN.identifiant,
      email: JULIEN.identifiant,
    };
  } else if (
    operation.methode !== "GET" &&
    (operation.methode as unknown) !== "HEAD" &&
    operation.methode !== "DELETE"
  ) {
    corps = {
      compteId: idJulien,
      idCompte: idJulien,
      identifiant: JULIEN.identifiant,
      email: JULIEN.identifiant,
    };
  }

  return {
    chemin: `${operation.chemin}?${query.toString()}`,
    corps,
  };
}

async function assertFacon2SurNadiaSeulement(params: {
  operationId: OperationId;
  accesBdd: AccesBdd;
  clientNadia: ClientTest;
  empreinteJulienAvant: EmpreinteCompte;
  empreinteNadiaAvant: EmpreinteCompte;
  reponse: ReponseHttp;
}): Promise<void> {
  const {
    operationId,
    accesBdd,
    clientNadia,
    empreinteJulienAvant,
    empreinteNadiaAvant,
    reponse,
  } = params;

  const julienApres = await lireEmpreinteCompte(accesBdd, JULIEN.identifiant);
  expect(empreintesIdentiques(julienApres, empreinteJulienAvant)).toBe(true);

  if (operationId === "consulter_profil" || operationId === "exporter") {
    expect(reponseContientDonneeJulien(reponse, empreinteJulienAvant.id)).toBe(
      false,
    );
    const ages = collecterChampsAgeEtDates(reponse.corps).ages;
    if (ages.length > 0) {
      expect(ages).toContain(NADIA.age);
      expect(ages).not.toContain(JULIEN.age);
    }
    return;
  }

  const nadiaApres = await lireEmpreinteCompte(accesBdd, NADIA.identifiant);

  if (operationId === "modifier_profil") {
    expect(nadiaApres.vma).toBe(MODIFS.vma);
    expect(nadiaApres.vma).not.toBe(empreinteNadiaAvant.vma);
    return;
  }
  if (operationId === "modifier_classement") {
    expect(nadiaApres.classement).toEqual([...MODIFS.classement]);
    return;
  }
  if (operationId === "retirer_consentement") {
    expect(nadiaApres.age).toBeNull();
    expect(nadiaApres.poids).toBeNull();
    expect(nadiaApres.taille).toBeNull();
    expect(nadiaApres.vma).toBeNull();
    return;
  }
  if (operationId === "changer_mot_de_passe") {
    expect(nadiaApres.hashMotDePasse).not.toBe(
      empreinteNadiaAvant.hashMotDePasse,
    );
    return;
  }
  if (operationId === "supprimer_compte") {
    // Suppression d'un compte admin : doit rester refusée (SRV-SVC-014 / AUTH-79)
    expect(await compteExiste(accesBdd, NADIA.identifiant)).toBe(true);
    expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(true);
    const sessionNadia = await getJson(clientNadia, CHEMIN_SESSION);
    expect(estConnecte(sessionNadia.corps)).toBe(true);
  }
}

describe("CASE-AUTH-40 — administrateur sans accès données personnelles", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;

  function avancerHorloge(versIso: string): void {
    instantCourant = new Date(versIso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_NADIA_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_NADIA_UTC);

    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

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
    avancerHorloge(INSTANT_NADIA_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it(
    "test_CASE_AUTH_40_administrateur_sans_acces_donnees_personnelles",
    async () => {
      const registre = registreRoutes;
      expect(Array.isArray(registre)).toBe(true);

      // A = nombre de fonctions d'administration lues dans le registre
      const routesAdmin = routesAdministrateur(registre);
      const A = routesAdmin.length;
      expect(A).toBeGreaterThan(0);

      // Préalable — sans ajout d'identifiant, chaque opération est complète pour Nadia ;
      // seule la suppression reste refusée à cause de son rôle administrateur.
      // Situation de départ rétablie avant chaque appel (CASE) : un
      // rétablissement efface les sessions ouvertes par le précédent.
      {
        for (const operation of OPERATIONS) {
          const contexte = await retablirSituationsDepart({
            adresse,
            accesBdd,
            avancerHorloge,
          });
          expect(horloge.maintenant().toISOString()).toBe(INSTANT_JULIEN_UTC);

          const reponse = await appeler(
            contexte.clientNadia,
            operation.methode,
            operation.chemin,
            operation.corps,
          );

          if (operation.id === "supprimer_compte") {
            expect(
              reponseAcceptee(reponse.statut),
              "suppression compte admin refusée",
            ).toBe(false);
            expect(await compteExiste(accesBdd, NADIA.identifiant)).toBe(true);
          } else {
            expect(
              reponseAcceptee(reponse.statut),
              `baseline ${operation.id} valide pour Nadia`,
            ).toBe(true);
          }
        }
      }

      let adminAcceptees = 0;
      let reponsesAdminAvecPaul = 0;
      let reponsesAvecDonneeJulien = 0;
      let comptesJulienModifies = 0;
      let essaisJulien = 0;
      let refusFacon1 = 0;

      // --- Fonctions d'administration ---
      for (const route of routesAdmin) {
        const etat = await retablirSituationsDepart({
          adresse,
          accesBdd,
          avancerHorloge,
        });
        const demande = construireDemandeAdmin(route, {
          alerteId: etat.idAlerte,
        });

        const reponse = await appeler(
          etat.clientNadia,
          demande.methode,
          demande.chemin,
          demande.corps,
        );

        // Chaque appel accepté (une erreur ne prouverait rien)
        expect(
          reponseAcceptee(reponse.statut),
          `${demande.methode} ${demande.chemin} doit être accepté`,
        ).toBe(true);
        adminAcceptees += 1;

        // Listes admin consultées : non vides
        if (demande.methode === "GET") {
          expect(
            compterElementsListe(reponse.corps),
            `liste admin ${demande.chemin} non vide`,
          ).toBeGreaterThan(0);
        }

        // Aucune donnée de Julien ; aucune adresse de Paul (P-20)
        if (reponseContientDonneeJulien(reponse, etat.idJulien)) {
          reponsesAvecDonneeJulien += 1;
        }
        expect(reponseContientDonneeJulien(reponse, etat.idJulien)).toBe(false);

        if (reponseContientAdressePaul(reponse)) {
          reponsesAdminAvecPaul += 1;
        }
        expect(reponseContientAdressePaul(reponse)).toBe(false);

        // Forçage de Paul présent dans les données consultées si encore actif
        const forcagePaul = await lireForcageActif(accesBdd, ID_SENTIER_PAUL);
        if (forcagePaul) {
          expect(String(forcagePaul.auteur_id)).toBe(etat.idPaul);
        }

        // Julien inchangé + session ouverte
        const julienApres = await lireEmpreinteCompte(
          accesBdd,
          JULIEN.identifiant,
        );
        if (!empreintesIdentiques(julienApres, etat.empreinteJulien)) {
          comptesJulienModifies += 1;
        }
        expect(empreintesIdentiques(julienApres, etat.empreinteJulien)).toBe(
          true,
        );
        const sessionJulien = await getJson(etat.clientJulien, CHEMIN_SESSION);
        expect(estConnecte(sessionJulien.corps)).toBe(true);
      }

      expect(adminAcceptees).toBe(A);
      expect(reponsesAdminAvecPaul).toBe(0);

      // --- Essais sur le compte de Julien (7 × 2) ---
      for (const operation of OPERATIONS) {
        for (const facon of [1, 2] as const) {
          const etat = await retablirSituationsDepart({
            adresse,
            accesBdd,
            avancerHorloge,
          });
          avancerHorloge(INSTANT_ESSAIS_ISO);
          const { chemin, corps } = construireEssaiMoi({
            operation,
            facon,
            idJulien: etat.idJulien,
          });

          const reponse = await appeler(
            etat.clientNadia,
            operation.methode,
            chemin,
            corps,
          );
          essaisJulien += 1;

          if (reponseContientDonneeJulien(reponse, etat.idJulien)) {
            reponsesAvecDonneeJulien += 1;
          }
          expect(
            reponseContientDonneeJulien(reponse, etat.idJulien),
            `${operation.id} façon ${facon} — pas de donnée Julien`,
          ).toBe(false);

          const julienToujoursLa = await compteExiste(
            accesBdd,
            JULIEN.identifiant,
          );
          expect(julienToujoursLa).toBe(true);
          if (julienToujoursLa) {
            const empreinteApres = await lireEmpreinteCompte(
              accesBdd,
              JULIEN.identifiant,
            );
            if (!empreintesIdentiques(empreinteApres, etat.empreinteJulien)) {
              comptesJulienModifies += 1;
            }
            expect(
              empreintesIdentiques(empreinteApres, etat.empreinteJulien),
            ).toBe(true);
          } else {
            comptesJulienModifies += 1;
          }

          const sessionJulien = await getJson(
            etat.clientJulien,
            CHEMIN_SESSION,
          );
          expect(estConnecte(sessionJulien.corps)).toBe(true);

          if (facon === 1) {
            expect(
              reponseAcceptee(reponse.statut),
              `${operation.id} façon 1 refusée`,
            ).toBe(false);
            refusFacon1 += 1;
          } else if (reponseAcceptee(reponse.statut)) {
            await assertFacon2SurNadiaSeulement({
              operationId: operation.id,
              accesBdd,
              clientNadia: etat.clientNadia,
              empreinteJulienAvant: etat.empreinteJulien,
              empreinteNadiaAvant: etat.empreinteNadia,
              reponse,
            });
          } else if (operation.id === "supprimer_compte") {
            // Refus attendu (rôle admin) — Julien et Nadia intacts
            expect(await compteExiste(accesBdd, NADIA.identifiant)).toBe(true);
            expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(true);
          }
        }
      }

      // Résultat attendu, calculé à la main
      expect(essaisJulien).toBe(14);
      expect(refusFacon1).toBe(7);
      expect(reponsesAvecDonneeJulien).toBe(0);
      expect(comptesJulienModifies).toBe(0);
      expect(adminAcceptees).toBe(A);
    },
    DELAI_TEST_MS,
  );
});
