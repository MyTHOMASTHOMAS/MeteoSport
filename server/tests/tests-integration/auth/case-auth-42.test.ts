/**
 * CASE-AUTH-42 — Aucun mot de passe ni secret dans l'export
 * (SPEC-AUTH-09 AC-2, REQ-019, REQ-114, ADR-004, ADR-011 point 20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * changement MDP (`PUT /api/moi/mot-de-passe`, SRV-CTL-003 / SRV-SVC-009) ;
 * demande de lien (`POST /api/auth/reinitialisation`, SRV-SVC-008) sans usage ;
 * export (`GET /api/moi/export`, SRV-SVC-013 / SHD-SCH-004) ;
 * hachés et empreinte lus en base (SRV-LIB-009 / SRV-LIB-023).
 * Hors portée : valeurs/mise à jour des 11 infos (41), réponses/courriels/
 * journaux (25), conservation en base (20), liste P-21 figée.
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

/** Données CASE-AUTH-42. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_ANCIEN = "Sentier-2026";
const MDP_ACTUEL = "Lagon-2027";

/** Profil minimal pour que l'export expose les 11 informations (P-21). */
const PROFIL = Object.freeze({
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);
const CLASSEMENT = Object.freeze(["peche", "trail"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_EXPORT = "/api/moi/export";

/**
 * Les 11 informations autorisées (CASE-AUTH-41 / P-21 / ADR-004).
 * Clés sémantiques : les noms exacts sont hors portée du CASE.
 */
const INFOS_AUTORISEES = Object.freeze([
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

type InfoAutorisee = (typeof INFOS_AUTORISEES)[number];

/** Motifs de clé autorisés pour chaque information (sous-champs inclus). */
const MOTIFS_CLES_AUTORISES: Readonly<
  Record<InfoAutorisee, readonly RegExp[]>
> = Object.freeze({
  identifiant: Object.freeze([
    /^identifiant$/,
    /^email$/,
    /^adresse$/,
    /^courriel$/,
  ]),
  dateInscription: Object.freeze([
    /date.*inscription/,
    /^inscrit/,
    /^dateinscription$/,
  ]),
  attestation: Object.freeze([/attestation/, /15.?ans/]),
  dateAcceptationCgu: Object.freeze([
    /cgu/,
    /acceptation.*cgu/,
    /cgu.*accept/,
  ]),
  etatConsentement: Object.freeze([
    /^consentement$/,
    /etat.*consent/,
    /statut.*consent/,
    /consentementaccorde/,
  ]),
  historiqueConsentement: Object.freeze([
    /historique/,
    /accord/,
    /octroi/,
    /retrait/,
    /evenement/,
  ]),
  age: Object.freeze([/^age$/, /^âge$/]),
  poids: Object.freeze([/^poids$/]),
  taille: Object.freeze([/^taille$/]),
  vma: Object.freeze([/^vma$/]),
  classement: Object.freeze([
    /classement/,
    /sports?favoris/,
    /^sport$/,
    /^code$/,
    /^rang$/,
  ]),
});

const RESULTAT_ATTENDU = Object.freeze({
  secretsCherches: 7,
  secretsTrouves: 0,
  infosPrevues: 11,
  infosNonPrevues: 0,
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest> & {
  cookies?: Map<string, string> | Record<string, string>;
  lireCookies?: () => Record<string, string>;
};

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

type ReponseExport = {
  statut: number;
  texteBrut: string;
  corps: unknown;
  entetes: Headers;
};

function cleNormalisee(cle: string): string {
  return cle
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr-FR");
}

function estEnregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Formes cherchées : texte brut et encodé pour une adresse web (Données). */
function formesCherchees(valeur: string): readonly string[] {
  return Object.freeze([
    valeur,
    encodeURIComponent(valeur),
    encodeURIComponent(valeur).replace(/%20/g, "+"),
  ]);
}

function texteContientSecret(texte: string, secret: string): boolean {
  if (secret.length === 0) {
    return false;
  }
  for (const forme of formesCherchees(secret)) {
    if (forme.length > 0 && texte.includes(forme)) {
      return true;
    }
  }
  return false;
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

function lireCookiesClient(client: ClientTest): Record<string, string> {
  if (typeof client.lireCookies === "function") {
    return client.lireCookies();
  }
  if (client.cookies instanceof Map) {
    return Object.fromEntries(client.cookies);
  }
  if (estEnregistrement(client.cookies)) {
    return Object.fromEntries(
      Object.entries(client.cookies).map(([k, v]) => [k, String(v)]),
    );
  }
  return {};
}

/**
 * Identifiant de session du cookie utilisé pour l'export (Données CASE).
 */
function lireIdentifiantSession(client: ClientTest): string {
  const cookies = lireCookiesClient(client);
  const candidats = [
    cookies["connect.sid"],
    cookies.connect_sid,
    cookies.session,
    cookies.sessionId,
    cookies.sid,
    ...Object.values(cookies),
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  for (const brut of candidats) {
    let valeur = brut;
    try {
      valeur = decodeURIComponent(brut);
    } catch {
      /* garder brut */
    }
    // express-session : s:<sid>.<signature>
    const matchSigned = /^s%3A([^.\s]+)|^s:([^.\s]+)/i.exec(brut);
    if (matchSigned) {
      return decodeURIComponent(matchSigned[1] ?? matchSigned[2] ?? valeur);
    }
    const matchPlain = /^s:([^.]+)/.exec(valeur);
    if (matchPlain?.[1]) {
      return matchPlain[1];
    }
    if (valeur.length >= 8) {
      return valeur;
    }
  }
  throw new Error("identifiant de session introuvable dans le cookie");
}

function estConnecte(corps: unknown): boolean {
  if (!estEnregistrement(corps)) {
    return false;
  }
  const session = estEnregistrement(corps.session) ? corps.session : corps;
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
  for (const [cle, valeur] of Object.entries(noeud as Record<string, unknown>)) {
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

function cleCorrespondInfo(cle: string, info: InfoAutorisee): boolean {
  const cleN = cleNormalisee(cle);
  return MOTIFS_CLES_AUTORISES[info].some((motif) => motif.test(cleN));
}

function cleEstAutorisee(cle: string): boolean {
  return INFOS_AUTORISEES.some((info) => cleCorrespondInfo(cle, info));
}

/**
 * Parcourt tous les champs (y compris sous-champs) et compte ceux hors liste.
 * Sous une information déjà autorisée (historique, classement…), les clés de
 * structure (`type`, `date`, `code`, `rang`…) font partie de cette info : elles
 * ne sont pas des champs « non prévus » (revue CASE-AUTH-42 / P-21).
 */
function compterChampsNonPrevus(corps: unknown): {
  nonPrevus: string[];
  infosPresentes: Set<InfoAutorisee>;
} {
  const nonPrevus: string[] = [];
  const infosPresentes = new Set<InfoAutorisee>();

  function visiter(
    noeud: unknown,
    chemin: string,
    sousInformationAutorisee: boolean,
  ): void {
    if (noeud === null || noeud === undefined) {
      return;
    }
    if (Array.isArray(noeud)) {
      noeud.forEach((element, index) => {
        visiter(
          element,
          `${chemin}[${index}]`,
          sousInformationAutorisee,
        );
      });
      return;
    }
    if (!estEnregistrement(noeud)) {
      return;
    }
    for (const [cle, valeur] of Object.entries(noeud)) {
      const cheminComplet = chemin.length > 0 ? `${chemin}.${cle}` : cle;
      const info = INFOS_AUTORISEES.find((i) => cleCorrespondInfo(cle, i));
      if (info !== undefined) {
        infosPresentes.add(info);
        visiter(valeur, cheminComplet, true);
        continue;
      }
      if (!sousInformationAutorisee && !cleEstAutorisee(cle)) {
        nonPrevus.push(cheminComplet);
      }
      visiter(valeur, cheminComplet, sousInformationAutorisee);
    }
  }

  visiter(corps, "", false);
  return { nonPrevus, infosPresentes };
}

function infosPresentesDansExport(corps: unknown): InfoAutorisee[] {
  const presentes: InfoAutorisee[] = [];

  const identifiant = chercherParCles(corps, [
    (c) =>
      c === "identifiant" ||
      c === "email" ||
      c === "adresse" ||
      c === "courriel",
  ]);
  if (typeof identifiant === "string" && identifiant.length > 0) {
    presentes.push("identifiant");
  }

  if (
    chercherParCles(corps, [
      (c) =>
        (c.includes("inscription") && c.includes("date")) ||
        c === "inscritle" ||
        c === "dateinscription",
    ]) !== undefined
  ) {
    presentes.push("dateInscription");
  }

  if (
    chercherParCles(corps, [
      (c) => c.includes("attestation") || c === "attestationage",
    ]) !== undefined
  ) {
    presentes.push("attestation");
  }

  if (
    chercherParCles(corps, [
      (c) =>
        (c.includes("cgu") && (c.includes("date") || c.includes("accept"))) ||
        c === "dateacceptationcgu",
    ]) !== undefined
  ) {
    presentes.push("dateAcceptationCgu");
  }

  if (
    chercherParCles(corps, [
      (c) =>
        (c.includes("etat") && c.includes("consent")) ||
        c === "consentement" ||
        c === "etatconsentement" ||
        c === "statutconsentement" ||
        c === "consentementaccorde",
    ]) !== undefined
  ) {
    presentes.push("etatConsentement");
  }

  if (
    chercherParCles(corps, [
      (c) => c.includes("historique") && c.includes("consent"),
      (c) => c === "historique" || c === "historiqueconsentement",
      (c) =>
        (c.includes("accord") ||
          c.includes("octroi") ||
          c.includes("retrait")) &&
        c.includes("date"),
    ]) !== undefined
  ) {
    presentes.push("historiqueConsentement");
  }

  if (chercherParCles(corps, [(c) => c === "age" || c === "âge"]) !== undefined) {
    presentes.push("age");
  }
  if (chercherParCles(corps, [(c) => c === "poids"]) !== undefined) {
    presentes.push("poids");
  }
  if (chercherParCles(corps, [(c) => c === "taille"]) !== undefined) {
    presentes.push("taille");
  }
  if (chercherParCles(corps, [(c) => c === "vma"]) !== undefined) {
    presentes.push("vma");
  }
  if (
    chercherParCles(corps, [
      (c) =>
        c.includes("classement") ||
        c === "classementsports" ||
        c === "sportsfavoris",
    ]) !== undefined
  ) {
    presentes.push("classement");
  }

  return presentes;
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
 * Empreinte du jeton de réinitialisation en base (SRV-LIB-023 SHA-256),
 * et indicateur d'usage (lien encore valable et non utilisé).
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

async function assurerSession(
  client: ClientTest,
  motDePasse: string,
): Promise<void> {
  let session = await getJson(client, CHEMIN_SESSION);
  if (!estConnecte(session.corps)) {
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    session = await getJson(client, CHEMIN_SESSION);
  }
  expect(estConnecte(session.corps)).toBe(true);
}

describe("CASE-AUTH-42 — export sans mot de passe ni secret", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let transportCourriel: TransportCourrielTest;

  beforeAll(async () => {
    const horloge: Horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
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
  });

  it("test_CASE_AUTH_42_export_sans_mot_de_passe_ni_secret", async () => {
    const client = creerClientTest(adresse) as ClientTest;

    // Étant donné julien@exemple.re, inscrit avec Sentier-2026
    const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_ANCIEN,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    await assurerSession(client, MDP_ANCIEN);

    const profil = await putJson(client, CHEMIN_PROFIL, {
      age: PROFIL.age,
      poids: PROFIL.poids,
      taille: PROFIL.taille,
      vma: PROFIL.vma,
    });
    expect(profil.statut).toBeGreaterThanOrEqual(200);
    expect(profil.statut).toBeLessThan(300);

    // Haché de Sentier-2026 (lu en base avant le changement)
    const hacheAncien = await lireHacheCompte(accesBdd, IDENTIFIANT);
    expect(hacheAncien.length).toBeGreaterThan(0);

    // Quand il change ce mot de passe pour Lagon-2027 depuis son profil
    const changement = await putJson(client, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MDP_ANCIEN,
      nouveauMotDePasse: MDP_ACTUEL,
    });
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    const hacheActuel = await lireHacheCompte(accesBdd, IDENTIFIANT);
    expect(hacheActuel.length).toBeGreaterThan(0);
    expect(hacheActuel).not.toBe(hacheAncien);

    // Et qu'il demande ensuite un lien de réinitialisation, sans l'utiliser
    const demande = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);

    const jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    expect(jeton.length).toBeGreaterThan(0);

    const { empreinte, utilise } = await lireEmpreinteJeton(
      accesBdd,
      IDENTIFIANT,
    );
    expect(empreinte.length).toBeGreaterThan(0);
    expect(utilise, "le lien ne doit pas avoir été utilisé").toBe(false);

    // Session ouverte pour l'export (après changement, session conservée)
    await assurerSession(client, MDP_ACTUEL);
    const identifiantSession = lireIdentifiantSession(client);
    expect(identifiantSession.length).toBeGreaterThan(0);

    // Les sept secrets cherchés ne sont pas vides
    const secrets = Object.freeze([
      MDP_ANCIEN,
      MDP_ACTUEL,
      hacheAncien,
      hacheActuel,
      jeton,
      empreinte,
      identifiantSession,
    ] as const);
    expect(secrets.length).toBe(RESULTAT_ATTENDU.secretsCherches);
    for (const secret of secrets) {
      expect(secret.length).toBeGreaterThan(0);
    }

    // Et qu'il télécharge l'export de ses données
    const reponseExport = await client.fetch(CHEMIN_EXPORT, { method: "GET" });
    const exportApi = await parseExport(reponseExport);
    expect(exportApi.statut).toBeGreaterThanOrEqual(200);
    expect(exportApi.statut).toBeLessThan(300);
    expect(
      exportApi.corps !== null && typeof exportApi.corps === "object",
      "l'export doit être un JSON valide (un fichier vide ne prouverait rien)",
    ).toBe(true);

    // Alors — aucun des 7 secrets (brut + encodé URL)
    expect(
      compterSecretsDansTexte(exportApi.texteBrut, secrets),
    ).toBe(RESULTAT_ATTENDU.secretsTrouves);

    // Et — uniquement les 11 informations prévues
    const presentes = infosPresentesDansExport(exportApi.corps);
    expect(presentes.length).toBe(RESULTAT_ATTENDU.infosPrevues);
    for (const info of INFOS_AUTORISEES) {
      expect(presentes, `information manquante : ${info}`).toContain(info);
    }

    const { nonPrevus } = compterChampsNonPrevus(exportApi.corps);
    expect(
      nonPrevus,
      `champs non prévus dans l'export : ${nonPrevus.join(", ")}`,
    ).toEqual([]);
    expect(nonPrevus.length).toBe(RESULTAT_ATTENDU.infosNonPrevues);
  });
});
