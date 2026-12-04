/**
 * [SRV-SVC-022] Purge de l'historique des pluies (`SPEC-METEO-05` AC-6,
 * cas limite 4 ; `ADR-002`, `ADR-003`, `ADR-005`) : supprime les relevés
 * antérieurs à la durée de conservation paramétrée, en calculant la date de
 * coupure depuis l'horloge injectée (jamais `NOW()` PostgreSQL).
 *
 * @packageDocumentation
 */
import { creerDepotCacheMeteo } from "../../libs/db/weather-cache.repository.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import { creerServiceParametres } from "../config/parameters.service.js";

/** Nombre de millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/** Nombre d'heures dans un jour civil. */
const HEURES_PAR_JOUR = 24;

/** Clé catalogue de la durée de conservation en jours (`parameter-catalog.config.ts`). */
const CLE_CONSERVATION_JOURS = "METEO.duree_conservation_pluies_j";

/** Clé alias en heures utilisée par certains contextes d'intégration. */
const CLE_CONSERVATION_HEURES = "pluies.duree_conservation";

/** Fournisseur de paramètres : service S0 complet ou snapshot clé-valeur. */
export type SourceParametresPurge =
  | {
      readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
    }
  | Readonly<Record<string, unknown>>;

/** Dépendances injectées du service de purge de l'historique des pluies. */
export interface DependancesPurgeHistoriquePluies {
  /** Horloge applicative injectée. */
  readonly horloge: Horloge;
  /** Accès BDD (requis si `depotMeteo` ou `parametres` est absent). */
  readonly accesBdd?: AccesBdd;
  /** Dépôt météo optionnel (créé depuis `accesBdd` si absent). */
  readonly depotMeteo?: Pick<DepotMeteo, "purgerHistoriquePluies">;
  /** Service ou snapshot des paramètres métier. */
  readonly parametres?: SourceParametresPurge;
  /** Surcharge explicite de la durée de conservation en heures. */
  readonly dureeConservationHeures?: number;
  /** Journaliseur optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** Bilan d'une exécution de purge. */
export interface ResultatPurgeHistoriquePluies {
  /** Nombre de lignes supprimées dans `historique_pluie`. */
  readonly supprimees: number;
  /** Date limite exclusive utilisée (`creneau < avant`). */
  readonly avant: Date;
}

/** API publique du service de purge de l'historique des pluies. */
export interface ServicePurgeHistoriquePluies {
  /**
   * Supprime les relevés antérieurs à la durée de conservation paramétrée.
   *
   * @returns Nombre de lignes supprimées et date de coupure.
   * @throws {Error} Si la durée de conservation est absente ou invalide.
   */
  readonly executer: () => Promise<ResultatPurgeHistoriquePluies>;
  /** Alias de `executer`. */
  readonly purger: () => Promise<ResultatPurgeHistoriquePluies>;
}

/**
 * Extrait un nombre fini strictement positif depuis un objet de paramètres.
 *
 * @param source - Objet clé-valeur.
 * @param cle - Clé recherchée.
 * @returns Le nombre si valide, sinon `null`.
 */
function lireNombrePositif(
  source: Readonly<Record<string, unknown>>,
  cle: string,
): number | null {
  const valeur = source[cle];
  if (typeof valeur === "number" && Number.isFinite(valeur) && valeur > 0) {
    return valeur;
  }
  return null;
}

/**
 * Résout la durée de conservation en heures à partir du jeu de paramètres.
 *
 * @param parametres - Jeu de paramètres ou snapshot.
 * @param accesBdd - Accès BDD éventuel pour repli vers `ServiceParametres`.
 * @param horloge - Horloge injectée.
 * @returns Durée de conservation en heures.
 * @throws {Error} Si aucune durée valide n'est disponible.
 */
async function resoudreConservationHeures(
  parametres: SourceParametresPurge | undefined,
  accesBdd: AccesBdd | undefined,
  horloge: Horloge,
): Promise<number> {
  let jeu: Readonly<Record<string, unknown>> | null = null;
  if (parametres !== undefined) {
    const candidat = parametres as {
      readonly lireJeuCourant?: () => Promise<
        Readonly<Record<string, unknown>>
      >;
    };
    jeu =
      typeof candidat.lireJeuCourant === "function"
        ? await candidat.lireJeuCourant()
        : parametres;
  } else if (accesBdd !== undefined) {
    const svc = creerServiceParametres({ accesBdd, horloge });
    jeu = await svc.lireJeuCourant();
  }

  if (jeu !== null) {
    const heuresDirectes = lireNombrePositif(jeu, CLE_CONSERVATION_HEURES);
    if (heuresDirectes !== null) {
      return heuresDirectes;
    }
    const jours = lireNombrePositif(jeu, CLE_CONSERVATION_JOURS);
    if (jours !== null) {
      return jours * HEURES_PAR_JOUR;
    }
  }
  throw new Error(
    "Durée de conservation de l'historique des pluies absente ou invalide.",
  );
}

/**
 * Crée le service de purge de l'historique des pluies (`SRV-SVC-022`).
 *
 * @param dependances - Horloge, dépôt/BDD, paramètres et journaliseur.
 * @returns Le service figé.
 * @throws {Error} Si ni `depotMeteo` ni `accesBdd` n'est fourni.
 */
export function creerServicePurgeHistoriquePluies(
  dependances: DependancesPurgeHistoriquePluies,
): ServicePurgeHistoriquePluies {
  const {
    horloge,
    accesBdd,
    parametres,
    dureeConservationHeures,
    journaliseur,
  } = dependances;
  const depot =
    dependances.depotMeteo ??
    (accesBdd !== undefined ? creerDepotCacheMeteo({ accesBdd }) : undefined);
  if (depot === undefined) {
    throw new Error(
      "creerServicePurgeHistoriquePluies : depotMeteo ou accesBdd requis.",
    );
  }

  const executer = async (): Promise<ResultatPurgeHistoriquePluies> => {
    const heures =
      typeof dureeConservationHeures === "number" &&
      Number.isFinite(dureeConservationHeures) &&
      dureeConservationHeures > 0
        ? dureeConservationHeures
        : await resoudreConservationHeures(parametres, accesBdd, horloge);
    const maintenant = horloge.maintenant();
    // Une heure n'est supprimée qu'une fois sa fin (créneau + 1 h) sortie de
    // la durée de conservation : créneau + 1 h < maintenant − durée.
    const avant = new Date(
      maintenant.getTime() - heures * MS_PAR_HEURE - MS_PAR_HEURE,
    );
    const supprimees = await depot.purgerHistoriquePluies(avant);
    journaliseur?.info(
      { supprimees, avant: avant.toISOString(), conservationHeures: heures },
      "Purge de l'historique des pluies effectuée",
    );
    return Object.freeze({ supprimees, avant });
  };

  return Object.freeze({
    executer,
    purger: executer,
  });
}
