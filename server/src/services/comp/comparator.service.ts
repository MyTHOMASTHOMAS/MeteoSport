/**
 * [SRV-SVC-033] Service du comparateur du jour même entre les sentiers pilotes
 * proches et les spots de pêche proches (`SPEC-COMP-01`..`03`, `R-12`, `R-19`,
 * `R-07`, `REQ-028`, `REQ-104`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { CriterePeche } from "@meteosport/shared/constants/fishing.constants.js";
import type { Activite } from "@meteosport/shared/constants/sport.constants.js";
import type { DemandeComparateur } from "@meteosport/shared/types/comparator.types.js";

import {
  comparerActivites,
  type ResultatComparateurDomaine,
} from "../../domain/comp/index.js";
import type { ZoneMeteo } from "../../domain/meteo/index.js";
import type { BaremePeche } from "../../domain/peche/index.js";
import type { DepotComptes } from "../../types/account-repository.types.js";
import type { DepotAdministration } from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import {
  lireParametresLecture,
  lireSeuilHeures,
  type SourceParametresLecture,
} from "../meteo/weather-read-format.service.js";
import {
  estDansEmpriseReunion,
  estSourceMarineRetiree,
  extraireCriteresRetires,
  resoudreCreneauJourMeme,
  resoudreSeuilsFraicheur,
} from "../peche/fishing-geo.service.js";
import {
  resoudreFormuleComparateur,
  type TableFormuleComparateur,
} from "./comparator-formula.service.js";
import {
  fusionnerVigilances,
  indisponibilitesParSecteur,
} from "./comparator-sectors.service.js";
import { evaluerSentiersProches } from "./comparator-trail-candidates.service.js";
import { evaluerSpotsProches } from "./comparator-spot-candidates.service.js";

const DEFAUT_RAYON_PROCHES_KM = 25;
const DEFAUT_SEUIL_EQUIVALENCE_R12 = 25;

/** Options d'appel du comparateur (profil utilisateur / sports favoris). */
export interface OptionsComparateur {
  readonly utilisateurId?: string | null;
  readonly sportsFavoris?: readonly Activite[] | null;
}

/** Dépendances injectées du service du comparateur (`SRV-SVC-033`). */
export interface DependancesServiceComparateur {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    "listerSentiers" | "listerParcoursPilotes" | "listerSpots"
  >;
  readonly depotMeteo: Pick<
    DepotMeteo,
    | "lirePrevisions"
    | "lireVigilances"
    | "lireDonneesMarines"
    | "lireEtatsSentier"
    | "lireHistoriquePluies"
  >;
  readonly depotAdministration: Pick<
    DepotAdministration,
    "listerForcagesSentier"
  >;
  readonly depotComptes?: Pick<DepotComptes, "lireClassementSports">;
  readonly zonesMeteo?: readonly ZoneMeteo[];
  /**
   * Paramètres courants (`ADR-003`) : service relu à chaque comparaison
   * (`COMP.rayon_proches_km`, `COMP.seuil_equivalence_r12`, âges maximaux) ou
   * jeu figé.
   */
  readonly parametres?: SourceParametresLecture;
  readonly criteresSansSource?: readonly string[];
  readonly catalogueSources?: Readonly<Record<string, unknown>>;
  /** Table de règles `comparateur` : formule du score (`ADR-008`). */
  readonly tableComparateur?: Readonly<TableFormuleComparateur>;
  /** Table de règles `baremePeche` : seuils des critères de pêche. */
  readonly baremePeche?: Readonly<BaremePeche>;
}

/** Résultat complet exposé par le service comparateur. */
export interface ResultatServiceComparateur extends ResultatComparateurDomaine {
  readonly dateEvaluee: string;
  readonly creneauEvalue: { readonly debut: string; readonly fin: string };
  readonly dureeEvalueeMinutes: number;
  readonly scoreTrail: number | null;
  readonly scorePeche: number | null;
  readonly activiteLaPlusPropice: Activite | null;
  readonly justification: {
    readonly trail: readonly string[];
    readonly peche: readonly string[];
  };
  readonly criteresNonEvaluables: readonly string[];
  readonly trace: {
    readonly candidatsEvalues: readonly string[];
    readonly candidatsEcartes: readonly string[];
  };
  readonly candidatsEvalues: readonly string[];
  readonly candidatsEcartes: readonly string[];
}

/** API publique du service comparateur. */
export interface ServiceComparateur {
  readonly comparer: (
    demande: DemandeComparateur,
    options?: OptionsComparateur,
  ) => Promise<ResultatServiceComparateur>;
}

/**
 * Crée le service du comparateur trail / pêche (`SRV-SVC-033`).
 *
 * @param deps - Horloge, dépôts, zones et paramètres injectés.
 * @returns L'API `ServiceComparateur`.
 */
export function creerServiceComparateur(
  deps: Readonly<DependancesServiceComparateur>,
): ServiceComparateur {
  const comparer = async (
    demande: DemandeComparateur,
    options?: OptionsComparateur,
  ): Promise<ResultatServiceComparateur> => {
    if (
      !estDansEmpriseReunion(demande.depart.longitude, demande.depart.latitude)
    ) {
      throw new ErreurRequeteInvalide(
        "Le point de départ doit être situé à La Réunion.",
      );
    }

    const maintenant = deps.horloge.maintenant();
    const creneau = resoudreCreneauJourMeme(
      maintenant,
      demande.heureDebut,
      demande.dureeMinutes,
    );
    const params = await lireParametresLecture(
      deps.parametres,
      undefined,
      deps.horloge,
    );
    const seuils = resoudreSeuilsFraicheur(params);
    const rayonProchesKm = lireSeuilHeures(
      params,
      ["COMP.rayon_proches_km"],
      DEFAUT_RAYON_PROCHES_KM,
    );
    const seuilEquivalence = lireSeuilHeures(
      params,
      ["COMP.seuil_equivalence_r12"],
      DEFAUT_SEUIL_EQUIVALENCE_R12,
    );
    const criteresRetires: readonly CriterePeche[] = extraireCriteresRetires(
      deps.catalogueSources,
      deps.criteresSansSource,
    );
    const marineRetiree = estSourceMarineRetiree(deps.catalogueSources);
    const formule = resoudreFormuleComparateur(deps.tableComparateur);

    const [sentiers, parcoursPilotes, spots, classementSports] =
      await Promise.all([
        deps.depotReferentiel.listerSentiers(),
        deps.depotReferentiel.listerParcoursPilotes(),
        deps.depotReferentiel.listerSpots(),
        options?.utilisateurId && deps.depotComptes
          ? deps.depotComptes.lireClassementSports(options.utilisateurId)
          : Promise.resolve(null),
      ]);

    const piloteIds = new Set<string>();
    for (const p of parcoursPilotes) {
      for (const sid of p.sentierIds) {
        piloteIds.add(sid);
      }
    }

    const [evalTrail, evalSpots] = await Promise.all([
      evaluerSentiersProches({
        sentiers,
        piloteIds,
        depart: demande.depart,
        rayonProchesKm,
        formule,
        debutDate: creneau.debutDate,
        finDate: creneau.finDate,
        maintenant,
        seuils,
        zonesMeteo: deps.zonesMeteo ?? [],
        depotMeteo: deps.depotMeteo,
        depotAdministration: deps.depotAdministration,
      }),
      evaluerSpotsProches({
        spots,
        depart: demande.depart,
        rayonProchesKm,
        formule,
        debutDate: creneau.debutDate,
        finDate: creneau.finDate,
        maintenant,
        seuils,
        zonesMeteo: deps.zonesMeteo ?? [],
        marineRetiree,
        bareme: deps.baremePeche,
        criteresRetires,
        depotMeteo: deps.depotMeteo,
      }),
    ]);

    const vigFusion = fusionnerVigilances([
      ...evalTrail.vigilancesZones,
      ...evalSpots.vigilancesZones,
    ]);
    const sportsFavoris = options?.sportsFavoris ?? classementSports ?? null;
    // Messages au niveau du secteur météo, sans spot nommé (SPEC-COMP-01).
    const indisponibilites = indisponibilitesParSecteur(
      [...evalTrail.indisponibilites, ...evalSpots.indisponibilites],
      new Map(evalSpots.candidats.map((c) => [c.id, c.zoneMeteo ?? null])),
    );

    const resDomaine = comparerActivites({
      jour: creneau.jour,
      creneau: { debut: creneau.debutIso, fin: creneau.finIso },
      dureeMinutes: demande.dureeMinutes,
      sentiers: evalTrail.candidats,
      spots: evalSpots.candidats,
      vigilances: {
        fraicheur: {
          etat: vigFusion.etat.fraicheur.etat,
          dateDonnee: vigFusion.etat.fraicheur.dateDonnee?.date ?? null,
          ageMinutes: null,
        },
        vigilances: vigFusion.etat.vigilances.map((v) => ({
          ...v,
          dateDonnee: v.dateDonnee.date,
        })),
        message: vigFusion.etat.message,
      },
      vigilanceMajeure: vigFusion.majeure,
      alertePrioritaire: vigFusion.alertePrioritaire
        ? {
            message: vigFusion.alertePrioritaire.message,
            vigilances: vigFusion.alertePrioritaire.vigilances.map((v) => ({
              ...v,
              dateDonnee: v.dateDonnee.date,
            })),
          }
        : null,
      indisponibilites: indisponibilites.map((ind) => ({
        ...ind,
        derniereDonnee: ind.derniereDonnee?.date ?? null,
      })),
      sportsFavoris,
      seuilEquivalence,
      seuilFavorablePeche: formule.defavorableSous,
      criteresRetiresSansSource: criteresRetires,
      datesSources: [...evalTrail.datesSources, ...evalSpots.datesSources],
    });

    const candidatsEvalues = [...evalTrail.idsEvalues, ...evalSpots.idsEvalues];
    const candidatsEcartes = [...evalTrail.idsEcartes, ...evalSpots.idsEcartes];
    const criteresNonEvaluables = Array.from(
      new Set([
        ...resDomaine.trail.criteresNonEvaluables,
        ...resDomaine.peche.criteresNonEvaluables,
      ]),
    );

    return {
      ...resDomaine,
      trail: { ...resDomaine.trail, meilleurCandidat: null },
      peche: { ...resDomaine.peche, meilleurCandidat: null },
      dateEvaluee: resDomaine.jour,
      creneauEvalue: resDomaine.creneau,
      dureeEvalueeMinutes: demande.dureeMinutes,
      scoreTrail: resDomaine.trail.score,
      scorePeche: resDomaine.peche.score,
      activiteLaPlusPropice: resDomaine.activiteRecommandee,
      justification: {
        trail: resDomaine.trail.justification,
        peche: resDomaine.peche.justification,
      },
      criteresNonEvaluables,
      trace: { candidatsEvalues, candidatsEcartes },
      candidatsEvalues,
      candidatsEcartes,
    };
  };

  return { comparer };
}
