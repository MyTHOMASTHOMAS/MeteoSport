/**
 * [SRV-SVC-021] Collecte planifiée des sources externes (`SPEC-METEO-01`,
 * `SPEC-METEO-05`, `SPEC-ARCH-11`, `REQ-102`, `REQ-103`, `ADR-005`) :
 * respect de la cadence de mise à jour par source et par secteur (`P-5`),
 * contrôle du quota quotidien avant tout appel (`P-4`, `P-16`), gestion des
 * refus de quota (`P-18`) et écriture datée du cache et de l'historique des
 * pluies sans écraser une donnée plus récente (`P-17`).
 *
 * @packageDocumentation
 */
import { jourReunion } from "@meteosport/shared/utils/datetime.utils.js";

import { creerSourceQuotaRepository } from "../../libs/db/source-quota.repository.js";
import { creerDepotCacheMeteo } from "../../libs/db/weather-cache.repository.js";
import type { AppConfig } from "../../types/app-config.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type {
  SecteurCollecte,
  SourceExterne,
} from "../../types/weather-source.types.js";

import {
  creerServiceRegistreSources,
  type EntreeRegistreSource,
  type ServiceRegistreSources,
} from "./source-registry.service.js";
import {
  finirPanneCollecte,
  signalerPanneCollecte,
} from "./weather-collection-outage.service.js";
import {
  persisterReponseCollecte,
  resoudreMajLe,
  resoudreNatureDate,
} from "./weather-collection-persist.service.js";
import {
  aQuotaDisponible,
  estCollecteDue,
  lireDerniereMajSecteur,
  listerSecteurs,
  listerSourcesPartagees,
  resoudrePlafondQuotidien,
} from "./weather-collection-quota.service.js";

/** Dépendances injectées du service de collecte météo. */
export interface DependancesCollecteMeteo {
  /** Horloge applicative injectée. */
  readonly horloge: Horloge;
  /** Accès BDD PostgreSQL / PostGIS. */
  readonly accesBdd: AccesBdd;
  /** Registre des sources ou tableau brut de connecteurs. */
  readonly registreSources: ServiceRegistreSources | readonly SourceExterne[];
  /** Dépôt météo optionnel (construit depuis `accesBdd` si absent). */
  readonly depotMeteo?: DepotMeteo;
  /** Configuration technique validée (quotas, découpage). */
  readonly configValidee?: Partial<AppConfig>;
  /** Paramètres bruts optionnels (surcharges de quota en test). */
  readonly parametres?: Readonly<Record<string, unknown>>;
  /** Journaliseur optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** Bilan d'un passage de collecte. */
export interface BilanCollecteMeteo {
  readonly appelsEffectues: number;
  readonly misesAJour: number;
  readonly ignores: number;
  readonly echecs: number;
}

/** API publique du service de collecte météo. */
export interface ServiceCollecteMeteo {
  readonly collecterMaintenant: () => Promise<BilanCollecteMeteo>;
  readonly collecter: () => Promise<BilanCollecteMeteo>;
  readonly executer: () => Promise<BilanCollecteMeteo>;
  readonly collecterZone: (zoneId: string) => Promise<BilanCollecteMeteo>;
  readonly collecterSource: (
    sourceId: string,
    secteurId: string,
  ) => Promise<BilanCollecteMeteo>;
}

/** Normalise le registre en `ServiceRegistreSources`. */
function normaliserRegistre(
  registre: ServiceRegistreSources | readonly SourceExterne[],
): ServiceRegistreSources {
  return Array.isArray(registre)
    ? creerServiceRegistreSources({ sources: registre })
    : (registre as ServiceRegistreSources);
}

/** Construit un `DepotMeteo` complet depuis `accesBdd` si absent. */
function resoudreDepot(
  accesBdd: AccesBdd,
  depotOptionnel: DepotMeteo | undefined,
): DepotMeteo {
  if (depotOptionnel !== undefined) {
    return depotOptionnel;
  }
  return Object.freeze({
    ...creerDepotCacheMeteo({ accesBdd }),
    ...creerSourceQuotaRepository({ accesBdd }),
  });
}

/** Calcule le prochain minuit à La Réunion (UTC+4) en millisecondes UTC. */
function prochainMinuitReunionMs(maintenant: Readonly<Date>): number {
  const jour = jourReunion(maintenant);
  return Date.parse(`${jour}T00:00:00.000+04:00`) + 24 * 3_600_000;
}

/** Analyse une erreur levée par un connecteur source. */
function analyserEchecSource(erreur: unknown): {
  readonly isQuotaRefuse: boolean;
  readonly heureRepriseMs: number | null;
  readonly message: string;
} {
  const obj =
    erreur !== null && typeof erreur === "object"
      ? (erreur as Record<string, unknown>)
      : null;
  const code = typeof obj?.code === "string" ? obj.code.toLowerCase() : "";
  const repriseRaw = obj?.heureReprise;
  const repriseMs =
    typeof repriseRaw === "string" ? Date.parse(repriseRaw) : Number.NaN;
  return {
    isQuotaRefuse: code === "quota_refuse",
    heureRepriseMs: Number.isFinite(repriseMs) ? repriseMs : null,
    message:
      erreur instanceof Error ? erreur.message : "Erreur de collecte source",
  };
}

/**
 * Crée le service de collecte météo (`SRV-SVC-021`).
 *
 * @param dependances - Horloge, BDD, registre des sources, configuration.
 * @returns Le service figé.
 */
export function creerServiceCollecteMeteo(
  dependances: DependancesCollecteMeteo,
): ServiceCollecteMeteo {
  const { horloge, accesBdd, configValidee, parametres, journaliseur } =
    dependances;
  const registre = normaliserRegistre(dependances.registreSources);
  const depot = resoudreDepot(accesBdd, dependances.depotMeteo);
  const suspensionsMs = new Map<string, number>();

  const estSuspendue = (id: string, maintenant: Readonly<Date>): boolean => {
    const jusqua = suspensionsMs.get(id);
    if (jusqua === undefined) {
      return false;
    }
    if (maintenant.getTime() >= jusqua) {
      suspensionsMs.delete(id);
      return false;
    }
    return true;
  };

  const collecterUnSecteur = async (
    entree: EntreeRegistreSource,
    secteur: SecteurCollecte,
    maintenant: Readonly<Date>,
  ): Promise<"ok" | "ignore" | "echec"> => {
    if (estSuspendue(entree.id, maintenant)) {
      return "ignore";
    }
    const derniereMaj = await lireDerniereMajSecteur(
      accesBdd,
      entree.typeDonnee,
      entree.id,
      secteur.id,
    );
    if (
      !estCollecteDue(derniereMaj, entree.frequenceMiseAJourHeures, maintenant)
    ) {
      return "ignore";
    }
    const plafond = resoudrePlafondQuotidien(entree, configValidee, parametres);
    if (!(await aQuotaDisponible(entree, depot, plafond, maintenant))) {
      journaliseur?.warn(
        { sourceId: entree.id, secteurId: secteur.id },
        "Collecte ignorée : quota quotidien atteint",
      );
      return "ignore";
    }

    await depot.incrementerCompteurAppels(entree.id, jourReunion(maintenant));
    try {
      const reponse = await entree.source.collecter(secteur);
      const majLe = resoudreMajLe(reponse, maintenant);
      if (derniereMaj === null || majLe.getTime() >= derniereMaj.getTime()) {
        await persisterReponseCollecte({
          depot,
          typeDonnee: entree.typeDonnee,
          sourceId: entree.id,
          secteur,
          reponse,
          majLe,
          natureDate: resoudreNatureDate(reponse),
        });
      }
      await finirPanneCollecte(depot, entree.id, secteur.id);
      return "ok";
    } catch (erreur) {
      const echec = analyserEchecSource(erreur);
      await signalerPanneCollecte({
        accesBdd,
        depot,
        registre,
        configValidee,
        entree,
        secteur,
        maintenant,
        isQuotaRefuse: echec.isQuotaRefuse,
      });
      if (echec.isQuotaRefuse) {
        const jusquaMs =
          echec.heureRepriseMs ?? prochainMinuitReunionMs(maintenant);
        for (const idSource of listerSourcesPartagees(entree)) {
          suspensionsMs.set(idSource, jusquaMs);
        }
      }
      journaliseur?.warn(
        { sourceId: entree.id, secteurId: secteur.id, erreur: echec.message },
        "Échec de collecte sur un secteur",
      );
      return "echec";
    }
  };

  const resoudreCibles = (
    entree: Readonly<EntreeRegistreSource>,
    tous: readonly SecteurCollecte[],
    secteurFiltreId?: string,
  ): readonly SecteurCollecte[] => {
    const filtres =
      secteurFiltreId !== undefined
        ? tous.filter((s) => s.id === secteurFiltreId)
        : tous;
    if (filtres.length > 0 || secteurFiltreId === undefined) {
      return filtres;
    }
    return [
      Object.freeze({
        type: entree.secteurType,
        id: secteurFiltreId,
        nom: secteurFiltreId,
        latitude: -21.1,
        longitude: 55.5,
      }),
    ];
  };

  const executerSur = async (
    entrees: readonly EntreeRegistreSource[],
    secteurFiltreId?: string,
  ): Promise<BilanCollecteMeteo> => {
    const maintenant = horloge.maintenant();
    let appelsEffectues = 0;
    let misesAJour = 0;
    let ignores = 0;
    let echecs = 0;

    for (const entree of entrees) {
      const tous = await listerSecteurs(
        accesBdd,
        entree.typeDonnee,
        configValidee,
      );
      const cibles = resoudreCibles(entree, tous, secteurFiltreId);
      for (const secteur of cibles) {
        const issue = await collecterUnSecteur(entree, secteur, maintenant);
        ignores += issue === "ignore" ? 1 : 0;
        appelsEffectues += issue === "ignore" ? 0 : 1;
        misesAJour += issue === "ok" ? 1 : 0;
        echecs += issue === "echec" ? 1 : 0;
      }
    }
    return Object.freeze({ appelsEffectues, misesAJour, ignores, echecs });
  };

  const collecterMaintenant = (): Promise<BilanCollecteMeteo> =>
    executerSur(registre.lister());
  const collecterZone = (zoneId: string): Promise<BilanCollecteMeteo> =>
    executerSur(
      registre.lister().filter((e) => e.secteurType === "zone"),
      zoneId,
    );
  const collecterSource = (
    sourceId: string,
    secteurId: string,
  ): Promise<BilanCollecteMeteo> => {
    const entree = registre.trouver(sourceId);
    return executerSur(entree !== undefined ? [entree] : [], secteurId);
  };

  return Object.freeze({
    collecterMaintenant,
    collecter: collecterMaintenant,
    executer: collecterMaintenant,
    collecterZone,
    collecterSource,
  });
}
