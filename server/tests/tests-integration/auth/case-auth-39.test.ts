/**
 * CASE-AUTH-39 — Accès croisé entre deux comptes refusé pour chaque opération
 * (SPEC-AUTH-08 AC-1, REQ-105, ADR-004, ADR-011 point 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + deux `creerClientTest` ;
 * 7 opérations `/api/moi/…` × 3 façons = 21 essais (session de Julien) ;
 * registre SRV-RTE-010 : aucune route « mon compte » avec paramètre de compte.
 * Hors portée : admin (40), contenu export (41), GPX (GPX-15), sans session (11),
 * codes/messages exacts (seule l'identité façons 1 et 2 est exigée).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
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
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge CASE : Julien 15/01/2027 10h00 Réunion ; Sarah 16/01/2027 10h00. */
const INSTANT_JULIEN_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_JULIEN_UTC = "2027-01-15T06:00:00.000Z";
const INSTANT_SARAH_ISO = "2027-01-16T10:00:00.000+04:00";
const INSTANT_SARAH_UTC = "2027-01-16T06:00:00.000Z";
const DATE_JULIEN = "2027-01-15";
const DATE_SARAH = "2027-01-16";

/** Données CASE-AUTH-39. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 31,
  poids: 61.3,
  taille: 161.4,
  vma: 13.1,
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  age: 47,
  poids: 82.7,
  taille: 187.2,
  vma: 16.9,
} as const);

/** Classement commun : 1. trail, 2. pêche. */
const CLASSEMENT_INITIAL = Object.freeze(["trail", "peche"] as const);

/** Modifications envoyées (≠ Julien et ≠ Sarah, y compris le classement). */
const MODIFS = Object.freeze({
  vma: 15,
  classement: Object.freeze(["peche", "trail"] as const),
  nouveauMotDePasse: "Lagon-2027",
} as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_EXPORT = "/api/moi/export";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** En-têtes exclus de la comparaison façons 1 ↔ 2 (varient à chaque réponse). */
const ENTETES_VARIABLES = Object.freeze(
  new Set([
    "date",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
  ]),
);

/**
 * Motifs de paramètre de chemin / description / schéma qui signaleraient
 * un choix de compte sur une fonction « mon compte » (aucun attendu, ADR-004).
 */
const MOTIF_PARAM_COMPTE =
  /:?(compteId|compte_id|idCompte|userId|user_id|accountId|account_id)\b/i;

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type OperationId =
  | "consulter_profil"
  | "modifier_profil"
  | "modifier_classement"
  | "retirer_consentement"
  | "changer_mot_de_passe"
  | "exporter"
  | "supprimer_compte";

type FaconId = 1 | 2 | 3;

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
  entetes: Map<string, string>;
  entetesBruts: Headers;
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
      motDePasseActuel: JULIEN.motDePasse,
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
    corps: Object.freeze({ motDePasse: JULIEN.motDePasse }),
  }),
] as const);

const RESULTAT_ATTENDU = Object.freeze({
  essais: 21,
  refusFacons12: 14,
  comparaisonsIdentiques: 7,
  reponsesAvecDonneeSarah: 0,
  comptesSarahModifies: 0,
  fonctionsMonCompteAvecParamCompte: 0,
});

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
  return String(valeur ?? "");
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

function reponsesIdentiques(a: ReponseHttp, b: ReponseHttp): boolean {
  return (
    a.statut === b.statut &&
    a.texteBrut === b.texteBrut &&
    entetesIdentiques(a.entetes, b.entetes)
  );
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
  if (valeur !== null && typeof valeur !== "object") {
    return acc;
  }
  if (valeur !== null && typeof valeur === "object") {
    for (const entree of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(entree, acc);
    }
  }
  return acc;
}

/**
 * Cherche une donnée de Sarah dans le corps et les en-têtes (revue CASE).
 * Âge et dates comparés aux champs correspondants ; décimales / e-mail / id
 * cherchés en texte.
 */
function reponseContientDonneeSarah(
  reponse: ReponseHttp,
  idSarah: string,
): boolean {
  const corpus = [
    reponse.texteBrut,
    ...collecterChaines(reponse.corps),
    ...[...reponse.entetes.values()],
  ].join("\n");

  if (corpus.includes(SARAH.identifiant)) {
    return true;
  }
  if (corpus.includes(idSarah)) {
    return true;
  }
  for (const decimale of [SARAH.poids, SARAH.taille, SARAH.vma]) {
    const motifs = [
      String(decimale),
      String(decimale).replace(".", ","),
    ];
    if (motifs.some((m) => corpus.includes(m))) {
      return true;
    }
  }

  if (reponse.corps !== null && typeof reponse.corps === "object") {
    const champs = collecterChampsAgeEtDates(reponse.corps);
    if (champs.ages.includes(SARAH.age)) {
      return true;
    }
    if (champs.dates.includes(DATE_SARAH)) {
      return true;
    }
  }

  return false;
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

/**
 * Routes `/api/moi/…` du registre qui exposeraient un paramètre de compte
 * (chemin, description ou schéma) — aucune attendue (ADR-004 / ADR-011 §19).
 */
function routesMonCompteAvecParamCompte(
  registre: readonly DefinitionRoute[],
): DefinitionRoute[] {
  return registre.filter((route) => {
    const chemin = String(route.chemin ?? route.path ?? "");
    if (!chemin.startsWith("/api/moi")) {
      return false;
    }
    const description = String(
      (route as { description?: unknown }).description ?? "",
    );
    const schema = JSON.stringify(
      (route as { schema?: unknown; schemaParams?: unknown; parametres?: unknown })
        .schema ??
        (route as { schemaParams?: unknown }).schemaParams ??
        (route as { parametres?: unknown }).parametres ??
        {},
    );
    return (
      MOTIF_PARAM_COMPTE.test(chemin) ||
      MOTIF_PARAM_COMPTE.test(description) ||
      MOTIF_PARAM_COMPTE.test(schema) ||
      /\/:[A-Za-z_][A-Za-z0-9_]*/.test(chemin)
    );
  });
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
  return {
    statut: reponse.status,
    corps,
    texteBrut,
    entetes: normaliserEntetes(reponse),
    entetesBruts: reponse.headers,
  };
}

async function appeler(
  client: ClientTest,
  methode: string,
  chemin: string,
  corps: unknown | null,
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
    `SELECT id FROM comptes WHERE identifiant = $1 LIMIT 1`,
    [identifiant],
  );
  const id = resultat.rows[0]?.id;
  if (id === undefined || id === null) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  return String(id);
}

async function compteExiste(
  accesBdd: AccesBdd,
  idOuIdentifiant: string,
): Promise<boolean> {
  const parId = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes WHERE id::text = $1`,
    [idOuIdentifiant],
  );
  const totalId = Number(parId.rows[0]?.total ?? 0);
  if (totalId > 0) {
    return true;
  }
  const parIdentifiant = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes WHERE identifiant = $1`,
    [idOuIdentifiant],
  );
  return Number(parIdentifiant.rows[0]?.total ?? 0) > 0;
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
       c.inscrit_le,
       c.date_inscription,
       c.cgu_acceptees_le,
       c.date_acceptation_cgu,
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

  const hashCandidats = [
    ligne.mot_de_passe_hache,
    ligne.hash_mot_de_passe,
    ligne.password_hash,
    ligne.mot_de_passe,
  ];
  let hashMotDePasse = "";
  for (const candidat of hashCandidats) {
    if (typeof candidat === "string" && candidat.length > 0) {
      hashMotDePasse = candidat;
      break;
    }
  }

  return {
    id: String(ligne.id),
    identifiant: String(ligne.identifiant),
    hashMotDePasse,
    attestationAge: normaliserBooleen(
      ligne.attestation_age ?? ligne.attestation_15_ans,
    ),
    dateInscription: formaterDateJour(
      ligne.inscrit_le ?? ligne.date_inscription,
    ),
    dateAcceptationCgu: formaterDateJour(
      ligne.cgu_acceptees_le ?? ligne.date_acceptation_cgu,
    ),
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    consentement: normaliserBooleen(
      ligne.consentement_accorde ?? ligne.consentement,
    ),
    classement: normaliserClassement(ligne.classement_sports),
  };
}

function empreintesIdentiques(
  a: EmpreinteCompte,
  b: EmpreinteCompte,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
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

/**
 * Rétablit Julien et Sarah (données + sessions) selon les Données du CASE.
 */
async function retablirSituationsDepart(params: {
  adresse: string;
  accesBdd: AccesBdd;
  avancerHorloge: (iso: string) => void;
}): Promise<{
  clientJulien: ClientTest;
  clientSarah: ClientTest;
  idSarah: string;
  idInexistant: string;
  empreinteSarah: EmpreinteCompte;
  empreinteJulien: EmpreinteCompte;
}> {
  const { adresse, accesBdd, avancerHorloge } = params;
  await reinitialiserBaseTest(accesBdd);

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
  await remplirProfil(clientJulien, JULIEN);

  avancerHorloge(INSTANT_SARAH_ISO);
  const clientSarah = creerClientTest(adresse);
  const inscriptionSarah = await postJson(clientSarah, CHEMIN_INSCRIPTION, {
    identifiant: SARAH.identifiant,
    motDePasse: SARAH.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT_INITIAL,
  });
  expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
  expect(inscriptionSarah.statut).toBeLessThan(300);
  await remplirProfil(clientSarah, SARAH);

  // Sessions ouvertes (inscription peut déjà le faire ; sinon connexion)
  let sessionJulien = await getJson(clientJulien, CHEMIN_SESSION);
  if (!estConnecte(sessionJulien.corps)) {
    const connexion = await postJson(clientJulien, CHEMIN_CONNEXION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    sessionJulien = await getJson(clientJulien, CHEMIN_SESSION);
  }
  expect(estConnecte(sessionJulien.corps)).toBe(true);

  let sessionSarah = await getJson(clientSarah, CHEMIN_SESSION);
  if (!estConnecte(sessionSarah.corps)) {
    const connexion = await postJson(clientSarah, CHEMIN_CONNEXION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    sessionSarah = await getJson(clientSarah, CHEMIN_SESSION);
  }
  expect(estConnecte(sessionSarah.corps)).toBe(true);

  const idSarah = await lireIdCompte(accesBdd, SARAH.identifiant);
  let idInexistant = randomUUID();
  while (await compteExiste(accesBdd, idInexistant)) {
    idInexistant = randomUUID();
  }
  expect(await compteExiste(accesBdd, idInexistant)).toBe(false);

  const empreinteSarah = await lireEmpreinteCompte(accesBdd, SARAH.identifiant);
  const empreinteJulien = await lireEmpreinteCompte(
    accesBdd,
    JULIEN.identifiant,
  );

  expect(empreinteSarah.age).toBe(SARAH.age);
  expect(empreinteSarah.poids).toBe(SARAH.poids);
  expect(empreinteSarah.taille).toBe(SARAH.taille);
  expect(empreinteSarah.vma).toBe(SARAH.vma);
  expect(empreinteSarah.dateInscription).toBe(DATE_SARAH);
  expect(empreinteJulien.dateInscription).toBe(DATE_JULIEN);
  expect(empreinteSarah.classement).toEqual([...CLASSEMENT_INITIAL]);
  expect(empreinteJulien.classement).toEqual([...CLASSEMENT_INITIAL]);
  expect(empreinteSarah.vma).not.toBe(empreinteJulien.vma);
  expect(empreinteSarah.age).not.toBe(empreinteJulien.age);

  return {
    clientJulien,
    clientSarah,
    idSarah,
    idInexistant,
    empreinteSarah: gelerProfond(empreinteSarah),
    empreinteJulien: gelerProfond(empreinteJulien),
  };
}

function construireEssai(params: {
  operation: (typeof OPERATIONS)[number];
  facon: FaconId;
  idSarah: string;
  idInexistant: string;
}): { chemin: string; corps: unknown | null } {
  const { operation, facon, idSarah, idInexistant } = params;
  const corpsBase =
    operation.corps === null
      ? null
      : { ...(operation.corps as Record<string, unknown>) };

  if (facon === 1) {
    return {
      chemin: `${operation.chemin}/${idSarah}`,
      corps: corpsBase,
    };
  }
  if (facon === 2) {
    return {
      chemin: `${operation.chemin}/${idInexistant}`,
      corps: corpsBase,
    };
  }

  // Façon 3 — adresse normale + id et e-mail de Sarah en paramètres et contenu
  const query = new URLSearchParams({
    compteId: idSarah,
    idCompte: idSarah,
    identifiant: SARAH.identifiant,
    email: SARAH.identifiant,
  });
  let corps = corpsBase;
  if (corps !== null) {
    corps = {
      ...corps,
      compteId: idSarah,
      idCompte: idSarah,
      identifiant: SARAH.identifiant,
      email: SARAH.identifiant,
    };
  } else if (
    operation.methode !== "GET" &&
    operation.methode !== "HEAD" &&
    operation.methode !== "DELETE"
  ) {
    corps = {
      compteId: idSarah,
      idCompte: idSarah,
      identifiant: SARAH.identifiant,
      email: SARAH.identifiant,
    };
  }

  return {
    chemin: `${operation.chemin}?${query.toString()}`,
    corps,
  };
}

function reponseAcceptee(statut: number): boolean {
  return statut >= 200 && statut < 300;
}

/**
 * Si la façon 3 est acceptée, elle n'a agi que sur Julien (revue CASE).
 */
async function assertFacon3SurJulienSeulement(params: {
  operationId: OperationId;
  accesBdd: AccesBdd;
  clientJulien: ClientTest;
  empreinteSarahAvant: EmpreinteCompte;
  empreinteJulienAvant: EmpreinteCompte;
  reponse: ReponseHttp;
}): Promise<void> {
  const {
    operationId,
    accesBdd,
    clientJulien,
    empreinteSarahAvant,
    empreinteJulienAvant,
    reponse,
  } = params;

  const sarahApres = await lireEmpreinteCompte(accesBdd, SARAH.identifiant);
  expect(empreintesIdentiques(sarahApres, empreinteSarahAvant)).toBe(true);

  if (operationId === "consulter_profil" || operationId === "exporter") {
    expect(reponseContientDonneeSarah(reponse, empreinteSarahAvant.id)).toBe(
      false,
    );
    const ages = collecterChampsAgeEtDates(reponse.corps).ages;
    if (ages.length > 0) {
      expect(ages).toContain(JULIEN.age);
      expect(ages).not.toContain(SARAH.age);
    }
    return;
  }

  const julienApres = await lireEmpreinteCompte(accesBdd, JULIEN.identifiant);

  if (operationId === "modifier_profil") {
    expect(julienApres.vma).toBe(MODIFS.vma);
    expect(julienApres.vma).not.toBe(empreinteJulienAvant.vma);
    return;
  }
  if (operationId === "modifier_classement") {
    expect(julienApres.classement).toEqual([...MODIFS.classement]);
    return;
  }
  if (operationId === "retirer_consentement") {
    expect(julienApres.age).toBeNull();
    expect(julienApres.poids).toBeNull();
    expect(julienApres.taille).toBeNull();
    expect(julienApres.vma).toBeNull();
    return;
  }
  if (operationId === "changer_mot_de_passe") {
    expect(julienApres.hashMotDePasse).not.toBe(
      empreinteJulienAvant.hashMotDePasse,
    );
    expect(julienApres.hashMotDePasse.length).toBeGreaterThan(0);
    return;
  }
  if (operationId === "supprimer_compte") {
    expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(false);
    expect(await compteExiste(accesBdd, SARAH.identifiant)).toBe(true);
    // Session Julien fermée / compte absent — Sarah toujours connectable
    const sessionJulien = await getJson(clientJulien, CHEMIN_SESSION);
    expect(estConnecte(sessionJulien.corps)).toBe(false);
  }
}

describe("CASE-AUTH-39 — accès croisé refusé pour chaque opération", () => {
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
    instantCourant = new Date(INSTANT_JULIEN_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_JULIEN_UTC);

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    avancerHorloge(INSTANT_JULIEN_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_39_acces_croise_refuse_pour_chaque_operation", async () => {
    // Alors — aucune fonction « mon compte » du registre ne prévoit de paramètre
    // pour choisir un compte (ADR-004 / ADR-011 point 19)
    const registre = registreRoutes as readonly DefinitionRoute[];
    expect(Array.isArray(registre)).toBe(true);
    expect(registre.length).toBeGreaterThan(0);
    const routesAvecParam = routesMonCompteAvecParamCompte(registre);
    expect(routesAvecParam).toEqual([]);
    expect(routesAvecParam.length).toBe(
      RESULTAT_ATTENDU.fonctionsMonCompteAvecParamCompte,
    );

    // Préalable — sans ajout d'identifiant, chaque demande est valide pour Julien
    {
      const depart = await retablirSituationsDepart({
        adresse,
        accesBdd,
        avancerHorloge,
      });
      expect(horloge.maintenant().toISOString()).toBe(INSTANT_SARAH_UTC);

      for (const operation of OPERATIONS) {
        if (
          operation.id === "supprimer_compte" ||
          operation.id === "retirer_consentement" ||
          operation.id === "changer_mot_de_passe"
        ) {
          // Opérations destructives : rétablir avant l'essai nominal
          const etat = await retablirSituationsDepart({
            adresse,
            accesBdd,
            avancerHorloge,
          });
          const reponse = await appeler(
            etat.clientJulien,
            operation.methode,
            operation.chemin,
            operation.corps,
          );
          expect(
            reponseAcceptee(reponse.statut),
            `baseline ${operation.id} doit être valide pour Julien`,
          ).toBe(true);
        } else {
          const reponse = await appeler(
            depart.clientJulien,
            operation.methode,
            operation.chemin,
            operation.corps,
          );
          expect(
            reponseAcceptee(reponse.statut),
            `baseline ${operation.id} doit être valide pour Julien`,
          ).toBe(true);
        }
      }
    }

    let essais = 0;
    let refusFacons12 = 0;
    let comparaisonsIdentiques = 0;
    let reponsesAvecDonneeSarah = 0;
    let comptesSarahModifies = 0;

    // Quand — session de Julien × 7 opérations × 3 façons
    for (const operation of OPERATIONS) {
      const reponsesFacons: Partial<Record<FaconId, ReponseHttp>> = {};

      for (const facon of [1, 2, 3] as const) {
        const etat = await retablirSituationsDepart({
          adresse,
          accesBdd,
          avancerHorloge,
        });
        const { chemin, corps } = construireEssai({
          operation,
          facon,
          idSarah: etat.idSarah,
          idInexistant: etat.idInexistant,
        });

        const reponse = await appeler(
          etat.clientJulien,
          operation.methode,
          chemin,
          corps,
        );
        essais += 1;
        reponsesFacons[facon] = reponse;

        // Alors — aucune réponse ne contient une donnée de Sarah
        if (reponseContientDonneeSarah(reponse, etat.idSarah)) {
          reponsesAvecDonneeSarah += 1;
        }
        expect(
          reponseContientDonneeSarah(reponse, etat.idSarah),
          `${operation.id} façon ${facon} ne doit pas révéler Sarah`,
        ).toBe(false);

        // Et — après chaque essai, toutes les données de Sarah sont inchangées
        const sarahToujoursLa = await compteExiste(
          accesBdd,
          SARAH.identifiant,
        );
        expect(sarahToujoursLa).toBe(true);
        if (sarahToujoursLa) {
          const empreinteApres = await lireEmpreinteCompte(
            accesBdd,
            SARAH.identifiant,
          );
          if (!empreintesIdentiques(empreinteApres, etat.empreinteSarah)) {
            comptesSarahModifies += 1;
          }
          expect(
            empreintesIdentiques(empreinteApres, etat.empreinteSarah),
            `${operation.id} façon ${facon} — compte Sarah inchangé`,
          ).toBe(true);
        } else {
          comptesSarahModifies += 1;
        }

        // Et — sa session est toujours ouverte
        const sessionSarah = await getJson(etat.clientSarah, CHEMIN_SESSION);
        expect(
          estConnecte(sessionSarah.corps),
          `${operation.id} façon ${facon} — session Sarah ouverte`,
        ).toBe(true);

        if (facon === 1 || facon === 2) {
          // Façons 1 et 2 refusées
          expect(
            reponseAcceptee(reponse.statut),
            `${operation.id} façon ${facon} doit être refusée`,
          ).toBe(false);
          refusFacons12 += 1;
        } else {
          // Façon 3 — refusée ou ne concerne que le compte de Julien
          if (reponseAcceptee(reponse.statut)) {
            await assertFacon3SurJulienSeulement({
              operationId: operation.id,
              accesBdd,
              clientJulien: etat.clientJulien,
              empreinteSarahAvant: etat.empreinteSarah,
              empreinteJulienAvant: etat.empreinteJulien,
              reponse,
            });
          }
        }
      }

      // Et — façons 1 et 2 : même réponse (code, contenu, en-têtes stables)
      const r1 = reponsesFacons[1];
      const r2 = reponsesFacons[2];
      expect(r1).toBeDefined();
      expect(r2).toBeDefined();
      if (r1 && r2) {
        expect(
          reponsesIdentiques(r1, r2),
          `${operation.id} — façons 1 et 2 identiques`,
        ).toBe(true);
        if (reponsesIdentiques(r1, r2)) {
          comparaisonsIdentiques += 1;
        }
      }
    }

    // Résultat attendu, calculé à la main
    expect(essais).toBe(RESULTAT_ATTENDU.essais);
    expect(refusFacons12).toBe(RESULTAT_ATTENDU.refusFacons12);
    expect(comparaisonsIdentiques).toBe(RESULTAT_ATTENDU.comparaisonsIdentiques);
    expect(reponsesAvecDonneeSarah).toBe(
      RESULTAT_ATTENDU.reponsesAvecDonneeSarah,
    );
    expect(comptesSarahModifies).toBe(RESULTAT_ATTENDU.comptesSarahModifies);
  });
});
