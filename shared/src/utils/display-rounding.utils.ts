/**
 * [SHD-UTL-002] Arrondis d'affichage des temps et des quantités
 * (`SPEC-CALC-01`, `SPEC-CALC-03` cas limite 5, `SPEC-CALC-08`, `ADR-008` point 4).
 *
 * L'API renvoie des valeurs exactes ; seul l'affichage arrondit :
 * - temps au multiple de 5 minutes le plus proche ;
 * - eau au quart de litre supérieur (jamais en dessous du besoin calculé) ;
 * - énergie à la centaine de kilocalories supérieure.
 *
 * @packageDocumentation
 */

/** Pas d'affichage des temps, en minutes (`SPEC-CALC-01`). */
export const PAS_AFFICHAGE_TEMPS_MINUTES = 5;

/** Pas d'affichage de l'eau, en litres (`SPEC-CALC-03`). */
export const PAS_AFFICHAGE_EAU_LITRES = 0.25;

/** Pas d'affichage de l'énergie, en kilocalories (`SPEC-CALC-03`). */
export const PAS_AFFICHAGE_ENERGIE_KCAL = 100;

/**
 * Tolérance relative absorbant le bruit des sommes flottantes (ex. une somme
 * valant 2,7500000000000004 L s'affiche 2,75 L et non 3 L).
 */
const TOLERANCE_FLOTTANTE = 1e-9;

/**
 * Vérifie qu'une valeur est un nombre fini positif ou nul.
 *
 * @param valeur - Valeur à contrôler.
 * @param nom - Nom de la grandeur, repris dans le message d'erreur.
 * @returns La valeur inchangée.
 * @throws {RangeError} Si la valeur n'est pas un nombre fini positif ou nul.
 */
function valeurPositive(valeur: number, nom: string): number {
  if (typeof valeur !== 'number' || !Number.isFinite(valeur) || valeur < 0) {
    throw new RangeError(`${nom} : nombre fini positif ou nul attendu`);
  }
  return valeur;
}

/**
 * Vérifie qu'un pas d'arrondi est un nombre fini strictement positif.
 *
 * @param pas - Pas à contrôler.
 * @returns Le pas inchangé.
 * @throws {RangeError} Si le pas n'est pas strictement positif.
 */
function pasValide(pas: number): number {
  if (typeof pas !== 'number' || !Number.isFinite(pas) || pas <= 0) {
    throw new RangeError('pas : nombre fini strictement positif attendu');
  }
  return pas;
}

/**
 * Arrondit une valeur au multiple supérieur d'un pas.
 *
 * @param valeur - Valeur positive ou nulle.
 * @param pas - Pas d'arrondi strictement positif.
 * @returns Le plus petit multiple de `pas` supérieur ou égal à `valeur`.
 * @throws {RangeError} Si la valeur est négative ou non finie, ou le pas invalide.
 */
export function arrondirAuPasSuperieur(valeur: number, pas: number): number {
  const v = valeurPositive(valeur, 'valeur');
  const p = pasValide(pas);
  const quotient = v / p;
  const multiples = Math.ceil(quotient - TOLERANCE_FLOTTANTE * Math.max(1, quotient));
  return Math.max(0, multiples) * p;
}

/**
 * Arrondit une valeur au multiple le plus proche d'un pas (demi-pas vers le haut).
 *
 * @param valeur - Valeur positive ou nulle.
 * @param pas - Pas d'arrondi strictement positif.
 * @returns Le multiple de `pas` le plus proche de `valeur`.
 * @throws {RangeError} Si la valeur est négative ou non finie, ou le pas invalide.
 */
export function arrondirAuPasLePlusProche(valeur: number, pas: number): number {
  const v = valeurPositive(valeur, 'valeur');
  const p = pasValide(pas);
  const quotient = v / p;
  return Math.round(quotient + TOLERANCE_FLOTTANTE * Math.max(1, quotient)) * p;
}

/**
 * Arrondit un temps pour l'affichage au multiple de 5 minutes le plus proche.
 *
 * @param minutes - Temps exact en minutes.
 * @returns Le temps affiché en minutes.
 * @throws {RangeError} Si le temps est négatif ou non fini.
 */
export function arrondirTempsAffichage(minutes: number): number {
  return arrondirAuPasLePlusProche(minutes, PAS_AFFICHAGE_TEMPS_MINUTES);
}

/**
 * Arrondit une quantité d'eau pour l'affichage au quart de litre supérieur.
 *
 * @param litres - Quantité exacte en litres.
 * @returns La quantité affichée en litres.
 * @throws {RangeError} Si la quantité est négative ou non finie.
 */
export function arrondirEauAffichage(litres: number): number {
  return arrondirAuPasSuperieur(litres, PAS_AFFICHAGE_EAU_LITRES);
}

/**
 * Arrondit une énergie pour l'affichage à la centaine de kilocalories supérieure.
 *
 * @param kcal - Énergie exacte en kilocalories.
 * @returns L'énergie affichée en kilocalories.
 * @throws {RangeError} Si l'énergie est négative ou non finie.
 */
export function arrondirEnergieAffichage(kcal: number): number {
  return arrondirAuPasSuperieur(kcal, PAS_AFFICHAGE_ENERGIE_KCAL);
}

/**
 * Formate un temps exact en heures et minutes après arrondi d'affichage
 * (ex. 73 min → « 1 h 15 », 40 min → « 40 min »).
 *
 * @param minutes - Temps exact en minutes.
 * @returns Le libellé affiché.
 * @throws {RangeError} Si le temps est négatif ou non fini.
 */
export function formaterTempsAffichage(minutes: number): string {
  const arrondi = arrondirTempsAffichage(minutes);
  const heures = Math.floor(arrondi / 60);
  const reste = arrondi % 60;
  if (heures === 0) {
    return `${reste} min`;
  }
  return `${heures} h ${String(reste).padStart(2, '0')}`;
}

/**
 * Mesure affichée : une décimale au plus, virgule décimale.
 *
 * @param valeur - Mesure brute.
 * @returns Le nombre prêt à afficher (`10,8`).
 */
export function formaterMesureAffichage(valeur: number): string {
  return String(Math.round(valeur * 10) / 10).replace('.', ',');
}

/**
 * Date calendaire affichée au format français.
 *
 * @param jour - Jour calendaire `AAAA-MM-JJ`.
 * @returns Le jour au format `JJ/MM/AAAA`.
 */
export function formaterJourFr(jour: string): string {
  return jour.split('-').reverse().join('/');
}
