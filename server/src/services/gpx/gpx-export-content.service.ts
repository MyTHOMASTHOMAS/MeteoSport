/**
 * @pendingAudit Sous-module extrait de `gpx-export.service.ts` (`SRV-SVC-035`)
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes par fichier) : chargement des
 * paramètres GPX, filtrage et fraîcheur des points d'eau, mapping du document
 * et des rappels de relecture.
 *
 * @packageDocumentation
 */
import {
  NATURE_DATE_PRODUCTEUR,
  VIGILANCE_ROUGE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";
import type { RappelValidation } from "@meteosport/shared/types/gpx.types.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import { distanceGeodesique } from "@meteosport/shared/utils/geo-distance.utils.js";

import type {
  RappelValidationGpx,
  SentierDocumentGpx,
} from "../../domain/gpx/index.js";
import type { TraceValideSession } from "../../types/http.types.js";
import type {
  PointEauStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";
import type { ServiceParametres } from "../config/parameters.service.js";
import type { VerificateurSourcePointsEau } from "../../types/gpx-session.types.js";

const MS_PAR_JOUR = 86_400_000;
const DEFAUT_PLAFOND_POINTS = 500;
const DEFAUT_TOLERANCE_ECART_M = 10;
const DEFAUT_TOLERANCE_DISTANCE_PCT = 2;
const DEFAUT_DISTANCE_MAX_EAU_M = 500;
const DEFAUT_AGE_MAX_EAU_JOURS = 30;

/** Paramètres lus pour l'export GPX. */
export interface ParametresExportGpx {
  readonly plafondPoints: number;
  readonly toleranceEcartM: number;
  readonly toleranceDistancePct: number;
  readonly distanceMaxPointEauM: number;
  readonly ageMaxSourcePointsEauJ: number;
}

function lireNombreParam(
  jeu: Readonly<Record<string, unknown>>,
  cle: string,
  defaut: number,
): number {
  const val = jeu[cle];
  return typeof val === "number" && Number.isFinite(val) ? val : defaut;
}

/**
 * Charge les paramètres GPX et points d'eau depuis `ServiceParametres`.
 *
 * @param serviceParametres - Service parametres.
 * @returns Valeur de type `Promise<ParametresExportGpx>`.
 */
export async function chargerParametresGpx(
  serviceParametres?: Pick<ServiceParametres, "lireJeuCourant">,
): Promise<ParametresExportGpx> {
  if (!serviceParametres) {
    return {
      plafondPoints: DEFAUT_PLAFOND_POINTS,
      toleranceEcartM: DEFAUT_TOLERANCE_ECART_M,
      toleranceDistancePct: DEFAUT_TOLERANCE_DISTANCE_PCT,
      distanceMaxPointEauM: DEFAUT_DISTANCE_MAX_EAU_M,
      ageMaxSourcePointsEauJ: DEFAUT_AGE_MAX_EAU_JOURS,
    };
  }
  const jeu = (await serviceParametres.lireJeuCourant()) as Readonly<
    Record<string, unknown>
  >;
  return {
    plafondPoints: lireNombreParam(
      jeu,
      "GPX.plafond_points",
      DEFAUT_PLAFOND_POINTS,
    ),
    toleranceEcartM: lireNombreParam(
      jeu,
      "GPX.tolerance_ecart_m",
      DEFAUT_TOLERANCE_ECART_M,
    ),
    toleranceDistancePct: lireNombreParam(
      jeu,
      "GPX.tolerance_distance_pct",
      DEFAUT_TOLERANCE_DISTANCE_PCT,
    ),
    distanceMaxPointEauM: lireNombreParam(
      jeu,
      "CALC.distance_max_point_eau_m",
      DEFAUT_DISTANCE_MAX_EAU_M,
    ),
    ageMaxSourcePointsEauJ: lireNombreParam(
      jeu,
      "REF.age_max_source_points_eau_j",
      DEFAUT_AGE_MAX_EAU_JOURS,
    ),
  };
}

/**
 * Convertit un rappel de relecture domaine en rappel du contrat partagé.
 *
 * @param rappel - Rappel.
 * @param trajet - Trajet.
 * @param dateDonnee - Date donnee.
 * @returns Valeur de type `RappelValidation`.
 */
export function mapperRappelRelecture(
  rappel: RappelValidationGpx,
  trajet: Trajet,
  dateDonnee: string,
): RappelValidation {
  const niveau: NiveauVigilance =
    rappel.alertePrioritaire?.niveau === VIGILANCE_ROUGE
      ? VIGILANCE_ROUGE
      : "orange";
  return {
    verdict: rappel.verdict,
    sentiersDesactives: [...rappel.sentiersDesactives],
    sentiersEtatInconnu: [...rappel.sentiersEtatInconnu],
    alertes: trajet.sentiers.flatMap((s) => s.alertes),
    alertePrioritaire: rappel.alertePrioritaire
      ? {
          message: rappel.alertePrioritaire.message,
          vigilances: [
            {
              zoneId: null,
              commune: null,
              niveau,
              phenomene: null,
              majeure: true,
              dateDonnee: {
                date: dateDonnee,
                nature: NATURE_DATE_PRODUCTEUR,
              },
            },
          ],
        }
      : null,
    message: rappel.message,
  };
}

/**
 * Indique si un point d'eau est associé à un sentier du tracé ou à proximité.
 *
 * @param pe - Pe.
 * @param sentierIdsSet - Sentier ids set.
 * @param sentiersStockes - Sentiers stockes.
 * @param distanceMaxM - Distance max m.
 * @returns Valeur de type `boolean`.
 */
export function pointEauProcheDuTrace(
  pe: PointEauStocke,
  sentierIdsSet: ReadonlySet<string>,
  sentiersStockes: readonly SentierStocke[],
  distanceMaxM: number,
): boolean {
  if (pe.sentierIds.some((id) => sentierIdsSet.has(id))) {
    return true;
  }
  const [peLon, peLat] = pe.position.coordinates;
  for (const s of sentiersStockes) {
    for (const [lon, lat] of s.trace.coordinates) {
      const dist = distanceGeodesique({ lat: peLat, lon: peLon }, { lat, lon });
      if (dist <= distanceMaxM) {
        return true;
      }
    }
  }
  return false;
}

function estDatePerimee(
  dateStr: string | null | undefined,
  maintenant: Date,
  ageMaxJours: number,
): boolean {
  if (!dateStr) {
    return false;
  }
  const majMs = Date.parse(dateStr);
  if (!Number.isFinite(majMs)) {
    return false;
  }
  return maintenant.getTime() - majMs > ageMaxJours * MS_PAR_JOUR;
}

/**
 * Retourne `true` si la source des points d'eau est indisponible ou périmée.
 *
 * @param pointsProches - Points proches.
 * @param maintenant - Maintenant.
 * @param ageMaxJours - Age max jours.
 * @param verifier - Verifier.
 * @returns Valeur de type `Promise<boolean>`.
 */
export async function evaluerDisponibilitePointsEau(
  pointsProches: readonly PointEauStocke[],
  maintenant: Date,
  ageMaxJours: number,
  verifier?: VerificateurSourcePointsEau,
): Promise<boolean> {
  if (verifier) {
    try {
      const etat = await verifier();
      if (!etat.disponible) {
        return true;
      }
      if (estDatePerimee(etat.dateMiseAJour, maintenant, ageMaxJours)) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return pointsProches.some((pe) =>
    estDatePerimee(pe.sourceMajLe, maintenant, ageMaxJours),
  );
}

/**
 * Prépare la liste ordonnée des sentiers pour le modèle de document GPX.
 *
 * @param traceValide - Trace valide.
 * @param sentiersStockes - Sentiers stockes.
 * @param etatsParId - Etats par id.
 * @returns Valeur de type `readonly SentierDocumentGpx[]`.
 */
export function mapperSentiersDocument(
  traceValide: TraceValideSession,
  sentiersStockes: readonly SentierStocke[],
  etatsParId: ReadonlyMap<string, string>,
): readonly SentierDocumentGpx[] {
  const stockesParId = new Map(sentiersStockes.map((s) => [s.id, s]));
  const resultat: SentierDocumentGpx[] = [];
  for (const arete of traceValide.aretes) {
    const s = stockesParId.get(arete.sentierId);
    if (!s) {
      continue;
    }
    resultat.push({
      id: s.id,
      nom: s.nom,
      sens: arete.sens,
      etat: etatsParId.get(s.id),
      points: s.trace.coordinates.map(([lon, lat, alt]) => ({
        lon: lon ?? 0,
        lat: lat ?? 0,
        ele: typeof alt === "number" && Number.isFinite(alt) ? alt : null,
      })),
    });
  }
  return resultat;
}
