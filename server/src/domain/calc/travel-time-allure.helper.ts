/**
 * Résolution de l'allure (randonnée / trail) et du kilomètre-effort pour
 * `travel-time.engine` (`SPEC-CALC-01` AC-2/AC-5, `ADR-008`).
 *
 * @pendingAudit Sous-module extrait de `travel-time.engine.ts` (SRV-DOM-033)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à rattacher
 * à l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import type {
  ModeAllure,
  PalierVmaCalcul,
  ParametresCalcul,
  ProfilEffectif,
  ProfilSaisi,
  RegleEffortEquivalent,
} from "./calculation-context.types.js";

/** Allure résolue pour un calcul de temps. */
export interface AllureResolue {
  /** Mode déduit du palier (randonnée par défaut). */
  readonly modeAllure: ModeAllure;
  /** Allure effective en km/h. */
  readonly allureKmH: number;
}

/**
 * Lit un pourcentage d'allure (0–100 ou 0–1).
 *
 * @param brut - Valeur paramétrée éventuelle.
 * @param fraction - Alias décimal éventuel.
 * @returns Facteur dans ]0 ; 1], ou `null`.
 */
function facteurPourcentage(
  brut: number | undefined,
  fraction: number | undefined,
): number | null {
  if (
    typeof fraction === "number" &&
    Number.isFinite(fraction) &&
    fraction > 0
  ) {
    return fraction <= 1 ? fraction : fraction / 100;
  }
  if (typeof brut === "number" && Number.isFinite(brut) && brut > 0) {
    return brut <= 1 ? brut : brut / 100;
  }
  return null;
}

/**
 * Indique si une borne numérique est exploitable.
 * `±Infinity` est accepté (paliers ouverts des CASE, ex. `vmaxExclusive`).
 *
 * @param valeur - Borne candidate.
 * @returns `true` si nombre non-NaN (fini ou infini).
 */
function isBorneNumerique(valeur: unknown): valeur is number {
  return typeof valeur === "number" && !Number.isNaN(valeur);
}

/**
 * Borne basse / haute d'un palier (clés seed ou cas).
 *
 * @param palier - Palier injecté.
 * @returns Bornes, ou `null` si invalides.
 */
function bornesPalier(
  palier: Readonly<PalierVmaCalcul>,
): { readonly min: number; readonly max: number } | null {
  const min =
    typeof palier.vminInclusive === "number"
      ? palier.vminInclusive
      : palier.min;
  const max =
    typeof palier.vmaxExclusive === "number"
      ? palier.vmaxExclusive
      : palier.max;
  if (!isBorneNumerique(min) || !isBorneNumerique(max)) {
    return null;
  }
  return { min, max };
}

/**
 * Mode d'allure porté par un palier (`modeAllure` ou seed `allure`).
 *
 * @param palier - Palier injecté.
 * @returns Mode, ou `undefined`.
 */
function modeDuPalier(
  palier: Readonly<PalierVmaCalcul>,
): ModeAllure | undefined {
  const mode = palier.modeAllure ?? palier.allure;
  return mode === "randonnee" || mode === "trail" ? mode : undefined;
}

/**
 * Cherche le palier contenant `vma` dans la liste triée.
 *
 * @param vma - VMA effective.
 * @param tries - Paliers triés.
 * @returns Mode d'allure ou `null`.
 */
function trouverModeDansPaliers(
  vma: number,
  tries: readonly PalierVmaCalcul[],
): ModeAllure | null {
  for (const palier of tries) {
    const b = bornesPalier(palier);
    if (b !== null && vma >= b.min && vma < b.max) {
      return modeDuPalier(palier) ?? "randonnee";
    }
  }
  return null;
}

/**
 * Déduit le mode d'allure (`randonnee` | `trail`) depuis la VMA et les paliers.
 * Sans paliers exploitables : randonnée (prudence, `SPEC-CALC-01`).
 *
 * @param vma - VMA effective.
 * @param paliers - Paliers injectés.
 * @returns Mode retenu.
 */
export function deduireModeAllure(
  vma: number,
  paliers: readonly PalierVmaCalcul[] | undefined,
): ModeAllure {
  // Variable typée : Array.isArray sur un tableau readonly réduit les éléments à any.
  const liste: readonly PalierVmaCalcul[] = Array.isArray(paliers)
    ? paliers
    : [];
  if (liste.length === 0) {
    return "randonnee";
  }
  const tries = [...liste].sort(
    (a, b) => (bornesPalier(a)?.min ?? 0) - (bornesPalier(b)?.min ?? 0),
  );
  const premier = tries[0];
  const dernier = tries[tries.length - 1];
  if (premier === undefined || dernier === undefined) {
    return "randonnee";
  }
  const bornesPremier = bornesPalier(premier);
  if (bornesPremier !== null && vma < bornesPremier.min) {
    return modeDuPalier(premier) ?? "randonnee";
  }
  const bornesDernier = bornesPalier(dernier);
  if (bornesDernier !== null && vma >= bornesDernier.max) {
    return modeDuPalier(dernier) ?? "trail";
  }
  return trouverModeDansPaliers(vma, tries) ?? "randonnee";
}

/**
 * Résout l'allure effective : allure figée de la règle, sinon % VMA × mode.
 *
 * @param args - VMA, paramètres, règle et paliers.
 * @returns Mode et allure en km/h.
 * @throws {RangeError} Si aucune allure n'est déterminable.
 */
export function resoudreAllure(args: {
  readonly vma: number | null;
  readonly parametres: Readonly<ParametresCalcul>;
  readonly regle: Readonly<RegleEffortEquivalent> | undefined;
  readonly paliers: readonly PalierVmaCalcul[] | undefined;
}): AllureResolue {
  const regle = args.regle;
  if (
    regle !== undefined &&
    typeof regle.allureKmH === "number" &&
    Number.isFinite(regle.allureKmH) &&
    regle.allureKmH > 0
  ) {
    const mode = deduireModeAllure(
      args.vma ?? 0,
      args.paliers ?? args.parametres.paliersVma,
    );
    return Object.freeze({ modeAllure: mode, allureKmH: regle.allureKmH });
  }
  if (args.vma === null || !Number.isFinite(args.vma) || args.vma <= 0) {
    throw new RangeError("vma : positive requise pour dériver l'allure");
  }
  const paliers = args.paliers ?? args.parametres.paliersVma;
  const mode = deduireModeAllure(args.vma, paliers);
  const facteur =
    mode === "trail"
      ? facteurPourcentage(
          args.parametres.pourcentageAllureTrail,
          args.parametres.allureTrailPct,
        )
      : facteurPourcentage(
          args.parametres.pourcentageAllureRandonnee,
          args.parametres.allureRandonneePct,
        );
  if (facteur === null) {
    throw new RangeError(
      "pourcentageAllureRandonnee / pourcentageAllureTrail : attendu",
    );
  }
  return Object.freeze({
    modeAllure: mode,
    allureKmH: args.vma * facteur,
  });
}

/**
 * Indique si le profil porte une VMA par défaut (`R-17`).
 *
 * @param profil - Profil du contexte.
 * @returns `true` si la VMA est un défaut signalé.
 */
export function profilEstDefautVma(
  profil: Readonly<ProfilSaisi> | Readonly<ProfilEffectif> | undefined,
): boolean {
  return (
    profil !== undefined &&
    "estDefautVma" in profil &&
    profil.estDefautVma === true
  );
}

/**
 * Coefficient D+ (km / 100 m) lu dans la règle injectée.
 *
 * @param regle - Règle d'effort.
 * @returns Coefficient ≥ 0 (0 si absent).
 */
export function coefficientDenivelePositif(
  regle: Readonly<RegleEffortEquivalent> | undefined,
): number {
  const brut =
    regle?.kmPar100mDenivelePositif ?? regle?.kmEffortPar100mDenivelePositif;
  return typeof brut === "number" && Number.isFinite(brut) && brut >= 0
    ? brut
    : 0;
}

/**
 * Coefficient D- (km / 100 m) lu dans la règle injectée.
 *
 * @param regle - Règle d'effort.
 * @returns Coefficient (0 si absent).
 */
export function coefficientDeniveleNegatif(
  regle: Readonly<RegleEffortEquivalent> | undefined,
): number {
  const brut =
    regle?.kmPar100mDeniveleNegatif ?? regle?.kmEffortPar100mDeniveleNegatif;
  return typeof brut === "number" && Number.isFinite(brut) ? brut : 0;
}

/** Entrée du calcul de distance d'effort. */
export interface EntreeDistanceEffort {
  /** Distance horizontale (km). */
  readonly longueurKm: number;
  /** Dénivelé positif (m). */
  readonly denivelePositifM: number;
  /** Dénivelé négatif (m). */
  readonly deniveleNegatifM: number;
  /** km d'effort / 100 m D+. */
  readonly coeffPos: number;
  /** km d'effort / 100 m D-. */
  readonly coeffNeg: number;
}

/**
 * Distance d'effort équivalent d'un tronçon (km).
 *
 * @param entree - Longueur, dénivelés et coefficients injectés.
 * @returns Distance d'effort.
 */
export function distanceEffortKm(
  entree: Readonly<EntreeDistanceEffort>,
): number {
  return (
    entree.longueurKm +
    (entree.denivelePositifM / 100) * entree.coeffPos +
    (entree.deniveleNegatifM / 100) * entree.coeffNeg
  );
}

/** Précision de nettoyage du bruit flottant (minutes). */
const PRECISION_BRUIT_FLOTTANT = 1e9;

/**
 * Retire le bruit de représentation binaire d'un flottant.
 *
 * @param valeur - Valeur brute.
 * @returns Valeur arrondie à 1e-9 près.
 */
function retirerBruitFlottant(valeur: number): number {
  return (
    Math.round(valeur * PRECISION_BRUIT_FLOTTANT) / PRECISION_BRUIT_FLOTTANT
  );
}

/**
 * Convertit une distance d'effort et une allure en minutes, avec plancher.
 *
 * @param distanceKm - Distance d'effort.
 * @param allureKmH - Allure > 0.
 * @param isPlancherGaranti - Garantit un temps > 0.
 * Le bruit flottant (ex. `62.00000000000001`) est retiré à 1e-9 près ; ce
 * n'est pas l'arrondi d'affichage (`SPEC-CALC-01`, somme exacte non arrondie).
 *
 * @returns Minutes brutes (non arrondies).
 */
export function minutesDepuisEffort(
  distanceKm: number,
  allureKmH: number,
  isPlancherGaranti: boolean,
): number {
  const brut = retirerBruitFlottant((distanceKm * 60) / allureKmH);
  if (brut > 0) return brut;
  return isPlancherGaranti ? Number.MIN_VALUE : brut;
}
