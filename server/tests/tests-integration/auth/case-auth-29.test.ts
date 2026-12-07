/**
 * CASE-AUTH-29 — Retrait du consentement : données effacées et valeurs par défaut
 * (SPEC-AUTH-05 AC-3, REQ-019, R-13, R-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * retrait `DELETE /api/moi/consentement` (SRV-CTL-002 / SRV-SVC-012) ;
 * profil de calcul via `appliquerDefautsProfil` (SRV-DOM-038 → SRV-DOM-031) ;
 * défauts fixés dans les paramètres (SRV-SVC-003). Dates hors portée
 * (`CASE-AUTH-30`, `CASE-AUTH-32`).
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

/** Données CASE-AUTH-29. */
const JULIEN = "julien@exemple.re";
const SARAH = "sarah@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

/** Profil par défaut, fixé dans les paramètres du test (≠ Julien). */
const DEFAUT = Object.freeze({
  age: 40,
  poids: 75,
  taille: 170,
  vma: 12,
} as const);

/** Profil de Julien avant le retrait. */
const PROFIL_JULIEN = Object.freeze({
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);

/** Nouvelle saisie de Julien après le nouveau consentement. */
const VMA_NOUVELLE = 15;

/** Décimales témoins à chercher dans toutes les tables après retrait. */
const TEMOINS_JULIEN = Object.freeze([71.9, 178.4, 17.3] as const);

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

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

async function deleteJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "DELETE" }));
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

async function fixerParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
  valeur: number,
): Promise<void> {
  const clePrincipale = cles[0];
  if (!clePrincipale) {
    throw new Error("liste de clés de paramètre vide");
  }

  if (serviceParametres) {
    const ecrivain = serviceParametres.ecrire ?? serviceParametres.definir;
    if (ecrivain) {
      await ecrivain.call(serviceParametres, clePrincipale, valeur);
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
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
    [
      clePrincipale,
      "CALC",
      JSON.stringify(valeur),
      `Valeur par défaut (${clePrincipale})`,
    ],
  );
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

function parametresDefaut() {
  return gelerProfond({
    ageDefaut: DEFAUT.age,
    poidsDefaut: DEFAUT.poids,
    tailleDefaut: DEFAUT.taille,
    vmaDefaut: DEFAUT.vma,
  });
}

/**
 * Profil utilisé pour les calculs (SRV-DOM-031), sans lancer de calcul.
 */
function preparerProfilCalcul(stocke: ProfilStocke): ProfilEffectif {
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
      parametres: parametresDefaut(),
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
    if (texte.includes(champ) || (champ === "vma" && texte.includes("vma"))) {
      signales.push(champ);
    }
  }
  // Dédoublonnage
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

async function aucuneDonneeDeForme(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  const stocke = await lireProfilEnBase(accesBdd, identifiant);
  for (const champ of CHAMPS_FORME) {
    expect(
      valeurAbsenteOuNulle(stocke[champ]),
      `${identifiant} : « ${champ} » doit être effacé (pas seulement masqué)`,
    ).toBe(true);
  }
}

/**
 * Cherche les décimales témoins dans toutes les tables (revue CASE-AUTH-29).
 */
async function compterTemoinsEnBase(
  accesBdd: AccesBdd,
  temoins: readonly number[],
): Promise<number> {
  const colonnes = await accesBdd.query(
    `SELECT table_name, column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       -- Tables d'une extension (PostGIS : spatial_ref_sys…) : catalogue
       -- technique installé avec la base, sans donnée de l'application.
       AND table_name NOT IN (
         SELECT c.relname
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_depend d ON d.objid = c.oid AND d.deptype = 'e'
         WHERE n.nspname = 'public'
       )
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
         'decimal'
       )
     ORDER BY table_name, column_name`,
  );

  let occurrences = 0;
  for (const colonne of colonnes.rows) {
    const table = String(colonne.table_name);
    const champ = String(colonne.column_name);
    const type = String(colonne.data_type);

    for (const temoin of temoins) {
      const resultat =
        type === "numeric" ||
        type === "double precision" ||
        type === "real" ||
        type === "decimal"
          ? await accesBdd.query(
              `SELECT COUNT(*)::int AS total
               FROM "${table}"
               WHERE CAST("${champ}" AS double precision) = $1`,
              [temoin],
            )
          : await accesBdd.query(
              `SELECT COUNT(*)::int AS total
               FROM "${table}"
               WHERE CAST("${champ}" AS text) LIKE $1
                  OR CAST("${champ}" AS text) LIKE $2`,
              [`%${temoin}%`, `%${String(temoin).replace(".", ",")}%`],
            );
      const total = resultat.rows[0]?.total;
      occurrences += typeof total === "number" ? total : Number(total ?? 0);
    }
  }
  return occurrences;
}

async function inscrire(
  adresse: string,
  identifiant: string,
  consentement: boolean,
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
    identifiant,
    motDePasse: MOT_DE_PASSE,
    attestationAge: true,
    acceptationCgu: true,
    consentement,
    classementSports: CLASSEMENT_SPORTS,
  });
  expect(inscription.statut).toBeGreaterThanOrEqual(200);
  expect(inscription.statut).toBeLessThan(300);
  return client;
}

describe("CASE-AUTH-29 — retrait : effacement et valeurs par défaut", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    horloge = {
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

  it("test_CASE_AUTH_29_retrait_efface_donnees_et_retablit_defauts", async () => {
    // Étant donné — profil par défaut fixé dans les paramètres (≠ Julien)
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

    // Et — Julien : consentement + profil saisi
    const clientJulien = await inscrire(adresse, JULIEN, true);
    const majJulien = await putJson(clientJulien, CHEMIN_PROFIL, PROFIL_JULIEN);
    expect(majJulien.statut).toBeGreaterThanOrEqual(200);
    expect(majJulien.statut).toBeLessThan(300);

    const stockeJulienAvant = await lireProfilEnBase(accesBdd, JULIEN);
    expect(nombre(stockeJulienAvant.age)).toBe(PROFIL_JULIEN.age);
    expect(nombre(stockeJulienAvant.poids)).toBe(PROFIL_JULIEN.poids);
    expect(nombre(stockeJulienAvant.taille)).toBe(PROFIL_JULIEN.taille);
    expect(nombre(stockeJulienAvant.vma)).toBe(PROFIL_JULIEN.vma);

    const calculJulienAvant = preparerProfilCalcul(stockeJulienAvant);
    assertProfilCalcul(calculJulienAvant, PROFIL_JULIEN, []);

    // Et — Sarah : consentement sans donnée saisie
    const clientSarah = await inscrire(adresse, SARAH, true);
    await aucuneDonneeDeForme(accesBdd, SARAH);
    const stockeSarahAvant = await lireProfilEnBase(accesBdd, SARAH);
    const calculSarahAvant = preparerProfilCalcul(stockeSarahAvant);
    assertProfilCalcul(calculSarahAvant, DEFAUT, [...CHAMPS_FORME]);

    // ——— Retrait ———
    // Quand — Julien et Sarah retirent leur consentement
    const retraitJulien = await deleteJson(clientJulien, CHEMIN_CONSENTEMENT);
    expect(retraitJulien.statut).toBeGreaterThanOrEqual(200);
    expect(retraitJulien.statut).toBeLessThan(300);
    const retraitSarah = await deleteJson(clientSarah, CHEMIN_CONSENTEMENT);
    expect(retraitSarah.statut).toBeGreaterThanOrEqual(200);
    expect(retraitSarah.statut).toBeLessThan(300);

    // Alors — aucune donnée de forme enregistrée (0 sur 8)
    await aucuneDonneeDeForme(accesBdd, JULIEN);
    await aucuneDonneeDeForme(accesBdd, SARAH);

    // Et — anciennes valeurs de Julien effacées de la base (pas masquées)
    expect(await compterTemoinsEnBase(accesBdd, TEMOINS_JULIEN)).toBe(0);

    // Et — profil de calcul = défauts, toutes signalées (8 sur 8)
    const stockeJulienApres = await lireProfilEnBase(accesBdd, JULIEN);
    const calculJulienApres = preparerProfilCalcul(stockeJulienApres);
    assertProfilCalcul(calculJulienApres, DEFAUT, [...CHAMPS_FORME]);

    const stockeSarahApres = await lireProfilEnBase(accesBdd, SARAH);
    const calculSarahApres = preparerProfilCalcul(stockeSarahApres);
    assertProfilCalcul(calculSarahApres, DEFAUT, [...CHAMPS_FORME]);

    // Et — profil de calcul de Sarah identique avant / après (cas limite 3)
    expect(valeurEffective(calculSarahAvant, "age")).toBe(
      valeurEffective(calculSarahApres, "age"),
    );
    expect(valeurEffective(calculSarahAvant, "poids")).toBe(
      valeurEffective(calculSarahApres, "poids"),
    );
    expect(valeurEffective(calculSarahAvant, "taille")).toBe(
      valeurEffective(calculSarahApres, "taille"),
    );
    expect(valeurEffective(calculSarahAvant, "vma")).toBe(
      valeurEffective(calculSarahApres, "vma"),
    );
    expect(champsSignalesParDefaut(calculSarahAvant).sort()).toEqual(
      champsSignalesParDefaut(calculSarahApres).sort(),
    );

    // ——— Nouveau consentement de Julien ———
    // Quand — Julien donne de nouveau son consentement
    const nouvelAccord = await putJson(clientJulien, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });
    expect(nouvelAccord.statut).toBeGreaterThanOrEqual(200);
    expect(nouvelAccord.statut).toBeLessThan(300);

    // Alors — aucune des anciennes valeurs ne revient (0 sur 4)
    await aucuneDonneeDeForme(accesBdd, JULIEN);
    expect(await compterTemoinsEnBase(accesBdd, TEMOINS_JULIEN)).toBe(0);
    assertProfilCalcul(
      preparerProfilCalcul(await lireProfilEnBase(accesBdd, JULIEN)),
      DEFAUT,
      [...CHAMPS_FORME],
    );

    // Quand — il enregistre seulement une VMA de 15 km/h
    const saisieVma = await putJson(clientJulien, CHEMIN_PROFIL, {
      vma: VMA_NOUVELLE,
    });
    expect(saisieVma.statut).toBeGreaterThanOrEqual(200);
    expect(saisieVma.statut).toBeLessThan(300);

    // Alors — 1 sur 4 enregistrée ; calcul 40 / 75 / 170 / 15 ; 3 défauts signalés
    const stockeFinal = await lireProfilEnBase(accesBdd, JULIEN);
    expect(valeurAbsenteOuNulle(stockeFinal.age)).toBe(true);
    expect(valeurAbsenteOuNulle(stockeFinal.poids)).toBe(true);
    expect(valeurAbsenteOuNulle(stockeFinal.taille)).toBe(true);
    expect(nombre(stockeFinal.vma)).toBe(VMA_NOUVELLE);

    assertProfilCalcul(
      preparerProfilCalcul(stockeFinal),
      {
        age: DEFAUT.age,
        poids: DEFAUT.poids,
        taille: DEFAUT.taille,
        vma: VMA_NOUVELLE,
      },
      ["age", "poids", "taille"],
    );
  });
});
