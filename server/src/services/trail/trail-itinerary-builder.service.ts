/**
 * @pendingAudit Sous-module extrait des services trail (`SRV-SVC-027..029`)
 * pour respecter `SPEC-ARCH-07` : normalisation de l'heure de départ du jour
 * même (`R-18`) et assemblage complet d'un `Trajet` (`SHD-SCH-006`).
 *
 * @packageDocumentation
 */
import { MENTION_DIFFICULTE_DEDUITE } from "@meteosport/shared/schemas/itinerary.schema.js";
import type {
  Trajet,
  ZoneTraversee,
} from "@meteosport/shared/types/itinerary.types.js";
import {
  heureReunion,
  instantReunion,
  jourReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

import {
  determinerDifficulteParcours,
  DIFFICULTE_NON_RENSEIGNEE,
  type TrajetChoisi,
} from "../../domain/trail/index.js";
import type { ZoneMeteo } from "../../domain/meteo/index.js";
import type { DepotAdministration } from "../../types/admin-repository.types.js";
import type {
  DepotReferentiel,
  PointEauStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import type { ServiceAlertes } from "../admin/alert.service.js";
import type { ServiceEvaluationItineraire } from "../calc/itinerary-assessment.service.js";
import type { GrapheSentiersEnMemoire } from "../referential/trail-graph.service.js";
import {
  identifiantTronconCalcul,
  mapperTronconsContrat,
} from "./trail-itinerary-mapper.service.js";
import { resoudreEchelleCotation } from "./trail-cotation-scale.service.js";
import { mapperResultatsCalcul } from "./trail-itinerary-results.service.js";
import { construireSentiersItineraire } from "./trail-status-resolver.service.js";
import {
  resoudreZonesEffectives,
  resoudreZonesParSentier,
  zonesTraverseesTrajet,
} from "./trail-zones.service.js";
import { expandirPassagesParZones } from "./trail-zone-troncons.service.js";
import { construireIndisponibilitesTrajet } from "./trail-indisponibilites.service.js";

const MS_PAR_MINUTE = 60_000;
const DEFAUT_ECHELLE_COTATION = ["T1", "T2", "T3", "T4", "T5", "T6"] as const;

/** Heure de départ normalisée sur le jour même de La Réunion (`R-18`). */
export interface HeureDepartNormalisee {
  readonly jour: string;
  readonly heureDepartIso: string;
  readonly dateDepart: Date;
}

/** Dépendances communes pour assembler un `Trajet` complet. */
export interface DependancesAssemblageTrajet {
  readonly depotReferentiel: Pick<DepotReferentiel, "listerPointsEau">;
  readonly depotAdministration: Pick<
    DepotAdministration,
    "listerForcagesNonLeves"
  >;
  readonly depotMeteo: Pick<
    DepotMeteo,
    "lireEtatsSentier" | "lireHistoriquePluies" | "estEnPanne"
  > &
    Partial<Pick<DepotMeteo, "lireZonesMeteo" | "estPlafondAtteint">>;
  readonly zonesMeteo?: readonly ZoneMeteo[];
  readonly serviceEvaluation: ServiceEvaluationItineraire;
  readonly serviceAlertes: Pick<
    ServiceAlertes,
    "listerAlertesEnCoursActivites"
  >;
  readonly obtenirGrapheEnMemoire?: () => GrapheSentiersEnMemoire | null;
  readonly echelleCotation?: readonly string[];
  readonly serviceParametres?: {
    readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
  };
}

/** Paramètres d'assemblage d'un trajet. */
export interface EntreeAssemblageTrajet {
  readonly trajetChoisi: TrajetChoisi;
  readonly sentiersParId: ReadonlyMap<string, SentierStocke>;
  readonly maintenant: Date;
  readonly heureDepart: HeureDepartNormalisee;
  readonly profil?: Readonly<Record<string, unknown>> | null;
  readonly avertissements?: readonly string[];
}

/**
 * Normalise l'heure de départ sur le jour calendaire courant à La Réunion
 * (`R-18`, `P-2`) et refuse une heure modifiée déjà passée (`400`).
 *
 * @param heureDepartIso - Date/heure ISO saisie.
 * @param isHeureModifiee - `true` si l'utilisateur a explicitement modifié l'heure.
 * @param maintenant - Instant courant lu depuis l'horloge.
 * @returns Jour civil, ISO `+04:00` et `Date` résolue.
 * @throws {ErreurRequeteInvalide} Si l'heure saisie est invalide, ou modifiée et déjà passée.
 */
export function normaliserHeureDepartJourMeme(
  heureDepartIso: string,
  isHeureModifiee: boolean,
  maintenant: Date,
): HeureDepartNormalisee {
  const dateSaisie = new Date(heureDepartIso);
  if (Number.isNaN(dateSaisie.getTime())) {
    throw new ErreurRequeteInvalide("Heure de départ invalide.");
  }
  const jour = jourReunion(maintenant);
  const hhmmSaisie = heureReunion(dateSaisie);
  const dateCible = instantReunion(jour, hhmmSaisie);

  const minuteSaisie = Math.floor(dateCible.getTime() / MS_PAR_MINUTE);
  const minuteMaintenant = Math.floor(maintenant.getTime() / MS_PAR_MINUTE);

  if (minuteSaisie < minuteMaintenant) {
    if (isHeureModifiee) {
      throw new ErreurRequeteInvalide(
        "L'heure de départ modifiée est déjà passée.",
      );
    }
    const hhmmActuel = heureReunion(maintenant);
    return {
      jour,
      heureDepartIso: `${jour}T${hhmmActuel}:00.000+04:00`,
      dateDepart: instantReunion(jour, hhmmActuel),
    };
  }

  return {
    jour,
    heureDepartIso: `${jour}T${hhmmSaisie}:00.000+04:00`,
    dateDepart: dateCible,
  };
}

/**
 * Assemble un `Trajet` complet (`SHD-SCH-006`) avec ses résultats de calcul
 * (`SHD-SCH-007`), états des sentiers, difficulté et alertes en cours.
 *
 * @param deps - Services et dépôts injectés.
 * @param entree - Trajet choisi, référentiel et instant.
 * @returns Trajet complet prêt pour la réponse HTTP.
 */
export async function assemblerTrajetComplet(
  deps: DependancesAssemblageTrajet,
  entree: EntreeAssemblageTrajet,
): Promise<Trajet> {
  const { trajetChoisi, sentiersParId, maintenant, heureDepart } = entree;
  const sentierIds = [
    ...new Set(trajetChoisi.passages.map((p) => p.sentierId)),
  ];

  const zonesEffectives = await resoudreZonesEffectives(
    deps.zonesMeteo,
    deps.depotMeteo,
  );
  const zonesTrajet = resoudreZonesParSentier(
    trajetChoisi.passages,
    sentiersParId,
    zonesEffectives,
    deps.obtenirGrapheEnMemoire,
  );
  const passagesEtendus = expandirPassagesParZones(
    trajetChoisi.passages,
    zonesTrajet,
  );

  const [pointsEauTous, forcagesTous, alertesMap] = await Promise.all([
    deps.depotReferentiel.listerPointsEau(),
    deps.depotAdministration.listerForcagesNonLeves(),
    deps.serviceAlertes.listerAlertesEnCoursActivites(sentierIds),
  ]);

  const { zoneParSentier, nomsZone } = zonesTrajet;
  // Toutes les zones traversées, une seule fois chacune (CASE-METEO-12).
  const zoneIds = [
    ...zonesTraverseesTrajet(trajetChoisi.passages, zonesTrajet),
  ];
  // Source des points d'eau en panne pour un sentier du trajet (`P-18`).
  const pannesEau = await Promise.all(
    sentierIds.map(
      (id) =>
        deps.depotMeteo.estEnPanne?.("points_eau", id) ??
        Promise.resolve(false),
    ),
  );
  const pointsEauSentiers: PointEauStocke[] = pointsEauTous.filter((pe) =>
    pe.sentierIds.some((id) => sentierIds.includes(id)),
  );

  const evaluation = await deps.serviceEvaluation.evaluer({
    profil: entree.profil ?? undefined,
    heureDepart: heureDepart.heureDepartIso,
    allerRetour: trajetChoisi.allerRetour,
    zoneIds,
    sentierIds,
    troncons: passagesEtendus.map((p, idx) => ({
      identifiant: identifiantTronconCalcul(p.sentierId, idx),
      sentierId: p.sentierId,
      zoneId: p.zoneId,
      nomZone: p.zoneId ? (nomsZone.get(p.zoneId) ?? p.zoneId) : undefined,
      sens: p.sens,
      longueurKm: p.longueurM / 1000,
      denivelePositifM: p.denivelePositifM,
      deniveleNegatifM: p.deniveleNegatifM,
      altitudes: p.geometrie.map((pt) => pt.alt),
      nomSentier: p.nomSentier,
    })),
    pointsEau: pointsEauSentiers.map((pe) => ({
      identifiant: pe.id,
      nom: pe.nom ?? undefined,
      sentierIds: pe.sentierIds,
      dateMiseAJourSource: pe.sourceMajLe,
    })),
    nomsReferentiel: sentierIds.map((id) => sentiersParId.get(id)?.nom ?? id),
    isSourcePointsEauEnPanne: pannesEau.some((p) => p),
  });

  const sentiersItineraire = await construireSentiersItineraire({
    passages: passagesEtendus,
    sentiersParId,
    forcagesTous,
    alertesMap,
    depotMeteo: deps.depotMeteo,
    maintenant,
    dateDepart: heureDepart.dateDepart,
    evaluationPassages: evaluation.passages,
    zoneParSentier,
    nomsZone,
    ageMaxEtatHeures: evaluation.ageMaxEtatSentiersH,
  });

  const difficulteCalc = determinerDifficulteParcours({
    passages: trajetChoisi.passages.map((p) => ({
      sentierId: p.sentierId,
      cotation: p.cotation,
      sens: p.sens,
    })),
    echelleCotation: await resoudreEchelleCotation(
      deps,
      DEFAUT_ECHELLE_COTATION,
    ),
    typeSortie: trajetChoisi.typeSortie,
    allerRetour: trajetChoisi.allerRetour,
  });

  const zones: ZoneTraversee[] = zoneIds.map((zoneId) => ({
    zoneId,
    nomZone: nomsZone.get(zoneId) ?? zoneId,
  }));

  const troncons = mapperTronconsContrat(
    passagesEtendus,
    evaluation,
    zoneParSentier,
    nomsZone,
  );
  const estMixteHorsPanel = sentiersItineraire.some((s) => !s.estPilote);
  const sourceEauDisponible = !(
    evaluation.resultats.pointsEau?.sourceIndisponible ?? false
  );
  const { indisponibilites, messagePointsEau } =
    await construireIndisponibilitesTrajet({
      passages: passagesEtendus,
      zoneIds,
      nomsZone,
      sentiersParId,
      sentiersItineraire,
      evaluation,
      depotMeteo: deps.depotMeteo,
      sourceEauDisponible,
    });
  const resultats = mapperResultatsCalcul(evaluation, {
    heureDepartIso: heureDepart.heureDepartIso,
    pointsEauStockes: pointsEauSentiers,
    estMixteHorsPanel,
    sentiersItineraire,
    indisponibilites,
    messagePointsEau,
  });

  return {
    type: trajetChoisi.type,
    typeSortie: trajetChoisi.typeSortie,
    sentiers: [...sentiersItineraire],
    troncons: [...troncons],
    longueurTotaleM: trajetChoisi.longueurM,
    denivelePositifTotalM: trajetChoisi.denivelePositifM,
    deniveleNegatifTotalM: trajetChoisi.deniveleNegatifM,
    difficulte: {
      cotationGlobale:
        difficulteCalc.difficulteGlobale === DIFFICULTE_NON_RENSEIGNEE
          ? null
          : difficulteCalc.difficulteGlobale,
      mention: MENTION_DIFFICULTE_DEDUITE,
      sentiersSansCotation: [...difficulteCalc.sentiersSansCotation],
    },
    zones,
    avertissements: [...(entree.avertissements ?? [])],
    resultats,
  };
}
