/**
 * @pendingAudit Sous-module extrait de `fishing-recommendation.service.ts`
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10, profondeur <= 3) :
 * préparation des entrées spot pour le moteur de classement et mapping contrat.
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  NATURE_DATE_PRODUCTEUR,
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_VENT,
} from '@meteosport/shared/constants/weather.constants.js';
import { TEXTE_INVITATION_REGLEMENTATION_LOCALE } from '@meteosport/shared/schemas/referential.schema.js';
import type { SpotRecommande } from '@meteosport/shared/types/fishing.types.js';
import type { AlerteAffichee } from '@meteosport/shared/types/referential.types.js';
import type {
  AlertePrioritaire,
  IndisponibiliteSecteur,
} from '@meteosport/shared/types/weather.types.js';

import { calculerPhaseLune, evaluerFraicheur, type ZoneMeteo } from '../../domain/meteo/index.js';
import type { SpotClasse, SpotPecheEntree } from '../../domain/peche/index.js';
import type { SpotStocke } from '../../types/referential-repository.types.js';
import type {
  CreneauMarinStocke,
  DepotMeteo,
  PrevisionHoraireStockee,
} from '../../types/weather-repository.types.js';
import {
  datesFraicheur,
  nommerZone,
  type ZoneNommee,
} from '../meteo/weather-read-format.service.js';
import {
  creerIndisponibilite,
  extraireTendanceMareeCreneau,
  lireCumulPluieZone,
  lireVigilancesSecteur,
  type VigilancesZoneResolvees,
} from './fishing-data.service.js';
import {
  calculerDistanceKm,
  formaterIsoReunion,
  resoudreZoneSpot,
  type SeuilsFraicheurPeche,
} from './fishing-geo.service.js';

const MS_PAR_HEURE = 3_600_000;

/** Résultat préparé pour un spot candidat avant classement. */
export interface DonneesSpotPreparees {
  readonly entree: SpotPecheEntree;
  readonly dateMeteo: string | null;
  readonly dateMarines: string | null;
  readonly vigilancesZone: VigilancesZoneResolvees;
  readonly indisponibilites: readonly IndisponibiliteSecteur[];
}

function moyenneNumerique(valeurs: readonly (number | null)[]): number | null {
  const valides = valeurs.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valides.length === 0) {
    return null;
  }
  return valides.reduce((acc, v) => acc + v, 0) / valides.length;
}

function filtrerDansCreneau<T extends { readonly creneau: Date }>(
  lignes: readonly T[],
  debutMs: number,
  finMs: number,
): readonly T[] {
  const dansFenetre = lignes.filter((l) => {
    const t = l.creneau.getTime();
    return t + MS_PAR_HEURE > debutMs && t < finMs;
  });
  return dansFenetre.length > 0 ? dansFenetre : lignes;
}

/**
 * Prépare les données météo, marines, pluies et vigilances d'un spot.
 *
 * @complexityExemption Chargement parallèle et agrégation fraîcheur/indisponibilités multi-sources
 * @param args - Args.
 * @returns Valeur de type `Promise<DonneesSpotPreparees>`.
 */
export async function preparerSpotPourClassement(args: {
  readonly spot: SpotStocke;
  readonly depart: Readonly<{
    readonly latitude: number;
    readonly longitude: number;
  }>;
  readonly debutDate: Date;
  readonly finDate: Date;
  readonly maintenant: Date;
  readonly seuils: SeuilsFraicheurPeche;
  readonly zonesMeteo: readonly ZoneMeteo[];
  /** Découpage servant à nommer les zones ; `zonesMeteo` à défaut. */
  readonly zonesNommees?: readonly ZoneNommee[];
  readonly marineRetiree: boolean;
  readonly depotMeteo: Pick<
    DepotMeteo,
    'lirePrevisions' | 'lireVigilances' | 'lireDonneesMarines' | 'lireHistoriquePluies'
  >;
}): Promise<DonneesSpotPreparees> {
  const { spot, depart, debutDate, finDate, maintenant, seuils } = args;
  const [lon, lat, alt] = spot.position.coordinates;
  const distanceKm = calculerDistanceKm(depart, {
    latitude: lat,
    longitude: lon,
  });
  const zoneId = resoudreZoneSpot(
    { longitude: lon, latitude: lat, altitude: alt },
    spot.secteurPluieZoneId,
    args.zonesMeteo,
  );

  const nomZone = zoneId ? nommerZone(zoneId, args.zonesNommees ?? args.zonesMeteo) : undefined;

  const [previsions, marines, vigilancesZone, pluie48h] = await Promise.all([
    zoneId
      ? args.depotMeteo.lirePrevisions(zoneId)
      : Promise.resolve<readonly PrevisionHoraireStockee[]>([]),
    args.marineRetiree
      ? Promise.resolve<readonly CreneauMarinStocke[]>([])
      : args.depotMeteo.lireDonneesMarines(spot.id),
    lireVigilancesSecteur({
      depotMeteo: args.depotMeteo,
      zoneId,
      nomZone,
      maintenant,
      ageMaxVigilancesH: seuils.ageMaxVigilancesH,
    }),
    lireCumulPluieZone(args.depotMeteo, zoneId, maintenant, {
      fenetreHeures: seuils.fenetrePluieH,
      ageMaxHeures: seuils.ageMaxPrevisionsH,
    }),
  ]);

  const fraicheurMeteo = evaluerFraicheur({
    ...datesFraicheur(previsions),
    maintenant,
    ageMaxHeures: seuils.ageMaxPrevisionsH,
  });
  const fraicheurMarines = evaluerFraicheur({
    ...datesFraicheur(marines),
    maintenant,
    ageMaxHeures: seuils.ageMaxMarinesH,
  });

  const indispos: IndisponibiliteSecteur[] = [];
  if (zoneId && fraicheurMeteo.etat !== ETAT_FRAICHEUR_COURANTE) {
    indispos.push(
      creerIndisponibilite(TYPE_DONNEE_PLUIE, zoneId, nomZone ?? zoneId, fraicheurMeteo),
    );
  }
  if (!args.marineRetiree && fraicheurMarines.etat !== ETAT_FRAICHEUR_COURANTE) {
    indispos.push(creerIndisponibilite(TYPE_DONNEE_HOULE, spot.id, spot.nom, fraicheurMarines));
  }
  if (vigilancesZone.indisponibilite) {
    indispos.push(vigilancesZone.indisponibilite);
  }

  const prevFenetre = filtrerDansCreneau(previsions, debutDate.getTime(), finDate.getTime());
  const marinesFenetre = filtrerDansCreneau(marines, debutDate.getTime(), finDate.getTime());
  const coeffSolunaire = Math.round(
    Math.abs(
      2 * calculerPhaseLune(debutDate, { latitude: lat, longitude: lon }).partieEclairee - 1,
    ) * 100,
  );
  const dateMeteo = fraicheurMeteo.date;
  const dateMarines = args.marineRetiree ? null : fraicheurMarines.date;
  const ventsPrev = prevFenetre
    .filter((p) => p.typeDonnee === TYPE_DONNEE_VENT)
    .map((p) => p.valeur);
  const pluiesPrev = prevFenetre
    .filter((p) => p.typeDonnee === TYPE_DONNEE_PLUIE)
    .map((p) => p.valeur);
  const ventKmH =
    moyenneNumerique(ventsPrev) ?? moyenneNumerique(marinesFenetre.map((m) => m.vent));
  const vigRef = vigilancesZone.vigilances.find((v) => v.niveau.length > 0);
  const dateVig = vigilancesZone.fraicheur.dateDonnee?.date ?? null;

  return {
    entree: {
      id: spot.id,
      nom: spot.nom,
      secteurPluie: zoneId,
      zoneMeteo: zoneId,
      distanceKm,
      vigilance: {
        niveau: vigRef?.niveau ?? null,
        majeure: vigilancesZone.majeure,
        dateMiseAJour: dateVig,
        sourceDisponible: vigilancesZone.fraicheur.etat === ETAT_FRAICHEUR_COURANTE,
        etat: vigilancesZone.fraicheur.etat,
      },
      donnees: {
        ventKmH,
        dateMiseAJourVent: dateMeteo ?? dateMarines,
        ventEtat:
          fraicheurMeteo.etat === ETAT_FRAICHEUR_COURANTE ||
          fraicheurMarines.etat === ETAT_FRAICHEUR_COURANTE
            ? ETAT_FRAICHEUR_COURANTE
            : fraicheurMeteo.etat,
        houleM: args.marineRetiree ? null : moyenneNumerique(marinesFenetre.map((m) => m.houle)),
        dateMiseAJourHoule: dateMarines,
        houleEtat: fraicheurMarines.etat,
        mareeTendance: args.marineRetiree
          ? null
          : extraireTendanceMareeCreneau(marinesFenetre, formaterIsoReunion(debutDate)),
        dateMiseAJourMaree: dateMarines,
        mareeEtat: fraicheurMarines.etat,
        solunaireCoefficient: coeffSolunaire,
        dateMiseAJourSolunaire: formaterIsoReunion(debutDate),
        solunaireEtat: ETAT_FRAICHEUR_COURANTE,
        pluieMmH: moyenneNumerique(pluiesPrev),
        dateMiseAJourPluie: dateMeteo,
        pluieEtat: fraicheurMeteo.etat,
        cumulPluie48hMm: pluie48h.cumulMm,
        dateMiseAJourCumulPluie: pluie48h.dateMaj,
        cumulPluieEtat:
          pluie48h.cumulMm !== null ? ETAT_FRAICHEUR_COURANTE : ETAT_FRAICHEUR_INDISPONIBLE,
      },
    },
    dateMeteo,
    dateMarines,
    vigilancesZone,
    indisponibilites: indispos,
  };
}

/**
 * Mappe un spot classé vers le contrat `SpotRecommande` (`SHD-SCH-009`).
 *
 * @param args - Args.
 * @returns Valeur de type `SpotRecommande & { readonly dateMiseAJourMarines: string | null }`.
 */
export function mapperSpotRecommande(args: {
  readonly classe: SpotClasse;
  readonly spot: SpotStocke;
  readonly alertes: readonly AlerteAffichee[];
  readonly alertePrioritaire: AlertePrioritaire | null;
  readonly dateMarines: string | null;
}): SpotRecommande & { readonly dateMiseAJourMarines: string | null } {
  const { classe, spot, alertes, alertePrioritaire, dateMarines } = args;
  return {
    id: spot.id,
    nom: spot.nom,
    position: {
      lon: spot.position.coordinates[0],
      lat: spot.position.coordinates[1],
      altitude: spot.position.coordinates[2],
    },
    commune: spot.commune,
    alertes: [...alertes],
    invitationReglementationLocale:
      alertes.length > 0 ? TEXTE_INVITATION_REGLEMENTATION_LOCALE : null,
    distanceKm: classe.distanceKm,
    rang: classe.rang,
    score: classe.score,
    verdict: classe.verdict,
    criteres: classe.criteres.map((c) => ({
      critere: c.critere,
      statut: c.statut,
      favorable: c.favorable,
      valeur: c.valeur,
      estimation: c.estimation,
      explication: c.explication,
      dateDonnee: c.dateDonnee ? { date: c.dateDonnee, nature: NATURE_DATE_PRODUCTEUR } : null,
    })),
    alertePrioritaire,
    dateMiseAJourMarines: dateMarines,
  };
}
