/**
 * @pendingAudit Découpe de `supplies.engine.ts` pour le plafond 300 lignes
 * (`SPEC-ARCH-07`) : coefficients thermiques et lecture des tronçons
 * ravitaillement (`SPEC-CALC-03`, `R-05`, `R-07`).
 *
 * @packageDocumentation
 */

/** Palier thermique injecté (forme CASE ou seed). */
export interface PalierThermiqueEau {
  readonly tMinInclusive?: number | null;
  readonly tMaxExclusive?: number | null;
  readonly temperatureMinC?: number | null;
  readonly temperatureMaxC?: number | null;
  readonly coefficient: number;
}

/** Règle ravitaillement injectée (`tablesRegles.ravitaillement`). */
export interface RegleRavitaillement {
  readonly eauBaseParHeure?: number;
  readonly caloriesBaseParHeure?: number;
  readonly eauBaseMlParKgParHeure?: number;
  readonly nourritureKcalParKgParHeure?: number;
  readonly poidsReferenceKg?: number;
  readonly coefficientsThermiquesEau?: readonly PalierThermiqueEau[];
}

/** Tronçon enrichi pour le ravitaillement. */
export interface TronconRavitaillement {
  readonly identifiant?: string;
  readonly zone?: string;
  readonly dureeHeures?: number | null;
  readonly temperaturePrevueC?: number | null;
  readonly altitudes?: readonly (number | null)[] | null;
  readonly etatFraicheur?: string;
  readonly dateCollecte?: string | null;
  readonly [cle: string]: unknown;
}

/**
 * Indique si les altitudes du tronçon sont exploitables.
 *
 * @param troncon - Tronçon candidat.
 * @returns `false` si absentes, vides ou comportant un sommet non numérique.
 */
export function hasAltitudesExploitables(
  troncon: Readonly<TronconRavitaillement>,
): boolean {
  if (troncon.altitudes === null || troncon.altitudes === undefined) {
    return false;
  }
  if (troncon.altitudes.length === 0) {
    return false;
  }
  return troncon.altitudes.every(
    (a) => typeof a === "number" && Number.isFinite(a),
  );
}

/**
 * Indique si la température prévue est utilisable (présente et fraîche).
 *
 * @param troncon - Tronçon.
 * @returns `true` si une majoration chaleur peut s'appliquer.
 */
export function isTemperatureUtilisable(
  troncon: Readonly<TronconRavitaillement>,
): boolean {
  const etat = String(troncon.etatFraicheur ?? "courante").toLowerCase();
  if (etat === "indisponible" || etat === "perimee" || etat === "périmée") {
    return false;
  }
  return (
    typeof troncon.temperaturePrevueC === "number" &&
    Number.isFinite(troncon.temperaturePrevueC)
  );
}

/**
 * Retourne le coefficient thermique pour une température.
 *
 * @param temperatureC - Température prévue (°C).
 * @param paliers - Paliers injectés.
 * @returns Coefficient (≥ 1 en loi croissante).
 */
export function coefficientThermique(
  temperatureC: number,
  paliers: readonly PalierThermiqueEau[],
): number {
  for (const palier of paliers) {
    const min = palier.tMinInclusive ?? palier.temperatureMinC ?? null;
    const max = palier.tMaxExclusive ?? palier.temperatureMaxC ?? null;
    const auDessusMin = min === null || temperatureC >= min;
    const sousMax = max === null || temperatureC < max;
    if (auDessusMin && sousMax) {
      return palier.coefficient;
    }
  }
  return 1;
}

/**
 * Débit d'eau de base (L/h) selon la forme de règle et le poids.
 *
 * @param regle - Table injectée.
 * @param poidsKg - Poids effectif.
 * @returns Litres par heure de base (avant chaleur).
 */
export function debitEauBaseLh(
  regle: Readonly<RegleRavitaillement>,
  poidsKg: number,
): number {
  if (
    typeof regle.eauBaseMlParKgParHeure === "number" &&
    Number.isFinite(regle.eauBaseMlParKgParHeure)
  ) {
    return (regle.eauBaseMlParKgParHeure * poidsKg) / 1000;
  }
  const base = regle.eauBaseParHeure ?? 0;
  const ref = regle.poidsReferenceKg;
  if (typeof ref === "number" && ref > 0) {
    return base * (poidsKg / ref);
  }
  return base;
}

/**
 * Débit calorique de base (kcal/h).
 *
 * @param regle - Table injectée.
 * @param poidsKg - Poids effectif.
 * @returns Kilocalories par heure.
 */
export function debitCaloriesBase(
  regle: Readonly<RegleRavitaillement>,
  poidsKg: number,
): number {
  if (
    typeof regle.nourritureKcalParKgParHeure === "number" &&
    Number.isFinite(regle.nourritureKcalParKgParHeure)
  ) {
    return regle.nourritureKcalParKgParHeure * poidsKg;
  }
  const base = regle.caloriesBaseParHeure ?? 0;
  const ref = regle.poidsReferenceKg;
  if (typeof ref === "number" && ref > 0) {
    return base * (poidsKg / ref);
  }
  return base;
}

/**
 * Lit le poids effectif du profil.
 *
 * @param profil - Profil du contexte.
 * @returns Poids en kg, ou `null`.
 */
export function lirePoidsKg(
  profil: Readonly<Record<string, unknown>> | undefined,
): number | null {
  if (profil === undefined) {
    return null;
  }
  const brut = profil.poidsKg ?? profil.poids;
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut;
  }
  return null;
}

/**
 * Résout le poids pour le débit (profil → défaut paramétré → référence règle).
 * Aucune constante métier en dur (`R-17`, anti-mock).
 *
 * @param profil - Profil du contexte.
 * @param poidsDefaut - `parametres.poidsDefaut` injecté.
 * @param poidsReferenceKg - Référence de la table ravitaillement.
 * @returns Poids en kg (0 si aucune source disponible).
 */
export function resoudrePoidsKg(
  profil: Readonly<Record<string, unknown>> | undefined,
  poidsDefaut: number | undefined,
  poidsReferenceKg: number | undefined,
): number {
  const profilKg = lirePoidsKg(profil);
  if (profilKg !== null) {
    return profilKg;
  }
  if (typeof poidsDefaut === "number" && Number.isFinite(poidsDefaut)) {
    return poidsDefaut;
  }
  if (
    typeof poidsReferenceKg === "number" &&
    Number.isFinite(poidsReferenceKg)
  ) {
    return poidsReferenceKg;
  }
  return 0;
}
