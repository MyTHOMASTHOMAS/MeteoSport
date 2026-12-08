/**
 * [SRV-SVC-035] Service de production et validation XSD du fichier GPX 1.1
 * (`SPEC-GPX-02`, `SPEC-GPX-03`, `ADR-010`) :
 * - relecture de l'état des sentiers, du verdict et des vigilances R-19,
 * - lecture des points d'eau indicatifs et fraîcheur de leur source,
 * - construction du modèle de document GPX 1.1 et simplification,
 * - sérialisation XML et validation XSD bloquante avant remise.
 *
 * @packageDocumentation
 */
import type { RappelValidation } from "@meteosport/shared/types/gpx.types.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import {
  construireDocumentGpx,
  evaluerRelectureTelechargement,
  type ContexteDocumentGpx,
  type PointEauDocumentGpx,
} from "../../domain/gpx/index.js";
import type {
  EcrivainXmlGpx,
  ValidateurXsdGpx,
} from "../../types/gpx-tools.types.js";
import type { TraceValideSession } from "../../types/http.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { ServiceParametres } from "../config/parameters.service.js";
import type { ServiceTrajetConseille } from "../trail/advised-route.service.js";
import {
  chargerParametresGpx,
  evaluerDisponibilitePointsEau,
  mapperRappelRelecture,
  mapperSentiersDocument,
  pointEauProcheDuTrace,
} from "./gpx-export-content.service.js";
import type { VerificateurSourcePointsEau } from "../../types/gpx-session.types.js";
import {
  formaterIsoReunion,
  reevaluerTraceGpx,
  type DependancesReevaluationGpx,
} from "./gpx-revaluation.service.js";
import type {
  ContexteValidationSession,
  DerniereRechercheSession,
} from "./track-validation.service.js";

export type { VerificateurSourcePointsEau } from "../../types/gpx-session.types.js";

/** Entrée de demande d'export GPX. */
export interface DemandeExportGpx {
  readonly traceValide: TraceValideSession | null | undefined;
  readonly contexteSession?: ContexteValidationSession | null;
  readonly derniereRecherche?: DerniereRechercheSession | null;
  readonly confirmation?: boolean;
}

/** Résultat du service d'export GPX (`SRV-SVC-035`). */
export type ResultatExportGpx =
  | {
      readonly statut: "ok";
      readonly nomFichier: string;
      readonly xml: string;
    }
  | {
      readonly statut: "aucun_trace";
      readonly message: string;
    }
  | {
      readonly statut: "confirmation_requise";
      readonly rappel: RappelValidation;
    }
  | {
      readonly statut: "annule";
      readonly message: string;
      readonly trajetConseilleRecalcule: Trajet | null;
    }
  | {
      readonly statut: "non_conforme";
      readonly message: string;
      readonly ecarts: readonly string[];
    };

/** Dépendances injectées du service d'export GPX (`SRV-SVC-035`). */
export interface DependancesServiceExportGpx extends DependancesReevaluationGpx {
  readonly ecrivainXmlGpx: EcrivainXmlGpx;
  readonly validateurXsdGpx: ValidateurXsdGpx;
  readonly serviceParametres?: Pick<ServiceParametres, "lireJeuCourant">;
  readonly serviceTrajetConseille?: Pick<
    ServiceTrajetConseille,
    "evaluerPourTrajet"
  >;
  readonly verifierSourcePointsEau?: VerificateurSourcePointsEau;
  readonly journaliseur?: Journaliseur;
}

/** API publique du service d'export GPX. */
export interface ServiceExportGpx {
  readonly exporter: (
    demande: Readonly<DemandeExportGpx>,
  ) => Promise<ResultatExportGpx>;
}

/**
 * Crée le service de production et validation XSD du fichier GPX (`SRV-SVC-035`).
 *
 * @param deps - Horloge, dépôts, écrivain XML et validateur XSD injectés.
 * @returns L'API `ServiceExportGpx`.
 */
export function creerServiceExportGpx(
  deps: Readonly<DependancesServiceExportGpx>,
): ServiceExportGpx {
  /** @complexityExemption Orchestration réévaluation, génération XML et validation XSD GPX */
  const exporter = async (
    demande: Readonly<DemandeExportGpx>,
  ): Promise<ResultatExportGpx> => {
    const traceValide = demande.traceValide;
    if (!traceValide) {
      return {
        statut: "aucun_trace",
        message:
          "Aucun tracé validé : veuillez valider un tracé avant de télécharger le fichier GPX.",
      };
    }

    const maintenant = deps.horloge.maintenant();
    const heureDepartIso =
      demande.contexteSession?.heureDepartIso ?? formaterIsoReunion(maintenant);
    const reeval = await reevaluerTraceGpx(
      {
        aretes: traceValide.aretes,
        typeTrajet: traceValide.typeTrajet,
        typeSortie: traceValide.typeSortie,
        heureDepartIso,
        profil: demande.contexteSession?.profil,
      },
      deps,
    );
    if (!reeval) {
      return {
        statut: "annule",
        message:
          "Un sentier du tracé validé n'existe plus dans le référentiel.",
        trajetConseilleRecalcule: null,
      };
    }

    const relecture = evaluerRelectureTelechargement({
      typeTrajet: traceValide.typeTrajet,
      sentiers: reeval.sentiersValidation,
      verdict: reeval.trajet.resultats.verdict.valeur,
      alertes: reeval.alertesValidation,
      alertePrioritaire: reeval.alertePrioritaire,
      instantaneValidation: demande.contexteSession?.instantaneValidation,
      confirmation: Boolean(demande.confirmation),
    });

    if (relecture.statut === "annule") {
      let trajetConseilleRecalcule: Trajet | null = null;
      if (
        relecture.doitRecalculerTrajetConseille &&
        deps.serviceTrajetConseille &&
        demande.derniereRecherche
      ) {
        const recalc = await deps.serviceTrajetConseille.evaluerPourTrajet({
          criteres: demande.derniereRecherche.criteres as CriteresRecherche,
          trajetReference: demande.derniereRecherche.trajetChoisi,
          profil: demande.derniereRecherche.profil,
        });
        trajetConseilleRecalcule = recalc.trajetConseille;
      }
      return {
        statut: "annule",
        message: relecture.message,
        trajetConseilleRecalcule,
      };
    }

    if (relecture.statut === "confirmation_requise") {
      return {
        statut: "confirmation_requise",
        rappel: mapperRappelRelecture(
          relecture.rappel,
          reeval.trajet,
          formaterIsoReunion(maintenant).slice(0, 10),
        ),
      };
    }

    const params = await chargerParametresGpx(deps.serviceParametres);
    const tousPointsEau = await deps.depotReferentiel.listerPointsEau();
    const pointsProches = tousPointsEau.filter((pe) =>
      pointEauProcheDuTrace(
        pe,
        reeval.sentiersStockes,
        params.distanceMaxPointEauM,
      ),
    );
    const sourceEauIndisponible = await evaluerDisponibilitePointsEau(
      pointsProches,
      maintenant,
      params.ageMaxSourcePointsEauJ,
      {
        verifier: deps.verifierSourcePointsEau,
        estEnPanne: deps.depotMeteo.estEnPanne,
        sentierIds: traceValide.aretes.map((a) => a.sentierId),
      },
    );

    const etatsParId = new Map(
      reeval.sentiersValidation.map((s) => [s.id, s.etat]),
    );
    const nomDepart =
      demande.contexteSession?.nomDepart ??
      reeval.sentiersStockes[0]?.nom ??
      "depart";
    const nomArrivee =
      demande.contexteSession?.nomArrivee ??
      reeval.sentiersStockes.at(-1)?.nom ??
      "arrivee";
    const nomParcours =
      demande.contexteSession?.nomParcours ?? `${nomDepart} → ${nomArrivee}`;

    const pointsEauDoc: PointEauDocumentGpx[] = sourceEauIndisponible
      ? []
      : pointsProches.map((pe) => ({
          id: pe.id,
          nom: pe.nom ?? undefined,
          lon: pe.position.coordinates[0],
          lat: pe.position.coordinates[1],
          ele: pe.position.coordinates[2],
        }));

    const contexteDoc: ContexteDocumentGpx = {
      typeSortie: traceValide.typeSortie,
      traceValide: {
        typeSortie: traceValide.typeSortie,
        nomParcours,
        nomDepart,
        nomArrivee,
        sentiers: mapperSentiersDocument(
          traceValide,
          reeval.sentiersStockes,
          etatsParId,
        ),
      },
      pointsEau: pointsEauDoc,
      sourcePointsEauIndisponible: sourceEauIndisponible,
      parametres: {
        plafondPoints: params.plafondPoints,
        toleranceEcartM: params.toleranceEcartM,
        toleranceDistancePct: params.toleranceDistancePct,
      },
      instantPreparation: maintenant,
    };

    const production = construireDocumentGpx(contexteDoc);
    const simplif = production.indicateursSimplification;
    if (simplif && (simplif.depassementEcart || simplif.depassementDistance)) {
      deps.journaliseur?.warn(
        {
          parcours: nomParcours,
          ecartMaxM: simplif.ecartMaximalEffectifM,
          ecartDistancePct: simplif.ecartDistancePct,
        },
        "Dépassement de tolérance signalé après simplification GPX.",
      );
    }

    const xml = deps.ecrivainXmlGpx.ecrire(production.document);
    const validationXsd = await deps.validateurXsdGpx.valider(xml);
    if (!validationXsd.isConforme) {
      deps.journaliseur?.error(
        {
          nomParcours,
          ecarts: validationXsd.ecarts,
        },
        "Document GPX non conforme au schéma XSD GPX 1.1.",
      );
      return {
        statut: "non_conforme",
        message:
          "Le fichier GPX produit n'est pas conforme au schéma GPX 1.1 et ne peut pas être remis.",
        ecarts: validationXsd.ecarts,
      };
    }

    return {
      statut: "ok",
      nomFichier: production.nomFichier,
      xml,
    };
  };

  return Object.freeze({ exporter });
}
