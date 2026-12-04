/**
 * [SRV-SVC-034] Service de validation du tracé retenu (`SPEC-GPX-01`, `ADR-010`) :
 * relecture en base de l'état des sentiers, du verdict, des alertes et des
 * vigilances R-19 ; confirmation exigée si nécessaire ; description du tracé à
 * conserver en session ; refus et recalcul du trajet conseillé si invalide.
 *
 * @packageDocumentation
 */
import {
  ISSUE_VALIDATION_CONFIRMATION_REQUISE,
  ISSUE_VALIDATION_REFUSE,
  ISSUE_VALIDATION_VALIDE,
} from "@meteosport/shared/constants/trail.constants.js";
import { VERDICT_FAVORABLE } from "@meteosport/shared/constants/verdict.constants.js";
import type {
  DemandeValidationTrace,
  IssueValidation,
} from "@meteosport/shared/types/gpx.types.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import {
  calculerEmpreinteCriteres,
  evaluerValidationTrace,
  type InstantaneEtatValidation,
} from "../../domain/gpx/index.js";
import type { TraceValideSession } from "../../types/http.types.js";
import type { ServiceTrajetConseille } from "../trail/advised-route.service.js";
import {
  formaterIsoReunion,
  reevaluerTraceGpx,
  type DependancesReevaluationGpx,
} from "./gpx-revaluation.helper.js";
import {
  construireLibellesParcours,
  extraireAretesOrientees,
  mapperRappelContrat,
  selectionnerTrajetCandidat,
} from "./track-validation.helper.js";

/** Dernière recherche mémorisée en session pour la validation GPX. */
export interface DerniereRechercheSession {
  readonly criteres: CriteresRecherche | Readonly<Record<string, unknown>>;
  readonly heureDepartIso: string;
  readonly trajetChoisi: Trajet | null;
  readonly trajetConseille: Trajet | null;
  readonly parcoursProche: Trajet | null;
  readonly profil?: Readonly<Record<string, unknown>> | null;
}

/** Contexte complémentaire associé en session au tracé validé. */
export interface ContexteValidationSession {
  readonly nomParcours: string;
  readonly nomDepart: string;
  readonly nomArrivee: string;
  readonly heureDepartIso: string;
  readonly instantaneValidation: InstantaneEtatValidation;
  readonly profil?: Readonly<Record<string, unknown>> | null;
}

/** Résultat du service de validation du tracé. */
export interface ResultatServiceValidationTrace {
  readonly reponse: IssueValidation;
  readonly traceValideSession?: TraceValideSession;
  readonly contexteSession?: ContexteValidationSession;
}

/** Dépendances injectées du service de validation du tracé (`SRV-SVC-034`). */
export interface DependancesServiceValidationTrace extends DependancesReevaluationGpx {
  readonly serviceTrajetConseille?: Pick<
    ServiceTrajetConseille,
    "evaluerPourTrajet"
  >;
}

/** API publique du service de validation du tracé GPX. */
export interface ServiceValidationTrace {
  readonly valider: (
    demande: DemandeValidationTrace,
    derniereRecherche: DerniereRechercheSession | null | undefined,
  ) => Promise<ResultatServiceValidationTrace>;
}

/**
 * Crée le service de validation du tracé GPX (`SRV-SVC-034`).
 *
 * @param deps - Horloge, dépôts et services injectés.
 * @returns L'API `ServiceValidationTrace`.
 */
export function creerServiceValidationTrace(
  deps: Readonly<DependancesServiceValidationTrace>,
): ServiceValidationTrace {
  /** @complexityExemption Orchestration contrôle recherche, réévaluation météo/état et calcul trajet conseillé */
  const valider = async (
    demande: DemandeValidationTrace,
    derniereRecherche: DerniereRechercheSession | null | undefined,
  ): Promise<ResultatServiceValidationTrace> => {
    const candidat = selectionnerTrajetCandidat(
      demande.type,
      derniereRecherche,
    );
    if (!derniereRecherche || !candidat) {
      const refus = evaluerValidationTrace({
        typeTrajet: demande.type,
        sentiers: [],
        verdict: VERDICT_FAVORABLE,
        alertes: [],
        alertePrioritaire: null,
        confirmation: demande.confirmation,
        presentDansDerniereRecherche: false,
      });
      return {
        reponse: {
          issue: ISSUE_VALIDATION_REFUSE,
          message:
            refus.issue === ISSUE_VALIDATION_REFUSE
              ? refus.message
              : "Aucun tracé proposé par la dernière recherche ne peut être validé.",
          trajetConseilleRecalcule: null,
        },
      };
    }

    const aretes = await extraireAretesOrientees(
      candidat,
      deps.depotReferentiel.lireSentier,
    );
    const reeval = await reevaluerTraceGpx(
      {
        aretes,
        typeTrajet: demande.type,
        typeSortie: candidat.typeSortie,
        heureDepartIso: derniereRecherche.heureDepartIso,
        profil: derniereRecherche.profil,
      },
      deps,
    );
    if (!reeval) {
      return {
        reponse: {
          issue: ISSUE_VALIDATION_REFUSE,
          message: "Un sentier du tracé n'existe plus dans le référentiel.",
          trajetConseilleRecalcule: null,
        },
      };
    }

    const resultat = evaluerValidationTrace({
      typeTrajet: demande.type,
      sentiers: reeval.sentiersValidation,
      verdict: reeval.trajet.resultats.verdict.valeur,
      alertes: reeval.alertesValidation,
      alertePrioritaire: reeval.alertePrioritaire,
      confirmation: demande.confirmation,
      presentDansDerniereRecherche: true,
    });

    if (resultat.issue === ISSUE_VALIDATION_REFUSE) {
      let trajetConseilleRecalcule: Trajet | null = null;
      if (
        resultat.doitRecalculerTrajetConseille &&
        deps.serviceTrajetConseille
      ) {
        const recalc = await deps.serviceTrajetConseille.evaluerPourTrajet({
          criteres: derniereRecherche.criteres as CriteresRecherche,
          trajetReference: derniereRecherche.trajetChoisi,
          profil: derniereRecherche.profil,
        });
        trajetConseilleRecalcule = recalc.trajetConseille;
      }
      return {
        reponse: {
          issue: ISSUE_VALIDATION_REFUSE,
          message: resultat.message,
          trajetConseilleRecalcule,
        },
      };
    }

    const maintenant = deps.horloge.maintenant();
    const maintenantIso = formaterIsoReunion(maintenant);

    if (resultat.issue === ISSUE_VALIDATION_CONFIRMATION_REQUISE) {
      return {
        reponse: {
          issue: ISSUE_VALIDATION_CONFIRMATION_REQUISE,
          rappel: mapperRappelContrat(
            resultat.rappel,
            reeval.trajet,
            maintenantIso.slice(0, 10),
          ),
        },
      };
    }

    const premierSentier = aretes[0];
    const dernierArete = aretes.at(-1);
    if (!premierSentier || !dernierArete) {
      return {
        reponse: {
          issue: ISSUE_VALIDATION_REFUSE,
          message: "Le tracé ne contient aucun sentier valide.",
          trajetConseilleRecalcule: null,
        },
      };
    }

    const dernierStocke = reeval.sentiersStockes.at(-1);
    const libelles = construireLibellesParcours(
      demande.type,
      derniereRecherche,
      reeval.trajet,
    );

    const traceValideSession: TraceValideSession = {
      typeTrajet: demande.type,
      aretes,
      depart: { sentierId: premierSentier.sentierId, distanceDepuisDebutM: 0 },
      arrivee: {
        sentierId: dernierArete.sentierId,
        distanceDepuisDebutM: dernierStocke?.longueurMetres ?? 0,
      },
      typeSortie: candidat.typeSortie,
      empreinteCriteres: calculerEmpreinteCriteres(derniereRecherche.criteres),
      valideLe: maintenantIso,
    };

    const etatsSentiers: Record<
      string,
      (typeof reeval.sentiersValidation)[number]["etat"]
    > = {};
    for (const s of reeval.sentiersValidation) {
      etatsSentiers[s.id] = s.etat;
    }

    return {
      reponse: {
        issue: ISSUE_VALIDATION_VALIDE,
        traceValide: {
          type: demande.type,
          typeSortie: candidat.typeSortie,
          nomParcours: libelles.nomParcours,
          sentierIds: aretes.map((a) => a.sentierId),
          valideLe: maintenantIso,
        },
        avertissements: [...resultat.avertissements],
      },
      traceValideSession,
      contexteSession: {
        ...libelles,
        heureDepartIso: derniereRecherche.heureDepartIso,
        instantaneValidation: {
          verdict: reeval.trajet.resultats.verdict.valeur,
          vigilanceMajeure: reeval.alertePrioritaire !== null,
          etatsSentiers,
        },
        profil: derniereRecherche.profil,
      },
    };
  };

  return Object.freeze({ valider });
}
