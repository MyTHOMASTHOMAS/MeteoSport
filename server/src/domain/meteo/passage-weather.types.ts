/**
 * @pendingAudit Types partagés du moteur de météo au passage, extraits pour
 * tenir le plafond de 300 lignes (`SPEC-ARCH-07`, `SPEC-METEO-04`).
 *
 * @packageDocumentation
 */
import type { MotifIndisponibiliteMeteo } from "@meteosport/shared/constants/weather.constants.js";

import type { PrevisionHoraireBrute } from "./forecast-window-creneau.helper.js";

/** Paquet de prévisions d'une zone pour le passage. */
export interface PaquetZonePassage {
  readonly zoneId?: string;
  readonly nom?: string;
  readonly nomZone?: string;
  readonly dateMiseAJour?: string | Date | null;
  readonly ageMaxHeures?: number;
  readonly previsionsHoraires?: readonly PrevisionHoraireBrute[];
  readonly jours?: readonly string[];
}

/** Entrée du calcul de météo au passage. */
export interface ContexteMeteoPassage {
  readonly zoneId: string | null;
  readonly tronconId?: string;
  readonly sens?: string;
  readonly previsionsParZone: Readonly<
    Record<string, Readonly<PaquetZonePassage>>
  >;
  readonly heurePassageDebut: string | Date;
  readonly heurePassageFin: string | Date;
  readonly longueurKm?: number;
  readonly vitesseKmh?: number;
  readonly instant: string | Date;
  readonly ageMaxHeures: number;
  readonly fuseau?: string;
}

/** Mesures d'une partie (null si indisponible). */
export interface MesuresPassage {
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
}

/** Météo d'une partie de passage (un créneau). */
export interface MeteoPartiePassage extends MesuresPassage {
  readonly zoneId: string | null;
  readonly nomZone: string | null;
  readonly tronconId?: string;
  readonly sens?: string;
  readonly debutIso: string;
  readonly finIso: string;
  readonly heurePrevision: string | null;
  readonly dateMiseAJour: string | null;
  readonly disponible: boolean;
  readonly indisponible: boolean;
  readonly motif: MotifIndisponibiliteMeteo | null;
  readonly motifIndisponibilite: MotifIndisponibiliteMeteo | null;
  readonly statut: string | null;
  readonly message: string | null;
  readonly heureNonCouverte: string | null;
  readonly longueurKm?: number;
}
