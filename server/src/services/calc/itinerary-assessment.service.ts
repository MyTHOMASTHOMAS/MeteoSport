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
  type ServiceContexteCalcul,
} from "./calculation-context.service.js";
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

    const contexteEnrichi = Object.freeze({
      ...contexte,
      trajet,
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
    const verdict = calculerVerdict(contexteEnrichi);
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
    });
  };

  return Object.freeze({
    evaluer,
    evaluerItineraire: evaluer,
  });
}
