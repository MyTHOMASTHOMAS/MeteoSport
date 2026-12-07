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
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
} from "@meteosport/shared/constants/weather.constants.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type {
  PalierVmaCalcul,
  ParametresCalcul,
} from "../../domain/calc/index.js";
import {
  calculerCumulPluies,
  calculerLeverCoucherSoleil,
  type PaquetZonePassage,
  type ResultatCumulPluies,
} from "../../domain/meteo/index.js";
import type {
  DepotMeteo,
  EtatSentierRecuStocke,
  PrevisionHoraireStockee,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import { grouperPrevisionsParCreneau } from "../meteo/weather-read-format.service.js";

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

/** Données météo agrégées pour un calcul. */
export interface DonneesMeteoContexte {
  readonly previsionsParZone: Readonly<Record<string, PaquetZoneContexte>>;
  readonly vigilances: readonly VigilanceStockee[];
  readonly cumulPluieParZone: Readonly<Record<string, ResultatCumulPluies>>;
  readonly etatsSentiersMeteo: readonly EtatSentierRecuStocke[];
}

/**
 * Lit un nombre fini dans le jeu de paramètres selon une liste de clés.
 *
 * @param brut - Dictionnaire brut des paramètres.
 * @param cles - Clés candidates par ordre de priorité.
 * @returns Nombre fini ou `undefined`.
 */
function lireNombreParam(
  brut: Readonly<Record<string, unknown>>,
  cles: readonly string[],
): number | undefined {
  for (const cle of cles) {
    const val = brut[cle];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
  }
  return undefined;
}

/**
 * Convertit le jeu de paramètres catalogue en `ParametresCalcul`.
 *
 * @param brut - Dictionnaire brut lu depuis `ServiceParametres`.
 * @returns Paramètres typés et figés.
 */
export function normaliserParametresCalcul(
  brut: Readonly<Record<string, unknown>>,
): Readonly<ParametresCalcul> {
  const paliers = brut["TRAIL.paliers_vma"] ?? brut.paliersVma;
  return Object.freeze({
    ...brut,
    vmaDefaut: lireNombreParam(brut, ["CALC.vma_defaut_kmh", "vmaDefaut"]),
    ageDefaut: lireNombreParam(brut, ["CALC.age_defaut_ans", "ageDefaut"]),
    poidsDefaut: lireNombreParam(brut, ["CALC.poids_defaut_kg", "poidsDefaut"]),
    tailleDefaut: lireNombreParam(brut, [
      "CALC.taille_defaut_cm",
      "tailleDefaut",
    ]),
    pourcentageAllureRandonnee: lireNombreParam(brut, [
      "CALC.pourcentage_vma_allure_randonnee",
      "pourcentageAllureRandonnee",
    ]),
    pourcentageAllureTrail: lireNombreParam(brut, [
      "CALC.pourcentage_vma_allure_trail",
      "pourcentageAllureTrail",
    ]),
    paliersVma: Array.isArray(paliers)
      ? (paliers as readonly PalierVmaCalcul[])
      : undefined,
  });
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
    | Pick<
        DepotMeteo,
        | "lirePrevisions"
        | "lireVigilances"
        | "lireEtatsSentier"
        | "lireHistoriquePluies"
      >
    | undefined,
  entree: Readonly<{
    readonly zoneIds: readonly string[];
    readonly sentierIds: readonly string[];
    readonly maintenant: Readonly<Date>;
    readonly ageMaxPrevisionsH: number;
    readonly fenetrePluieH: number;
    /** Départ de l'itinéraire : ses heures passées gardent leur prévision. */
    readonly heureDepart?: string;
  }>,
): Promise<DonneesMeteoContexte> {
  if (depotMeteo === undefined) {
    return Object.freeze({
      previsionsParZone: Object.freeze({}),
      vigilances: Object.freeze([]),
      cumulPluieParZone: Object.freeze({}),
      etatsSentiersMeteo: Object.freeze([]),
    });
  }
  const { zoneIds, sentierIds, maintenant, ageMaxPrevisionsH, fenetrePluieH } =
    entree;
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
  const depuisPluie = new Date(
    maintenant.getTime() - fenetrePluieH * MS_PAR_HEURE,
  );

  const previsionsParZone: Record<string, PaquetZoneContexte> = {};
  const cumulPluieParZone: Record<string, ResultatCumulPluies> = {};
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
    const vigs = await depotMeteo.lireVigilances(zoneId);
    vigilances.push(...vigs.map((v) => marquerVigilance(v, maintenant)));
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
    cumulPluieParZone: Object.freeze(cumulPluieParZone),
    etatsSentiersMeteo: Object.freeze(etatsSentiersMeteo),
  });
}
