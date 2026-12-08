/**
 * [SRV-DOM-034] Quantités d'eau et de nourriture selon la durée, l'effort
 * et la chaleur prévue (`SPEC-CALC-03`, `REQ-013`, `R-05`, `R-07`, `R-09`,
 * `R-17`, `ADR-008`).
 *
 * Correction thermique tronçon par tronçon ; points d'eau sans effet ;
 * température absente/périmée ⇒ quantité de base (minimum) nommant les
 * zones ; durée non estimable ⇒ quantités `null`.
 *
 * @packageDocumentation
 */
import type { ValeurParDefaut } from '@meteosport/shared/types/assessment.types.js';
import type { ContexteCalcul } from './calculation-context.types.js';
import type { ResultatQuantites } from './calculation-engines.types.js';
import {
  coefficientThermique,
  debitCaloriesBase,
  debitEauBaseLh,
  hasAltitudesExploitables,
  isTemperatureUtilisable,
  resoudrePoidsKg,
  type RegleRavitaillement,
  type TronconRavitaillement,
} from './supplies-thermal.helper.js';
import { calculerTempsParcours } from './travel-time.engine.js';

/** Motif filet altitude (`SPEC-CALC-01` cas limite 5 / `SPEC-CALC-03` cas 8). */
const MOTIF_ALTITUDE = 'altitude manquante : quantités non estimables (aucune valeur inventée)';

/**
 * Lit la table de ravitaillement injectée.
 *
 * @param contexte - Contexte de calcul.
 * @returns Règle, éventuellement vide.
 */
function lireRegle(contexte: Readonly<ContexteCalcul>): RegleRavitaillement {
  const tables = contexte.tablesRegles;
  const brut = tables?.ravitaillement;
  if (brut && typeof brut === 'object') {
    return brut;
  }
  return {};
}

/**
 * Collecte les tronçons (trajet.troncons) pour le ravitaillement.
 *
 * @param contexte - Contexte.
 * @returns Suite ordonnée.
 */
function lireTroncons(contexte: Readonly<ContexteCalcul>): readonly TronconRavitaillement[] {
  const trajet = contexte.trajet as
    Readonly<{ troncons?: readonly TronconRavitaillement[] }> | undefined;
  return trajet?.troncons ?? [];
}

/**
 * Durées (h) estimées par `calculerTempsParcours` pour les tronçons dont
 * `dureeHeures` n'est pas fourni (durée issue de la VMA, `SPEC-CALC-03`).
 *
 * @param contexte - Contexte.
 * @param troncons - Tronçons du trajet.
 * @returns Durée estimée par identifiant (vide si non estimable).
 */
function dureesEstimeesHeures(
  contexte: Readonly<ContexteCalcul>,
  troncons: readonly TronconRavitaillement[],
): ReadonlyMap<string, number> {
  const durees = new Map<string, number>();
  const manquantes = troncons.some((t) => t.dureeHeures === undefined || t.dureeHeures === null);
  if (!manquantes || contexte.tablesRegles?.effortEquivalent === undefined) {
    return durees;
  }
  try {
    const temps = calculerTempsParcours(contexte);
    for (const t of temps.tempsParTroncon) {
      if (typeof t.tempsMinutes === 'number') {
        durees.set(t.identifiant, t.tempsMinutes / 60);
      }
    }
  } catch {
    // Allure non déterminable : les tronçons restent non estimables.
  }
  return durees;
}

/**
 * Avertissements de profil déjà présents (défauts `R-17`).
 *
 * @param profil - Profil effectif ou saisi.
 * @returns Messages nommant les champs substitués.
 */
function avertissementsProfil(profil: ContexteCalcul['profil']): readonly string[] {
  if (profil === undefined) {
    return [];
  }
  const liste =
    'avertissements' in profil && Array.isArray(profil.avertissements) ? profil.avertissements : [];
  const defauts =
    'defautsAppliques' in profil && Array.isArray(profil.defautsAppliques)
      ? profil.defautsAppliques
      : [];
  const messages: string[] = [...liste.map(String)];
  for (const champ of defauts) {
    const c = String(champ).toLowerCase();
    if (c === 'vma') {
      messages.push('quantités non personnalisées : VMA remplacée par sa valeur par défaut');
    }
    if (c === 'poids') {
      messages.push('quantités non personnalisées : poids remplacé par sa valeur par défaut');
    }
  }
  return messages;
}

function valeursParDefautProfil(profil: ContexteCalcul['profil']): readonly ValeurParDefaut[] {
  const champs = (profil ?? {}) as Readonly<Record<string, unknown>>;
  const defauts = Array.isArray(champs.defautsAppliques) ? champs.defautsAppliques : [];
  const sorties: ValeurParDefaut[] = [];
  for (const champ of defauts as readonly ValeurParDefaut['champ'][]) {
    const valeur = nombreFini(champs[champ]);
    if (valeur !== undefined) {
      sorties.push({ champ, valeur });
    }
  }
  return sorties;
}

function nombreFini(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function dureeTronconCalcul(
  troncon: Readonly<TronconRavitaillement>,
  dureesEstimees: ReadonlyMap<string, number>,
): number | null {
  const brute =
    troncon.dureeHeures ??
    (troncon.identifiant === undefined ? undefined : dureesEstimees.get(troncon.identifiant));
  if (
    !hasAltitudesExploitables(troncon) ||
    brute === null ||
    brute === undefined ||
    !Number.isFinite(brute)
  ) {
    return null;
  }
  return brute;
}

function reponseQuantitesNonEstimables(
  avertissements: readonly string[],
  signalements: readonly string[],
): ResultatQuantites {
  const message = MOTIF_ALTITUDE;
  return {
    eauLitres: null,
    caloriesKcal: null,
    eau: null,
    calories: null,
    nourritureKcal: null,
    nonEstimable: true,
    estMinimumEau: false,
    deductionPointsEauLitres: 0,
    avertissements,
    signalements: [...signalements, message],
    message,
    messageNonEstimable: message,
    trace: {
      nonEstimable: true,
      eauLitres: null,
      caloriesKcal: null,
      manques: [message],
      avertissements,
    },
  };
}

/**
 * Calcule les quantités d'eau et de nourriture d'un itinéraire.
 *
 * @param contexte - Trajet, profil, table `ravitaillement`, paramètres.
 * @returns Quantités brutes (sans arrondi d'affichage) et trace.
 * @throws Ne lève pas : les manques sont signalés dans le résultat.
 */
export function calculerQuantites(contexte: Readonly<ContexteCalcul>): ResultatQuantites {
  const troncons = lireTroncons(contexte);
  const regle = lireRegle(contexte);
  const paliers = regle.coefficientsThermiquesEau ?? [];
  const poidsKg = resoudrePoidsKg(
    contexte.profil,
    contexte.parametres?.poidsDefaut,
    regle.poidsReferenceKg,
  );
  const eauFixe = nombreFini(contexte.parametres?.['eau.litres_par_heure']);
  const kcalFixe = nombreFini(contexte.parametres?.['nourriture.kcal_par_heure']);
  const debitEau = eauFixe ?? debitEauBaseLh(regle, poidsKg);
  const debitKcal = kcalFixe ?? debitCaloriesBase(regle, poidsKg);
  const avertissements: string[] = [...avertissementsProfil(contexte.profil)];
  const signalements: string[] = [];
  const zonesSansTemperature = new Set<string>();

  let eauTotale = 0;
  let dureeTotaleH = 0;
  let isMinimumEau = false;
  const dureesEstimees = dureesEstimeesHeures(contexte, troncons);

  for (const troncon of troncons) {
    const duree = dureeTronconCalcul(troncon, dureesEstimees);
    if (duree === null) {
      return reponseQuantitesNonEstimables(avertissements, signalements);
    }

    dureeTotaleH += duree;
    if (isTemperatureUtilisable(troncon)) {
      const coef =
        eauFixe !== undefined
          ? 1
          : coefficientThermique(troncon.temperaturePrevueC as number, paliers);
      eauTotale += duree * debitEau * coef;
    } else {
      isMinimumEau = true;
      eauTotale += duree * debitEau;
      const extTroncon = troncon as Readonly<{
        readonly nomZone?: string;
        readonly nomSentier?: string;
      }>;
      const nomSecteur = extTroncon.nomZone ?? troncon.zone ?? extTroncon.nomSentier ?? 'hors zone';
      zonesSansTemperature.add(String(nomSecteur));
    }
  }

  const caloriesTotales = dureeTotaleH * debitKcal;
  for (const zone of zonesSansTemperature) {
    const msg =
      `Température indisponible ou périmée sur ${zone} : ` +
      `la correction de chaleur n'a pas pu être appliquée ; ` +
      `quantité d'eau affichée comme un minimum.`;
    avertissements.push(msg);
    signalements.push(msg);
  }

  const messageTemperature =
    zonesSansTemperature.size > 0 ? avertissements[avertissements.length - 1] : undefined;

  return {
    eauLitres: eauTotale,
    caloriesKcal: caloriesTotales,
    eau: eauTotale,
    calories: caloriesTotales,
    nourritureKcal: caloriesTotales,
    nonEstimable: false,
    estMinimumEau: isMinimumEau,
    deductionPointsEauLitres: 0,
    zonesSansTemperature: [...zonesSansTemperature],
    valeursParDefaut: valeursParDefautProfil(contexte.profil),
    avertissements,
    signalements,
    message: messageTemperature,
    messageTemperature,
    messages: avertissements,
    trace: {
      eauLitres: eauTotale,
      caloriesKcal: caloriesTotales,
      estMinimumEau: isMinimumEau,
      deductionPointsEauLitres: 0,
      avertissements,
      manques: [...zonesSansTemperature].map((z) => `température manquante : ${z}`),
      messages: avertissements,
    },
  };
}
