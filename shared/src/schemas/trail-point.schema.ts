/**
 * Point de départ ou d'arrivée d'une demande trail : formes admises (point
 * d'accès du référentiel ou point saisi à La Réunion), normalisation et
 * comparaison (`SPEC-TRAIL-01` cas limites 1, 2 et 6, contrainte 4).
 *
 * Sous-module de `trail-search.schema.ts` (`SHD-SCH-005`), extrait pour
 * respecter la limite de 300 lignes physiques (`SPEC-ARCH-07`).
 *
 * @pendingAudit decoupe-volumetrie-SHD-SCH-005-a-inscrire-dans-signature-shared
 * @packageDocumentation
 */
import { z } from "zod";

import {
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
} from "../constants/trail.constants.js";
import {
  schemaIdentifiantReferentiel,
  schemaPointSaisi,
} from "./common.schema.js";

/** Point de recherche désigné par un point d'accès du référentiel. */
const schemaPointReference = z.object({
  type: z.literal("reference"),
  id: schemaIdentifiantReferentiel,
});

/** Point de recherche désigné par une position saisie à La Réunion. */
const schemaPointPosition = z.object({
  type: z.literal("position"),
  position: z.object({ lat: z.number(), lon: z.number() }),
  libelle: z.string().nullable(),
});

/** Point de recherche normalisé transmis au service. */
export const schemaPointRecherche = z.discriminatedUnion("type", [
  schemaPointReference,
  schemaPointPosition,
]);

/** Point de recherche normalisé. */
export type PointRecherche = z.infer<typeof schemaPointRecherche>;

/** Point de recherche désigné par un nom lisible (interface formulaire). */
const schemaPointNomme = z.object({
  nom: schemaIdentifiantReferentiel,
});

/** Valeur brute d'un point : identifiant, nom saisi ou coordonnée. */
export const schemaPointBrut = z.union([
  schemaIdentifiantReferentiel,
  schemaPointNomme,
  schemaPointSaisi,
]);

/** Valeur brute validée d'un point. */
export type PointBrut = z.infer<typeof schemaPointBrut>;

/**
 * Normalise un point : l'identifiant explicite prime, puis le point saisi,
 * puis la chaîne brute tenue pour un identifiant d'accès.
 *
 * @param id - Identifiant explicite (`departId`, `arriveeId`) éventuel.
 * @param brut - Valeur brute (`depart`, `arrivee`) éventuelle.
 * @returns Le point normalisé, ou `null` si aucun n'est renseigné.
 */
export function normaliserPoint(
  id: string | undefined,
  brut: Readonly<PointBrut> | undefined,
): PointRecherche | null {
  if (id !== undefined) {
    return { type: "reference", id };
  }
  if (brut === undefined) {
    return null;
  }
  if (typeof brut === "string") {
    return { type: "reference", id: brut };
  }
  if ("nom" in brut) {
    return { type: "reference", id: brut.nom };
  }
  return {
    type: "position",
    position: { lat: brut.latitude, lon: brut.longitude },
    libelle: brut.libelle,
  };
}

/**
 * Indique si deux points normalisés désignent le même lieu.
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns `true` si même identifiant ou mêmes coordonnées.
 */
export function memePoint(
  a: Readonly<PointRecherche>,
  b: Readonly<PointRecherche>,
): boolean {
  if (a.type === "reference" && b.type === "reference") {
    return a.id === b.id;
  }
  if (a.type === "position" && b.type === "position") {
    return (
      a.position.lat === b.position.lat && a.position.lon === b.position.lon
    );
  }
  return false;
}

function pointDepuisChampsPlats(args: {
  readonly brut: unknown;
  readonly idVal: unknown;
  readonly latVal: unknown;
  readonly lonVal: unknown;
  readonly pointObj: unknown;
}): unknown {
  const { brut, idVal, latVal, lonVal, pointObj } = args;
  if (idVal !== undefined || typeof brut !== "string") {
    return brut;
  }
  const obj = pointObj as Record<string, unknown> | null;
  if (
    obj !== null &&
    typeof obj === "object" &&
    typeof obj.latitude === "number" &&
    typeof obj.longitude === "number"
  ) {
    return { latitude: obj.latitude, longitude: obj.longitude, libelle: brut };
  }
  if (typeof latVal === "number" && typeof lonVal === "number") {
    return { latitude: latVal, longitude: lonVal, libelle: brut };
  }
  return brut;
}

/**
 * Normalise les champs plats (`latitudeDepart`, `pointDepart`, etc.) vers
 * `depart` / `arrivee` lorsqu'aucun identifiant explicite n'est fourni.
 *
 * @param entree - Corps JSON brut reçu avant validation Zod.
 * @returns Entrée éventuellement enrichie des coordonnées saisies.
 */
export function pretraiterPointsCriteresBruts(entree: unknown): unknown {
  if (entree === null || typeof entree !== "object" || Array.isArray(entree)) {
    return entree;
  }
  const o = entree as Record<string, unknown>;
  const depart = pointDepuisChampsPlats({
    brut: o.depart,
    idVal: o.departId,
    latVal: o.latitudeDepart,
    lonVal: o.longitudeDepart,
    pointObj: o.pointDepart,
  });
  const arrivee = pointDepuisChampsPlats({
    brut: o.arrivee,
    idVal: o.arriveeId,
    latVal: o.latitudeArrivee,
    lonVal: o.longitudeArrivee,
    pointObj: o.pointArrivee,
  });
  if (depart === o.depart && arrivee === o.arrivee) {
    return entree;
  }
  return { ...o, depart, arrivee };
}

const METRES_PAR_KM_SUGGESTION = 1000;

/**
 * Plage de distance en mètres : bornes min–max, ou distance unique.
 *
 * @param brut - Demande brute validée.
 * @returns La plage `[min, max]` en mètres, ou un message de refus.
 */
export function plageDistance(brut: {
  readonly distanceKm?: number;
  readonly distanceMinKm?: number;
  readonly distanceMaxKm?: number;
}): { readonly minM: number; readonly maxM: number } | string {
  const hasBornes =
    brut.distanceMinKm !== undefined || brut.distanceMaxKm !== undefined;
  if (brut.distanceKm !== undefined && hasBornes) {
    return "Saisissez une distance unique ou une plage, pas les deux.";
  }
  if (brut.distanceKm !== undefined) {
    const metres = brut.distanceKm * METRES_PAR_KM_SUGGESTION;
    return { minM: metres, maxM: metres };
  }
  if (brut.distanceMinKm === undefined || brut.distanceMaxKm === undefined) {
    return "Les deux bornes de distance sont obligatoires.";
  }
  if (brut.distanceMinKm > brut.distanceMaxKm) {
    return "La distance minimale dépasse la distance maximale.";
  }
  return {
    minM: brut.distanceMinKm * METRES_PAR_KM_SUGGESTION,
    maxM: brut.distanceMaxKm * METRES_PAR_KM_SUGGESTION,
  };
}

function resoudreModeEffectif(
  mode: "distance" | "niveau" | undefined,
  niveauSouhaite: string | undefined,
  hasDistanceSaisie: boolean,
): "distance" | "niveau" | undefined {
  if (mode !== undefined) return mode;
  if (niveauSouhaite !== undefined) return MODE_RECHERCHE_NIVEAU;
  return hasDistanceSaisie ? MODE_RECHERCHE_DISTANCE : undefined;
}

/**
 * Critère propre au mode : plage de distance ou niveau souhaité, jamais les deux.
 *
 * @param brut - Demande brute validée.
 * @returns Le critère du mode, ou un message de refus.
 */
export function critereDuMode(brut: {
  readonly mode?: "distance" | "niveau";
  readonly distanceKm?: number;
  readonly distanceMinKm?: number;
  readonly distanceMaxKm?: number;
  readonly niveauSouhaite?: string;
}):
  | {
      readonly mode: "distance";
      readonly distanceMinM: number;
      readonly distanceMaxM: number;
    }
  | { readonly mode: "niveau"; readonly niveauSouhaite: string }
  | string {
  const hasDistanceSaisie =
    brut.distanceKm !== undefined ||
    brut.distanceMinKm !== undefined ||
    brut.distanceMaxKm !== undefined;
  if (hasDistanceSaisie && brut.niveauSouhaite !== undefined) {
    return "Choisissez une distance ou un niveau, pas les deux.";
  }
  const modeEffectif = resoudreModeEffectif(
    brut.mode,
    brut.niveauSouhaite,
    hasDistanceSaisie,
  );
  if (modeEffectif === undefined) {
    return "Choisissez un mode (distance ou niveau).";
  }
  if (modeEffectif === MODE_RECHERCHE_NIVEAU) {
    return brut.niveauSouhaite === undefined
      ? "Le niveau souhaité est obligatoire."
      : { mode: MODE_RECHERCHE_NIVEAU, niveauSouhaite: brut.niveauSouhaite };
  }
  const plage = plageDistance(brut);
  return typeof plage === "string"
    ? plage
    : {
        mode: MODE_RECHERCHE_DISTANCE,
        distanceMinM: plage.minM,
        distanceMaxM: plage.maxM,
      };
}
