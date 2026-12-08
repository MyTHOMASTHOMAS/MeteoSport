/**
 * @pendingAudit Sous-module extrait de `spot-page.service.ts` pour respecter
 * `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10, profondeur <= 3) : formatage
 * des prévisions 3 jours et des données marines d'un spot.
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  SECTEUR_SPOT,
  SECTEUR_ZONE,
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_PLUIE,
} from "@meteosport/shared/constants/weather.constants.js";
import type {
  CreneauMarin,
  DonneesMarines,
} from "@meteosport/shared/types/fishing.types.js";
import type {
  CreneauPrevision,
  PrevisionsZone,
} from "@meteosport/shared/types/weather.types.js";
import {
  instantReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

import {
  evaluerFraicheur,
  formulerMessageIndisponibilite,
  type ResultatPrevisionsZone,
} from "../../domain/meteo/index.js";
import { evaluerTendanceMaree } from "../../domain/peche/index.js";
import type { CreneauMarinStocke } from "../../types/weather-repository.types.js";
import {
  ajouterMessagePanne,
  datesFraicheur,
} from "../meteo/weather-read-format.service.js";
import { creerIndisponibilite } from "./fishing-data.service.js";
import { formaterIsoReunion } from "./fishing-geo.service.js";

/** Durée d'un créneau horaire, en millisecondes. */
const MS_PAR_HEURE = 3_600_000;

function construireCreneauPrevision(
  jour: string,
  h: {
    readonly heureLocale: number;
    readonly disponible: boolean;
    readonly temperatureC: number | null;
    readonly pluieMm: number | null;
    readonly ventMoyenKmh: number | null;
    readonly rafalesKmh: number | null;
    readonly ensoleillement: number | null;
  },
): CreneauPrevision {
  const hh = `${String(h.heureLocale).padStart(2, "0")}:00`;
  return {
    debutIso: formaterIsoReunion(instantReunion(jour, hh)),
    heureLocale: h.heureLocale,
    disponible: h.disponible,
    temperatureC: h.temperatureC,
    pluieMm: h.pluieMm,
    ventMoyenKmh: h.ventMoyenKmh,
    rafalesKmh: h.rafalesKmh,
    ensoleillement: h.ensoleillement,
  };
}

/**
 * Mappe un résultat domaine `ResultatPrevisionsZone` vers le contrat `PrevisionsZone`.
 *
 * @param zoneId - Zone id.
 * @param res - Res.
 * @returns Valeur de type `PrevisionsZone`.
 */
export function mapperPrevisionsZoneSpot(
  zoneId: string,
  res: ResultatPrevisionsZone,
  spotNom?: string,
): PrevisionsZone {
  const indisponible = res.fraicheur.etat !== ETAT_FRAICHEUR_COURANTE;
  const motif =
    res.fraicheur.dateDonnee === null
      ? MOTIF_METEO_SOURCE_INDISPONIBLE
      : MOTIF_METEO_PERIMEE;
  return {
    zoneId,
    nomZone: res.nomZone,
    fraicheur: {
      etat: res.fraicheur.etat,
      dateDonnee: res.fraicheur.dateDonnee
        ? {
            ...res.fraicheur.dateDonnee,
            date: formaterIsoReunion(new Date(res.fraicheur.dateDonnee.date)),
          }
        : null,
    },
    jours: res.jours.map((j) => ({
      date: j.date,
      heures: j.heures.map((h) => construireCreneauPrevision(j.date, h)),
      synthese: {
        premiereHeure: j.synthese.premiereHeure,
        temperatureMinC: j.synthese.temperatureMinC,
        temperatureMaxC: j.synthese.temperatureMaxC,
        pluieTotaleMm: j.synthese.pluieTotaleMm,
        ventMoyenMaxKmh: j.synthese.ventMoyenMaxKmh,
        rafalesMaxKmh: j.synthese.rafalesMaxKmh,
        partielle: j.synthese.partielle,
      },
    })),
    message: indisponible
      ? formulerMessageIndisponibilite({
          typeDonnee: TYPE_DONNEE_PLUIE,
          secteur: {
            type: SECTEUR_ZONE,
            nom: res.nomZone,
            dependants: spotNom ? [spotNom] : undefined,
          },
          motif,
        })
      : null,
  };
}

/**
 * Construit le bloc `DonneesMarines` daté et la tendance de marée d'un spot.
 *
 * @param args - Args.
 * @returns Valeur de type `DonneesMarines`.
 */
export function construireDonneesMarinesSpot(args: {
  readonly spotId: string;
  readonly spotNom: string;
  readonly lignes: readonly CreneauMarinStocke[];
  readonly maintenant: Readonly<Date>;
  readonly ageMaxMarinesH: number;
  readonly marineRetiree: boolean;
  /** Source marine en panne pour ce spot (`P-18`). */
  readonly sourceEnPanne?: boolean;
}): DonneesMarines {
  const { spotId, spotNom, lignes, maintenant, ageMaxMarinesH, marineRetiree } =
    args;
  const panne = (message: string | null): string | null =>
    ajouterMessagePanne(
      message,
      args.sourceEnPanne === true,
      TYPE_DONNEE_HOULE,
      {
        type: SECTEUR_SPOT,
        nom: spotNom,
      },
    );
  if (marineRetiree) {
    return {
      fraicheur: {
        etat: ETAT_FRAICHEUR_INDISPONIBLE,
        dateDonnee: null,
      },
      creneaux: [],
      message: `Données marines indisponibles pour le spot ${spotNom} (aucune source gratuite configurée).`,
    };
  }
  const fraicheurRes = evaluerFraicheur({
    ...datesFraicheur(lignes),
    maintenant,
    ageMaxHeures: ageMaxMarinesH,
  });
  const fraicheur = {
    etat: fraicheurRes.etat,
    dateDonnee: fraicheurRes.dateDonnee
      ? {
          ...fraicheurRes.dateDonnee,
          date: formaterIsoReunion(new Date(fraicheurRes.dateDonnee.date)),
        }
      : null,
  };
  if (fraicheur.etat !== ETAT_FRAICHEUR_COURANTE) {
    const indispo = creerIndisponibilite(
      TYPE_DONNEE_HOULE,
      spotId,
      spotNom,
      fraicheur,
    );
    return { fraicheur, creneaux: [], message: panne(indispo.message) };
  }

  const maintenantMs = maintenant.getTime();
  // L'heure en cours reste affichée ; un instantané unique non horaire
  // frais est conservé pour ne pas perdre la mesure (`CASE-METEO-29`).
  const filtresHoraires = lignes.filter(
    (l) => l.creneau.getTime() + MS_PAR_HEURE > maintenantMs,
  );
  const filtres =
    filtresHoraires.length === 0 && lignes.length === 1
      ? lignes
      : filtresHoraires;
  const hauteurs = filtres
    .filter(
      (l): l is CreneauMarinStocke & { readonly hauteurMaree: number } =>
        l.hauteurMaree !== null,
    )
    .map((l) => ({
      heure: formaterIsoReunion(l.creneau),
      hauteurM: l.hauteurMaree,
    }));
  const tendanceGlobale =
    hauteurs.length >= 2
      ? evaluerTendanceMaree({
          hauteurs,
          heureReference: formaterIsoReunion(maintenant),
        }).tendance
      : null;

  const creneaux: CreneauMarin[] = filtres.map((l) => ({
    debutIso: formaterIsoReunion(l.creneau),
    heureLocale: versFuseauReunion(l.creneau).heure,
    disponible: l.houle !== null || l.hauteurMaree !== null,
    houleM: l.houle,
    mareeM: l.hauteurMaree,
    tendanceMaree: tendanceGlobale,
  }));

  return { fraicheur, creneaux, message: panne(null) };
}
