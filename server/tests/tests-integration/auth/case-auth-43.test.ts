/**
 * CASE-AUTH-43 — Données non renseignées dans l'export
 * (SPEC-AUTH-09 AC-3, REQ-019, ADR-004).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * défauts fixés puis relus dans les paramètres (SRV-SVC-003, ADR-011 §20) ;
 * saisie partielle Sarah via `PUT /api/moi/profil` (SRV-CTL-002) ;
 * export `GET /api/moi/export` (SRV-CTL-003 / SRV-SVC-013 / SHD-SCH-004) ;
 * absents = `null`, jamais les défauts (comparés aux valeurs relues).
 * Hors portée : calculs/défauts (35), origine UI (36), 11 infos (41),
 * sans consentement / retrait (41, 44).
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

/** Profil par défaut, fixé dans les paramètres du test (Données CASE). */
const DEFAUT = Object.freeze({
  age: 40,
  poids: 75,
  taille: 170,
  vma: 12,
} as const);

/** Données CASE-AUTH-43. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  poids: 70.5,
  vma: 12,
} as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);
type ChampForme = (typeof CHAMPS_FORME)[number];

const CLES_AGE_DEFAUT = Object.freeze([
  "ageDefaut",
  "age_defaut",
  "profil.ageDefaut",
] as const);
const CLES_POIDS_DEFAUT = Object.freeze([
  "poidsDefaut",
  "poids_defaut",
  "profil.poidsDefaut",
] as const);
const CLES_TAILLE_DEFAUT = Object.freeze([
  "tailleDefaut",
  "taille_defaut",
  "profil.tailleDefaut",
] as const);
const CLES_VMA_DEFAUT = Object.freeze([
  "vmaDefaut",
  "vma_defaut",
  "profil.vmaDefaut",
] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_EXPORT = "/api/moi/export";

const RESULTAT_ATTENDU = Object.freeze({
  donneesFormePresentes: 8,
  donneesNull: 6,
  donneesAvecValeur: 2,
  vmaSarah: 12,
  valeursDefautDansExport: 0,
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown>;
  obtenir?: (cle: string) => Promise<unknown>;
  ecrire?: (cle: string, valeur: unknown) => Promise<unknown>;
  definir?: (cle: string, valeur: unknown) => Promise<unknown>;
};

type ReponseExport = {
  statut: number;
  texteBrut: string;
  corps: unknown;
};

type FormeExport = Record<ChampForme, unknown>;

function cleNormalisee(cle: string): string {
  return cle
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr-FR");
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

async function fixerParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
  valeur: number,
): Promise<void> {
  if (serviceParametres) {
    const ecrivain = serviceParametres.ecrire ?? serviceParametres.definir;
    if (ecrivain) {
      await ecrivain.call(serviceParametres, cles[0], valeur);
      return;
    }
  }

  for (const cle of cles) {
    const maj = await accesBdd.query(
      `UPDATE parametre SET valeur = $2::jsonb WHERE cle = $1`,
      [cle, JSON.stringify(valeur)],
    );
    if (maj.rowCount && maj.rowCount > 0) {
      return;
    }
  }

  const clePrincipale = cles[0];
  if (!clePrincipale) {
    throw new Error("liste de clés de paramètre vide");
  }

  await accesBdd.query(
    `INSERT INTO parametre (cle, domaine, valeur, libelle)
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
    [clePrincipale, "AUTH", JSON.stringify(valeur), clePrincipale],
  );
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
      const lu = extraireNombre(await lecteur.call(serviceParametres, cle));
      if (Number.isFinite(lu)) {
        return lu;
      }
    }
  }

  for (const cle of cles) {
    const resultat = await accesBdd.query(
      `SELECT valeur FROM parametre WHERE cle = $1 LIMIT 1`,
      [cle],
    );
    const lu = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(lu)) {
      return lu;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

/** Relit les quatre défauts après écriture (ADR-011 §20 — pas de copie en dur). */
async function lireParametresDefautProfil(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
): Promise<Readonly<Record<ChampForme, number>>> {
  return Object.freeze({
    age: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_AGE_DEFAUT,
    ),
    poids: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_POIDS_DEFAUT,
    ),
    taille: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_TAILLE_DEFAUT,
    ),
    vma: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_VMA_DEFAUT,
    ),
  });
}

function chercherParCles(
  noeud: unknown,
  predicats: readonly ((cle: string) => boolean)[],
): { trouve: boolean; valeur: unknown } {
  if (noeud === null || typeof noeud !== "object") {
    return { trouve: false, valeur: undefined };
  }
  if (Array.isArray(noeud)) {
    for (const element of noeud) {
      const sous = chercherParCles(element, predicats);
      if (sous.trouve) {
        return sous;
      }
    }
    return { trouve: false, valeur: undefined };
  }
  for (const [cle, valeur] of Object.entries(
    noeud as Record<string, unknown>,
  )) {
    const cleN = cleNormalisee(cle);
    if (predicats.some((p) => p(cleN))) {
      return { trouve: true, valeur };
    }
  }
  for (const valeur of Object.values(noeud as Record<string, unknown>)) {
    const sous = chercherParCles(valeur, predicats);
    if (sous.trouve) {
      return sous;
    }
  }
  return { trouve: false, valeur: undefined };
}

const PREDICATS_CHAMP: Readonly<
  Record<ChampForme, readonly ((cle: string) => boolean)[]>
> = Object.freeze({
  age: Object.freeze([(c: string) => c === "age" || c === "âge"]),
  poids: Object.freeze([(c: string) => c === "poids"]),
  taille: Object.freeze([(c: string) => c === "taille"]),
  vma: Object.freeze([(c: string) => c === "vma"]),
});

/**
 * Lit les 4 données de forme dans l'export.
 * Un champ absent (clé manquante) est signalé séparément de `null`.
 */
function lireFormeExport(corps: unknown): {
  forme: FormeExport;
  presentes: Record<ChampForme, boolean>;
} {
  const forme = {} as FormeExport;
  const presentes = {} as Record<ChampForme, boolean>;
  for (const champ of CHAMPS_FORME) {
    const { trouve, valeur } = chercherParCles(corps, PREDICATS_CHAMP[champ]);
    presentes[champ] = trouve;
    forme[champ] = trouve ? valeur : undefined;
  }
  return { forme, presentes };
}

function nombre(valeur: unknown): number | undefined {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
}

/**
 * `null` strict : refuse absent, 0, "", undefined et toute valeur par défaut.
 */
function assertNullStrict(
  champ: ChampForme,
  present: boolean,
  valeur: unknown,
  defaut: number,
  libelle: string,
): void {
  expect(present, `${libelle} — « ${champ} » doit être présent`).toBe(true);
  expect(
    valeur,
    `${libelle} — « ${champ} » doit valoir null (pas absent, 0, "" ni défaut ${defaut})`,
  ).toBeNull();
  expect(valeur).not.toBe(undefined);
  expect(valeur).not.toBe(0);
  expect(valeur).not.toBe("");
  expect(valeur).not.toBe(defaut);
  expect(nombre(valeur)).not.toBe(defaut);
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
  return { statut: reponse.status, texteBrut, corps };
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
    exportApi.corps !== null && typeof exportApi.corps === "object",
    "export JSON valide attendu",
  ).toBe(true);
  return exportApi;
}

describe("CASE-AUTH-43 — export données non renseignées sans défaut", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    const horloge: Horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };

    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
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
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
  });

  it("test_CASE_AUTH_43_export_donnees_non_renseignees_sans_defaut", async () => {
    // Étant donné un profil par défaut de 40 ans, 75 kg, 170 cm et VMA 12
    await fixerParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_AGE_DEFAUT,
      DEFAUT.age,
    );
    await fixerParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_POIDS_DEFAUT,
      DEFAUT.poids,
    );
    await fixerParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_TAILLE_DEFAUT,
      DEFAUT.taille,
    );
    await fixerParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_VMA_DEFAUT,
      DEFAUT.vma,
    );

    // Paramètres relus (ADR-011 §20) — comparaisons sur les valeurs lues
    const defautsLus = await lireParametresDefautProfil(
      serviceParametres,
      accesBdd,
    );
    expect(defautsLus.age).toBe(DEFAUT.age);
    expect(defautsLus.poids).toBe(DEFAUT.poids);
    expect(defautsLus.taille).toBe(DEFAUT.taille);
    expect(defautsLus.vma).toBe(DEFAUT.vma);

    // Et Julien, consentement sans saisir de donnée de forme
    const clientJulien = creerClientTest(adresse);
    const inscriptionJulien = await postJson(clientJulien, CHEMIN_INSCRIPTION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    // Et Sarah, consentement + 70,5 kg et VMA 12 saisis
    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(clientSarah, CHEMIN_INSCRIPTION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    await assurerSession(clientSarah, SARAH);
    const profilSarah = await putJson(clientSarah, CHEMIN_PROFIL, {
      poids: SARAH.poids,
      vma: SARAH.vma,
    });
    expect(profilSarah.statut).toBeGreaterThanOrEqual(200);
    expect(profilSarah.statut).toBeLessThan(300);

    // Quand chacun télécharge l'export
    await assurerSession(clientJulien, JULIEN);
    const exportJulien = await telechargerExport(clientJulien);
    const luJulien = lireFormeExport(exportJulien.corps);

    await assurerSession(clientSarah, SARAH);
    const exportSarah = await telechargerExport(clientSarah);
    const luSarah = lireFormeExport(exportSarah.corps);

    // Alors — les deux exports sont produits (déjà statut 2xx)
    // Et — quatre données de Julien présentes et null
    let presentes = 0;
    let aNull = 0;
    let avecValeur = 0;
    let defautsUtilises = 0;

    for (const champ of CHAMPS_FORME) {
      if (luJulien.presentes[champ]) {
        presentes += 1;
      }
      assertNullStrict(
        champ,
        luJulien.presentes[champ],
        luJulien.forme[champ],
        defautsLus[champ],
        "Julien",
      );
      aNull += 1;
    }

    // Et — âge et taille de Sarah présents et null
    assertNullStrict(
      "age",
      luSarah.presentes.age,
      luSarah.forme.age,
      defautsLus.age,
      "Sarah",
    );
    assertNullStrict(
      "taille",
      luSarah.presentes.taille,
      luSarah.forme.taille,
      defautsLus.taille,
      "Sarah",
    );
    presentes += 2;
    aNull += 2;

    // Et — poids 70,5 et VMA 12 (égale au défaut lu, mais saisie)
    expect(luSarah.presentes.poids).toBe(true);
    expect(luSarah.presentes.vma).toBe(true);
    presentes += 2;

    expect(nombre(luSarah.forme.poids)).toBe(SARAH.poids);
    expect(nombre(luSarah.forme.vma)).toBe(RESULTAT_ATTENDU.vmaSarah);
    expect(nombre(luSarah.forme.vma)).toBe(SARAH.vma);
    expect(nombre(luSarah.forme.vma)).toBe(defautsLus.vma);
    avecValeur += 2;

    // Aucune valeur par défaut (relue) utilisée pour remplir un champ non saisi
    for (const champ of CHAMPS_FORME) {
      const valeurJulien = luJulien.forme[champ];
      if (
        valeurJulien !== null &&
        nombre(valeurJulien) === defautsLus[champ]
      ) {
        defautsUtilises += 1;
      }
    }
    if (nombre(luSarah.forme.age) === defautsLus.age) {
      defautsUtilises += 1;
    }
    if (nombre(luSarah.forme.taille) === defautsLus.taille) {
      defautsUtilises += 1;
    }
    // VMA Sarah = défaut lu est une saisie, pas un remplissage par défaut

    expect(presentes).toBe(RESULTAT_ATTENDU.donneesFormePresentes);
    expect(aNull).toBe(RESULTAT_ATTENDU.donneesNull);
    expect(avecValeur).toBe(RESULTAT_ATTENDU.donneesAvecValeur);
    expect(defautsUtilises).toBe(RESULTAT_ATTENDU.valeursDefautDansExport);
  });
});
