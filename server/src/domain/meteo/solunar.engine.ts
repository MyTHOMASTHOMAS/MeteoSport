/**
 * [SRV-DOM-015] Phase et position de la Lune, lever et coucher du Soleil
 * par calcul astronomique local (Jean Meeus, *Astronomical Algorithms*),
 * sans appel externe (`SPEC-METEO-01` AC-6, `CASE-METEO-37`, `ADR-005`,
 * `REQ-107`). La dépendance `suncalc` reste au catalogue applicatif
 * (`ADR-005`) ; le moteur domaine applique les formules de référence Meeus
 * pour la reproductibilité des cas.
 *
 * Les instants et le jour civil sont fournis explicitement : aucun
 * `Date.now()` ni fuseau du processus n'intervient.
 *
 * @packageDocumentation
 */
import {
  ecliptiqueVersHorizontal,
  enDegres,
  enRadians,
  jourJulien,
  longitudeSoleil,
  normaliserDegres,
  parametresSoleil,
  positionLuneEcliptique,
  type PointLatLon,
} from "./solunar-astronomy.helper.js";

/** Évolution de la partie éclairée de la Lune. */
export type EvolutionLune = "croissante" | "decroissante";

/** Résultat de phase lunaire. */
export interface ResultatPhaseLune {
  /** Angle de phase en degrés (0 nouvelle, 90 premier quartier, 180 pleine, 270 dernier). */
  readonly anglePhaseDeg: number;
  /** Fraction éclairée de la face visible (`0` à `1`). */
  readonly partieEclairee: number;
  /** Sens d'évolution selon l'angle (seuil 180°). */
  readonly evolution: EvolutionLune;
}

/** Position locale de la Lune. */
export interface ResultatPositionLune {
  /** Hauteur au-dessus de l'horizon, en degrés. */
  readonly hauteurDeg: number;
  /** Direction depuis le nord, sens horaire (90° = est). */
  readonly directionDeg: number;
}

/** Lever et coucher du Soleil (bord supérieur, centre à −0,833°). */
export interface ResultatLeverCoucherSoleil {
  /** Instant du lever. */
  readonly lever: Date;
  /** Instant du coucher. */
  readonly coucher: Date;
}

/** Décalage Réunion UTC+4, en minutes. */
const DECALAGE_REUNION_MIN = 4 * 60;

/** Élévation du centre du Soleil au lever/coucher (bord supérieur). */
const ELEVATION_SOLEIL_LEVER_DEG = -0.833;

/**
 * Calcule la phase de la Lune à un instant donné.
 *
 * @param instant - Instant d'observation (absolu).
 * @param _point - Lieu (API unifiée ; phase géocentrique).
 * @returns Angle de phase, partie éclairée et évolution.
 */
export function calculerPhaseLune(
  instant: Date,
  _point: Readonly<PointLatLon>,
): ResultatPhaseLune {
  const jd = jourJulien(instant);
  const anglePhaseDeg = normaliserDegres(
    positionLuneEcliptique(jd).longitude - longitudeSoleil(jd),
  );
  const partieEclairee = Math.min(
    1,
    Math.max(0, (1 - Math.cos(enRadians(anglePhaseDeg))) / 2),
  );
  const evolution: EvolutionLune =
    anglePhaseDeg <= 180 ? "croissante" : "decroissante";
  return Object.freeze({ anglePhaseDeg, partieEclairee, evolution });
}

/**
 * Calcule la hauteur et la direction de la Lune depuis un lieu.
 *
 * @param instant - Instant d'observation.
 * @param point - Lieu (latitude / longitude).
 * @returns Hauteur et direction (depuis le nord).
 */
export function calculerPositionLune(
  instant: Date,
  point: Readonly<PointLatLon>,
): ResultatPositionLune {
  const jd = jourJulien(instant);
  const lune = positionLuneEcliptique(jd);
  return ecliptiqueVersHorizontal(lune.longitude, lune.latitude, jd, point);
}

/**
 * Angle horaire du lever/coucher (degrés), ou `null` si circumpolaire.
 *
 * @param latitudeDeg - Latitude du lieu.
 * @param declinaisonRad - Déclinaison solaire.
 * @returns Angle horaire en degrés.
 */
function angleHoraireLeverCoucher(
  latitudeDeg: number,
  declinaisonRad: number,
): number | null {
  const phi = enRadians(latitudeDeg);
  const cosH =
    (Math.sin(enRadians(ELEVATION_SOLEIL_LEVER_DEG)) -
      Math.sin(phi) * Math.sin(declinaisonRad)) /
    (Math.cos(phi) * Math.cos(declinaisonRad));
  if (cosH < -1 || cosH > 1) {
    return null;
  }
  return enDegres(Math.acos(cosH));
}

/**
 * Instant absolu depuis un jour civil Réunion et des minutes locales.
 *
 * @param dateJourReunion - Jour `YYYY-MM-DD`.
 * @param minutesLocales - Minutes depuis 00:00 UTC+4.
 * @returns L'instant UTC correspondant.
 */
function instantDepuisMinutesReunion(
  dateJourReunion: string,
  minutesLocales: number,
): Date {
  const base = new Date(`${dateJourReunion}T00:00:00.000+04:00`);
  return new Date(base.getTime() + minutesLocales * 60_000);
}

/**
 * Calcule le lever et le coucher du Soleil pour un jour civil à La Réunion.
 *
 * @param dateJourReunion - Jour `YYYY-MM-DD` (calendrier Réunion).
 * @param point - Lieu d'observation.
 * @returns Lever et coucher comme `Date` absolues.
 * @throws {RangeError} Si la date est invalide ou sans lever/coucher.
 */
export function calculerLeverCoucherSoleil(
  dateJourReunion: string,
  point: Readonly<PointLatLon>,
): ResultatLeverCoucherSoleil {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateJourReunion)) {
    throw new RangeError(`Date civile invalide : ${dateJourReunion}`);
  }
  const midiLocal = new Date(`${dateJourReunion}T12:00:00.000+04:00`);
  const { declinaisonRad, eqTempsMin } = parametresSoleil(
    jourJulien(midiLocal),
  );
  const ha = angleHoraireLeverCoucher(point.latitude, declinaisonRad);
  if (ha === null) {
    throw new RangeError("Pas de lever/coucher (Soleil circumpolaire)");
  }
  const midiSolaireMin =
    720 - 4 * point.longitude - eqTempsMin + DECALAGE_REUNION_MIN;
  return Object.freeze({
    lever: instantDepuisMinutesReunion(
      dateJourReunion,
      midiSolaireMin - 4 * ha,
    ),
    coucher: instantDepuisMinutesReunion(
      dateJourReunion,
      midiSolaireMin + 4 * ha,
    ),
  });
}
