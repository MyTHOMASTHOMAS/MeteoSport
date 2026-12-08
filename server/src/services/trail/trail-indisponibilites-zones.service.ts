/**
 * @pendingAudit Sous-module extrait de `trail-indisponibilites.service.ts`
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes) : helpers de secteur hors zone,
 * états sentiers manquants et formatage des dates producteur en `+04:00`.
 *
 * @packageDocumentation
 */
import {
  MOTIF_METEO_HORS_ZONE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  NATURE_DATE_PRODUCTEUR,
  SECTEUR_HORS_ZONE,
  SECTEUR_SENTIER,
  TYPE_DONNEE_ETAT_SENTIER,
  TYPE_DONNEE_TEMPERATURE,
} from "@meteosport/shared/constants/weather.constants.js";
import type { DateDonnee } from "@meteosport/shared/types/common.types.js";
import type { SentierItineraire } from "@meteosport/shared/types/itinerary.types.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";

import { formulerMessageIndisponibilite } from "../../domain/meteo/index.js";
import type { SentierStocke } from "../../types/referential-repository.types.js";
import { formaterIsoReunion } from "../../utils/reunion-datetime.utils.js";
import type { PassageTrajetEtendu } from "./trail-zone-troncons.service.js";

/**
 * Formate une date producteur en fuseau La Réunion (`+04:00`).
 *
 * @param dateBrute - Date ISO brute optionnelle.
 * @returns Date datée `producteur`, ou `null`.
 */
export function dateProducteurReunion(
  dateBrute: string | null | undefined,
): DateDonnee | null {
  if (!dateBrute) {
    return null;
  }
  const ms = Date.parse(dateBrute);
  return {
    date: Number.isFinite(ms) ? formaterIsoReunion(new Date(ms)) : dateBrute,
    nature: NATURE_DATE_PRODUCTEUR,
  };
}

/**
 * Retourne les noms uniques des sentiers traversant `zoneId`.
 *
 * @param zoneId - Identifiant de zone météo.
 * @param passages - Passages du trajet.
 * @param sentiersParId - Référentiel des sentiers indexé par identifiant.
 * @returns Noms des sentiers concernés sans doublons.
 */
export function sentiersDeZone(
  zoneId: string,
  passages: readonly PassageTrajetEtendu[],
  sentiersParId: ReadonlyMap<string, SentierStocke>,
): readonly string[] {
  const noms: string[] = [];
  const vus = new Set<string>();
  for (const p of passages) {
    if (p.zoneId !== zoneId || vus.has(p.sentierId)) {
      continue;
    }
    vus.add(p.sentierId);
    noms.push(
      sentiersParId.get(p.sentierId)?.nom ?? p.nomSentier ?? p.sentierId,
    );
  }
  return noms;
}

/**
 * Ajoute les indisponibilités des portions de sentier hors découpage météo.
 *
 * @param passages - Passages du trajet.
 * @param sentiersParId - Référentiel des sentiers indexé par identifiant.
 * @param cible - Tableau accumulant les indisponibilités.
 * @returns Rien (ajoute les entrées dans `cible`).
 */
export function ajouterIndisposHorsZone(
  passages: readonly PassageTrajetEtendu[],
  sentiersParId: ReadonlyMap<string, SentierStocke>,
  cible: IndisponibiliteSecteur[],
): void {
  const vus = new Set<string>();
  for (const p of passages) {
    if (p.zoneId !== null) {
      continue;
    }
    const portion = p.portionHorsZone ?? null;
    const cle = `${p.sentierId}:${portion ?? ""}`;
    if (vus.has(cle)) {
      continue;
    }
    vus.add(cle);
    const nomSentier =
      sentiersParId.get(p.sentierId)?.nom ?? p.nomSentier ?? p.sentierId;
    cible.push({
      typeDonnee: TYPE_DONNEE_TEMPERATURE,
      secteur: {
        type: SECTEUR_HORS_ZONE,
        id: p.sentierId,
        nom: nomSentier,
        portion,
      },
      motif: MOTIF_METEO_HORS_ZONE,
      message: formulerMessageIndisponibilite({
        typeDonnee: "previsions",
        secteur: { type: SECTEUR_HORS_ZONE, nom: nomSentier, portion },
        motif: MOTIF_METEO_HORS_ZONE,
      }),
      derniereDonnee: null,
    });
  }
}

/**
 * Ajoute les indisponibilités d'état de sentier lorsqu'aucune info n'est reçue.
 *
 * @param sentiers - Sentiers résolus de l'itinéraire.
 * @param cible - Tableau accumulant les indisponibilités.
 * @returns Rien (ajoute les entrées dans `cible`).
 */
export function ajouterIndisposEtatsSentiers(
  sentiers: readonly SentierItineraire[],
  cible: IndisponibiliteSecteur[],
): void {
  for (const s of sentiers) {
    if (!s.etat.aucuneInformation || s.etat.message === null) {
      continue;
    }
    cible.push({
      typeDonnee: TYPE_DONNEE_ETAT_SENTIER,
      secteur: { type: SECTEUR_SENTIER, id: s.id, nom: s.nom, portion: null },
      motif: s.etat.miseAJour
        ? MOTIF_METEO_PERIMEE
        : MOTIF_METEO_SOURCE_INDISPONIBLE,
      message: s.etat.message,
      derniereDonnee: s.etat.miseAJour,
    });
  }
}
