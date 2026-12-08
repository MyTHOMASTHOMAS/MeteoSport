/**
 * @pendingAudit Sous-module extrait de `comparator.service.ts` pour respecter
 * `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10, profondeur <= 3) : sélection et
 * évaluation des spots de pêche proches.
 *
 * @packageDocumentation
 */
import type { CriterePeche } from "@meteosport/shared/constants/fishing.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";
import {
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_PLUIE,
} from "@meteosport/shared/constants/weather.constants.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";

import type { CandidatSpotComparateur } from "../../domain/comp/index.js";
import type { ZoneMeteo } from "../../domain/meteo/index.js";
import { classerSpots, type BaremePeche } from "../../domain/peche/index.js";
import type { SpotStocke } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { VigilancesZoneResolvees } from "../peche/fishing-data.service.js";
import {
  calculerDistanceKm,
  estDansEmpriseReunion,
  type SeuilsFraicheurPeche,
} from "../peche/fishing-geo.service.js";
import { preparerSpotPourClassement } from "../peche/fishing-recommendation-prep.service.js";
import {
  scoreCandidat,
  type FormuleScoreComparateur,
} from "./comparator-formula.service.js";
import type { CandidatsEvalues } from "./comparator-trail-candidates.service.js";

/**
 * Sélectionne et évalue les spots de pêche proches du point de départ.
 *
 * @complexityExemption Évaluation parallèle des spots proches et gestion des indisponibilités
 * @param args - Args.
 * @returns Valeur de type `Promise<CandidatsEvalues<CandidatSpotComparateur>>`.
 */
export async function evaluerSpotsProches(args: {
  readonly spots: readonly SpotStocke[];
  readonly depart: Readonly<{
    readonly latitude: number;
    readonly longitude: number;
  }>;
  readonly rayonProchesKm: number;
  readonly debutDate: Date;
  readonly finDate: Date;
  readonly maintenant: Date;
  readonly seuils: SeuilsFraicheurPeche;
  readonly zonesMeteo: readonly ZoneMeteo[];
  readonly marineRetiree: boolean;
  readonly criteresRetires: readonly CriterePeche[];
  /** Formule du score (table de règles `comparateur`). */
  readonly formule: FormuleScoreComparateur;
  /** Barème des critères de pêche (table de règles `baremePeche`). */
  readonly bareme?: Readonly<BaremePeche>;
  readonly depotMeteo: Pick<
    DepotMeteo,
    | "lirePrevisions"
    | "lireVigilances"
    | "lireDonneesMarines"
    | "lireHistoriquePluies"
  >;
}): Promise<CandidatsEvalues<CandidatSpotComparateur>> {
  const candidats: CandidatSpotComparateur[] = [];
  const idsEvalues: string[] = [];
  const idsEcartes: string[] = [];
  const indisponibilites: IndisponibiliteSecteur[] = [];
  const vigilancesZones: VigilancesZoneResolvees[] = [];
  const datesSources: {
    readonly source: string;
    readonly dateMiseAJour: string | null;
  }[] = [];

  for (const spot of args.spots) {
    const [lon, lat] = spot.position.coordinates;
    const dansReunion = estDansEmpriseReunion(lon, lat);
    const distanceKm = calculerDistanceKm(args.depart, {
      latitude: lat,
      longitude: lon,
    });

    if (!dansReunion || distanceKm > args.rayonProchesKm) {
      idsEcartes.push(spot.id);
      continue;
    }
    idsEvalues.push(spot.id);

    const prep = await preparerSpotPourClassement({
      spot,
      depart: args.depart,
      debutDate: args.debutDate,
      finDate: args.finDate,
      maintenant: args.maintenant,
      seuils: args.seuils,
      zonesMeteo: args.zonesMeteo,
      marineRetiree: args.marineRetiree,
      depotMeteo: args.depotMeteo,
    });

    vigilancesZones.push(prep.vigilancesZone);
    indisponibilites.push(...prep.indisponibilites);
    datesSources.push({ source: "meteo", dateMiseAJour: prep.dateMeteo });
    datesSources.push({ source: "marine", dateMiseAJour: prep.dateMarines });
    datesSources.push({
      source: "vigilance",
      dateMiseAJour: prep.vigilancesZone.fraicheur.dateDonnee?.date ?? null,
    });

    const meteoIndispo = prep.indisponibilites.some(
      (i) => i.typeDonnee === TYPE_DONNEE_PLUIE,
    );
    const marinesIndispo =
      args.marineRetiree ||
      prep.indisponibilites.some((i) => i.typeDonnee === TYPE_DONNEE_HOULE);

    if (meteoIndispo && marinesIndispo) {
      candidats.push({
        id: spot.id,
        nom: spot.nom,
        distanceKm,
        zoneMeteo: prep.entree.zoneMeteo ?? null,
        evaluable: false,
        score: null,
        verdict: null,
        incomplet: true,
        criteresRetires: args.criteresRetires,
        criteresNonEvaluables: ["meteo", "houle"],
        justification: [
          "Conditions météo et marines indisponibles pour évaluer la pêche.",
        ],
      });
      continue;
    }

    const resClassement = classerSpots({
      heureReference: args.debutDate.toISOString(),
      criteresSansSource: args.criteresRetires,
      bareme: args.bareme,
      spots: [prep.entree],
    });
    const spotClasse = resClassement.classement[0];
    if (!spotClasse) {
      continue;
    }

    const nbDef = spotClasse.criteresDefavorables.length;
    const score = scoreCandidat(args.formule, nbDef);
    const nonEvaluables = spotClasse.criteresProvisoirementEcartes.map((c) =>
      String(c),
    );
    const verdict: NiveauVerdict = prep.vigilancesZone.majeure
      ? VERDICT_A_RISQUE
      : score < args.formule.defavorableSous
        ? VERDICT_DEFAVORABLE
        : VERDICT_FAVORABLE;

    candidats.push({
      id: spot.id,
      nom: spot.nom,
      distanceKm,
      zoneMeteo: prep.entree.zoneMeteo ?? null,
      evaluable: true,
      score,
      verdict,
      incomplet: nonEvaluables.length > 0,
      critereDefavorableEtabli: nbDef > 0,
      nbCriteresDefavorables: nbDef,
      criteresRetires: args.criteresRetires,
      criteresNonEvaluables: nonEvaluables,
      justification: [
        nbDef === 0
          ? "Conditions météo et marines favorables pour la pêche."
          : `${nbDef} critère(s) défavorable(s) pour la pêche.`,
      ],
    });
  }

  return {
    candidats,
    idsEvalues,
    idsEcartes,
    indisponibilites,
    vigilancesZones,
    datesSources,
  };
}
