/**
 * Socle partagé des utilitaires d'intégration (`ADR-011` points 2 et 6) :
 * URL de la base `db-test`, migrations jouées une fois par processus et
 * « graine » propre à chaque accès (paramètres métier, sources du catalogue)
 * réappliquée après chaque remise à zéro.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { executerMigrations } from "../../src/libs/db/migration-runner.lib.js";
import type { ExecuteurRequetes } from "../../src/types/database.types.js";

/** Racine du workspace `server/`. */
export const RACINE_SERVEUR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** URL de la base de test (`docker compose --profile test`, port 5433). */
export const URL_BASE_TEST =
  process.env["TEST_DATABASE_URL"] ??
  "postgres://meteosport:changeme@localhost:5433/meteosport_test";

/** Tables de référence remplies par la migration initiale (jamais vidées). */
const TABLES_CONSERVEES: ReadonlySet<string> = new Set([
  "role",
  "sport",
  "pgmigrations",
  "spatial_ref_sys",
]);

/** Ligne de paramètre à semer (`parametre`). */
interface ParametreGraine {
  readonly cle: string;
  readonly domaine: string;
  readonly valeur: unknown;
  readonly unite: string | null;
  readonly borneMin: number | null;
  readonly borneMax: number | null;
  readonly libelle: string;
}

/** Graine propre à un accès : réappliquée après chaque remise à zéro. */
export interface GraineBaseTest {
  readonly parametres: Readonly<Record<string, unknown>>;
  readonly sources: readonly string[];
}

/**
 * Exécuteur minimal accepté par les utilitaires : les tests typent souvent
 * l'accès à la base localement (`query` seul) ; à l'exécution c'est toujours
 * l'accès renvoyé par `creerDependancesTest`.
 */
export interface ExecuteurTest {
  query(texte: string, valeurs?: readonly unknown[]): Promise<unknown>;
}

/**
 * Vue typée d'un exécuteur de test.
 *
 * @param acces - Exécuteur fourni par le test.
 * @returns Le même objet, typé comme exécuteur applicatif.
 */
export function commeExecuteur(acces: ExecuteurTest): ExecuteurRequetes {
  return acces as unknown as ExecuteurRequetes;
}

const graines = new WeakMap<ExecuteurTest, GraineBaseTest>();
let migrations: Promise<unknown> | null = null;

/**
 * Associe une graine à un accès (et à l'accès sous-jacent qu'il enveloppe).
 *
 * @param acces - Accès concernés.
 * @param graine - Graine à réappliquer.
 */
export function enregistrerGraine(
  acces: readonly ExecuteurTest[],
  graine: GraineBaseTest,
): void {
  for (const a of acces) {
    graines.set(a, graine);
  }
}

/**
 * Applique les migrations sur la base de test, une seule fois par processus.
 *
 * @returns Promesse résolue quand le schéma est à jour.
 */
export function assurerSchema(): Promise<unknown> {
  migrations ??= executerMigrations({
    urlConnexion: URL_BASE_TEST,
    dossierMigrations: path.join(RACINE_SERVEUR, "migrations"),
  });
  return migrations;
}

/** Domaine `parametre.domaine` déduit du préfixe d'une clé de test. */
function domaineDeCle(cle: string): string {
  const prefixe = cle.split(".")[0] ?? "";
  if (["CALC", "GPX", "METEO", "TRAIL", "AUTH"].includes(prefixe)) {
    return prefixe;
  }
  if (/session|connexion|blocage|reinitialisation/u.test(cle)) {
    return "AUTH";
  }
  if (/gpx|trace/u.test(cle)) {
    return "GPX";
  }
  if (/^(age_max|pluies|clarte|quotas)\b/u.test(cle)) {
    return "METEO";
  }
  if (/^(vma|vitesse|comparateur)\b/u.test(cle)) {
    return "CALC";
  }
  return "TRAIL";
}

/**
 * Clés du catalogue (`parameter-catalog.config.ts`) dont une clé de test est
 * l'alias direct ; la valeur est convertie dans l'unité du catalogue.
 */
const EQUIVALENCES_CATALOGUE: Readonly<
  Record<
    string,
    | { readonly cle: string; readonly facteur: number }
    | readonly { readonly cle: string; readonly facteur: number }[]
  >
> = Object.freeze({
  // Conservation des pluies, en heures dans le catalogue.
  "pluies.duree_conservation": {
    cle: "METEO.duree_conservation_pluies_h",
    facteur: 1,
  },
  // Verdict et clarté partagent la fenêtre des pluies récentes (SPEC-METEO-05).
  "verdict.periode_pluie_heures": {
    cle: "CALC.fenetre_pluies_recentes_h",
    facteur: 1,
  },
  "clarte.periode_heures": {
    cle: "CALC.fenetre_pluies_recentes_h",
    facteur: 1,
  },
  // Fraction de VMA (0,5) → pourcentage d'allure, randonnée comme trail.
  "vitesse.facteur_vma": [
    { cle: "CALC.pourcentage_vma_allure_randonnee", facteur: 100 },
    { cle: "CALC.pourcentage_vma_allure_trail", facteur: 100 },
  ],
  "age_max.previsions": { cle: "METEO.age_max_previsions_h", facteur: 1 },
  "age_max.marines": { cle: "METEO.age_max_marines_h", facteur: 1 },
  "age_max.vigilances": { cle: "METEO.age_max_vigilances_min", facteur: 60 },
  "age_max.etat_sentiers": { cle: "METEO.age_max_etat_sentiers_h", facteur: 1 },
  // Âge maximal des points d'eau en heures → paramètre du catalogue en jours.
  "age_max.points_eau": {
    cle: "REF.age_max_source_points_eau_j",
    facteur: 1 / 24,
  },
  "vma.defaut_kmh": { cle: "CALC.vma_defaut_kmh", facteur: 1 },
  "comparateur.seuil_equivalence_r12": {
    cle: "COMP.seuil_equivalence_r12",
    facteur: 1,
  },
  "comparateur.rayon_proches_km": { cle: "COMP.rayon_proches_km", facteur: 1 },
  seuil_echecs_connexion: { cle: "AUTH.seuil_echecs_connexion", facteur: 1 },
  duree_blocage_minutes: { cle: "AUTH.duree_blocage_min", facteur: 1 },
  duree_inactivite_session_jours: {
    cle: "AUTH.duree_inactivite_session_j",
    facteur: 1,
  },
});

/** Lit `data/parametres-initiaux.json` (jeu de production). */
function parametresInitiaux(): readonly ParametreGraine[] {
  const brut = JSON.parse(
    fs.readFileSync(
      path.join(RACINE_SERVEUR, "data/parametres-initiaux.json"),
      "utf8",
    ),
  ) as {
    readonly parametres: readonly {
      readonly cle: string;
      readonly domaine: string;
      readonly valeur: unknown;
      readonly unite?: string | null;
      readonly borneMin?: number | null;
      readonly borneMax?: number | null;
      readonly libelle: string;
    }[];
  };
  return brut.parametres.map((p) => ({
    cle: p.cle,
    domaine: p.domaine,
    valeur: p.valeur,
    unite: p.unite ?? null,
    borneMin: p.borneMin ?? null,
    borneMax: p.borneMax ?? null,
    libelle: p.libelle,
  }));
}

/**
 * Écrit (ou remplace) une ligne de paramètre.
 *
 * @param acces - Exécuteur.
 * @param p - Paramètre.
 * @param ecraser - Remplace la valeur existante (sinon la conserve).
 */
async function ecrireParametre(
  acces: ExecuteurRequetes,
  p: ParametreGraine,
  ecraser: boolean,
): Promise<void> {
  const conflit = ecraser
    ? "DO UPDATE SET valeur = EXCLUDED.valeur"
    : "DO NOTHING";
  await acces.query(
    `INSERT INTO parametre (cle, domaine, valeur, unite, borne_min, borne_max, libelle)
     VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
     ON CONFLICT (cle) ${conflit}`,
    [
      p.cle,
      p.domaine,
      JSON.stringify(p.valeur),
      p.unite,
      p.borneMin,
      p.borneMax,
      p.libelle,
    ],
  );
}

/**
 * Sème le jeu de paramètres initial, les surcharges du test (clé de test et
 * clé équivalente du catalogue) et les sources du catalogue de test.
 *
 * Sur une base déjà en service (relance d'application), le jeu initial ne
 * remplace pas les valeurs existantes ; les surcharges du test, si.
 *
 * @param acces - Exécuteur.
 * @param graine - Graine du test, si enregistrée.
 * @param apresRemiseAZero - `true` juste après `viderTables`.
 */
export async function semerBase(
  acces: ExecuteurRequetes,
  graine: GraineBaseTest | undefined,
  apresRemiseAZero = true,
): Promise<void> {
  const initiaux = parametresInitiaux();
  for (const p of initiaux) {
    await ecrireParametre(acces, p, apresRemiseAZero);
  }
  for (const [cle, valeur] of Object.entries(graine?.parametres ?? {})) {
    await ecrireParametre(
      acces,
      {
        cle,
        domaine: domaineDeCle(cle),
        valeur,
        unite: null,
        borneMin: null,
        borneMax: null,
        libelle: `Paramètre de test ${cle}`,
      },
      true,
    );
    const equivalences = [EQUIVALENCES_CATALOGUE[cle] ?? []].flat();
    for (const equivalence of equivalences) {
      const initial = initiaux.find((p) => p.cle === equivalence.cle);
      if (initial !== undefined && typeof valeur === "number") {
        await ecrireParametre(
          acces,
          { ...initial, valeur: valeur * equivalence.facteur },
          true,
        );
      }
    }
  }
  for (const code of graine?.sources ?? []) {
    await acces.query(
      `INSERT INTO source (code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite)
       VALUES ($1, 'Source simulée', 'Données de test', 'horaire', NULL, 'usage test', 'double de test')
       ON CONFLICT (code_source) DO NOTHING`,
      [code],
    );
  }
}

/**
 * Lit la graine associée à un accès.
 *
 * @param acces - Accès (enveloppé ou non).
 * @returns La graine, si enregistrée.
 */
export function lireGraine(acces: ExecuteurTest): GraineBaseTest | undefined {
  return graines.get(acces);
}

/**
 * Vide toutes les tables applicatives (hors tables de référence).
 *
 * @param acces - Accès à la base.
 */
export async function viderTables(executeur: ExecuteurTest): Promise<void> {
  const acces = commeExecuteur(executeur);
  const { rows } = await acces.query<{ readonly tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  const tables = rows
    .map((r) => r.tablename)
    .filter((t) => !TABLES_CONSERVEES.has(t))
    .map((t) => `"${t}"`);
  if (tables.length > 0) {
    await acces.query(`TRUNCATE ${tables.join(", ")} RESTART IDENTITY CASCADE`);
  }
}
