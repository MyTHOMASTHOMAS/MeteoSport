/**
 * Fabriques de données météo conformes aux schémas `shared` (`SHD-SCH-008`) :
 * prévisions de zone sur 3 jours et prévisions d'un spot. Chaque objet est
 * validé par son schéma, un écart au contrat fait donc échouer le test.
 *
 * @packageDocumentation
 */
import {
  schemaDonneesMarines,
  schemaPageSpotComplete,
  schemaPrevisionsSpot,
} from "@meteosport/shared/schemas/fishing.schema.js";
import {
  schemaEtatVigilances,
  schemaPrevisionsZone,
} from "@meteosport/shared/schemas/weather.schema.js";

/** Décalage horaire de La Réunion dans les dates ISO produites. */
const DECALAGE_REUNION = "+04:00";

/** Mesures d'un créneau horaire (une mesure absente vaut `null`). */
export interface CreneauFixture {
  readonly heure: number;
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
  /** Heure non couverte par la source : toutes les mesures sont `null`. */
  readonly indisponible?: boolean;
}

/** Synthèse d'un jour telle que calculée par le serveur. */
export interface SyntheseFixture {
  readonly premiereHeure: number | null;
  readonly temperatureMinC: number | null;
  readonly temperatureMaxC: number | null;
  readonly pluieTotaleMm: number | null;
  readonly ventMoyenMaxKmh: number | null;
  readonly rafalesMaxKmh: number | null;
  readonly partielle: boolean;
}

/** Jour de prévisions (date civile `AAAA-MM-JJ`). */
export interface JourFixture {
  readonly date: string;
  readonly heures: readonly CreneauFixture[];
  readonly synthese: SyntheseFixture;
}

/** Options de {@link creerPrevisionsZone}. */
export interface PrevisionsZoneFixture {
  readonly zoneId: string;
  readonly nomZone: string;
  /** Date de la donnée (ISO avec fuseau), ou `null` si aucune donnée connue. */
  readonly dateDonnee: string | null;
  readonly nature?: "producteur" | "reception";
  readonly etat?: "courante" | "perimee" | "indisponible";
  readonly jours?: readonly JourFixture[];
  readonly message?: string | null;
}

/**
 * Construit la fraîcheur d'une donnée.
 *
 * @param etat - État de fraîcheur.
 * @param date - Date ISO de la donnée ou `null`.
 * @param nature - Nature de la date (producteur ou réception).
 * @returns Objet fraîcheur du contrat.
 */
export function creerFraicheur(
  etat: "courante" | "perimee" | "indisponible",
  date: string | null,
  nature: "producteur" | "reception" = "producteur",
): unknown {
  return { etat, dateDonnee: date === null ? null : { date, nature } };
}

/**
 * Construit des prévisions de zone sur 3 jours, validées par le schéma.
 *
 * @param options - Zone, date, état et jours.
 * @returns Corps `GET /api/meteo/zones/:id/previsions`.
 */
export function creerPrevisionsZone(options: PrevisionsZoneFixture): unknown {
  const etat = options.etat ?? "courante";
  return schemaPrevisionsZone.parse({
    zoneId: options.zoneId,
    nomZone: options.nomZone,
    fraicheur: creerFraicheur(etat, options.dateDonnee, options.nature),
    jours: (options.jours ?? []).map((jour) => ({
      date: jour.date,
      heures: jour.heures.map((c) => {
        const indisponible = c.indisponible === true;
        return {
          debutIso: `${jour.date}T${String(c.heure).padStart(2, "0")}:00:00${DECALAGE_REUNION}`,
          heureLocale: c.heure,
          disponible: !indisponible,
          temperatureC: indisponible ? null : c.temperatureC,
          pluieMm: indisponible ? null : c.pluieMm,
          ventMoyenKmh: indisponible ? null : c.ventMoyenKmh,
          rafalesKmh: indisponible ? null : c.rafalesKmh,
          ensoleillement: indisponible ? null : c.ensoleillement,
        };
      }),
      synthese: jour.synthese,
    })),
    message: options.message ?? null,
  });
}

/** Options de {@link creerPrevisionsSpot}. */
export interface PrevisionsSpotFixture {
  readonly spotId: string;
  /** Prévisions de la zone du spot (issues de {@link creerPrevisionsZone}). */
  readonly meteo: unknown;
  readonly marines?: unknown;
  readonly vigilances?: unknown;
  readonly alertePrioritaire?: unknown;
}

/**
 * Construit des données marines courantes sans créneau, validées.
 *
 * @param date - Date ISO de la donnée.
 * @returns Données marines du contrat.
 */
export function creerMarinesVides(date: string): unknown {
  return schemaDonneesMarines.parse({
    fraicheur: creerFraicheur("courante", date),
    creneaux: [],
    message: null,
  });
}

/**
 * Construit un état de vigilances courant sans vigilance, validé.
 *
 * @param date - Date ISO de la donnée.
 * @returns État des vigilances du contrat.
 */
export function creerVigilancesVides(date: string): unknown {
  return schemaEtatVigilances.parse({
    fraicheur: creerFraicheur("courante", date),
    vigilances: [],
    message: null,
  });
}

/**
 * Construit les prévisions d'un spot, validées par le schéma.
 *
 * @param options - Spot, météo de sa zone, marines et vigilances.
 * @returns Corps des prévisions du spot.
 */
export function creerPrevisionsSpot(options: PrevisionsSpotFixture): unknown {
  const dateParDefaut = "2027-01-15T06:00:00+04:00";
  return schemaPrevisionsSpot.parse({
    spotId: options.spotId,
    meteo: options.meteo,
    indisponibiliteMeteo: null,
    marines: options.marines ?? creerMarinesVides(dateParDefaut),
    vigilances: options.vigilances ?? creerVigilancesVides(dateParDefaut),
    alertePrioritaire: options.alertePrioritaire ?? null,
  });
}

/**
 * Construit la page complète d'un spot (`GET /api/spots/:id`), validée par
 * `schemaPageSpotComplete`.
 *
 * @param o - Identifiant, nom, alertes et prévisions du spot.
 * @returns Corps de la page spot.
 */
export function creerPageSpot(o: {
  readonly id: string;
  readonly nom: string;
  readonly alertes?: readonly string[];
  /** Prévisions du spot (issues de {@link creerPrevisionsSpot}). */
  readonly previsions?: unknown;
}): unknown {
  const previsions =
    (o.previsions as Record<string, unknown> | undefined) ??
    (creerPrevisionsSpot({
      spotId: o.id,
      meteo: creerPrevisionsZone({
        zoneId: "cote-ouest",
        nomZone: "Côte Ouest",
        dateDonnee: "2027-01-15T06:00:00+04:00",
      }),
    }) as Record<string, unknown>);
  const dateDe = (bloc: unknown): string | null =>
    (bloc as { fraicheur?: { dateDonnee?: { date?: string } | null } } | null)
      ?.fraicheur?.dateDonnee?.date ?? null;
  return schemaPageSpotComplete.parse({
    id: o.id,
    nom: o.nom,
    position: { lat: -21.0, lon: 55.27 },
    commune: null,
    alertes: (o.alertes ?? []).map((contenu, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      contenu,
      debut: "2027-01-15T02:00:00.000Z",
      expireLe: null,
    })),
    invitationReglementationLocale: null,
    previsions,
    sortieFavorableAutorisee: (previsions.alertePrioritaire ?? null) === null,
    dateMiseAJourMeteo: dateDe(previsions.meteo),
    dateMiseAJourMarines: dateDe(previsions.marines),
    dateMiseAJourVigilances: dateDe(previsions.vigilances),
  });
}
