/**
 * [SRV-SVC-024] Construction du contexte complet des moteurs de calcul
 * (`SPEC-CALC-08`, `R-17`, `ADR-003`, `ADR-008`, `ADR-011`) :
 * - instant unique lu une seule fois sur `Horloge.maintenant()`,
 * - jeu de paramètres figé par calcul et application des défauts de profil,
 * - tables de règles versionnées,
 * - données météo datées par zone, forçages en vigueur et coucher du soleil.
 *
 * @packageDocumentation
 */
import { forcageEnVigueur } from "../../domain/admin/index.js";
import {
  appliquerDefautsProfil,
  type ContexteCalcul,
  type ParametresCalcul,
  type ProfilEffectif,
  type ProfilSaisi,
  type SentierConsulteCalcul,
  type TablesReglesCalcul,
  type TrajetCalcul,
} from "../../domain/calc/index.js";
import type { ResultatCumulPluies } from "../../domain/meteo/index.js";
import { creerTrailForcingRepository } from "../../libs/db/trail-forcing.repository.js";
import { creerDepotCacheMeteo } from "../../libs/db/weather-cache.repository.js";
import type {
  DepotAdministration,
  ForcageStocke,
} from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type {
  DepotMeteo,
  EtatSentierRecuStocke,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import { creerServiceParametres } from "../config/parameters.service.js";
import { lireSeuilHeures } from "../meteo/weather-read-format.service.js";
import { normaliserParametresCalcul } from "./calculation-context-params.service.js";
import {
  chargerDonneesMeteoContexte,
  POINT_SOLEIL_REUNION_DEFAUT,
  resoudreCoucherSoleilIso,
  type PaquetZoneContexte,
} from "./calculation-context-weather.service.js";

export type {
  EtatVigilanceZoneContexte,
  PaquetZoneContexte,
} from "./calculation-context-weather.service.js";

const DEFAUT_AGE_MAX_PREVISIONS_H = 6;
const DEFAUT_FENETRE_PLUIE_H = 48;

/** Fournisseur de paramètres : service S0 ou dictionnaire figé. */
export type SourceParametresCalcul =
  | {
      readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
    }
  | Readonly<Record<string, unknown>>;

/** Dépendances injectées du service de construction du contexte. */
export interface DependancesContexteCalcul {
  readonly horloge: Horloge;
  readonly accesBdd?: AccesBdd;
  readonly depotMeteo?: Pick<
    DepotMeteo,
    | "lirePrevisions"
    | "lireVigilances"
    | "lireEtatsSentier"
    | "lireHistoriquePluies"
  >;
  readonly depotAdministration?: Pick<
    DepotAdministration,
    "listerForcagesNonLeves"
  >;
  readonly serviceParametres?: SourceParametresCalcul;
  readonly parametres?: SourceParametresCalcul;
  readonly tablesRegles?: Readonly<TablesReglesCalcul>;
  readonly configValidee?: Readonly<Record<string, unknown>>;
}

/** Entrée d'une construction de contexte pour un calcul. */
export interface EntreeContexteCalcul {
  readonly profil?: Readonly<ProfilSaisi> | null;
  readonly trajet?: Readonly<TrajetCalcul>;
  readonly heureDepart?: string;
  readonly zoneIds?: readonly string[];
  readonly sentierIds?: readonly string[];
  readonly pointSoleil?: Readonly<{
    readonly latitude: number;
    readonly longitude: number;
  }>;
  readonly sentierConsulte?: Readonly<SentierConsulteCalcul> | null;
  readonly tablesRegles?: Readonly<TablesReglesCalcul>;
  readonly parametres?: Readonly<Record<string, unknown>>;
}

/** Contexte complet prêt pour tous les moteurs de `domain/calc/`. */
export interface ContexteCalculComplet extends ContexteCalcul {
  readonly maintenant: Date;
  readonly profilSaisi: Readonly<ProfilSaisi>;
  readonly profil: Readonly<ProfilEffectif>;
  readonly parametres: Readonly<ParametresCalcul>;
  readonly tablesRegles: Readonly<TablesReglesCalcul>;
  readonly previsionsParZone: Readonly<Record<string, PaquetZoneContexte>>;
  readonly vigilances: readonly VigilanceStockee[];
  readonly cumulPluieParZone: Readonly<Record<string, ResultatCumulPluies>>;
  readonly forcagesEnVigueur: readonly ForcageStocke[];
  readonly etatsSentiersMeteo: readonly EtatSentierRecuStocke[];
  readonly ageMaxPrevisionsH: number;
}

/** API publique du service de contexte de calcul. */
export interface ServiceContexteCalcul {
  /**
   * Assemble le contexte complet figé pour un calcul déterministe.
   *
   * @param entree - Profil, trajet, zones et options de calcul.
   * @returns Contexte complet figé.
   */
  readonly construireContexte: (
    entree?: Readonly<EntreeContexteCalcul>,
  ) => Promise<ContexteCalculComplet>;
}

/**
 * Résout le jeu de paramètres figé depuis la source injectée ou la BDD.
 *
 * @param deps - Dépendances du service.
 * @param horloge - Horloge injectée.
 * @param surcharge - Surcharge éventuelle passée à l'appel.
 * @returns Paramètres normalisés et figés.
 */
async function resoudreParametres(
  deps: Readonly<DependancesContexteCalcul>,
  horloge: Horloge,
  surcharge?: Readonly<Record<string, unknown>>,
): Promise<Readonly<ParametresCalcul>> {
  const source = surcharge ?? deps.serviceParametres ?? deps.parametres;
  if (source !== undefined) {
    const lecteur = source as {
      readonly lireJeuCourant?: () => Promise<
        Readonly<Record<string, unknown>>
      >;
    };
    const brut =
      typeof lecteur.lireJeuCourant === "function"
        ? await lecteur.lireJeuCourant()
        : source;
    return normaliserParametresCalcul(brut);
  }
  if (deps.accesBdd !== undefined) {
    try {
      const brut = await creerServiceParametres({
        accesBdd: deps.accesBdd,
        horloge,
      }).lireJeuCourant();
      return normaliserParametresCalcul(brut);
    } catch {
      return Object.freeze({});
    }
  }
  return Object.freeze({});
}

/**
 * Collecte les identifiants de zones uniques depuis l'entrée et le trajet.
 *
 * @param entree - Entrée de construction de contexte.
 * @returns Liste dédupliquée et triée de `zoneId`.
 */
function extraireZoneIds(
  entree: Readonly<EntreeContexteCalcul>,
): readonly string[] {
  const ids = new Set<string>(entree.zoneIds ?? []);
  for (const t of entree.trajet?.troncons ?? []) {
    if (typeof t.zoneId === "string" && t.zoneId.length > 0) {
      ids.add(t.zoneId);
    }
  }
  return Object.freeze([...ids].sort());
}

/**
 * Lit les forçages administratifs en vigueur à l'instant donné.
 *
 * @param depotAdmin - Dépôt d'administration optionnel.
 * @param maintenant - Instant unique de l'opération.
 * @returns Forçages en vigueur figés.
 */
async function lireForcagesActifs(
  depotAdmin: Pick<DepotAdministration, "listerForcagesNonLeves"> | undefined,
  maintenant: Readonly<Date>,
): Promise<readonly ForcageStocke[]> {
  if (depotAdmin === undefined) {
    return Object.freeze([]);
  }
  const candidats = await depotAdmin.listerForcagesNonLeves();
  const actifs = candidats.filter(
    (f) =>
      forcageEnVigueur({
        forcage: f,
        instant: maintenant,
      }) !== null,
  );
  return Object.freeze(actifs);
}

/**
 * Crée le service de construction du contexte de calcul (`SRV-SVC-024`).
 *
 * @param dependances - Horloge, dépôts, paramètres et tables injectés.
 * @returns L'API `ServiceContexteCalcul` figée.
 */
export function creerServiceContexteCalcul(
  dependances: Readonly<DependancesContexteCalcul>,
): ServiceContexteCalcul {
  const depotMeteo =
    dependances.depotMeteo ??
    (dependances.accesBdd !== undefined
      ? creerDepotCacheMeteo({ accesBdd: dependances.accesBdd })
      : undefined);
  const depotAdmin =
    dependances.depotAdministration ??
    (dependances.accesBdd !== undefined
      ? creerTrailForcingRepository({ accesBdd: dependances.accesBdd })
      : undefined);

  return Object.freeze({
    construireContexte: async (
      entree: Readonly<EntreeContexteCalcul> = {},
    ): Promise<ContexteCalculComplet> => {
      const maintenant = dependances.horloge.maintenant();
      const parametres = await resoudreParametres(
        dependances,
        dependances.horloge,
        entree.parametres,
      );
      const profilSaisi = Object.freeze({ ...(entree.profil ?? {}) });
      const profil = appliquerDefautsProfil({
        profil: profilSaisi,
        parametres,
      });
      const tablesConfig = (
        dependances.configValidee as
          { readonly tablesRegles?: Readonly<TablesReglesCalcul> } | undefined
      )?.tablesRegles;
      const tablesRegles = Object.freeze({
        ...(tablesConfig ?? {}),
        ...(dependances.tablesRegles ?? {}),
        ...(entree.tablesRegles ?? {}),
      });

      const ageMaxPrevisionsH = lireSeuilHeures(
        parametres,
        ["METEO.age_max_previsions_h", "age_max.previsions"],
        DEFAUT_AGE_MAX_PREVISIONS_H,
      );
      const ageVigH = lireSeuilHeures(parametres, ["age_max.vigilances"], 0);
      const ageVigMin = lireSeuilHeures(
        parametres,
        ["METEO.age_max_vigilances_min"],
        0,
      );
      const ageMaxVigilancesH =
        ageVigH > 0 ? ageVigH : ageVigMin > 0 ? ageVigMin / 60 : 1;
      const fenetrePluieH = lireSeuilHeures(
        parametres,
        ["CALC.fenetre_pluies_recentes_h"],
        DEFAUT_FENETRE_PLUIE_H,
      );

      const meteo = await chargerDonneesMeteoContexte(depotMeteo, {
        zoneIds: extraireZoneIds(entree),
        sentierIds: entree.sentierIds ?? [],
        maintenant,
        ageMaxPrevisionsH,
        ageMaxVigilancesH,
        fenetrePluieH,
        heureDepart: entree.heureDepart,
      });
      const forcagesEnVigueur = await lireForcagesActifs(
        depotAdmin,
        maintenant,
      );
      const coucherSoleil = resoudreCoucherSoleilIso(
        entree.pointSoleil ?? POINT_SOLEIL_REUNION_DEFAUT,
        maintenant,
      );

      return Object.freeze({
        maintenant,
        profilSaisi,
        profil,
        trajet: entree.trajet,
        parametres,
        tablesRegles,
        heureDepart: entree.heureDepart,
        coucherSoleil,
        sentierConsulte: entree.sentierConsulte,
        previsionsParZone: meteo.previsionsParZone,
        vigilances: meteo.vigilances,
        vigilancesParZone: meteo.vigilancesParZone,
        cumulPluieParZone: meteo.cumulPluieParZone,
        forcagesEnVigueur,
        etatsSentiersMeteo: meteo.etatsSentiersMeteo,
        ageMaxPrevisionsH,
      });
    },
  });
}
