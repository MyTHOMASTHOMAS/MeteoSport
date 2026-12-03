/**
 * [SRV-SVC-002] Chargement et validation des tables de règles au démarrage
 * (`SPEC-CALC-08`, `ADR-008`, `R-05`) : une table absente ou invalide empêche
 * le démarrage. Les seuils viennent des JSON de `server/data/regles/`.
 *
 * @packageDocumentation
 */
import {
  schemaTableBaremePeche,
  schemaTableComparateur,
  schemaTableEquipement,
  schemaTableRavitaillement,
  schemaTableTempsParcours,
  schemaTableVerdict,
  type TableBaremePeche,
  type TableComparateur,
  type TableEquipement,
  type TableRavitaillement,
  type TableTempsParcours,
  type TableVerdict,
} from "../../config/index.js";
import type { AppConfig, TablesRegles } from "../../types/app-config.types.js";
import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";

/** Tables de règles complètes (en-têtes + contenu métier). */
export interface TablesReglesCompletes extends TablesRegles {
  readonly verdict: TableVerdict;
  readonly equipement: TableEquipement;
  readonly tempsParcours: TableTempsParcours;
  readonly ravitaillement: TableRavitaillement;
  readonly baremePeche: TableBaremePeche;
  readonly comparateur: TableComparateur;
}

/** Dépendances du chargement des tables de règles. */
export interface DependancesTablesRegles {
  /** Lecteur des fichiers JSON. */
  readonly lecteurDonnees: LecteurDonneesDemarrage;
  /** Dossier des tables (`reglages.chemins.tablesRegles`). */
  readonly dossierTables: string;
}

/**
 * Joint un dossier et un nom de fichier sans module `path` (services hors I/O).
 *
 * @param dossier - Dossier de base.
 * @param fichier - Nom du fichier.
 * @returns Le chemin concaténé.
 */
function joindreChemin(dossier: string, fichier: string): string {
  if (dossier.endsWith("/") || dossier.endsWith("\\")) {
    return `${dossier}${fichier}`;
  }
  return `${dossier}/${fichier}`;
}

/**
 * Extrait le motif d'une erreur Zod pour une table.
 *
 * @param nomTable - Nom logique de la table.
 * @param erreur - Erreur Zod.
 * @returns Le motif de refus.
 */
function motifTable(
  nomTable: string,
  erreur: { readonly issues: readonly { readonly message: string }[] },
): string {
  const details = erreur.issues.map((i) => i.message).join(" ; ");
  return `Table de règles « ${nomTable} » invalide : ${details}.`;
}

/**
 * Charge et valide une table de règles depuis un fichier JSON.
 *
 * @param lecteur - Lecteur de fichiers.
 * @param chemin - Chemin du JSON.
 * @param nom - Nom logique.
 * @param schema - Schéma Zod de la table.
 * @returns La table validée.
 * @throws {Error} Si le fichier est illisible ou invalide.
 */
async function chargerUneTable<T>(
  lecteur: LecteurDonneesDemarrage,
  chemin: string,
  nom: string,
  schema: {
    safeParse: (
      v: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: readonly { message: string }[] } };
  },
): Promise<T> {
  let brut: unknown;
  try {
    brut = await lecteur.lireFichierJson(chemin);
  } catch (cause: unknown) {
    const detail = cause instanceof Error ? cause.message : "fichier illisible";
    throw new Error(
      `Table de règles « ${nom} » illisible (${chemin}) : ${detail}.`,
    );
  }
  const analyse = schema.safeParse(brut);
  if (!analyse.success) {
    throw new Error(motifTable(nom, analyse.error));
  }
  return analyse.data;
}

/**
 * Charge et valide toutes les tables de règles au démarrage.
 *
 * @param dependances - Lecteur et dossier des tables.
 * @returns Les tables figées, prêtes à injecter dans `AppConfig`.
 * @throws {Error} Dès qu'une table est absente ou invalide.
 */
export async function chargerTablesRegles(
  dependances: DependancesTablesRegles,
): Promise<TablesReglesCompletes> {
  const { lecteurDonnees, dossierTables } = dependances;
  const verdict = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "verdict.json"),
    "verdict",
    schemaTableVerdict,
  );
  const equipement = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "equipement.json"),
    "equipement",
    schemaTableEquipement,
  );
  const tempsParcours = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "temps-parcours.json"),
    "tempsParcours",
    schemaTableTempsParcours,
  );
  const ravitaillement = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "ravitaillement.json"),
    "ravitaillement",
    schemaTableRavitaillement,
  );
  const baremePeche = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "bareme-peche.json"),
    "baremePeche",
    schemaTableBaremePeche,
  );
  const comparateur = await chargerUneTable(
    lecteurDonnees,
    joindreChemin(dossierTables, "comparateur.json"),
    "comparateur",
    schemaTableComparateur,
  );
  return Object.freeze({
    verdict,
    equipement,
    tempsParcours,
    ravitaillement,
    baremePeche,
    comparateur,
  });
}

/**
 * Remplace les tables de règles d'une configuration technique figée.
 *
 * @param config - Configuration issue de SRV-SVC-001.
 * @param tables - Tables validées.
 * @returns Une nouvelle `AppConfig` figée.
 */
export function avecTablesRegles<T extends TablesRegles>(
  config: Readonly<{
    readonly reglages: AppConfig["reglages"];
    readonly quotas: AppConfig["quotas"];
    readonly decoupageMeteo: AppConfig["decoupageMeteo"];
  }>,
  tables: T,
): AppConfig<T> {
  return Object.freeze({
    reglages: config.reglages,
    quotas: config.quotas,
    decoupageMeteo: config.decoupageMeteo,
    tablesRegles: tables,
  });
}
