/**
 * [SRV-SVC-025] Évaluation complète d'un itinéraire (`SPEC-CALC-01`..`06`,
 * `SPEC-METEO-04`, `ADR-008`, `ADR-009`) :
 * - construction du contexte complet figé (`SRV-SVC-024`),
 * - temps de parcours, heures de passage et météo au passage par créneau,
 * - niveau utilisateur, quantités, équipement, points d'eau, verdict et
 *   explication (`SRV-SVC-026`).
 *
 * @packageDocumentation
 */
import {
  calculerEquipement,
  calculerNiveauUtilisateur,
  calculerPointsEau,
  calculerQuantites,
  calculerVerdict,
  type ResultatEquipement,
  type ResultatHeuresPassage,
  type ResultatNiveauUtilisateur,
  type ResultatPointsEau,
  type ResultatQuantites,
  type ResultatTempsParcours,
  type ResultatVerdict,
  type TrajetCalcul,
} from "../../domain/calc/index.js";
import { construireFaits } from "../../domain/explanation/index.js";
import {
  creerServiceContexteCalcul,
  type DependancesContexteCalcul,
  type EtatVigilanceZoneContexte,
  type PaquetZoneContexte,
  type ServiceContexteCalcul,
} from "./calculation-context.service.js";
import type { ResultatCumulPluies } from "../../domain/meteo/index.js";
import type { VigilanceStockee } from "../../types/weather-repository.types.js";
import {
  creerServiceExplication,
  type ResultatExplication,
  type ServiceExplication,
} from "./explanation.service.js";
import {
  collecterZonesEntree,
  evaluerMeteoPassage,
  resoudrePassagesItineraire,
  type EntreeEvaluationItineraire,
  type PassageMeteoEvalue,
} from "./itinerary-assessment-passage.service.js";
import {
  enrichirNomsVerdict,
  enrichirTrajetEvaluation,
} from "./itinerary-assessment-enrich.service.js";

export type {
  EntreeEvaluationItineraire,
  PassageItineraireEntree,
  PassageMeteoEvalue,
} from "./itinerary-assessment-passage.service.js";

/** Résultat complet de l'évaluation d'un itinéraire (`SHD-SCH-006`/`007`). */
export interface ResultatEvaluationItineraire {
  readonly itineraire: Readonly<{
    readonly heureDepart: string | null;
    readonly allerRetour: boolean;
    readonly troncons: TrajetCalcul["troncons"];
  }>;
  readonly resultats: Readonly<{
    readonly niveau: ResultatNiveauUtilisateur;
    readonly tempsParcours: ResultatTempsParcours | null;
    readonly heuresPassage: ResultatHeuresPassage | null;
    readonly passages: readonly PassageMeteoEvalue[];
    readonly quantites: ResultatQuantites;
    readonly equipement: ResultatEquipement;
    readonly pointsEau: ResultatPointsEau | null;
    readonly verdict: ResultatVerdict;
    readonly explication: ResultatExplication;
  }>;
  /** Alias direct des passages météo évalués. */
  readonly passages: readonly PassageMeteoEvalue[];
  /** Âge maximal de l'état des sentiers (h), lu dans les paramètres. */
  readonly ageMaxEtatSentiersH?: number;
  /** États météo agrégés par zone utilisés lors de l'évaluation (`SPEC-METEO-06`). */
  readonly etatZones?: Readonly<{
    readonly previsionsParZone?: Readonly<Record<string, PaquetZoneContexte>>;
    readonly vigilances?: readonly VigilanceStockee[];
    readonly vigilancesParZone?: Readonly<
      Record<string, EtatVigilanceZoneContexte>
    >;
    readonly cumulPluieParZone?: Readonly<Record<string, ResultatCumulPluies>>;
    readonly maintenant?: Date;
  }>;
}

/** Dépendances injectées du service d'évaluation d'itinéraire. */
export interface DependancesEvaluationItineraire extends DependancesContexteCalcul {
  /** Service de construction du contexte (construit par défaut si absent). */
  readonly serviceContexte?: ServiceContexteCalcul;
  /** Service d'explication (construit par défaut si absent). */
  readonly serviceExplication?: ServiceExplication;
}

/** API publique du service d'évaluation d'itinéraire. */
export interface ServiceEvaluationItineraire {
  /**
   * Évalue un itinéraire de bout en bout (météo au passage, calculs et explication).
   *
   * @param entree - Itinéraire, passages éventuels, profil et options.
   * @returns Résultat complet et figé.
   */
  readonly evaluer: (
    entree: Readonly<EntreeEvaluationItineraire>,
  ) => Promise<ResultatEvaluationItineraire>;
  /** Alias de `evaluer`. */
  readonly evaluerItineraire: (
    entree: Readonly<EntreeEvaluationItineraire>,
  ) => Promise<ResultatEvaluationItineraire>;
}

/**
 * Crée le service d'évaluation complète d'un itinéraire (`SRV-SVC-025`).
 *
 * @param dependances - Horloge, dépôts et services injectés.
 * @returns L'API `ServiceEvaluationItineraire` figée.
 */
export function creerServiceEvaluationItineraire(
  dependances: Readonly<DependancesEvaluationItineraire>,
): ServiceEvaluationItineraire {
  const serviceContexte =
    dependances.serviceContexte ?? creerServiceContexteCalcul(dependances);
  const serviceExplication =
    dependances.serviceExplication ?? creerServiceExplication({});

  const evaluer = async (
    entree: Readonly<EntreeEvaluationItineraire>,
  ): Promise<ResultatEvaluationItineraire> => {
    const zoneIds = collecterZonesEntree(entree);
    const contexte = await serviceContexte.construireContexte({
      profil: entree.profil,
      trajet:
        entree.trajet ??
        (entree.troncons !== undefined
          ? { troncons: entree.troncons, allerRetour: entree.allerRetour }
          : undefined),
      heureDepart: entree.heureDepart,
      zoneIds,
      sentierIds: entree.sentierIds,
      pointSoleil: entree.pointSoleil,
      sentierConsulte: entree.sentierConsulte,
      tablesRegles: entree.tablesRegles,
      parametres: entree.parametres,
    });

    const { tempsParcours, heuresPassage, passagesEntree, trajet } =
      resoudrePassagesItineraire(entree, contexte);
    const passages = Object.freeze(
      passagesEntree.flatMap((p) => evaluerMeteoPassage(contexte, p)),
    );

    const { trajet: trajetEnrichi, tablesRegles: tablesEnrichies } =
      enrichirTrajetEvaluation({
        trajet,
        tempsParcours,
        passages,
        parametres: contexte.parametres,
        tablesRegles: contexte.tablesRegles,
      });

    const contexteEnrichi = Object.freeze({
      ...contexte,
      ...sourcePointsEauDuParcours(
        entree.pointsEau,
        contexte.parametres,
        entree.isSourcePointsEauEnPanne === true,
      ),
      trajet: trajetEnrichi,
      tablesRegles: tablesEnrichies,
      tempsParcours: tempsParcours ?? undefined,
      passages,
      pointsEau: entree.pointsEau,
    });

    const niveau = calculerNiveauUtilisateur(contexteEnrichi);
    const quantites = calculerQuantites(contexteEnrichi);
    const equipement = calculerEquipement(contexteEnrichi);
    const pointsEau =
      entree.pointsEau !== undefined
        ? calculerPointsEau(contexteEnrichi)
        : null;
    const verdict = enrichirNomsVerdict(
      calculerVerdict(contexteEnrichi),
      entree.troncons as
        readonly Readonly<Record<string, unknown>>[] | undefined,
    );
    const faits = construireFaits({ verdict });
    const explication = await serviceExplication.expliquer(faits, {
      nomsReferentiel: entree.nomsReferentiel,
    });

    return Object.freeze({
      itineraire: Object.freeze({
        heureDepart: entree.heureDepart ?? null,
        allerRetour: Boolean(entree.allerRetour ?? trajet?.allerRetour),
        troncons: trajet?.troncons ?? Object.freeze([]),
      }),
      resultats: Object.freeze({
        niveau,
        tempsParcours,
        heuresPassage,
        passages,
        quantites,
        equipement,
        pointsEau,
        verdict,
        explication,
      }),
      passages,
      ageMaxEtatSentiersH: nombreParametre(
        contexte.parametres["METEO.age_max_etat_sentiers_h"] ??
          contexte.parametres["age_max.etat_sentiers"],
      ),
      etatZones: Object.freeze({
        previsionsParZone: contexte.previsionsParZone,
        vigilances: contexte.vigilances,
        vigilancesParZone: contexte.vigilancesParZone as
          Readonly<Record<string, EtatVigilanceZoneContexte>> | undefined,
        cumulPluieParZone: contexte.cumulPluieParZone,
        maintenant:
          contexte.maintenant instanceof Date ? contexte.maintenant : undefined,
      }),
    });
  };

  return Object.freeze({
    evaluer,
    evaluerItineraire: evaluer,
  });
}

/**
 * Source des points d'eau du parcours, déduite des points eux-mêmes : sans
 * date de source externe, ce sont des points du référentiel, toujours
 * disponibles ; sinon la date la plus récente est comparée à l'âge maximal
 * paramétré (`SPEC-REF-03` AC-4, `R-07`, `REQ-104`).
 *
 * @param points - Points d'eau candidats du parcours.
 * @param parametres - Paramètres courants du calcul.
 * @param isEnPanne - Source en panne : aucun point n'est supposé (`R-07`).
 * @returns Source et âge maximal en jours à ajouter au contexte.
 */
function sourcePointsEauDuParcours(
  points: readonly Record<string, unknown>[] | undefined,
  parametres: Readonly<Record<string, unknown>>,
  isEnPanne: boolean,
): {
  readonly sourcePointsEau: {
    readonly etat: string;
    readonly dateMiseAJour?: string;
  };
  readonly parametres: Readonly<Record<string, unknown>>;
} {
  const dates = (points ?? [])
    .map((p) => p.dateMiseAJourSource)
    .filter((d): d is string => typeof d === "string" && d.length > 0)
    .sort((a, b) => Date.parse(b) - Date.parse(a));
  const heures = Number(parametres["age_max.points_eau"]);
  const jours = Number(parametres["REF.age_max_source_points_eau_j"]);
  const ageMaxPointsEauJours =
    Number.isFinite(heures) && heures > 0
      ? heures / 24
      : Number.isFinite(jours) && jours > 0
        ? jours
        : parametres.ageMaxPointsEauJours;
  return {
    sourcePointsEau: {
      etat: isEnPanne ? "indisponible" : "courante",
      ...(dates[0] === undefined ? {} : { dateMiseAJour: dates[0] }),
    },
    parametres: Object.freeze({ ...parametres, ageMaxPointsEauJours }),
  };
}

/**
 * Nombre fini et positif d'un paramètre, sinon `undefined`.
 *
 * @param brut - Valeur lue.
 * @returns Le nombre, ou `undefined`.
 */
function nombreParametre(brut: unknown): number | undefined {
  return typeof brut === "number" && Number.isFinite(brut) && brut > 0
    ? brut
    : undefined;
}
