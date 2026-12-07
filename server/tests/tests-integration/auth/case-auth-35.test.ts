/**
 * CASE-AUTH-35 — Données absentes remplacées par des valeurs par défaut signalées
 * (SPEC-AUTH-06 AC-3, R-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * profil de calcul via `appliquerDefautsProfil` (SRV-DOM-038 → SRV-DOM-031),
 * sans lancer de calcul ; défauts fixés puis relus dans les paramètres
 * (SRV-SVC-003, ADR-011 §20 — pas de copie en dur vers le moteur).
 * Hors portée : UI origine (36), calculs CALC, retrait (29), consentement (65).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import {
  appliquerDefautsProfil,
  type ProfilEffectif,
} from "../../../src/domain/calc/index.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2026-06-15T09:00:00.000+04:00";

/** Données CASE-AUTH-35. */
const JULIEN = "julien@exemple.re";
const SARAH = "sarah@exemple.re";
const NADIA = "nadia@exemple.re";
const PAUL = "paul@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Profil par défaut, fixé dans les paramètres du test (exemples du CASE). */
const DEFAUT = Object.freeze({
  age: 40,
  poids: 75,
  taille: 170,
  vma: 12,
} as const);

const PROFIL_PARTIEL = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
} as const);

const VMA_NADIA = 12;
const VMA_PAUL = 14;

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";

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

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown>;
  obtenir?: (cle: string) => Promise<unknown>;
  ecrire?: (cle: string, valeur: unknown) => Promise<unknown>;
  definir?: (cle: string, valeur: unknown) => Promise<unknown>;
};

type ReponseJson = { statut: number; corps: unknown };

type ProfilStocke = {
  age: unknown;
  poids: unknown;
  taille: unknown;
  vma: unknown;
};

async function parseJson(reponse: Response): Promise<ReponseJson> {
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
): Promise<ReponseJson> {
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
): Promise<ReponseJson> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

function valeurAbsenteOuNulle(valeur: unknown): boolean {
  return valeur === null || valeur === undefined;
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

function extraireNombre(brut: unknown): number {
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    return Number(brut);
  }
  if (typeof brut === "object" && brut !== null && "valeur" in brut) {
    return Number(brut.valeur);
  }
  return Number.NaN;
}

/**
 * Lit un paramètre numérique (ADR-011 §20 : paramètres lus, jamais recopiés
 * en dur au moment de la préparation du profil).
 */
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

async function fixerParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
  valeur: number,
): Promise<void> {
  if (serviceParametres) {
    const ecrivain = serviceParametres.ecrire ?? serviceParametres.definir;
    if (ecrivain) {
      await ecrivain.call(serviceParametres, cles[0]!, valeur);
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

  await accesBdd.query(
    `INSERT INTO parametre (cle, domaine, valeur, libelle)
     VALUES ($1, 'CALC', $2::jsonb, $3)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
    [cles[0], JSON.stringify(valeur), `Paramètre par défaut ${cles[0]}`],
  );
}

type ParametresDefautProfil = {
  ageDefaut: number;
  poidsDefaut: number;
  tailleDefaut: number;
  vmaDefaut: number;
};

/** Jeu de défauts lu depuis les paramètres (SRV-SVC-003), pas recopié. */
async function lireParametresDefautProfil(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
): Promise<ParametresDefautProfil> {
  return gelerProfond({
    ageDefaut: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_AGE_DEFAUT,
    ),
    poidsDefaut: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_POIDS_DEFAUT,
    ),
    tailleDefaut: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_TAILLE_DEFAUT,
    ),
    vmaDefaut: await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_VMA_DEFAUT,
    ),
  });
}

async function lireProfilEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<ProfilStocke> {
  const resultat = await accesBdd.query(
    `SELECT p.age, p.poids, p.taille, p.vma
     FROM profil_forme p
     JOIN compte c ON c.id = p.compte_id
     WHERE lower(c.email) = lower($1)`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  return {
    age: ligne?.age ?? null,
    poids: ligne?.poids ?? null,
    taille: ligne?.taille ?? null,
    vma: ligne?.vma ?? null,
  };
}

function compterDonneesEnregistrees(stocke: ProfilStocke): number {
  return CHAMPS_FORME.filter((champ) => !valeurAbsenteOuNulle(stocke[champ]))
    .length;
}

/** Profil utilisé pour les calculs (SRV-DOM-031), sans lancer de calcul. */
function preparerProfilCalcul(
  stocke: ProfilStocke,
  parametres: ParametresDefautProfil,
): ProfilEffectif {
  return appliquerDefautsProfil(
    gelerProfond({
      // Colonnes NUMERIC lues en texte par `pg` : converties en nombres comme
      // le fait le dépôt du profil avant tout calcul.
      profil: {
        age: nombre(stocke.age) ?? null,
        poids: nombre(stocke.poids) ?? null,
        poidsKg: nombre(stocke.poids) ?? null,
        taille: nombre(stocke.taille) ?? null,
        tailleCm: nombre(stocke.taille) ?? null,
        vma: nombre(stocke.vma) ?? null,
      },
      parametres,
    }) as unknown as Parameters<typeof appliquerDefautsProfil>[0],
  );
}

function champsSignalesParDefaut(profil: ProfilEffectif): string[] {
  const parties = [
    ...((profil as { defautsAppliques?: readonly unknown[] })
      .defautsAppliques ?? []),
    ...((profil as { avertissements?: readonly unknown[] }).avertissements ??
      []),
    ...((profil as { trace?: { defautsAppliques?: readonly unknown[] } }).trace
      ?.defautsAppliques ?? []),
  ];
  const texte = JSON.stringify(parties).toLocaleLowerCase("fr-FR");
  const signales: string[] = [];
  for (const champ of CHAMPS_FORME) {
    if (texte.includes(champ)) {
      signales.push(champ);
    }
  }
  return [...new Set(signales)];
}

function valeurEffective(
  profil: ProfilEffectif,
  champ: (typeof CHAMPS_FORME)[number],
): number | undefined {
  const enregistre = profil as unknown as Record<string, unknown>;
  if (champ === "poids") {
    return nombre(enregistre.poids ?? enregistre.poidsKg);
  }
  if (champ === "taille") {
    return nombre(enregistre.taille ?? enregistre.tailleCm);
  }
  return nombre(enregistre[champ]);
}

function assertProfilCalcul(
  profil: ProfilEffectif,
  attendu: {
    age: number;
    poids: number;
    taille: number;
    vma: number;
  },
  champsDefautAttendus: readonly string[],
): void {
  expect(valeurEffective(profil, "age")).toBe(attendu.age);
  expect(valeurEffective(profil, "poids")).toBe(attendu.poids);
  expect(valeurEffective(profil, "taille")).toBe(attendu.taille);
  expect(valeurEffective(profil, "vma")).toBe(attendu.vma);

  const signales = champsSignalesParDefaut(profil);
  expect(signales.sort()).toEqual([...champsDefautAttendus].sort());
}

async function inscrire(
  adresse: string,
  identifiant: string,
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
    identifiant,
    motDePasse: MOT_DE_PASSE,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
  expect(inscription.statut).toBeGreaterThanOrEqual(200);
  expect(inscription.statut).toBeLessThan(300);
  return client;
}

describe("CASE-AUTH-35 — données absentes remplacées et signalées", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    const horloge: Horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;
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

  it("test_CASE_AUTH_35_donnees_absentes_remplacees_et_signalees", async () => {
    // Étant donné — profil par défaut fixé dans les paramètres du test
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

    // Paramètres relus (ADR-011 §20) — pas de copie en dur vers le moteur
    const parametresLus = await lireParametresDefautProfil(
      serviceParametres,
      accesBdd,
    );
    expect(parametresLus.ageDefaut).toBe(DEFAUT.age);
    expect(parametresLus.poidsDefaut).toBe(DEFAUT.poids);
    expect(parametresLus.tailleDefaut).toBe(DEFAUT.taille);
    expect(parametresLus.vmaDefaut).toBe(DEFAUT.vma);

    // Et — quatre utilisateurs, consentement en cours, données du tableau
    const clientJulien = await inscrire(adresse, JULIEN);
    const majJulien = await putJson(clientJulien, CHEMIN_PROFIL, {
      ...PROFIL_PARTIEL,
    });
    expect(majJulien.statut).toBeGreaterThanOrEqual(200);
    expect(majJulien.statut).toBeLessThan(300);

    await inscrire(adresse, SARAH);

    const clientNadia = await inscrire(adresse, NADIA);
    const majNadia = await putJson(clientNadia, CHEMIN_PROFIL, {
      ...PROFIL_PARTIEL,
      vma: VMA_NADIA,
    });
    expect(majNadia.statut).toBeGreaterThanOrEqual(200);
    expect(majNadia.statut).toBeLessThan(300);

    const clientPaul = await inscrire(adresse, PAUL);
    const majPaul = await putJson(clientPaul, CHEMIN_PROFIL, {
      ...PROFIL_PARTIEL,
      vma: VMA_PAUL,
    });
    expect(majPaul.statut).toBeGreaterThanOrEqual(200);
    expect(majPaul.statut).toBeLessThan(300);

    // Quand — le serveur prépare le profil utilisé pour leurs calculs
    const stockeJulien = await lireProfilEnBase(accesBdd, JULIEN);
    const stockeSarah = await lireProfilEnBase(accesBdd, SARAH);
    const stockeNadia = await lireProfilEnBase(accesBdd, NADIA);
    const stockePaul = await lireProfilEnBase(accesBdd, PAUL);

    const calculJulien = preparerProfilCalcul(stockeJulien, parametresLus);
    const calculSarah = preparerProfilCalcul(stockeSarah, parametresLus);
    const calculNadia = preparerProfilCalcul(stockeNadia, parametresLus);
    const calculPaul = preparerProfilCalcul(stockePaul, parametresLus);

    // Alors — Julien : VMA 12 par défaut, seule cette valeur signalée
    assertProfilCalcul(
      calculJulien,
      {
        age: PROFIL_PARTIEL.age,
        poids: PROFIL_PARTIEL.poids,
        taille: PROFIL_PARTIEL.taille,
        vma: DEFAUT.vma,
      },
      ["vma"],
    );

    // Et — Sarah : quatre valeurs par défaut, toutes signalées
    assertProfilCalcul(calculSarah, DEFAUT, [...CHAMPS_FORME]);

    // Et — Nadia : données saisies (VMA 12 = défaut mais saisie), rien signalé
    assertProfilCalcul(
      calculNadia,
      {
        age: PROFIL_PARTIEL.age,
        poids: PROFIL_PARTIEL.poids,
        taille: PROFIL_PARTIEL.taille,
        vma: VMA_NADIA,
      },
      [],
    );

    // Et — Paul : données saisies (VMA 14), rien signalé
    assertProfilCalcul(
      calculPaul,
      {
        age: PROFIL_PARTIEL.age,
        poids: PROFIL_PARTIEL.poids,
        taille: PROFIL_PARTIEL.taille,
        vma: VMA_PAUL,
      },
      [],
    );

    // Valeurs signalées au premier calcul : 1 + 4 + 0 + 0 = 5
    const signalesPremier =
      champsSignalesParDefaut(calculJulien).length +
      champsSignalesParDefaut(calculSarah).length +
      champsSignalesParDefaut(calculNadia).length +
      champsSignalesParDefaut(calculPaul).length;
    expect(signalesPremier).toBe(5);

    // Quand — Paul efface sa VMA et le serveur prépare de nouveau son profil
    const effaceVma = await putJson(clientPaul, CHEMIN_PROFIL, { vma: null });
    expect(effaceVma.statut).toBeGreaterThanOrEqual(200);
    expect(effaceVma.statut).toBeLessThan(300);

    const stockePaulApres = await lireProfilEnBase(accesBdd, PAUL);
    expect(valeurAbsenteOuNulle(stockePaulApres.vma)).toBe(true);
    expect(nombre(stockePaulApres.age)).toBe(PROFIL_PARTIEL.age);
    expect(nombre(stockePaulApres.poids)).toBe(PROFIL_PARTIEL.poids);
    expect(nombre(stockePaulApres.taille)).toBe(PROFIL_PARTIEL.taille);

    const calculPaulApres = preparerProfilCalcul(
      stockePaulApres,
      parametresLus,
    );

    // Alors — VMA 12 par défaut pour Paul, seule cette valeur signalée
    assertProfilCalcul(
      calculPaulApres,
      {
        age: PROFIL_PARTIEL.age,
        poids: PROFIL_PARTIEL.poids,
        taille: PROFIL_PARTIEL.taille,
        vma: DEFAUT.vma,
      },
      ["vma"],
    );
    expect(champsSignalesParDefaut(calculPaulApres)).toHaveLength(1);

    // Et — aucune valeur par défaut enregistrée comme donnée saisie
    const stockeJulienFinal = await lireProfilEnBase(accesBdd, JULIEN);
    const stockeSarahFinal = await lireProfilEnBase(accesBdd, SARAH);
    const stockeNadiaFinal = await lireProfilEnBase(accesBdd, NADIA);
    const stockePaulFinal = await lireProfilEnBase(accesBdd, PAUL);

    expect(valeurAbsenteOuNulle(stockeJulienFinal.vma)).toBe(true);
    expect(compterDonneesEnregistrees(stockeJulienFinal)).toBe(3);

    for (const champ of CHAMPS_FORME) {
      expect(valeurAbsenteOuNulle(stockeSarahFinal[champ])).toBe(true);
    }
    expect(compterDonneesEnregistrees(stockeSarahFinal)).toBe(0);

    expect(nombre(stockeNadiaFinal.vma)).toBe(VMA_NADIA);
    expect(compterDonneesEnregistrees(stockeNadiaFinal)).toBe(4);

    expect(valeurAbsenteOuNulle(stockePaulFinal.vma)).toBe(true);
    expect(compterDonneesEnregistrees(stockePaulFinal)).toBe(3);

    // Données enregistrées à la fin : 3 + 0 + 4 + 3 = 10
    expect(
      compterDonneesEnregistrees(stockeJulienFinal) +
        compterDonneesEnregistrees(stockeSarahFinal) +
        compterDonneesEnregistrees(stockeNadiaFinal) +
        compterDonneesEnregistrees(stockePaulFinal),
    ).toBe(10);
  });
});
