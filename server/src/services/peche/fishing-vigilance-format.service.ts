/**
 * @pendingAudit Sous-module extrait de `fishing-data.service.ts` pour
 * respecter `SPEC-ARCH-07` : évaluation et formatage des vigilances d'un
 * secteur (`P-2`, `P-16`, `P-18`, `R-19`, `CASE-METEO-27/30/46`).
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  NATURE_DATE_PRODUCTEUR,
  SECTEUR_ZONE,
  TYPE_DONNEE_VIGILANCE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type { AlertePrioritaire } from "@meteosport/shared/types/weather.types.js";

import {
  evaluerFraicheur,
  formulerMessagePanne,
} from "../../domain/meteo/index.js";
import type {
  DepotMeteo,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import { formaterIsoReunion } from "../../utils/reunion-datetime.utils.js";
import { datesFraicheur } from "../meteo/weather-read-format.service.js";
import {
  estVigilanceMajeure,
  type VigilancesZoneResolvees,
} from "./fishing-vigilance-contract.service.js";
import {
  resultatHorsZone,
  resultatNonCourante,
  secteurZone,
  type SpotCourt,
} from "./fishing-vigilance-fallback.service.js";

export {
  construireEtatVigilancesImpl,
  type VigilancesZoneResolvees,
} from "./fishing-vigilance-contract.service.js";

/** Entrée de lecture des vigilances d'un secteur (`lireVigilancesSecteur`). */
export interface EntreeVigilancesSecteur {
  readonly depotMeteo: Pick<DepotMeteo, "lireVigilances"> &
    Partial<Pick<DepotMeteo, "estEnPanne" | "estPlafondAtteint">>;
  readonly zoneId: string | null;
  readonly nomZone?: string | null;
  readonly maintenant: Readonly<Date>;
  readonly ageMaxVigilancesH: number;
  readonly spot?: Readonly<{ readonly id: string; readonly nom: string }>;
}

function construireAlerteMajeure(
  actives: readonly VigilanceStockee[],
  zoneLabel: string,
): AlertePrioritaire {
  return {
    message: `Vigilance officielle majeure (${actives.map((v) => v.niveau).join(", ")}) sur la zone ${zoneLabel} : aucune sortie n'est jugée favorable (R-19).`,
    vigilances: actives.map((v) => ({
      zoneId: v.zoneId,
      commune: zoneLabel,
      niveau: v.niveau as NiveauVigilance,
      phenomene: null,
      majeure: true,
      dateDonnee: {
        date: formaterIsoReunion(v.majLe),
        nature: v.natureDate ?? NATURE_DATE_PRODUCTEUR,
      },
    })),
  };
}

function resultatCourant(args: {
  readonly zoneId: string;
  readonly zoneLabel: string;
  readonly stockees: readonly VigilanceStockee[];
  readonly fraicheur: Fraicheur;
  readonly dateMaj: string | null;
  readonly enPanne: boolean;
  readonly plafondAtteint: boolean;
  readonly spot?: SpotCourt;
}): VigilancesZoneResolvees {
  const {
    zoneId,
    zoneLabel,
    stockees,
    fraicheur,
    dateMaj,
    enPanne,
    plafondAtteint,
    spot,
  } = args;
  const actives = stockees.filter((v) => estVigilanceMajeure(v.niveau));
  const secteur = secteurZone(zoneLabel, spot);
  if (actives.length > 0) {
    return {
      zoneId,
      nomZone: zoneLabel,
      fraicheur,
      vigilances: stockees,
      alertePrioritaire: construireAlerteMajeure(actives, zoneLabel),
      majeure: true,
      absenceConfirmee: false,
      dateMiseAJour: dateMaj,
      enPanne,
      plafondAtteint,
      indisponibilite: enPanne
        ? {
            typeDonnee: TYPE_DONNEE_VIGILANCE,
            secteur: {
              type: SECTEUR_ZONE,
              id: zoneId,
              nom: zoneLabel,
              portion: null,
            },
            motif: MOTIF_METEO_SOURCE_INDISPONIBLE,
            message: formulerMessagePanne(TYPE_DONNEE_VIGILANCE, secteur),
            derniereDonnee: fraicheur.dateDonnee,
          }
        : null,
    };
  }
  if (enPanne || plafondAtteint) {
    const message = enPanne
      ? `L'absence de vigilance ne peut pas être confirmée : ${formulerMessagePanne(TYPE_DONNEE_VIGILANCE, secteur)}`
      : `L'absence de vigilance ne peut pas être confirmée pour la zone « ${zoneLabel} » (plafond quotidien d'appels atteint).`;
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
        motif: MOTIF_METEO_SOURCE_INDISPONIBLE,
        message,
        derniereDonnee: fraicheur.dateDonnee,
      },
    };
  }
  return {
    zoneId,
    nomZone: zoneLabel,
    fraicheur,
    vigilances: stockees,
    alertePrioritaire: null,
    majeure: false,
    absenceConfirmee: true,
    dateMiseAJour: dateMaj,
    enPanne: false,
    plafondAtteint: false,
    indisponibilite: null,
  };
}

/**
 * Évalue les vigilances stockées d'une zone donnée à l'instant courant.
 *
 * @param entree - Dépôt météo, zone, instant, âge maximal et spot éventuel.
 * @returns Résultat structuré des vigilances de la zone.
 */
export async function lireVigilancesSecteurImpl(
  entree: EntreeVigilancesSecteur,
): Promise<VigilancesZoneResolvees> {
  const { depotMeteo, zoneId, nomZone, maintenant, ageMaxVigilancesH, spot } =
    entree;
  if (!zoneId) {
    return resultatHorsZone(spot);
  }
  const zoneLabel = nomZone ?? zoneId;
  const [stockees, enPanne, plafondAtteint] = await Promise.all([
    depotMeteo.lireVigilances(zoneId),
    depotMeteo.estEnPanne?.("vigilances", zoneId) ?? Promise.resolve(false),
    depotMeteo.estPlafondAtteint?.("vigilances", zoneId) ??
      Promise.resolve(false),
  ]);
  const resFraicheur = evaluerFraicheur({
    ...datesFraicheur(stockees),
    maintenant,
    ageMaxHeures: ageMaxVigilancesH,
  });
  const dateMaj = resFraicheur.dateDonnee?.date
    ? formaterIsoReunion(new Date(resFraicheur.dateDonnee.date))
    : null;
  const fraicheur: Fraicheur = {
    etat: resFraicheur.etat,
    dateDonnee: resFraicheur.dateDonnee
      ? {
          ...resFraicheur.dateDonnee,
          date: dateMaj ?? resFraicheur.dateDonnee.date,
        }
      : null,
  };
  const contexte = {
    zoneId,
    zoneLabel,
    fraicheur,
    dateMaj,
    enPanne,
    plafondAtteint,
    spot,
  };
  return fraicheur.etat !== ETAT_FRAICHEUR_COURANTE
    ? resultatNonCourante(contexte)
    : resultatCourant({ ...contexte, stockees });
}
