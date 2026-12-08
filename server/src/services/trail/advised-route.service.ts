/**
 * [SRV-SVC-029] Service de trajet conseillé sur le panel pilote
 * (`SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-ADMIN-04`, `ADR-007`, `ADR-008`).
 *
 * @packageDocumentation
 */
import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";
import type {
  Itineraire,
  SentierItineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import {
  choisirTrajetConseille,
  type CandidatTrajetConseille,
} from "../../domain/trail/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import {
  construirePassagesParcours,
  resoudreTrajetDirectSiAbsent,
  trajetNecessiteConseil,
} from "./advised-route-direct.service.js";
import {
  chargerGrapheTrail,
  resoudrePointSurGraphe,
} from "./trail-graph-adapter.service.js";
import {
  assemblerTrajetComplet,
  normaliserHeureDepartJourMeme,
  type DependancesAssemblageTrajet,
} from "./trail-itinerary-builder.service.js";

/** Résultat d'évaluation d'un trajet conseillé. */
export interface ResultatServiceTrajetConseille {
  readonly trajetConseille: Trajet | null;
  readonly messageTrajetConseille: string | null;
}

/** Dépendances injectées du service de trajet conseillé (`SRV-SVC-029`). */
export interface DependancesServiceTrajetConseille extends DependancesAssemblageTrajet {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    | "listerSentiers"
    | "listerJonctions"
    | "listerParcoursPilotes"
    | "listerPointsEau"
  >;
  readonly distanceRattachementMaxM?: number;
}

/** API publique du service de trajet conseillé. */
export interface ServiceTrajetConseille {
  readonly recommander: (
    criteres: CriteresRecherche,
    options?: {
      readonly trajetReference?: Trajet | null;
      readonly profil?: Readonly<Record<string, unknown>> | null;
    },
  ) => Promise<Itineraire>;
  readonly evaluerPourTrajet: (entree: {
    readonly criteres: CriteresRecherche;
    readonly trajetReference: Trajet | null;
    readonly profil?: Readonly<Record<string, unknown>> | null;
  }) => Promise<ResultatServiceTrajetConseille>;
}

/**
 * Crée le service de trajet conseillé (`SRV-SVC-029`).
 *
 * @param deps - Horloge, dépôts et services injectés.
 * @returns L'API `ServiceTrajetConseille`.
 */
export function creerServiceTrajetConseille(
  deps: Readonly<DependancesServiceTrajetConseille>,
): ServiceTrajetConseille {
  const evaluerPourTrajet = async (entree: {
    readonly criteres: CriteresRecherche;
    readonly trajetReference: Trajet | null;
    readonly profil?: Readonly<Record<string, unknown>> | null;
  }): Promise<ResultatServiceTrajetConseille> => {
    const maintenant = deps.horloge.maintenant();
    const heureDepart = normaliserHeureDepartJourMeme(
      entree.criteres.heureDepart,
      entree.criteres.heureModifiee,
      maintenant,
    );
    const ref = await chargerGrapheTrail(deps.depotReferentiel);
    const dep = resoudrePointSurGraphe(
      ref.graphe,
      entree.criteres.depart,
      deps.distanceRattachementMaxM,
    );

    const candidats: CandidatTrajetConseille[] = [];
    const trajetsParParcours = new Map<string, Trajet>();

    for (const parcours of ref.parcoursPilotes) {
      const brut = construirePassagesParcours(
        parcours,
        ref.sentiersParId,
        entree.criteres.typeSortie,
      );
      if (!brut) {
        continue;
      }
      const assemble = await assemblerTrajetComplet(deps, {
        trajetChoisi: brut,
        sentiersParId: ref.sentiersParId,
        maintenant,
        heureDepart,
        profil: entree.profil,
      });
      trajetsParParcours.set(parcours.id, assemble);
      const premierCoord = brut.geometrie[0];
      candidats.push({
        parcoursId: parcours.id,
        id: parcours.id,
        nom: parcours.nom,
        sentierIds: parcours.sentierIds,
        denivelePositifM: assemble.denivelePositifTotalM ?? 0,
        deniveleNegatifM: assemble.deniveleNegatifTotalM ?? 0,
        cotation: assemble.difficulte.cotationGlobale,
        verdict: assemble.resultats.verdict.valeur,
        incomplet: assemble.resultats.verdict.incomplet,
        vigilanceMajeure: assemble.resultats.verdict.alertePrioritaire !== null,
        dansPanelPilote: true,
        depart: premierCoord
          ? { lat: premierCoord.lat, lon: premierCoord.lon }
          : undefined,
        passages: assemble.sentiers.map((s: SentierItineraire) => ({
          sentierId: s.id,
          etat: s.etat.etat,
          desactive: s.etat.etat === "ferme" || s.etat.etat === "desactive",
          dansPanelPilote: s.estPilote,
        })),
        alertes: assemble.sentiers.flatMap((s: SentierItineraire) => s.alertes),
      });
    }

    const trajetRef = entree.trajetReference;
    const choix = choisirTrajetConseille({
      instant: maintenant,
      pointDepartSaisi: dep.coordonnees
        ? { lat: dep.coordonnees.lat, lon: dep.coordonnees.lon }
        : undefined,
      trajetChoisi: {
        sentierIds:
          trajetRef?.sentiers.map((s: SentierItineraire) => s.id) ?? [],
        typeSortie: entree.criteres.typeSortie,
        allerRetour: entree.criteres.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
        passages:
          trajetRef?.sentiers.map((s: SentierItineraire) => ({
            sentierId: s.id,
            etat: s.etat.etat,
            desactive: s.etat.etat === "ferme" || s.etat.etat === "desactive",
            dansPanelPilote: s.estPilote,
          })) ?? [],
      },
      filtres: {
        typeSortie: entree.criteres.typeSortie,
        allerRetour: entree.criteres.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
        deniveleAccepte: entree.criteres.deniveleAccepte,
        difficulteMaximale: entree.criteres.difficulteMaximale,
      },
      echelleCotation: deps.echelleCotation,
      parcoursPilotes: ref.parcoursPilotes,
      candidats,
    });

    if (!choix.trajetConseille) {
      return {
        trajetConseille: null,
        messageTrajetConseille: choix.message,
      };
    }

    const selectionne =
      trajetsParParcours.get(choix.trajetConseille.parcoursId) ?? null;
    return {
      trajetConseille: selectionne
        ? ({
            ...selectionne,
            type: TYPE_TRAJET_CONSEILLE,
            parcoursNom: choix.trajetConseille.nom,
          } as Trajet)
        : null,
      messageTrajetConseille: selectionne ? null : choix.message,
    };
  };

  const recommander = async (
    criteres: CriteresRecherche,
    options?: {
      readonly trajetReference?: Trajet | null;
      readonly profil?: Readonly<Record<string, unknown>> | null;
    },
  ): Promise<Itineraire> => {
    const maintenant = deps.horloge.maintenant();
    const heureDepart = normaliserHeureDepartJourMeme(
      criteres.heureDepart,
      criteres.heureModifiee,
      maintenant,
    );
    const reference =
      options?.trajetReference ??
      (await resoudreTrajetDirectSiAbsent(deps, {
        criteres,
        maintenant,
        heureDepart,
        profil: options?.profil,
      }));
    if (!trajetNecessiteConseil(reference)) {
      return {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi: null,
        contraintes: [],
        parcoursProche: null,
        trajetConseille: null,
        messageTrajetConseille: null,
      };
    }
    const res = await evaluerPourTrajet({
      criteres,
      trajetReference: reference,
      profil: options?.profil,
    });
    return {
      jour: heureDepart.jour,
      heureDepart: heureDepart.heureDepartIso,
      trajetChoisi: options?.trajetReference ?? null,
      contraintes: options?.trajetReference
        ? []
        : [
            {
              code: "points_non_relies",
              message: "Recommandation du trajet conseillé.",
              valeurNecessaire: null,
            },
          ],
      parcoursProche: null,
      trajetConseille: res.trajetConseille,
      messageTrajetConseille: res.messageTrajetConseille,
    };
  };
  return Object.freeze({ recommander, evaluerPourTrajet });
}
