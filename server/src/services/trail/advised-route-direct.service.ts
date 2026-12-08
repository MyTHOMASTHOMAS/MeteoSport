/**
 * @pendingAudit Sous-module extrait de `advised-route.service.ts` pour
 * respecter `SPEC-ARCH-07` (`<= 300` lignes, `CC <= 10`) : résolution d'un
 * trajet direct pour déterminer si un trajet conseillé doit être proposé
 * (`CASE-TRAIL-48`).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_TRAJET_CONSEILLE,
  type TypeSortie,
} from "@meteosport/shared/constants/trail.constants.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import {
  construireTrajetChoisi,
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
  type DependancesAssemblageTrajet,
  type HeureDepartNormalisee,
} from "./trail-itinerary-builder.service.js";

/** Dépendances nécessaires pour résoudre un trajet direct de référence. */
export interface DependancesTrajetDirectConseil extends DependancesAssemblageTrajet {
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

/**
 * Construit le trajet brut d'un parcours du panel pilote (`aller` puis `retour`).
 *
 * @param parcours - Parcours pilote du référentiel.
 * @param sentiersParId - Sentiers indexés par identifiant.
 * @param typeSortie - Aller simple ou aller-retour.
 * @returns Trajet brut, ou `null` si un sentier du parcours est introuvable.
 */
export function construirePassagesParcours(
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
 * Résout le trajet direct départ → arrivée lorsque `trajetReference` n'est
 * pas fourni par l'appelant.
 *
 * @param deps - Services et dépôts trail injectés.
 * @param params - Critères, instant, heure de départ et profil.
 * @returns Le trajet direct assemblé, ou `null` si aucun chemin continu n'existe.
 */
export async function resoudreTrajetDirectSiAbsent(
  deps: Readonly<DependancesTrajetDirectConseil>,
  params: {
    readonly criteres: CriteresRecherche;
    readonly maintenant: Date;
    readonly heureDepart: HeureDepartNormalisee;
    readonly profil?: Readonly<Record<string, unknown>> | null;
  },
): Promise<Trajet | null> {
  const { criteres } = params;
  const ref = await chargerGrapheTrail(deps.depotReferentiel);
  const dep = resoudrePointSurGraphe(
    ref.graphe,
    criteres.depart,
    deps.distanceRattachementMaxM,
  );
  const arr = resoudrePointSurGraphe(
    ref.graphe,
    criteres.arrivee,
    deps.distanceRattachementMaxM,
  );
  if (!dep.noeudId || !arr.noeudId) {
    return null;
  }
  const brut = construireTrajetChoisi({
    graphe: ref.graphe,
    departId: dep.noeudId,
    arriveeId: arr.noeudId,
    typeSortie: criteres.typeSortie,
    allerRetour: criteres.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
    deniveleAccepteM: criteres.deniveleAccepte,
    difficulteMaximale: criteres.difficulteMaximale,
    echelleCotation: deps.echelleCotation,
    depart: dep.rattache ?? undefined,
    arrivee: arr.rattache ?? undefined,
  });
  if (brut === null) {
    return null;
  }
  return assemblerTrajetComplet(deps, {
    trajetChoisi: brut,
    sentiersParId: ref.sentiersParId,
    maintenant: params.maintenant,
    heureDepart: params.heureDepart,
    profil: params.profil,
  });
}

/**
 * Indique si au moins un sentier du trajet est fermé ou désactivé (`R-02`).
 *
 * @param trajet - Trajet de référence évalué.
 * @returns `true` s'il convient de proposer un trajet conseillé.
 */
export function trajetNecessiteConseil(trajet: Trajet | null): boolean {
  if (trajet === null) {
    return true;
  }
  return trajet.sentiers.some(
    (s) =>
      s.etat.etat === ETAT_SENTIER_FERME ||
      s.etat.etat === ETAT_SENTIER_DESACTIVE,
  );
}
