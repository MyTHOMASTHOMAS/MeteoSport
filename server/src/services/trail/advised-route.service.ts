/**
 * [SRV-SVC-029] Service de trajet conseillé sur le panel pilote
 * (`SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-ADMIN-04`, `ADR-007`, `ADR-008`).
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_TRAJET_CONSEILLE,
  type TypeSortie,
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
  type PassageTrajet,
  type TrajetChoisi,
} from "../../domain/trail/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type {
  DepotReferentiel,
  ParcoursPiloteStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";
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

function construirePassagesParcours(
  parcours: ParcoursPiloteStocke,
  sentiersParId: ReadonlyMap<string, SentierStocke>,
  typeSortie: TypeSortie,
): TrajetChoisi | null {
  const passagesAller: PassageTrajet[] = [];
  for (const sid of parcours.sentierIds) {
    const s = sentiersParId.get(sid);
    if (!s) {
      return null;
    }
    const coords = s.trace.coordinates as readonly (readonly [
      number,
      number,
      number,
    ])[];
    const geometrie = coords.map(([lon, lat, alt]) => ({ lon, lat, alt }));
    passagesAller.push({
      sentierId: s.id,
      nomSentier: s.nom,
      sens: SENS_PASSAGE_ALLER,
      departId: s.jonctionIds[0] ?? `${s.id}:depart`,
      arriveeId: s.jonctionIds[1] ?? `${s.id}:arrivee`,
      longueurM: s.longueurMetres,
      denivelePositifM: s.denivelePositifM,
      deniveleNegatifM: s.deniveleNegatifM,
      cotation: s.cotationOfficielle,
      dansPanelPilote: s.estPanelPilote,
      geometrie,
    });
  }
  if (passagesAller.length === 0) {
    return null;
  }

  const allerRetour = typeSortie === TYPE_SORTIE_ALLER_RETOUR;
  const passagesRetour: PassageTrajet[] = allerRetour
    ? [...passagesAller].reverse().map((p) => ({
        ...p,
        sens: SENS_PASSAGE_RETOUR,
        departId: p.arriveeId,
        arriveeId: p.departId,
        denivelePositifM: p.deniveleNegatifM,
        deniveleNegatifM: p.denivelePositifM,
        geometrie: [...p.geometrie].reverse(),
      }))
    : [];

  const passages = [...passagesAller, ...passagesRetour];
  return {
    type: TYPE_TRAJET_CONSEILLE,
    departId: passagesAller[0]!.departId,
    arriveeId: passagesAller[passagesAller.length - 1]!.arriveeId,
    typeSortie,
    allerRetour,
    passages,
    longueurM: passages.reduce((acc, p) => acc + p.longueurM, 0),
    denivelePositifM: passages.reduce((acc, p) => acc + p.denivelePositifM, 0),
    deniveleNegatifM: passages.reduce((acc, p) => acc + p.deniveleNegatifM, 0),
    geometrie: passages.flatMap((p) => p.geometrie),
    horsPanelPilote: passages.some((p) => !p.dansPanelPilote),
  };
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
        ? { ...selectionne, type: TYPE_TRAJET_CONSEILLE }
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
    const res = await evaluerPourTrajet({
      criteres,
      trajetReference: options?.trajetReference ?? null,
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
