/**
 * @pendingAudit Sous-module extrait de `calculation-context.service.ts`
 * (SRV-SVC-024) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * lecture des données météo datées par zone, cumul des pluies récentes et
 * normalisation des paramètres métier.
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  ETAT_FRAICHEUR_COURANTE,
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
} from "@meteosport/shared/constants/weather.constants.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import {
  calculerCumulPluies,
  calculerLeverCoucherSoleil,
  evaluerFraicheur,
  type PaquetZonePassage,
  type ResultatCumulPluies,
  type ResultatFraicheur,
} from "../../domain/meteo/index.js";
import type {
  DepotMeteo,
  EtatSentierRecuStocke,
  PrevisionHoraireStockee,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import {
  datesFraicheur,
  etatDeFraicheur,
  grouperPrevisionsParCreneau,
} from "../meteo/weather-read-format.service.js";

const DEFAUT_HORIZON_PREVISION_J = 3;
const MS_PAR_HEURE = 3_600_000;
const MS_PAR_JOUR = 86_400_000;

/** Point de référence par défaut à La Réunion (Piton des Neiges). */
export const POINT_SOLEIL_REUNION_DEFAUT = Object.freeze({
  latitude: -21.0989,
  longitude: 55.4792,
});

/** Paquet de prévisions d'une zone avec date de mise à jour par créneau. */
export interface PaquetZoneContexte extends PaquetZonePassage {
  /** Date `majLe` exacte de chaque créneau (clé = ISO du créneau UTC). */
  readonly majParCreneauIso: Readonly<Record<string, string>>;
}

/** État de fraîcheur et de panne des vigilances d'une zone. */
export interface EtatVigilanceZoneContexte {
  readonly zoneId: string;
  readonly fraicheur: ResultatFraicheur;
  readonly enPanne: boolean;
  readonly plafondAtteint: boolean;
  readonly majeure: boolean;
  readonly absenceConfirmee: boolean;
  readonly dateMiseAJour: string | null;
}

/** Données météo agrégées pour un calcul. */
export interface DonneesMeteoContexte {
  readonly previsionsParZone: Readonly<Record<string, PaquetZoneContexte>>;
  readonly vigilances: readonly VigilanceStockee[];
  readonly vigilancesParZone?: Readonly<
    Record<string, EtatVigilanceZoneContexte>
  >;
  readonly cumulPluieParZone: Readonly<Record<string, ResultatCumulPluies>>;
  readonly etatsSentiersMeteo: readonly EtatSentierRecuStocke[];
}

/**
 * Calcule l'ISO du coucher du soleil sans lever d'exception bloquante.
 *
 * @param point - Coordonnées géographiques.
 * @param instant - Instant courant.
 * @returns ISO du coucher du soleil ou `undefined`.
 */
export function resoudreCoucherSoleilIso(
  point: Readonly<{ readonly latitude: number; readonly longitude: number }>,
  instant: Readonly<Date>,
): string | undefined {
  try {
    const c = versFuseauReunion(instant);
    const jour = `${String(c.annee).padStart(4, "0")}-${String(c.mois).padStart(2, "0")}-${String(c.jour).padStart(2, "0")}`;
    return calculerLeverCoucherSoleil(jour, point).coucher.toISOString();
  } catch {
    return undefined;
  }
}

/**
 * Construit un paquet de prévisions de zone incluant `majLe` par créneau.
 *
 * @param zoneId - Identifiant de zone.
 * @param lignes - Lignes brutes de `serie_meteo`.
 * @param ageMaxHeures - Seuil de fraîcheur des prévisions.
 * @returns Paquet enrichi figé.
 */
function construirePaquetZone(
  zoneId: string,
  lignes: readonly PrevisionHoraireStockee[],
  ageMaxHeures: number,
): PaquetZoneContexte {
  const { heures, derniereMaj } = grouperPrevisionsParCreneau(lignes);
  const majParCreneauIso: Record<string, string> = {};
  for (const l of lignes) {
    const cle = l.creneau.toISOString();
    const precedent = majParCreneauIso[cle];
    if (precedent === undefined || l.majLe.getTime() > Date.parse(precedent)) {
      majParCreneauIso[cle] = l.majLe.toISOString();
    }
  }
  return Object.freeze({
    zoneId,
    nomZone: zoneId,
    dateMiseAJour: derniereMaj ? derniereMaj.toISOString() : null,
    ageMaxHeures,
    previsionsHoraires: heures,
    majParCreneauIso: Object.freeze(majParCreneauIso),
  });
}

/**
 * Marque une vigilance stockée pour le verdict (`R-19`) : `majeure` si son
 * niveau est orange ou rouge et qu'elle est en cours, `commune` = sa zone.
 *
 * @param v - Vigilance stockée.
 * @param maintenant - Instant du calcul.
 * @returns La vigilance complétée de `majeure` et `commune`.
 */
function marquerVigilance(
  v: VigilanceStockee,
  maintenant: Readonly<Date>,
): VigilanceStockee & { readonly majeure: boolean; readonly commune: string } {
  const t = maintenant.getTime();
  const enCours =
    v.debut.getTime() <= t && (v.fin === null || v.fin.getTime() >= t);
  const niveauMajeur =
    v.niveau === VIGILANCE_ORANGE || v.niveau === VIGILANCE_ROUGE;
  return { ...v, majeure: enCours && niveauMajeur, commune: v.zoneId };
}

/**
 * Charge prévisions, vigilances, cumuls de pluie et états sentiers pour
 * l'ensemble des secteurs concernés.
 *
 * @param depotMeteo - Dépôt météo optionnel.
 * @param entree - Zones, sentiers, instant et seuils de fraîcheur.
 * @returns Données météo agrégées figées.
 */
export async function chargerDonneesMeteoContexte(
  depotMeteo:
    | (Pick<
        DepotMeteo,
        | "lirePrevisions"
        | "lireVigilances"
        | "lireEtatsSentier"
        | "lireHistoriquePluies"
      > &
        Partial<Pick<DepotMeteo, "estEnPanne" | "estPlafondAtteint">>)
    | undefined,
  entree: Readonly<{
    readonly zoneIds: readonly string[];
    readonly sentierIds: readonly string[];
    readonly maintenant: Readonly<Date>;
    readonly ageMaxPrevisionsH: number;
    readonly ageMaxVigilancesH?: number;
    readonly fenetrePluieH: number;
    /** Départ de l'itinéraire : ses heures passées gardent leur prévision. */
    readonly heureDepart?: string;
  }>,
): Promise<DonneesMeteoContexte> {
  if (depotMeteo === undefined) {
    return Object.freeze({
      previsionsParZone: Object.freeze({}),
      vigilances: Object.freeze([]),
      vigilancesParZone: Object.freeze({}),
      cumulPluieParZone: Object.freeze({}),
      etatsSentiersMeteo: Object.freeze([]),
    });
  }
  const { zoneIds, sentierIds, maintenant, ageMaxPrevisionsH, fenetrePluieH } =
    entree;
  const ageMaxVigH = entree.ageMaxVigilancesH ?? 1;
  // Un départ déjà passé garde la prévision de ses heures, même périmée, pour
  // en donner la date de mise à jour (SPEC-METEO-04, CASE-METEO-32).
  const departMs = Date.parse(entree.heureDepart ?? "");
  const depuisPrev = new Date(
    Math.min(
      maintenant.getTime() - ageMaxPrevisionsH * MS_PAR_HEURE,
      Number.isFinite(departMs)
        ? Math.floor(departMs / MS_PAR_HEURE) * MS_PAR_HEURE
        : Number.POSITIVE_INFINITY,
    ),
  );
  const jusquaPrev = new Date(
    maintenant.getTime() + DEFAUT_HORIZON_PREVISION_J * MS_PAR_JOUR,
  );
  const heureCouranteMs =
    Math.floor(maintenant.getTime() / MS_PAR_HEURE) * MS_PAR_HEURE;
  const depuisPluie = new Date(heureCouranteMs - fenetrePluieH * MS_PAR_HEURE);

  const previsionsParZone: Record<string, PaquetZoneContexte> = {};
  const cumulPluieParZone: Record<string, ResultatCumulPluies> = {};
  const vigilancesParZone: Record<string, EtatVigilanceZoneContexte> = {};
  const vigilances: VigilanceStockee[] = [];

  for (const zoneId of zoneIds) {
    const lignesPrev = await depotMeteo.lirePrevisions(zoneId, {
      depuis: depuisPrev,
      jusqua: jusquaPrev,
    });
    previsionsParZone[zoneId] = construirePaquetZone(
      zoneId,
      lignesPrev,
      ageMaxPrevisionsH,
    );
    const [vigs, enPanneVig, plafondVig] = await Promise.all([
      depotMeteo.lireVigilances(zoneId),
      depotMeteo.estEnPanne?.("vigilances", zoneId) ?? Promise.resolve(false),
      depotMeteo.estPlafondAtteint?.("vigilances", zoneId) ??
        Promise.resolve(false),
    ]);
    const datesVig = datesFraicheur(vigs);
    const fraicheurVig = evaluerFraicheur({
      ...datesVig,
      maintenant,
      ageMaxHeures: ageMaxVigH,
    });
    const fraiche = etatDeFraicheur(fraicheurVig) === ETAT_FRAICHEUR_COURANTE;
    const marquees = fraiche
      ? vigs.map((v) => marquerVigilance(v, maintenant))
      : [];
    vigilances.push(...marquees);
    const majeureZone = marquees.some((m) => m.majeure);
    const dateBrute =
      datesVig.dateMiseAJourSource ?? datesVig.dateReception ?? null;
    vigilancesParZone[zoneId] = Object.freeze({
      zoneId,
      fraicheur: fraicheurVig,
      enPanne: enPanneVig,
      plafondAtteint: plafondVig,
      majeure: majeureZone,
      absenceConfirmee: fraiche && !majeureZone && !enPanneVig && !plafondVig,
      dateMiseAJour: dateBrute ? dateBrute.toISOString() : null,
    });
    const relevesPluie = await depotMeteo.lireHistoriquePluies(zoneId, {
      depuis: depuisPluie,
      jusqua: maintenant,
    });
    cumulPluieParZone[zoneId] = calculerCumulPluies({
      zoneId,
      instantIso: maintenant,
      dureeHeures: fenetrePluieH,
      ageMaxHeures: ageMaxPrevisionsH,
      fuseau: FUSEAU_REUNION,
      historiques: { [zoneId]: relevesPluie },
    });
  }

  const etatsSentiersMeteo: EtatSentierRecuStocke[] = [];
  for (const sentierId of sentierIds) {
    const etats = await depotMeteo.lireEtatsSentier(sentierId);
    etatsSentiersMeteo.push(...etats);
  }

  return Object.freeze({
    previsionsParZone: Object.freeze(previsionsParZone),
    vigilances: Object.freeze(vigilances),
    vigilancesParZone: Object.freeze(vigilancesParZone),
    cumulPluieParZone: Object.freeze(cumulPluieParZone),
    etatsSentiersMeteo: Object.freeze(etatsSentiersMeteo),
  });
}
