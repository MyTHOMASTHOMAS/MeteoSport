/**
 * [SRV-DOM-009] Détection des zones qui se chevauchent : emprises avec aire
 * intérieure commune **et** plages d'altitude `[min ; max[` qui se
 * recouvrent (`SPEC-METEO-02` AC-3, cas limite 3, `ADR-002`, `ADR-003`).
 *
 * Une frontière 2D partagée sans surface intérieure, ou une seule limite
 * d'altitude commune (secteur supérieur), n'est pas un chevauchement.
 *
 * @packageDocumentation
 */
import { comparerChaines } from "../../utils/stable-order.utils.js";
import { emprisesSeChevauchent } from "../geo/index.js";

import type {
  PaireZonesChevauchement,
  ZoneMeteo,
} from "./zone-segment.types.js";

/**
 * Indique si deux plages semi-ouvertes `[min ; max[` se recouvrent
 * (intersection de longueur strictement positive).
 *
 * @param aMin - Borne basse de A (`null` = −∞).
 * @param aMax - Borne haute de A (`null` = +∞).
 * @param bMin - Borne basse de B.
 * @param bMax - Borne haute de B.
 * @returns `true` si les altitudes communes forment un intervalle ouvert non vide.
 */
function plagesAltitudeSeRecouvrent(
  aMin: number | null,
  aMax: number | null,
  bMin: number | null,
  bMax: number | null,
): boolean {
  const debutA = aMin ?? Number.NEGATIVE_INFINITY;
  const finA = aMax ?? Number.POSITIVE_INFINITY;
  const debutB = bMin ?? Number.NEGATIVE_INFINITY;
  const finB = bMax ?? Number.POSITIVE_INFINITY;
  const debut = Math.max(debutA, debutB);
  const fin = Math.min(finA, finB);
  return debut < fin;
}

/**
 * Construit une paire d'identifiants triée lexicographiquement.
 *
 * @param idA - Premier identifiant.
 * @param idB - Second identifiant.
 * @returns La paire figée `zoneIdA` ≤ `zoneIdB`.
 */
function paireTriee(idA: string, idB: string): PaireZonesChevauchement {
  if (comparerChaines(idA, idB) <= 0) {
    return Object.freeze({ zoneIdA: idA, zoneIdB: idB });
  }
  return Object.freeze({ zoneIdA: idB, zoneIdB: idA });
}

/**
 * Détecte si deux zones se chevauchent (emprise intérieure et altitudes).
 *
 * @param zoneA - Première zone.
 * @param zoneB - Seconde zone.
 * @returns La paire nommée si chevauchement, sinon `null`.
 */
export function detecterChevauchementZones(
  zoneA: Readonly<ZoneMeteo>,
  zoneB: Readonly<ZoneMeteo>,
): PaireZonesChevauchement | null {
  if (zoneA.identifiant === zoneB.identifiant) {
    return null;
  }
  if (!emprisesSeChevauchent(zoneA.emprise, zoneB.emprise)) {
    return null;
  }
  if (
    !plagesAltitudeSeRecouvrent(
      zoneA.altitudeMin,
      zoneA.altitudeMax,
      zoneB.altitudeMin,
      zoneB.altitudeMax,
    )
  ) {
    return null;
  }
  return paireTriee(zoneA.identifiant, zoneB.identifiant);
}

/**
 * Liste toutes les paires de zones qui se chevauchent dans un découpage.
 *
 * Chaque paire apparaît une seule fois, indépendamment de l'ordre d'entrée.
 *
 * @param zones - Zones du découpage.
 * @returns Les paires figées, sans doublon.
 */
export function listerChevauchementsZones(
  zones: readonly ZoneMeteo[],
): readonly PaireZonesChevauchement[] {
  const paires: PaireZonesChevauchement[] = [];
  const vues = new Set<string>();
  for (let i = 0; i < zones.length; i += 1) {
    const a = zones[i];
    if (a === undefined) {
      continue;
    }
    for (let j = i + 1; j < zones.length; j += 1) {
      const b = zones[j];
      if (b === undefined) {
        continue;
      }
      const paire = detecterChevauchementZones(a, b);
      if (paire === null) {
        continue;
      }
      const cle = `${paire.zoneIdA}|${paire.zoneIdB}`;
      if (vues.has(cle)) {
        continue;
      }
      vues.add(cle);
      paires.push(paire);
    }
  }
  return Object.freeze(paires);
}
