/**
 * @fileExemption Service de suggestion [SRV-SVC-028] à 303 lignes après formatage
 * Prettier pour préserver le mapping exhaustif des contraintes et l'orchestration.
 *
 * [SRV-SVC-028] Service de suggestion d'une trace par plage de distance ou
 * par niveau de l'utilisateur (`SPEC-TRAIL-04`, `ADR-007`).
 *
 * @packageDocumentation
 */
import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_DISTANCE,
  CONTRAINTE_NIVEAU,
  MODE_RECHERCHE_DISTANCE,
  TYPE_SORTIE_ALLER_RETOUR,
  type ContrainteBloquante,
} from "@meteosport/shared/constants/trail.constants.js";
import type {
  Contrainte,
  Itineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type { DemandeSuggestion } from "@meteosport/shared/types/trail-search.types.js";

import {
  suggererTrace,
  type ParametresSuggestion,
} from "../../domain/trail/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import {
  chargerGrapheTrail,
  resoudrePointSurGraphe,
} from "./trail-graph-adapter.service.js";
import {
  assemblerTrajetComplet,
  normaliserHeureDepartJourMeme,
  type DependancesAssemblageTrajet,
} from "./trail-itinerary-builder.service.js";

const MINUTES_PAR_HEURE = 60;

/** Options d'exécution d'une suggestion de trace. */
export interface OptionsSuggestionTrace {
  readonly profil?: Readonly<Record<string, unknown>> | null;
}

/** Dépendances injectées du service de suggestion (`SRV-SVC-028`). */
export interface DependancesServiceSuggestion extends DependancesAssemblageTrajet {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    | "listerSentiers"
    | "listerJonctions"
    | "listerParcoursPilotes"
    | "listerPointsEau"
  >;
  readonly serviceParametres?: {
    readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
  };
  readonly distanceRattachementMaxM?: number;
}

/** API publique du service de suggestion de trace. */
export interface ServiceSuggestionTrace {
  readonly suggerer: (
    demande: DemandeSuggestion,
    options?: OptionsSuggestionTrace,
  ) => Promise<Itineraire>;
}

function mapperContrainteSuggestion(code: ContrainteBloquante): Contrainte {
  switch (code) {
    case CONTRAINTE_DEPART_HORS_REFERENTIEL:
      return {
        code,
        message: "Le point de départ est hors du référentiel des sentiers.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_DISTANCE:
      return {
        code,
        message: "Aucune trace ne correspond à la plage de distance demandée.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_NIVEAU:
      return {
        code,
        message: "Aucune trace ne correspond au niveau souhaité.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_DENIVELE_ACCEPTE:
      return {
        code,
        message: "Aucune trace ne respecte le dénivelé accepté.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_DIFFICULTE_MAXIMALE:
      return {
        code,
        message: "Aucune trace ne respecte la difficulté maximale.",
        valeurNecessaire: null,
      };
    case "arrivee_hors_referentiel":
      return {
        code,
        message: "Le point d'arrivée est hors du référentiel des sentiers.",
        valeurNecessaire: null,
      };
    case "points_non_relies":
      return {
        code,
        message: "Aucun chemin continu ne relie ces points.",
        valeurNecessaire: null,
      };
  }
}

function extraireParametresSuggestion(
  jeu: Readonly<Record<string, unknown>> | undefined,
): ParametresSuggestion | undefined {
  if (!jeu) {
    return undefined;
  }
  const paliersBruts = jeu["TRAIL.paliers_vma"];
  if (!Array.isArray(paliersBruts)) {
    return undefined;
  }
  const paliersVma: {
    readonly identifiant: string;
    readonly vminInclusive: number;
    readonly vmaxExclusive: number;
  }[] = [];
  const plagesDureeParNiveau: {
    readonly niveau: string;
    readonly dureeMinMinutes: number;
    readonly dureeMaxMinutes: number;
  }[] = [];

  for (const item of paliersBruts) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const p = item as Record<string, unknown>;
    if (typeof p["identifiant"] !== "string") {
      continue;
    }
    paliersVma.push({
      identifiant: p["identifiant"],
      vminInclusive: Number(p["min"] ?? 0),
      vmaxExclusive: Number(p["max"] ?? 25),
    });
    plagesDureeParNiveau.push({
      niveau: p["identifiant"],
      dureeMinMinutes: Number(p["dureeCibleMinH"] ?? 1) * MINUTES_PAR_HEURE,
      dureeMaxMinutes: Number(p["dureeCibleMaxH"] ?? 8) * MINUTES_PAR_HEURE,
    });
  }

  return {
    paliersVma,
    plagesDureeParNiveau,
    pourcentageAllureRandonnee:
      typeof jeu["CALC.pourcentage_vma_allure_randonnee"] === "number"
        ? jeu["CALC.pourcentage_vma_allure_randonnee"]
        : undefined,
    pourcentageAllureTrail:
      typeof jeu["CALC.pourcentage_vma_allure_trail"] === "number"
        ? jeu["CALC.pourcentage_vma_allure_trail"]
        : undefined,
    vmaDefaut:
      typeof jeu["CALC.vma_defaut_kmh"] === "number"
        ? jeu["CALC.vma_defaut_kmh"]
        : undefined,
  };
}

/**
 * Crée le service de suggestion de trace (`SRV-SVC-028`).
 *
 * @param deps - Horloge, dépôts et services injectés.
 * @returns L'API `ServiceSuggestionTrace`.
 */
export function creerServiceSuggestionTrace(
  deps: Readonly<DependancesServiceSuggestion>,
): ServiceSuggestionTrace {
  /** @complexityExemption Orchestration suggestion par distance ou niveau avec fallback contraintes */
  const suggerer = async (
    demande: DemandeSuggestion,
    options?: OptionsSuggestionTrace,
  ): Promise<Itineraire> => {
    const maintenant = deps.horloge.maintenant();
    const heureDepart = normaliserHeureDepartJourMeme(
      demande.heureDepart,
      demande.heureModifiee,
      maintenant,
    );
    const ref = await chargerGrapheTrail(deps.depotReferentiel);
    const dep = resoudrePointSurGraphe(
      ref.graphe,
      demande.depart,
      deps.distanceRattachementMaxM,
    );

    if (dep.horsReferentiel || !dep.noeudId) {
      return {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi: null,
        contraintes: [
          mapperContrainteSuggestion(CONTRAINTE_DEPART_HORS_REFERENTIEL),
        ],
        parcoursProche: null,
        trajetConseille: null,
        messageTrajetConseille: null,
      };
    }

    const jeuParams = deps.serviceParametres
      ? await deps.serviceParametres.lireJeuCourant()
      : undefined;
    const parametres = extraireParametresSuggestion(jeuParams);
    const vma =
      options?.profil && typeof options.profil["vma"] === "number"
        ? options.profil["vma"]
        : null;

    const resultat = suggererTrace({
      graphe: ref.graphe,
      departId: dep.noeudId,
      mode: demande.critere.mode,
      typeSortie: demande.typeSortie,
      allerRetour: demande.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
      distanceMinM:
        demande.critere.mode === MODE_RECHERCHE_DISTANCE
          ? demande.critere.distanceMinM
          : null,
      distanceMaxM:
        demande.critere.mode === MODE_RECHERCHE_DISTANCE
          ? demande.critere.distanceMaxM
          : null,
      niveauSouhaite:
        demande.critere.mode === "niveau"
          ? demande.critere.niveauSouhaite
          : null,
      deniveleAccepteM: demande.deniveleAccepte,
      difficulteMaximale: demande.difficulteMaximale,
      echelleCotation: deps.echelleCotation,
      profil: vma !== null ? { vma } : undefined,
      parametres,
    });

    if (resultat.dansLaPlage && resultat.trace !== null) {
      const trajetChoisi = await assemblerTrajetComplet(deps, {
        trajetChoisi: resultat.trace,
        sentiersParId: ref.sentiersParId,
        maintenant,
        heureDepart,
        profil: options?.profil,
      });
      return {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi,
        contraintes: [],
        parcoursProche: null,
        trajetConseille: null,
        messageTrajetConseille: null,
      };
    }

    let parcoursProche: Trajet | null = null;
    if (resultat.traceProche !== null) {
      parcoursProche = await assemblerTrajetComplet(deps, {
        trajetChoisi: resultat.traceProche,
        sentiersParId: ref.sentiersParId,
        maintenant,
        heureDepart,
        profil: options?.profil,
      });
    }

    const defautContrainte =
      demande.critere.mode === MODE_RECHERCHE_DISTANCE
        ? CONTRAINTE_DISTANCE
        : CONTRAINTE_NIVEAU;
    const contraintes =
      resultat.contraintes.length > 0
        ? resultat.contraintes.map(mapperContrainteSuggestion)
        : [mapperContrainteSuggestion(defautContrainte)];

    return {
      jour: heureDepart.jour,
      heureDepart: heureDepart.heureDepartIso,
      trajetChoisi: null,
      contraintes,
      parcoursProche,
      trajetConseille: null,
      messageTrajetConseille: null,
    };
  };

  return Object.freeze({ suggerer });
}
