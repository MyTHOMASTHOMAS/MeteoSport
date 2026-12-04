/**
 * CASE-AUTH-41 — Export JSON complet et à jour
 * (SPEC-AUTH-09 AC-1, REQ-019, REQ-105, ADR-004, ADR-011 point 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * horloge injectée avant chaque inscription (15/16/17 janv. 2027 Réunion) ;
 * session valide avant chaque export ; `GET /api/moi/export` (SRV-CTL-003 /
 * SRV-SVC-013) ; contenu JSON UTF-8 pièce jointe (SHD-SCH-004).
 * Hors portée : accès croisé (39/40), mot de passe (42), non renseigné (43),
 * retrait (44), champs hors liste P-21, navigateur, noms de fichier/champs.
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
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Horloge CASE : Julien 15/01, Sarah 16/01, Nadia 17/01/2027 à 10h00 Réunion. */
const INSTANT_JULIEN_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_JULIEN_UTC = "2027-01-15T06:00:00.000Z";
const INSTANT_SARAH_ISO = "2027-01-16T10:00:00.000+04:00";
const INSTANT_NADIA_ISO = "2027-01-17T10:00:00.000+04:00";

/** Données CASE-AUTH-41. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);

const JULIEN_MODIF = Object.freeze({
  vma: 18.2,
  classement: Object.freeze(["trail", "peche"] as const),
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  age: 52,
  poids: 64.6,
  taille: 166.2,
  vma: 12.8,
} as const);

const NADIA = Object.freeze({
  identifiant: "nadia@exemple.re",
  motDePasse: "Cirque-2024",
} as const);

/** Classements (Données) : 1. pêche, 2. trail ou l'inverse. */
const CLASSEMENT_JULIEN_INITIAL = Object.freeze(["peche", "trail"] as const);
const CLASSEMENT_SARAH = Object.freeze(["trail", "peche"] as const);
const CLASSEMENT_NADIA = Object.freeze(["peche", "trail"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";
const CHEMIN_EXPORT = "/api/moi/export";

/** Les 11 informations de l'export (SPEC-AUTH-09 / P-21). */
const INFOS_EXPORT = Object.freeze([
  "identifiant",
  "dateInscription",
  "attestation",
  "dateAcceptationCgu",
  "etatConsentement",
  "historiqueConsentement",
  "age",
  "poids",
  "taille",
  "vma",
  "classement",
] as const);

type InfoExport = (typeof INFOS_EXPORT)[number];

const RESULTAT_ATTENDU = Object.freeze({
  infosJulienParExport: 11,
  instantJulienUtc: INSTANT_JULIEN_UTC,
  accordsJulien: 1,
  retraitsJulien: 0,
  infosChangees: 2,
  infosInchangees: 9,
  donneesAutreCompte: 0,
  accordsNadia: 0,
  retraitsNadia: 0,
  valeursFormeNadia: 0,
} as const);

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseExport = {
  statut: number;
  texteBrut: string;
  corps: unknown;
  entetes: Headers;
};

type ExportLu = {
  identifiant: string | undefined;
  dateInscription: string | undefined;
  attestation: boolean | undefined;
  dateAcceptationCgu: string | undefined;
  etatConsentement: string | undefined;
  historiqueConsentement: {
    accords: string[];
    retraits: string[];
  };
  age: number | null | undefined;
  poids: number | null | undefined;
  taille: number | null | undefined;
  vma: number | null | undefined;
  classement: string[] | undefined;
  infosPresentes: readonly InfoExport[];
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

function nombre(valeur: unknown): number | null | undefined {
  if (valeur === null) {
    return null;
  }
  if (valeur === undefined) {
    return undefined;
  }
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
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

/**
 * Instant ISO 8601 → milliseconde UTC (indépendant du fuseau d'écriture).
 */
function instantMs(valeur: unknown): number | undefined {
  if (valeur instanceof Date) {
    const ms = valeur.getTime();
    return Number.isNaN(ms) ? undefined : ms;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const ms = Date.parse(valeur);
    return Number.isNaN(ms) ? undefined : ms;
  }
  return undefined;
}

function estIso8601(valeur: unknown): boolean {
  if (typeof valeur !== "string" || valeur.trim().length === 0) {
    return false;
  }
  return instantMs(valeur) !== undefined;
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

function cleNormalisee(cle: string): string {
  return cle.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-FR");
}

function chercherParCles(
  noeud: unknown,
  predicats: readonly ((cle: string) => boolean)[],
): unknown {
  if (noeud === null || typeof noeud !== "object") {
    return undefined;
  }
  if (Array.isArray(noeud)) {
    for (const element of noeud) {
      const trouve = chercherParCles(element, predicats);
      if (trouve !== undefined) {
        return trouve;
      }
    }
    return undefined;
  }
  for (const [cle, valeur] of Object.entries(
    noeud as Record<string, unknown>,
  )) {
    const cleN = cleNormalisee(cle);
    if (predicats.some((p) => p(cleN))) {
      return valeur;
    }
  }
  for (const valeur of Object.values(noeud as Record<string, unknown>)) {
    const trouve = chercherParCles(valeur, predicats);
    if (trouve !== undefined) {
      return trouve;
    }
  }
  return undefined;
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

/**
 * État courant du consentement (accordé / non accordé / retiré).
 * Noms de champs non figés (CASE : hors portée).
 */
function lireEtatConsentement(corps: unknown): string | undefined {
  const brut = chercherParCles(corps, [
    (c) =>
      (c.includes("etat") && c.includes("consent")) ||
      c === "consentement" ||
      c === "etatconsentement" ||
      c === "statutconsentement" ||
      c === "consentementaccorde",
  ]);
  if (brut === undefined || brut === null) {
    return undefined;
  }
  if (typeof brut === "boolean") {
    return brut ? "accorde" : "non_accorde";
  }
  if (typeof brut === "object") {
    const enreg = brut as Record<string, unknown>;
    const etat =
      enreg.etat ??
      enreg.statut ??
      enreg.valeur ??
      enreg.courant ??
      enreg.state;
    if (typeof etat === "boolean") {
      return etat ? "accorde" : "non_accorde";
    }
    if (typeof etat === "string") {
      return normaliserLibelleConsentement(etat);
    }
  }
  if (typeof brut === "string") {
    return normaliserLibelleConsentement(brut);
  }
  return enTexte(brut);
}

function normaliserLibelleConsentement(texte: string): string {
  const n = cleNormalisee(texte).replace(/[\s_-]+/g, "");
  if (
    n.includes("retir") ||
    n === "retrait" ||
    n === "withdrawn" ||
    n === "revoked"
  ) {
    return "retire";
  }
  if (
    n.includes("nonaccorde") ||
    n.includes("refuse") ||
    n.includes("jamais") ||
    n === "false" ||
    n === "non" ||
    n === "denied"
  ) {
    return "non_accorde";
  }
  if (
    n.includes("accorde") ||
    n === "true" ||
    n === "oui" ||
    n === "granted" ||
    n === "active"
  ) {
    return "accorde";
  }
  return n;
}

/**
 * Historique : dates d'accord et de retrait (SPEC-AUTH-09, ADR-002).
 */
function lireHistoriqueConsentement(corps: unknown): {
  accords: string[];
  retraits: string[];
} {
  const accords: string[] = [];
  const retraits: string[] = [];

  const historique = chercherParCles(corps, [
    (c) => c.includes("historique") && c.includes("consent"),
    (c) => c === "historique" || c === "historiqueconsentement",
  ]);

  function enregistrerEvenement(typeBrut: unknown, dateBrut: unknown): void {
    const ms = instantMs(dateBrut);
    if (ms === undefined) {
      return;
    }
    const iso = new Date(ms).toISOString();
    const type =
      typeof typeBrut === "string"
        ? cleNormalisee(typeBrut)
        : typeof typeBrut === "boolean"
          ? typeBrut
            ? "accord"
            : "retrait"
          : "";
    if (
      type.includes("retrait") ||
      type.includes("retir") ||
      type === "withdraw" ||
      type === "revoke"
    ) {
      retraits.push(iso);
      return;
    }
    if (
      type.includes("accord") ||
      type.includes("octroi") ||
      type === "grant" ||
      type === "true"
    ) {
      accords.push(iso);
    }
  }

  function parcourir(noeud: unknown): void {
    if (noeud === null || noeud === undefined) {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const element of noeud) {
        if (element !== null && typeof element === "object") {
          const e = element as Record<string, unknown>;
          enregistrerEvenement(
            e.type ?? e.evenement ?? e.action ?? e.kind ?? e.accorde,
            e.date ?? e.instant ?? e.le ?? e.at ?? e.timestamp,
          );
        } else if (typeof element === "string" && estIso8601(element)) {
          // Liste plate de dates d'accord (sans retrait)
          accords.push(new Date(instantMs(element)!).toISOString());
        }
      }
      return;
    }
    if (typeof noeud === "object") {
      const e = noeud as Record<string, unknown>;
      if (Array.isArray(e.accords) || Array.isArray(e.octrois)) {
        for (const d of (e.accords ?? e.octrois) as unknown[]) {
          const ms = instantMs(d);
          if (ms !== undefined) {
            accords.push(new Date(ms).toISOString());
          }
        }
      }
      if (Array.isArray(e.retraits)) {
        for (const d of e.retraits as unknown[]) {
          const ms = instantMs(d);
          if (ms !== undefined) {
            retraits.push(new Date(ms).toISOString());
          }
        }
      }
      const dateAccord = e.dateAccord ?? e.dateOctroi ?? e.accordeLe;
      const dateRetrait = e.dateRetrait ?? e.retireLe;
      if (dateAccord !== undefined) {
        enregistrerEvenement("accord", dateAccord);
      }
      if (dateRetrait !== undefined) {
        enregistrerEvenement("retrait", dateRetrait);
      }
      if (
        e.evenements !== undefined ||
        e.events !== undefined ||
        e.historique !== undefined
      ) {
        parcourir(e.evenements ?? e.events ?? e.historique);
      }
    }
  }

  parcourir(historique);

  // Dates isolées hors bloc historique (export plat)
  if (accords.length === 0 && retraits.length === 0) {
    const dateAccord = chercherParCles(corps, [
      (c) =>
        (c.includes("accord") || c.includes("octroi")) && c.includes("date"),
    ]);
    const dateRetrait = chercherParCles(corps, [
      (c) => c.includes("retrait") && c.includes("date"),
    ]);
    if (dateAccord !== undefined && dateAccord !== null) {
      enregistrerEvenement("accord", dateAccord);
    }
    if (dateRetrait !== undefined && dateRetrait !== null) {
      enregistrerEvenement("retrait", dateRetrait);
    }
  }

  return { accords, retraits };
}

function lireExportStructure(corps: unknown): ExportLu {
  const identifiant = chercherParCles(corps, [
    (c) =>
      c === "identifiant" ||
      c === "email" ||
      c === "adresse" ||
      c === "courriel",
  ]);
  const dateInscription = chercherParCles(corps, [
    (c) =>
      (c.includes("inscription") && c.includes("date")) ||
      c === "inscritle" ||
      c === "dateinscription",
  ]);
  const attestation = chercherParCles(corps, [
    (c) =>
      c.includes("attestation") ||
      c === "attestationage" ||
      c === "attestation15ans",
  ]);
  const dateAcceptationCgu = chercherParCles(corps, [
    (c) =>
      (c.includes("cgu") && (c.includes("date") || c.includes("accept"))) ||
      c === "cguaccepteesle" ||
      c === "dateacceptationcgu",
  ]);
  const age = chercherParCles(corps, [(c) => c === "age" || c === "âge"]);
  const poids = chercherParCles(corps, [(c) => c === "poids"]);
  const taille = chercherParCles(corps, [(c) => c === "taille"]);
  const vma = chercherParCles(corps, [(c) => c === "vma"]);
  const classement = chercherParCles(corps, [
    (c) =>
      c.includes("classement") ||
      c === "classementsports" ||
      c === "sportsfavoris",
  ]);

  const historique = lireHistoriqueConsentement(corps);
  const etatConsentement = lireEtatConsentement(corps);

  const infosPresentes: InfoExport[] = [];
  if (typeof identifiant === "string" && identifiant.length > 0) {
    infosPresentes.push("identifiant");
  }
  if (dateInscription !== undefined && dateInscription !== null) {
    infosPresentes.push("dateInscription");
  }
  if (attestation !== undefined && attestation !== null) {
    infosPresentes.push("attestation");
  }
  if (dateAcceptationCgu !== undefined && dateAcceptationCgu !== null) {
    infosPresentes.push("dateAcceptationCgu");
  }
  if (etatConsentement !== undefined) {
    infosPresentes.push("etatConsentement");
  }
  // Historique présent même s'il est vide (Nadia : 0 date)
  const histBrut = chercherParCles(corps, [
    (c) => c.includes("historique") && c.includes("consent"),
    (c) => c === "historique" || c === "historiqueconsentement",
    (c) =>
      (c.includes("accord") || c.includes("octroi") || c.includes("retrait")) &&
      c.includes("date"),
  ]);
  if (
    histBrut !== undefined ||
    historique.accords.length > 0 ||
    historique.retraits.length > 0 ||
    etatConsentement === "non_accorde"
  ) {
    // Pour un consentement jamais accordé, l'historique peut être [] explicite
    // ou absent de dates : on compte l'info dès que l'état est exposé avec
    // l'absence de dates (revue CASE : 0 date).
    infosPresentes.push("historiqueConsentement");
  }
  if (age !== undefined) {
    infosPresentes.push("age");
  }
  if (poids !== undefined) {
    infosPresentes.push("poids");
  }
  if (taille !== undefined) {
    infosPresentes.push("taille");
  }
  if (vma !== undefined) {
    infosPresentes.push("vma");
  }
  if (classement !== undefined) {
    infosPresentes.push("classement");
  }

  return {
    identifiant: typeof identifiant === "string" ? identifiant : undefined,
    dateInscription:
      typeof dateInscription === "string"
        ? dateInscription
        : dateInscription instanceof Date
          ? dateInscription.toISOString()
          : dateInscription !== undefined && dateInscription !== null
            ? enTexte(dateInscription)
            : undefined,
    attestation: normaliserBooleen(attestation),
    dateAcceptationCgu:
      typeof dateAcceptationCgu === "string"
        ? dateAcceptationCgu
        : dateAcceptationCgu instanceof Date
          ? dateAcceptationCgu.toISOString()
          : dateAcceptationCgu !== undefined && dateAcceptationCgu !== null
            ? enTexte(dateAcceptationCgu)
            : undefined,
    etatConsentement,
    historiqueConsentement: historique,
    age: nombre(age),
    poids: nombre(poids),
    taille: nombre(taille),
    vma: nombre(vma),
    classement: normaliserClassement(classement),
    infosPresentes: Object.freeze([...new Set(infosPresentes)]),
  };
}

/**
 * Cherche adresses et décimales d'un autre compte dans le texte d'export
 * (revue CASE).
 */
function exportContientDonneesAutreCompte(
  texteBrut: string,
  corps: unknown,
  autre: {
    identifiant: string;
    age?: number;
    poids?: number;
    taille?: number;
    vma?: number;
  },
): boolean {
  const corpus = [texteBrut, ...collecterChaines(corps)].join("\n");
  if (corpus.includes(autre.identifiant)) {
    return true;
  }
  for (const decimale of [autre.poids, autre.taille, autre.vma]) {
    if (decimale === undefined) {
      continue;
    }
    const motifs = [String(decimale), String(decimale).replace(".", ",")];
    if (motifs.some((m) => corpus.includes(m))) {
      return true;
    }
  }
  return false;
}

/**
 * ADR-004 : export téléchargé en pièce jointe
 * (`Content-Disposition: attachment`), UTF-8 / JSON.
 */
function proposeTelechargement(entetes: Headers): boolean {
  const disposition = (entetes.get("content-disposition") ?? "").toLowerCase();
  return disposition.includes("attachment");
}

async function parseExport(reponse: Response): Promise<ReponseExport> {
  const buffer = Buffer.from(await reponse.arrayBuffer());
  const texteBrut = buffer.toString("utf8");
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
    texteBrut,
    corps,
    entetes: reponse.headers,
  };
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, { method: "GET" });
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

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "PUT",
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

async function telechargerExport(client: ClientTest): Promise<ReponseExport> {
  const reponse = await client.fetch(CHEMIN_EXPORT, { method: "GET" });
  const exportApi = await parseExport(reponse);
  expect(exportApi.statut).toBeGreaterThanOrEqual(200);
  expect(exportApi.statut).toBeLessThan(300);
  expect(
    proposeTelechargement(exportApi.entetes),
    "la réponse doit proposer un fichier à télécharger (Content-Disposition: attachment, ADR-004)",
  ).toBe(true);
  expect(
    exportApi.corps !== null && typeof exportApi.corps === "object",
    "le contenu doit être du JSON valide (UTF-8)",
  ).toBe(true);
  return exportApi;
}

function assertDatesJulien(exportLu: ExportLu): void {
  expect(exportLu.dateInscription).toBeDefined();
  expect(exportLu.dateAcceptationCgu).toBeDefined();
  expect(estIso8601(exportLu.dateInscription)).toBe(true);
  expect(estIso8601(exportLu.dateAcceptationCgu)).toBe(true);
  expect(instantMs(exportLu.dateInscription)).toBe(
    instantMs(RESULTAT_ATTENDU.instantJulienUtc),
  );
  expect(instantMs(exportLu.dateAcceptationCgu)).toBe(
    instantMs(RESULTAT_ATTENDU.instantJulienUtc),
  );
  for (const accord of exportLu.historiqueConsentement.accords) {
    expect(estIso8601(accord)).toBe(true);
    expect(instantMs(accord)).toBe(
      instantMs(RESULTAT_ATTENDU.instantJulienUtc),
    );
  }
}

function assertExportJulienInitial(exportLu: ExportLu): void {
  expect(exportLu.infosPresentes.length).toBe(
    RESULTAT_ATTENDU.infosJulienParExport,
  );
  for (const info of INFOS_EXPORT) {
    expect(
      exportLu.infosPresentes,
      `information manquante dans l'export : ${info}`,
    ).toContain(info);
  }
  expect(exportLu.identifiant).toBe(JULIEN.identifiant);
  expect(exportLu.attestation).toBe(true);
  expect(exportLu.etatConsentement).toBe("accorde");
  expect(exportLu.historiqueConsentement.accords.length).toBe(
    RESULTAT_ATTENDU.accordsJulien,
  );
  expect(exportLu.historiqueConsentement.retraits.length).toBe(
    RESULTAT_ATTENDU.retraitsJulien,
  );
  assertDatesJulien(exportLu);
  expect(exportLu.age).toBe(JULIEN.age);
  expect(exportLu.poids).toBe(JULIEN.poids);
  expect(exportLu.taille).toBe(JULIEN.taille);
  expect(exportLu.vma).toBe(JULIEN.vma);
  expect(exportLu.classement).toEqual([...CLASSEMENT_JULIEN_INITIAL]);
}

function assertPasDonneesAutres(
  exportApi: ReponseExport,
  exclus: readonly {
    identifiant: string;
    age?: number;
    poids?: number;
    taille?: number;
    vma?: number;
  }[],
): void {
  let fuites = 0;
  for (const autre of exclus) {
    if (
      exportContientDonneesAutreCompte(
        exportApi.texteBrut,
        exportApi.corps,
        autre,
      )
    ) {
      fuites += 1;
    }
  }
  expect(fuites).toBe(RESULTAT_ATTENDU.donneesAutreCompte);
}

describe("CASE-AUTH-41 — export JSON complet et à jour", () => {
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
    avancerHorloge(INSTANT_JULIEN_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_41_export_json_complet_et_a_jour", async () => {
    // Étant donné Julien, inscrit le 15/01/2027 à 10h00 avec son consentement
    avancerHorloge(INSTANT_JULIEN_ISO);
    const clientJulien = creerClientTest(adresse);
    const inscriptionJulien = await postJson(clientJulien, CHEMIN_INSCRIPTION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT_JULIEN_INITIAL,
    });
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const profilJulien = await putJson(clientJulien, CHEMIN_PROFIL, {
      age: JULIEN.age,
      poids: JULIEN.poids,
      taille: JULIEN.taille,
      vma: JULIEN.vma,
    });
    expect(profilJulien.statut).toBeGreaterThanOrEqual(200);
    expect(profilJulien.statut).toBeLessThan(300);

    // Et Sarah, inscrite le 16/01/2027 à 10h00 avec son consentement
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

    const profilSarah = await putJson(clientSarah, CHEMIN_PROFIL, {
      age: SARAH.age,
      poids: SARAH.poids,
      taille: SARAH.taille,
      vma: SARAH.vma,
    });
    expect(profilSarah.statut).toBeGreaterThanOrEqual(200);
    expect(profilSarah.statut).toBeLessThan(300);

    // Et Nadia, inscrite le 17/01/2027 à 10h00 en refusant le consentement
    avancerHorloge(INSTANT_NADIA_ISO);
    const clientNadia = creerClientTest(adresse);
    const inscriptionNadia = await postJson(clientNadia, CHEMIN_INSCRIPTION, {
      identifiant: NADIA.identifiant,
      motDePasse: NADIA.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: false,
      classementSports: CLASSEMENT_NADIA,
    });
    expect(inscriptionNadia.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionNadia.statut).toBeLessThan(300);

    const autresPourJulien = Object.freeze([
      Object.freeze({
        identifiant: SARAH.identifiant,
        age: SARAH.age,
        poids: SARAH.poids,
        taille: SARAH.taille,
        vma: SARAH.vma,
      }),
      Object.freeze({
        identifiant: NADIA.identifiant,
      }),
    ]);

    // Quand Julien télécharge l'export de ses données
    await assurerSession(clientJulien, JULIEN);
    const export1 = await telechargerExport(clientJulien);
    const lu1 = lireExportStructure(export1.corps);
    gelerProfond(lu1);

    // Alors — fichier JSON valide avec ses 11 informations enregistrées
    assertExportJulienInitial(lu1);
    // Et — aucune donnée de Sarah ou de Nadia
    assertPasDonneesAutres(export1, autresPourJulien);

    // Quand Julien choisit une VMA de 18,2 km/h et le classement 1. trail, 2. pêche
    await assurerSession(clientJulien, JULIEN);
    const modifVma = await putJson(clientJulien, CHEMIN_PROFIL, {
      vma: JULIEN_MODIF.vma,
    });
    expect(modifVma.statut).toBeGreaterThanOrEqual(200);
    expect(modifVma.statut).toBeLessThan(300);

    const modifClassement = await putJson(clientJulien, CHEMIN_CLASSEMENT, {
      classementSports: JULIEN_MODIF.classement,
    });
    expect(modifClassement.statut).toBeGreaterThanOrEqual(200);
    expect(modifClassement.statut).toBeLessThan(300);

    // Et qu'il télécharge un nouvel export
    await assurerSession(clientJulien, JULIEN);
    const export2 = await telechargerExport(clientJulien);
    const lu2 = lireExportStructure(export2.corps);

    // Alors — VMA et classement à jour ; ancienne VMA absente
    expect(lu2.infosPresentes.length).toBe(
      RESULTAT_ATTENDU.infosJulienParExport,
    );
    expect(lu2.vma).toBe(JULIEN_MODIF.vma);
    expect(lu2.classement).toEqual([...JULIEN_MODIF.classement]);
    expect(export2.texteBrut.includes(String(JULIEN.vma))).toBe(false);
    expect(
      export2.texteBrut.includes(String(JULIEN.vma).replace(".", ",")),
    ).toBe(false);

    // Et — ses neuf autres informations n'ont pas changé
    const inchangees: InfoExport[] = [
      "identifiant",
      "dateInscription",
      "attestation",
      "dateAcceptationCgu",
      "etatConsentement",
      "historiqueConsentement",
      "age",
      "poids",
      "taille",
    ];
    expect(inchangees.length).toBe(RESULTAT_ATTENDU.infosInchangees);
    expect(RESULTAT_ATTENDU.infosChangees).toBe(2);

    expect(lu2.identifiant).toBe(lu1.identifiant);
    expect(instantMs(lu2.dateInscription)).toBe(instantMs(lu1.dateInscription));
    expect(lu2.attestation).toBe(lu1.attestation);
    expect(instantMs(lu2.dateAcceptationCgu)).toBe(
      instantMs(lu1.dateAcceptationCgu),
    );
    expect(lu2.etatConsentement).toBe(lu1.etatConsentement);
    expect(lu2.historiqueConsentement.accords.length).toBe(
      lu1.historiqueConsentement.accords.length,
    );
    expect(lu2.historiqueConsentement.retraits.length).toBe(
      lu1.historiqueConsentement.retraits.length,
    );
    expect(lu2.age).toBe(lu1.age);
    expect(lu2.poids).toBe(lu1.poids);
    expect(lu2.taille).toBe(lu1.taille);
    assertDatesJulien(lu2);
    assertPasDonneesAutres(export2, autresPourJulien);

    // Quand Nadia télécharge l'export de ses données
    await assurerSession(clientNadia, NADIA);
    const exportNadia = await telechargerExport(clientNadia);
    const luNadia = lireExportStructure(exportNadia.corps);

    // Alors — consentement non accordé, sans date d'accord ni de retrait
    expect(luNadia.identifiant).toBe(NADIA.identifiant);
    expect(luNadia.etatConsentement).toBe("non_accorde");
    expect(luNadia.etatConsentement).not.toBe("accorde");
    expect(luNadia.etatConsentement).not.toBe("retire");
    expect(luNadia.historiqueConsentement.accords.length).toBe(
      RESULTAT_ATTENDU.accordsNadia,
    );
    expect(luNadia.historiqueConsentement.retraits.length).toBe(
      RESULTAT_ATTENDU.retraitsNadia,
    );

    // Et — aucune valeur de forme
    const valeursForme = [
      luNadia.age,
      luNadia.poids,
      luNadia.taille,
      luNadia.vma,
    ].filter((v) => v !== null && v !== undefined).length;
    expect(valeursForme).toBe(RESULTAT_ATTENDU.valeursFormeNadia);
    expect(luNadia.age === null || luNadia.age === undefined).toBe(true);
    expect(luNadia.poids === null || luNadia.poids === undefined).toBe(true);
    expect(luNadia.taille === null || luNadia.taille === undefined).toBe(true);
    expect(luNadia.vma === null || luNadia.vma === undefined).toBe(true);

    assertPasDonneesAutres(exportNadia, [
      Object.freeze({
        identifiant: JULIEN.identifiant,
        age: JULIEN.age,
        poids: JULIEN.poids,
        taille: JULIEN.taille,
        vma: JULIEN_MODIF.vma,
      }),
      Object.freeze({
        identifiant: SARAH.identifiant,
        age: SARAH.age,
        poids: SARAH.poids,
        taille: SARAH.taille,
        vma: SARAH.vma,
      }),
    ]);
  });
});
