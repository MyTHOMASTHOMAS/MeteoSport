/**
 * @pendingAudit Sous-module extrait de `fishing-vigilance-format.service.ts`
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`, `CASE-ARCH-23`) :
 * constructions de repli des vigilances hors zone ou non courantes.
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_INDISPONIBLE,
  MOTIF_METEO_HORS_ZONE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  SECTEUR_SPOT,
  SECTEUR_ZONE,
  TYPE_DONNEE_VIGILANCE,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";

import {
  formulerMessageIndisponibilite,
  formulerMessagePanne,
} from "../../domain/meteo/index.js";
import type { VigilancesZoneResolvees } from "./fishing-vigilance-contract.service.js";

/** Spot minimal utilisé pour formuler les messages d'indisponibilité. */
export type SpotCourt = Readonly<{ readonly id: string; readonly nom: string }>;

/**
 * Construit le descripteur de secteur de zone pour les messages d'indisponibilité.
 *
 * @param zoneLabel - Libellé lisible de la zone météo.
 * @param spot - Spot dépendant éventuel.
 * @returns Le descripteur de secteur de type `zone`.
 */
export function secteurZone(zoneLabel: string, spot?: SpotCourt) {
  return {
    type: SECTEUR_ZONE,
    nom: zoneLabel,
    dependants: spot ? [spot.nom] : undefined,
  } as const;
}

/**
 * Construit le résultat d'évaluation lorsque le secteur est hors découpage.
 *
 * @param spot - Spot concerné éventuel.
 * @returns État des vigilances marqué indisponible hors zone.
 */
export function resultatHorsZone(spot?: SpotCourt): VigilancesZoneResolvees {
  const indisponibilite: IndisponibiliteSecteur | null =
    spot === undefined
      ? null
      : {
          typeDonnee: TYPE_DONNEE_VIGILANCE,
          secteur: {
            type: SECTEUR_SPOT,
            id: spot.id,
            nom: spot.nom,
            portion: null,
          },
          motif: MOTIF_METEO_HORS_ZONE,
          message:
            formulerMessageIndisponibilite({
              typeDonnee: TYPE_DONNEE_VIGILANCE,
              secteur: { type: SECTEUR_SPOT, nom: spot.nom },
              motif: MOTIF_METEO_HORS_ZONE,
            }) + " L'absence de vigilance n'est pas confirmée.",
          derniereDonnee: null,
        };
  return {
    zoneId: null,
    nomZone: null,
    fraicheur: { etat: ETAT_FRAICHEUR_INDISPONIBLE, dateDonnee: null },
    vigilances: [],
    alertePrioritaire: null,
    majeure: false,
    absenceConfirmee: false,
    dateMiseAJour: null,
    enPanne: false,
    plafondAtteint: false,
    indisponibilite,
  };
}

/**
 * Construit le résultat d'évaluation lorsque la donnée de vigilance est absente ou périmée.
 *
 * @param args - Contexte de la zone, fraîcheur, état de panne et spot éventuel.
 * @returns État des vigilances accompagné du motif d'indisponibilité.
 */
export function resultatNonCourante(args: {
  readonly zoneId: string;
  readonly zoneLabel: string;
  readonly fraicheur: Fraicheur;
  readonly dateMaj: string | null;
  readonly enPanne: boolean;
  readonly plafondAtteint: boolean;
  readonly spot?: SpotCourt;
}): VigilancesZoneResolvees {
  const {
    zoneId,
    zoneLabel,
    fraicheur,
    dateMaj,
    enPanne,
    plafondAtteint,
    spot,
  } = args;
  const motif =
    fraicheur.dateDonnee === null
      ? MOTIF_METEO_SOURCE_INDISPONIBLE
      : MOTIF_METEO_PERIMEE;
  const secteur = secteurZone(zoneLabel, spot);
  const base = formulerMessageIndisponibilite({
    typeDonnee: TYPE_DONNEE_VIGILANCE,
    secteur,
    motif,
  });
  const suffixe = motif === MOTIF_METEO_PERIMEE ? " (donnée périmée)" : "";
  const panne = enPanne
    ? ` ${formulerMessagePanne(TYPE_DONNEE_VIGILANCE, secteur)}`
    : "";
  return {
    zoneId,
    nomZone: zoneLabel,
    fraicheur,
    vigilances: [],
    alertePrioritaire: null,
    majeure: false,
    absenceConfirmee: false,
    dateMiseAJour: dateMaj,
    enPanne,
    plafondAtteint,
    indisponibilite: {
      typeDonnee: TYPE_DONNEE_VIGILANCE,
      secteur: {
        type: SECTEUR_ZONE,
        id: zoneId,
        nom: zoneLabel,
        portion: null,
      },
      motif,
      message: `${base}${suffixe}${panne} L'absence de vigilance ne peut pas être confirmée.`,
      derniereDonnee: fraicheur.dateDonnee,
    },
  };
}
