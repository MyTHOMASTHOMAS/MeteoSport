/**
 * [SRV-DOM-050] Estimation de la clarté de l'eau à partir du cumul des pluies
 * récentes sur le secteur de pluie du spot (`SPEC-PECHE-02`, `R-10`, `R-07`,
 * `ADR-005`, `ADR-008`).
 *
 * Présentée explicitement comme une estimation ; « indisponible » sans cumul
 * valide ou sans secteur de pluie valide, sans valeur de remplacement.
 *
 * @packageDocumentation
 */

import { ETAT_FRAICHEUR_COURANTE } from "@meteosport/shared/constants/weather.constants.js";

/** Paramètres du barème de clarté de l'eau (`R-10`). */
export interface BaremeClariteEau {
  /** Fenêtre d'accumulation des pluies récentes en heures. */
  readonly fenetreHeures?: number;
  /** Cumul maximal (mm) pour une eau claire estimée. */
  readonly claireEstimeeMaxCumulMm: number;
  /** Cumul minimal (mm) à partir duquel la clarté est défavorable. */
  readonly defavorableMinCumulMm: number;
}

/** Entrée d'estimation de clarté de l'eau pour un spot. */
export interface EntreeClariteEau {
  /** Secteur de pluie du spot (`SPEC-REF-02`) ; `null` ou vide => indisponible. */
  readonly secteurPluie?: string | null;
  /** Cumul des pluies récentes (mm) sur la fenêtre configurée. */
  readonly cumulPluie48hMm?: number | null;
  /** Alias générique du cumul des pluies récentes (mm). */
  readonly cumulPluieMm?: number | null;
  /** Date de mise à jour connue du cumul (ISO 8601 ou `null`). */
  readonly dateMiseAJour?: string | null;
  /** État de fraîcheur de la source de pluie (`courante`, `perimee`, `indisponible`). */
  readonly etatSource?: string | null;
  /** Barème injecté (`ADR-008`). */
  readonly bareme?: Readonly<BaremeClariteEau> | null;
  /** Horodatage de référence injecté (`SPEC-ARCH-02`). */
  readonly heureReference?: string | null;
}

/** Résultat déterministe d'estimation de la clarté de l'eau. */
export type ResultatClariteEau = {
  /** `true` si une estimation a pu être produite, `false` sinon. */
  readonly disponible: boolean;
  /** Caractère favorable (`null` si indisponible). */
  readonly favorable: boolean | null;
  /** Libellé affiché (`"indisponible"` ou qualité estimée). */
  readonly valeur: string;
  /** Nature de la donnée : toujours `"estimation"` ou `"indisponible"`. */
  readonly nature: "estimation" | "indisponible";
  /** Toujours `true` (`R-10`, `schemaEvaluationCritere`). */
  readonly estimation: true;
  /** Indique si la clarté entre dans le calcul du score. */
  readonly injecteeAuScore: boolean;
  /** Score normalisé sur 100 (`null` si non injectée). */
  readonly scoreNormalise: number | null;
  /** Date de mise à jour conservée (jamais inventée). */
  readonly dateMiseAJour: string | null;
  /** Explication lisible pour l'utilisateur. */
  readonly explication: string;
};

const BAREME_CLARITE_DEFAUT: Readonly<BaremeClariteEau> = Object.freeze({
  fenetreHeures: 48,
  claireEstimeeMaxCumulMm: 10,
  defavorableMinCumulMm: 30,
});

function resultatClariteIndisponible(
  dateMiseAJour: string | null,
  motif: string,
): ResultatClariteEau {
  return Object.freeze({
    disponible: false,
    favorable: null,
    valeur: "indisponible",
    nature: "indisponible" as const,
    estimation: true as const,
    injecteeAuScore: false,
    scoreNormalise: null,
    dateMiseAJour,
    explication: `Clarté de l'eau indisponible (${motif}, sans valeur de remplacement).`,
  });
}

function extraireCumulValide(
  entree: Readonly<EntreeClariteEau>,
): number | null {
  const brut = entree.cumulPluie48hMm ?? entree.cumulPluieMm;
  if (typeof brut !== "number" || !Number.isFinite(brut) || brut < 0) {
    return null;
  }
  return brut;
}

function estSecteurValide(secteur: string | null | undefined): boolean {
  return typeof secteur === "string" && secteur.trim().length > 0;
}

/**
 * Estime la clarté de l'eau d'un spot à partir du cumul des pluies récentes
 * sur son secteur de pluie (`R-10`).
 *
 * Retourne systématiquement `"indisponible"` sans estimation ni injection au
 * score si le secteur de pluie est absent/invalide, si la donnée de pluie
 * manque ou si sa source n'est pas courante (`SPEC-PECHE-02` AC-4, AC-5).
 *
 * @param entree - Secteur de pluie, cumul récent, date et barème injecté.
 * @returns Estimation de clarté datée ou état indisponible.
 */
export function estimerClariteEau(
  entree: Readonly<EntreeClariteEau>,
): ResultatClariteEau {
  const dateMaj = entree.dateMiseAJour ?? null;
  if (!estSecteurValide(entree.secteurPluie)) {
    return resultatClariteIndisponible(
      dateMaj,
      "secteur de pluie absent ou invalide",
    );
  }
  if (
    entree.etatSource !== undefined &&
    entree.etatSource !== null &&
    entree.etatSource !== ETAT_FRAICHEUR_COURANTE
  ) {
    return resultatClariteIndisponible(
      dateMaj,
      "source de pluie indisponible ou périmée",
    );
  }
  const cumulMm = extraireCumulValide(entree);
  if (cumulMm === null) {
    return resultatClariteIndisponible(
      dateMaj,
      "cumul de pluies récentes manquant",
    );
  }
  // Le cumul sert seulement au calcul : il n'apparaît dans aucun texte
  // renvoyé, pas plus que l'historique des pluies (R-10, SPEC-METEO-05 AC-4).
  const bareme = entree.bareme ?? BAREME_CLARITE_DEFAUT;
  const fenetre = bareme.fenetreHeures ?? 48;
  if (cumulMm <= bareme.claireEstimeeMaxCumulMm) {
    return Object.freeze({
      disponible: true,
      favorable: true,
      valeur: "claire (estimation)",
      nature: "estimation" as const,
      estimation: true as const,
      injecteeAuScore: true,
      scoreNormalise: 100,
      dateMiseAJour: dateMaj,
      explication: `Clarté estimée claire d'après les pluies récentes sur les bassins versants côtiers (${fenetre} dernières heures).`,
    });
  }
  if (cumulMm < bareme.defavorableMinCumulMm) {
    return Object.freeze({
      disponible: true,
      favorable: true,
      valeur: "modérée (estimation)",
      nature: "estimation" as const,
      estimation: true as const,
      injecteeAuScore: true,
      scoreNormalise: 60,
      dateMiseAJour: dateMaj,
      explication: `Clarté estimée modérée d'après les pluies récentes sur les bassins versants côtiers (${fenetre} dernières heures).`,
    });
  }
  return Object.freeze({
    disponible: true,
    favorable: false,
    valeur: "mauvaise (estimation, eau trouble)",
    nature: "estimation" as const,
    estimation: true as const,
    injecteeAuScore: true,
    scoreNormalise: 0,
    dateMiseAJour: dateMaj,
    explication: `Clarté estimée mauvaise (eau trouble) d'après les pluies récentes sur les bassins versants côtiers (${fenetre} dernières heures).`,
  });
}
