/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` : découpage
 * d'un `PassageTrajet` en sous-tronçons par zone météo et repérage des
 * portions hors découpage (`SPEC-METEO-02`, `SPEC-METEO-06`, `CASE-METEO-30`).
 *
 * @packageDocumentation
 */
import { SENS_PASSAGE_RETOUR } from "@meteosport/shared/constants/trail.constants.js";

import type { TronconParZone } from "../../domain/meteo/index.js";
import type { PassageTrajet } from "../../domain/trail/index.js";
import type { ZonesDuTrajet } from "./trail-zones.service.js";

/** Passage de trajet enrichi de sa zone effective et d'une portion hors zone. */
export interface PassageTrajetEtendu extends PassageTrajet {
  /** Zone du sous-tronçon, ou `null` s'il se situe hors découpage météo. */
  readonly zoneId: string | null;
  /** Libellé « portion du km X au km Y » lorsque `zoneId === null`. */
  readonly portionHorsZone?: string | null;
}

function formaterKm(km: number): string {
  const arrondi = Math.round(km * 100) / 100;
  return String(arrondi).replace(".", ",");
}

function libellePortionKm(debutKm: number, finKm: number): string {
  return `portion du km ${formaterKm(debutKm)} au km ${formaterKm(finKm)}`;
}

function construireSousPassage(
  passage: PassageTrajet,
  partie: TronconParZone,
  mesures: Readonly<{
    readonly debutKm: number;
    readonly finKm: number;
    readonly partM: number;
  }>,
): PassageTrajetEtendu {
  const { debutKm, finKm, partM } = mesures;
  const estRetour = passage.sens === SENS_PASSAGE_RETOUR;
  const ptsBruts = estRetour ? [...partie.points].reverse() : partie.points;
  const geometrie =
    ptsBruts.length >= 2
      ? ptsBruts.map((pt) => ({
          lon: pt.longitude,
          lat: pt.latitude,
          alt: pt.altitude,
        }))
      : passage.geometrie;

  return {
    ...passage,
    zoneId: partie.zoneId,
    longueurM: partM > 0 ? partM : passage.longueurM,
    denivelePositifM: estRetour ? partie.descenteM : partie.monteeM,
    deniveleNegatifM: estRetour ? partie.monteeM : partie.descenteM,
    geometrie,
    portionHorsZone:
      partie.zoneId === null ? libellePortionKm(debutKm, finKm) : null,
  };
}

function decouperPassage(
  passage: PassageTrajet,
  parties: readonly TronconParZone[] | undefined,
  zonePrincipaleId: string | null,
): readonly PassageTrajetEtendu[] {
  if (!parties || parties.length === 0) {
    return [{ ...passage, zoneId: zonePrincipaleId, portionHorsZone: null }];
  }
  if (parties.length === 1 && parties[0]!.zoneId !== null) {
    return [{ ...passage, zoneId: parties[0]!.zoneId, portionHorsZone: null }];
  }
  const sequence =
    passage.sens === SENS_PASSAGE_RETOUR ? [...parties].reverse() : parties;
  const longueurTotaleM = passage.longueurM;
  let cumulKm = 0;
  const sousPassages: PassageTrajetEtendu[] = [];

  for (const partie of sequence) {
    const partM = (longueurTotaleM * partie.partLongueurPct) / 100;
    if (partM < 1 && sequence.length > 1) {
      continue;
    }
    const debutKm = cumulKm;
    const finKm = cumulKm + partM / 1000;
    cumulKm = finKm;
    sousPassages.push(
      construireSousPassage(passage, partie, { debutKm, finKm, partM }),
    );
  }

  return sousPassages.length > 0
    ? sousPassages
    : [{ ...passage, zoneId: zonePrincipaleId, portionHorsZone: null }];
}

/**
 * Étend les passages d'un trajet pour isoler chaque traversée de zone et
 * chaque portion hors découpage météo.
 *
 * @param passages - Passages bruts du routage.
 * @param zonesTrajet - Zones et parties résolues pour le trajet.
 * @returns Liste ordonnée des passages à évaluer et exposer.
 */
export function expandirPassagesParZones(
  passages: readonly PassageTrajet[],
  zonesTrajet: Readonly<ZonesDuTrajet>,
): readonly PassageTrajetEtendu[] {
  const etendus: PassageTrajetEtendu[] = [];
  for (const p of passages) {
    const parties = zonesTrajet.partiesParSentier?.get(p.sentierId);
    const zonePrincipaleId =
      zonesTrajet.zoneParSentier.get(p.sentierId) ?? null;
    etendus.push(...decouperPassage(p, parties, zonePrincipaleId));
  }
  return etendus;
}
