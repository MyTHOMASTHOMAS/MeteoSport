/**
 * [SRV-SVC-001] Configuration technique validée au démarrage (`SPEC-ARCH-04`,
 * `SPEC-ARCH-05`, `SPEC-METEO-02`, `ADR-003`) : lecture brute injectée
 * (`LecteurDonneesDemarrage`), validation Zod (`config/`), contrôle de
 * chevauchement (`domain/meteo`), signalement non bloquant des zones
 * référencées mais absentes (`domain/referential`). Configuration figée.
 *
 * @packageDocumentation
 */
import {
  calculerQuotasSources,
  schemaDecoupageMeteo,
  schemaEnvironnement,
  type ConfigurationEnvironnement,
} from "../../config/index.js";
import {
  listerChevauchementsZones,
  type ZoneMeteo,
} from "../../domain/meteo/index.js";
import type { ReferenceZoneAbsente } from "../../domain/referential/index.js";
import { echec, succes, type Resultat } from "../../utils/result.utils.js";
import type { AppConfig, TablesRegles } from "../../types/app-config.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";
import type { Journaliseur, NiveauJournal } from "../../types/logger.types.js";

import {
  detecterReferencesOrphelines,
  signalerOrphelines,
} from "./startup-config-orphan.service.js";
import {
  figerDecoupage,
  motifChevauchement,
  zonesDepuisDecoupage,
} from "./startup-config-zones.service.js";

/** Dépendances injectées du chargement de configuration. */
export interface DependancesConfigurationDemarrage {
  /** Lecteur d'environnement et de fichiers (port SRV-TYP-013). */
  readonly lecteurDonnees: LecteurDonneesDemarrage;
  /** Accès BDD optionnel pour le signalement des références orphelines. */
  readonly accesBdd?: AccesBdd | Pick<AccesBdd, "query">;
  /** Journaliseur optionnel (signalements non bloquants). */
  readonly journaliseur?: Journaliseur;
}

/** Succès de démarrage : configuration figée et signalements éventuels. */
export interface ConfigurationDemarrageOk {
  /** Discriminant. */
  readonly ok: true;
  /** Configuration technique figée. */
  readonly config: AppConfig;
  /** Références orphelines signalées (démarrage non bloqué). */
  readonly signalements: readonly ReferenceZoneAbsente[];
}

/** En-têtes minimaux ; tables complètes chargées par SRV-SVC-002. */
const TABLES_REGLES_EN_ATTENTE: TablesRegles = Object.freeze({
  verdict: enTeteAttente("verdict"),
  equipement: enTeteAttente("equipement"),
  tempsParcours: enTeteAttente("temps-parcours"),
  ravitaillement: enTeteAttente("ravitaillement"),
  baremePeche: enTeteAttente("bareme-peche"),
  comparateur: enTeteAttente("comparateur"),
});

/**
 * Construit un en-tête de table en attente de chargement.
 *
 * @param identifiant - Identifiant de la table.
 * @returns L'en-tête figé.
 */
function enTeteAttente(identifiant: string): TablesRegles[keyof TablesRegles] {
  return Object.freeze({
    identifiant,
    version: "en-attente",
    referencePublique: "chargement SRV-SVC-002",
    dateValidationClient: null,
  });
}

/**
 * Extrait un motif lisible d'une erreur Zod (nomme la variable / le champ).
 *
 * @param erreur - Erreur Zod.
 * @returns Le premier motif, ou un message générique.
 */
function motifZod(erreur: {
  readonly issues: readonly {
    readonly message: string;
    readonly path: PropertyKey[];
  }[];
}): string {
  const premier = erreur.issues[0];
  if (premier === undefined) {
    return "Configuration invalide.";
  }
  const chemin = premier.path
    .map(String)
    .filter((c) => c.length > 0)
    .join(".");
  if (chemin.length === 0) {
    return premier.message;
  }
  if (premier.message.toLowerCase().includes(chemin.toLowerCase())) {
    return premier.message;
  }
  return `${premier.message} (${chemin})`;
}

/**
 * Valide l'environnement brut.
 *
 * @param brut - Variables d'environnement brutes.
 * @returns La configuration environnement ou un motif.
 */
function validerEnvironnement(
  brut: Readonly<Record<string, string | undefined>>,
): Resultat<ConfigurationEnvironnement, string> {
  const analyse = schemaEnvironnement.safeParse(brut);
  if (!analyse.success) {
    return echec(motifZod(analyse.error));
  }
  return succes(analyse.data);
}

/**
 * Lit et valide le découpage GeoJSON, puis détecte les chevauchements.
 *
 * @param lecteur - Lecteur de fichiers.
 * @param chemin - Chemin du GeoJSON.
 * @returns Zones + découpage figé, ou motif.
 */
async function chargerDecoupage(
  lecteur: LecteurDonneesDemarrage,
  chemin: string,
): Promise<
  Resultat<
    {
      zones: readonly ZoneMeteo[];
      decoupage: AppConfig["decoupageMeteo"];
    },
    string
  >
> {
  let brut: unknown;
  try {
    brut = await lecteur.lireFichierJson(chemin);
  } catch (cause: unknown) {
    const detail = cause instanceof Error ? cause.message : "fichier illisible";
    return echec(`Découpage météo illisible (${chemin}) : ${detail}.`);
  }
  const analyse = schemaDecoupageMeteo.safeParse(brut);
  if (!analyse.success) {
    return echec(motifZod(analyse.error));
  }
  const zones = zonesDepuisDecoupage(analyse.data);
  const paires = listerChevauchementsZones(zones);
  if (paires.length > 0) {
    return echec(motifChevauchement(paires));
  }
  return succes({
    zones,
    decoupage: figerDecoupage(analyse.data),
  });
}

/**
 * Assemble la configuration technique figée.
 *
 * @param env - Environnement validé.
 * @param decoupage - Découpage figé.
 * @returns `AppConfig` figé (tables en attente de SRV-SVC-002).
 */
function assemblerConfig(
  env: ConfigurationEnvironnement,
  decoupage: AppConfig["decoupageMeteo"],
): AppConfig {
  const niveau = env.reglages.niveauJournal;
  const niveauJournal: NiveauJournal = niveau === "silent" ? "info" : niveau;
  return Object.freeze({
    reglages: Object.freeze({
      ...env.reglages,
      niveauJournal,
      smtp: Object.freeze({ ...env.reglages.smtp }),
      ia: Object.freeze({ ...env.reglages.ia }),
      chemins: Object.freeze({ ...env.reglages.chemins }),
    }),
    quotas: calculerQuotasSources(env.quotas),
    decoupageMeteo: decoupage,
    tablesRegles: TABLES_REGLES_EN_ATTENTE,
  });
}

/**
 * Charge et valide la configuration technique au démarrage.
 *
 * @param dependances - Lecteur, accès BDD et journaliseur injectés.
 * @returns La configuration figée (`ok: true`) avec signalements éventuels.
 * @throws {Error} Si la configuration est invalide ou si des zones se chevauchent.
 */
export async function chargerConfigurationDemarrage(
  dependances: DependancesConfigurationDemarrage,
): Promise<ConfigurationDemarrageOk> {
  const envBrut = dependances.lecteurDonnees.lireEnvironnementBrut();
  const env = validerEnvironnement(envBrut);
  if (!env.ok) {
    throw new Error(env.motif);
  }

  const decoupage = await chargerDecoupage(
    dependances.lecteurDonnees,
    env.valeur.reglages.chemins.decoupageMeteo,
  );
  if (!decoupage.ok) {
    throw new Error(decoupage.motif);
  }

  const config = assemblerConfig(env.valeur, decoupage.valeur.decoupage);
  const zonesActives = decoupage.valeur.zones.map((z) => z.identifiant);

  let signalements: readonly ReferenceZoneAbsente[] = Object.freeze([]);
  if (dependances.accesBdd !== undefined) {
    signalements = await detecterReferencesOrphelines(
      dependances.accesBdd,
      zonesActives,
    );
    await signalerOrphelines(
      dependances,
      signalements,
      env.valeur.reglages.chemins.rapports,
    );
  }

  return Object.freeze({
    ok: true as const,
    config,
    signalements,
  });
}
