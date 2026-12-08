/**
 * @pendingAudit Sous-module extrait de `comparator.service.ts` pour respecter
 * `SPEC-ARCH-07` (`<= 300` lignes) : résolution des zones météo et des
 * paramètres métier (`ADR-003`) du comparateur.
 *
 * @packageDocumentation
 */
import type { ZoneMeteo } from "../../domain/meteo/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import {
  lireParametresLecture,
  lireSeuilHeures,
  type SourceParametresLecture,
} from "../meteo/weather-read-format.service.js";
import {
  resoudreSeuilsFraicheur,
  type SeuilsFraicheurPeche,
} from "../peche/fishing-geo.service.js";
import { resoudreZonesEffectives } from "../trail/trail-zones.service.js";
import type { FormuleScoreComparateur } from "./comparator-formula.service.js";

const DEFAUT_RAYON_PROCHES_KM = 25;
const DEFAUT_SEUIL_EQUIVALENCE_R12 = 25;
const DEFAUT_SEUIL_VENT_INCONFORT_KMH = 40;

/** Paramètres et zones résolus pour une exécution du comparateur. */
export interface ContexteExecutionComparateur {
  readonly seuils: SeuilsFraicheurPeche;
  readonly rayonProchesKm: number;
  readonly seuilEquivalence: number;
  readonly seuilDefavorablePeche: number;
  readonly seuilVentInconfortKmh: number;
  readonly zonesMeteo: readonly ZoneMeteo[];
}

/**
 * Résout les paramètres métier (`ADR-003`) et les zones météo du comparateur.
 *
 * @param deps - Sources de paramètres, zones, dépôt météo et horloge.
 * @param formule - Formule résolue du score comparateur.
 * @returns Le contexte d'exécution prêt pour l'évaluation des candidats.
 */
export async function resoudreContexteComparateur(
  deps: Readonly<{
    readonly parametres?: SourceParametresLecture;
    readonly horloge: Horloge;
    readonly zonesMeteo?: readonly ZoneMeteo[];
    readonly depotMeteo: Partial<Pick<DepotMeteo, "lireZonesMeteo">>;
  }>,
  formule: FormuleScoreComparateur,
): Promise<ContexteExecutionComparateur> {
  const [params, zonesMeteo] = await Promise.all([
    lireParametresLecture(deps.parametres, undefined, deps.horloge),
    resoudreZonesEffectives(deps.zonesMeteo, deps.depotMeteo),
  ]);
  return {
    seuils: resoudreSeuilsFraicheur(params),
    rayonProchesKm: lireSeuilHeures(
      params,
      ["COMP.rayon_proches_km", "comparateur.rayon_proches_km"],
      DEFAUT_RAYON_PROCHES_KM,
    ),
    seuilEquivalence: lireSeuilHeures(
      params,
      ["COMP.seuil_equivalence_r12", "comparateur.seuil_equivalence_r12"],
      DEFAUT_SEUIL_EQUIVALENCE_R12,
    ),
    seuilDefavorablePeche: lireSeuilHeures(
      params,
      ["COMP.peche_defavorable_sous", "comparateur.peche_defavorable_sous"],
      formule.defavorableSous,
    ),
    seuilVentInconfortKmh: lireSeuilHeures(
      params,
      ["trail.seuil_vent_inconfort_kmh", "TRAIL.seuil_vent_inconfort_kmh"],
      DEFAUT_SEUIL_VENT_INCONFORT_KMH,
    ),
    zonesMeteo,
  };
}
