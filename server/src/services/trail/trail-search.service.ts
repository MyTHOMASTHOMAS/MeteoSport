/**
 * [SRV-SVC-027] Service de recherche départ → arrivée et d'ajustement du
 * trajet choisi (`SPEC-TRAIL-01..03`, `SPEC-TRAIL-05`, `SPEC-TRAIL-06`,
 * `SPEC-ADMIN-04`, `ADR-007`, `ADR-008`).
 *
 * @packageDocumentation
 */
import {
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_POINTS_NON_RELIES,
  TYPE_SORTIE_ALLER_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";
import type {
  Contrainte,
  Itineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type {
  CriteresRecherche,
  DemandeAjustement,
} from "@meteosport/shared/types/trail-search.types.js";

import {
  ajusterTrajetChoisi,
  construireTrajetChoisi,
  identifierContraintesBloquantes,
} from "../../domain/trail/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import { creerCompleteurConseil } from "./trail-advice-completion.service.js";
import { libelleContrainteRecherche } from "./trail-constraints.service.js";
import {
  chargerGrapheTrail,
  resoudrePointSurGraphe,
} from "./trail-graph-adapter.service.js";
import {
  assemblerTrajetComplet,
  normaliserHeureDepartJourMeme,
  type DependancesAssemblageTrajet,
} from "./trail-itinerary-builder.service.js";

/** Options facultatives d'exécution d'une recherche ou d'un ajustement. */
export interface OptionsRechercheTrail {
  readonly profil?: Readonly<Record<string, unknown>> | null;
}

/** Dépendances injectées du service de recherche trail (`SRV-SVC-027`). */
export interface DependancesServiceRechercheTrail extends DependancesAssemblageTrajet {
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

/** API publique du service de recherche et d'ajustement trail. */
export interface ServiceRechercheTrail {
  readonly rechercher: (
    criteres: CriteresRecherche,
    options?: OptionsRechercheTrail,
  ) => Promise<Itineraire>;
  readonly ajuster: (
    demande: DemandeAjustement,
    options?: OptionsRechercheTrail,
  ) => Promise<Itineraire>;
}

/**
 * Crée le service de recherche départ → arrivée et d'ajustement (`SRV-SVC-027`).
 *
 * @param deps - Horloge, dépôts et services injectés.
 * @returns L'API `ServiceRechercheTrail`.
 */
export function creerServiceRechercheTrail(
  deps: Readonly<DependancesServiceRechercheTrail>,
): ServiceRechercheTrail {
  const completerConseil = creerCompleteurConseil(deps);

  const rechercher = async (
    criteres: CriteresRecherche,
    options?: OptionsRechercheTrail,
  ): Promise<Itineraire> => {
    const maintenant = deps.horloge.maintenant();
    const heureDepart = normaliserHeureDepartJourMeme(
      criteres.heureDepart,
      criteres.heureModifiee,
      maintenant,
    );
    const ref = await chargerGrapheTrail(deps.depotReferentiel);
    const dep = resoudrePointSurGraphe(
      ref.graphe,
      criteres.depart,
      deps.distanceRattachementMaxM,
      "depart",
    );
    const arr = resoudrePointSurGraphe(
      ref.graphe,
      criteres.arrivee,
      deps.distanceRattachementMaxM,
      "arrivee",
    );

    const contraintesGeo: Contrainte[] = [];
    if (dep.horsReferentiel) {
      contraintesGeo.push(
        libelleContrainteRecherche(CONTRAINTE_DEPART_HORS_REFERENTIEL, null),
      );
    }
    if (arr.horsReferentiel) {
      contraintesGeo.push(
        libelleContrainteRecherche(CONTRAINTE_ARRIVEE_HORS_REFERENTIEL, null),
      );
    }
    if (contraintesGeo.length > 0 || !dep.noeudId || !arr.noeudId) {
      return {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi: null,
        contraintes: contraintesGeo,
        parcoursProche: null,
        trajetConseille: null,
        messageTrajetConseille: null,
      };
    }

    const allerRetour = criteres.typeSortie === TYPE_SORTIE_ALLER_RETOUR;
    const entreeDomaine = {
      graphe: ref.graphe,
      departId: dep.noeudId,
      arriveeId: arr.noeudId,
      typeSortie: criteres.typeSortie,
      allerRetour,
      deniveleAccepteM: criteres.deniveleAccepte,
      difficulteMaximale: criteres.difficulteMaximale,
      echelleCotation: deps.echelleCotation,
      depart: dep.rattache ?? undefined,
      arrivee: arr.rattache ?? undefined,
    };

    const brutChoisi = construireTrajetChoisi(entreeDomaine);
    if (brutChoisi !== null) {
      const trajetChoisi = await assemblerTrajetComplet(deps, {
        trajetChoisi: brutChoisi,
        sentiersParId: ref.sentiersParId,
        maintenant,
        heureDepart,
        profil: options?.profil,
      });
      return completerConseil(
        {
          jour: heureDepart.jour,
          heureDepart: heureDepart.heureDepartIso,
          trajetChoisi,
          contraintes: [],
          parcoursProche: null,
          trajetConseille: null,
          messageTrajetConseille: null,
        },
        criteres,
        options,
      );
    }

    const diag = identifierContraintesBloquantes(entreeDomaine);
    const contraintes = diag.contraintes.map((c) =>
      libelleContrainteRecherche(c, diag.deniveleMinimalNecessaireM),
    );
    let parcoursProche: Trajet | null = null;
    if (diag.parcoursProche !== null) {
      parcoursProche = await assemblerTrajetComplet(deps, {
        trajetChoisi: diag.parcoursProche,
        sentiersParId: ref.sentiersParId,
        maintenant,
        heureDepart,
        profil: options?.profil,
      });
    }

    return completerConseil(
      {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi: null,
        contraintes:
          contraintes.length > 0
            ? contraintes
            : [libelleContrainteRecherche(CONTRAINTE_POINTS_NON_RELIES, null)],
        parcoursProche,
        trajetConseille: null,
        messageTrajetConseille: null,
      },
      criteres,
      options,
    );
  };

  const ajuster = async (
    demande: DemandeAjustement,
    options?: OptionsRechercheTrail,
  ): Promise<Itineraire> => {
    const maintenant = deps.horloge.maintenant();
    const { criteres } = demande;
    const heureDepart = normaliserHeureDepartJourMeme(
      criteres.heureDepart,
      criteres.heureModifiee,
      maintenant,
    );
    const ref = await chargerGrapheTrail(deps.depotReferentiel);
    const dep = resoudrePointSurGraphe(
      ref.graphe,
      criteres.depart,
      deps.distanceRattachementMaxM,
      "depart",
    );
    const arr = resoudrePointSurGraphe(
      ref.graphe,
      criteres.arrivee,
      deps.distanceRattachementMaxM,
      "arrivee",
    );
    if (!dep.noeudId || !arr.noeudId) {
      throw new ErreurRequeteInvalide(
        "Départ ou arrivée hors du référentiel pour l'ajustement.",
      );
    }

    const brutInitial = construireTrajetChoisi({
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
    if (brutInitial === null) {
      throw new ErreurRequeteInvalide("Aucun trajet initial valide à ajuster.");
    }

    const resAjustement = ajusterTrajetChoisi({
      graphe: ref.graphe,
      trajet: brutInitial,
      sentierRemplaceId: demande.sentierRemplaceId,
      sentierRemplacantId: demande.sentierRemplacantId,
      deniveleAccepteM: criteres.deniveleAccepte,
      difficulteMaximale: criteres.difficulteMaximale,
      echelleCotation: deps.echelleCotation,
    });
    if (resAjustement.refuse) {
      throw new ErreurRequeteInvalide(
        resAjustement.motif === "hors_referentiel"
          ? "Sentier de remplacement hors du référentiel."
          : "Le sentier de remplacement ne forme pas un trajet continu.",
      );
    }

    const trajetChoisi = await assemblerTrajetComplet(deps, {
      trajetChoisi: resAjustement.trajet,
      sentiersParId: ref.sentiersParId,
      maintenant,
      heureDepart,
      profil: options?.profil,
      avertissements: resAjustement.avertissements,
    });

    return completerConseil(
      {
        jour: heureDepart.jour,
        heureDepart: heureDepart.heureDepartIso,
        trajetChoisi,
        contraintes: [],
        parcoursProche: null,
        trajetConseille: null,
        messageTrajetConseille: null,
      },
      criteres,
      options,
    );
  };

  return Object.freeze({ rechercher, ajuster });
}
