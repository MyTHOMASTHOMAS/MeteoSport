/**
 * @pendingAudit Sous-module extrait de `fishing-vigilance-format.service.ts`
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes) : conversion d'un résultat
 * de vigilances de secteur vers le contrat `EtatVigilances` (`SHD-SCH-008`).
 *
 * @packageDocumentation
 */
import {
  NATURE_DATE_PRODUCTEUR,
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type {
  AlertePrioritaire,
  EtatVigilances,
  IndisponibiliteSecteur,
} from "@meteosport/shared/types/weather.types.js";

import type { VigilanceStockee } from "../../types/weather-repository.types.js";
import { formaterIsoReunion } from "../../utils/reunion-datetime.utils.js";

/** Résultat d'évaluation des vigilances d'un secteur pour le contrat `shared`. */
export interface VigilancesZoneResolvees {
  readonly zoneId?: string | null;
  readonly nomZone?: string | null;
  readonly fraicheur: Fraicheur;
  readonly vigilances: readonly VigilanceStockee[];
  readonly alertePrioritaire: AlertePrioritaire | null;
  readonly majeure: boolean;
  readonly absenceConfirmee?: boolean;
  readonly dateMiseAJour?: string | null;
  readonly enPanne?: boolean;
  readonly plafondAtteint?: boolean;
  readonly indisponibilite: IndisponibiliteSecteur | null;
}

/**
 * Indique si un niveau de vigilance est orange ou rouge (`R-19`).
 *
 * @param niveau - Niveau de vigilance.
 * @returns `true` si orange ou rouge.
 */
export function estVigilanceMajeure(niveau: string): boolean {
  return niveau === VIGILANCE_ORANGE || niveau === VIGILANCE_ROUGE;
}

/**
 * Construit un objet `EtatVigilances` conforme à `SHD-SCH-008`.
 *
 * @param res - Vigilances résolues d'une zone.
 * @returns L'état des vigilances prêt pour la réponse API.
 */
export function construireEtatVigilancesImpl(
  res: VigilancesZoneResolvees,
): EtatVigilances {
  return {
    ...(res.zoneId !== undefined ? { zoneId: res.zoneId } : {}),
    ...(res.nomZone !== undefined ? { nomZone: res.nomZone } : {}),
    fraicheur: res.fraicheur,
    vigilances: res.vigilances.map((v) => ({
      zoneId: v.zoneId,
      commune: res.nomZone ?? null,
      niveau: v.niveau as NiveauVigilance,
      phenomene: null,
      majeure: estVigilanceMajeure(v.niveau),
      dateDonnee: {
        date: formaterIsoReunion(v.majLe),
        nature: v.natureDate ?? NATURE_DATE_PRODUCTEUR,
      },
    })),
    message:
      res.indisponibilite?.message ??
      (res.absenceConfirmee ? "Absence de vigilance confirmée." : null),
    ...(res.absenceConfirmee !== undefined
      ? { absenceConfirmee: res.absenceConfirmee }
      : {}),
    ...(res.dateMiseAJour !== undefined
      ? { dateMiseAJour: res.dateMiseAJour }
      : {}),
    ...(res.enPanne === true ? { panne: true } : {}),
  };
}
