/**
 * @pendingAudit Découpe de `verdict.engine.ts` (`SPEC-ARCH-07`) : lecture
 * du contexte (passages, états, vigilances, pluie récente) et agrégation
 * de sévérité (`SPEC-CALC-06`, `R-07`, `R-10`, `R-19`).
 *
 * @packageDocumentation
 */
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

import type { ContexteCalcul } from "./calculation-context.types.js";

/** Passage météo pour le verdict. */
export interface PassageVerdict {
  readonly identifiant?: string;
  readonly troncon?: string;
  readonly zone?: string;
  readonly sentier?: string;
  readonly sens?: string;
  readonly passage?: string;
  readonly heurePassage?: string | null;
  readonly temperatureC?: number | null;
  readonly ventRafalesKmh?: number | null;
  readonly pluieMmh?: number | null;
  readonly pluieRecente48hMm?: number | null;
  readonly heurePassageNonEstimable?: boolean;
  readonly motifHeureNonEstimable?: string;
  readonly altitudes?: readonly (number | null)[] | null;
  readonly prevision?: Readonly<{
    readonly etat?: string;
    readonly fraiche?: boolean;
  }> | null;
  readonly [cle: string]: unknown;
}

/** État d'un sentier passé en entrée. */
export interface EtatSentierVerdict {
  readonly sentier: string;
  readonly etat?: string;
  readonly estPilote?: boolean;
  readonly forcage?: Readonly<{
    readonly estForcageAdmin?: boolean;
    readonly dateForcage?: string;
    readonly auteur?: string;
    readonly motif?: string;
  }> | null;
  readonly sourceEtat?: Readonly<{
    readonly etat?: string;
    readonly fraiche?: boolean;
  }>;
  readonly [cle: string]: unknown;
}

/** Ligne de grille / règle propre. */
export interface LigneVerdict {
  readonly donnee?: string;
  readonly operateur?: string;
  readonly seuil?: number;
  readonly libelleCondition?: string;
  readonly libelle?: string;
  readonly resultat?: string;
  readonly severite?: string;
  readonly fenetreHeures?: number;
  readonly sentier?: string;
  readonly identifiant?: string;
  readonly motif?: string;
  readonly [cle: string]: unknown;
}

/** Dictionnaire générique en lecture seule. */
type Dict = Readonly<Record<string, unknown>>;

/** Rang de gravité (favorable < défavorable < à risque). */
const RANG: Readonly<Record<string, number>> = Object.freeze({
  [VERDICT_FAVORABLE]: 0,
  [VERDICT_DEFAVORABLE]: 1,
  [VERDICT_A_RISQUE]: 2,
});

/**
 * Retourne le plus grave de deux niveaux.
 *
 * @param a - Premier niveau.
 * @param b - Second niveau.
 * @returns Niveau le plus grave.
 */
export function maxSeverite(a: NiveauVerdict, b: NiveauVerdict): NiveauVerdict {
  return (RANG[b] ?? 0) > (RANG[a] ?? 0) ? b : a;
}

/**
 * Normalise un résultat de ligne en niveau de verdict.
 *
 * @param brut - Valeur brute.
 * @returns Niveau reconnu, défaut `defavorable`.
 */
export function normaliserNiveauLigne(brut: unknown): NiveauVerdict {
  const texte = typeof brut === "string" ? brut : "";
  const t = texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");
  if (t.includes("risque")) return VERDICT_A_RISQUE;
  if (t.includes("defavorable") || t.includes("inconfort")) {
    return VERDICT_DEFAVORABLE;
  }
  return t === "favorable" ? VERDICT_FAVORABLE : VERDICT_DEFAVORABLE;
}

/**
 * Lit les passages du trajet.
 *
 * @param contexte - Contexte.
 * @returns Passages.
 */
export function lirePassagesVerdict(
  contexte: Readonly<ContexteCalcul>,
): readonly PassageVerdict[] {
  const trajet = contexte.trajet as
    { passages?: readonly PassageVerdict[] } | undefined;
  if (trajet?.passages !== undefined) return trajet.passages;
  // Variante : itinéraires candidats portant chacun leurs passages.
  const itineraires = (contexte as Dict).itineraires as
    readonly { passages?: readonly PassageVerdict[] }[] | undefined;
  if (!Array.isArray(itineraires)) return [];
  const liste: readonly { passages?: readonly PassageVerdict[] }[] =
    itineraires;
  return liste.flatMap((i) => i.passages ?? []);
}

/**
 * Lit les états de sentiers injectés.
 *
 * @param contexte - Contexte.
 * @returns États.
 */
export function lireEtatsSentiers(
  contexte: Readonly<ContexteCalcul>,
): readonly EtatSentierVerdict[] {
  const brut = (contexte as Dict).etatsSentiers;
  return Array.isArray(brut) ? (brut as readonly EtatSentierVerdict[]) : [];
}

/**
 * Lit la grille générale (alias `verdict` / `grilleGenerale`).
 *
 * @param contexte - Contexte.
 * @returns Lignes.
 */
export function lireGrilleGenerale(
  contexte: Readonly<ContexteCalcul>,
): readonly LigneVerdict[] {
  const tables = contexte.tablesRegles;
  type Grille = {
    lignes?: readonly LigneVerdict[];
    criteres?: readonly LigneVerdict[];
  };
  const grille =
    (tables?.grilleGenerale as Grille | undefined) ??
    (tables?.verdict as Grille | undefined) ??
    ((contexte as Dict).grilleGenerale as Grille | undefined);
  return grille?.lignes ?? grille?.criteres ?? [];
}

/**
 * Lit les règles propres aux sentiers pilotes.
 *
 * @param contexte - Contexte.
 * @returns Règles.
 */
export function lireReglesPropres(
  contexte: Readonly<ContexteCalcul>,
): readonly LigneVerdict[] {
  const ctx = contexte as Dict;
  const a = ctx.reglesPropresSentiers;
  const b = ctx.criteresSentiersPilotes;
  const liste: LigneVerdict[] = [
    ...(Array.isArray(a) ? (a as readonly LigneVerdict[]) : []),
    ...(Array.isArray(b) ? (b as readonly LigneVerdict[]) : []),
  ];
  const vus = new Set<string>();
  const uniques: LigneVerdict[] = [];
  for (const r of liste) {
    const cle =
      typeof r.identifiant === "string"
        ? r.identifiant
        : `${r.sentier}:${r.libelle}:${r.seuil}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    uniques.push(r);
  }
  return uniques;
}

/**
 * Instant de référence pour les fenêtres de pluie / fraîcheur.
 *
 * @param contexte - Contexte.
 * @returns Date, ou `null`.
 */
export function lireInstantVerdict(
  contexte: Readonly<ContexteCalcul>,
): Date | null {
  const ctx = contexte as Dict;
  const horloge = ctx.horloge as { maintenant?: () => Date } | undefined;
  if (horloge?.maintenant !== undefined) {
    return horloge.maintenant();
  }
  const ref = ctx.instantReference ?? ctx.instant ?? contexte.maintenant;
  if (ref instanceof Date) return ref;
  if (typeof ref === "string") {
    const d = new Date(ref);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Additionne les relevés horaires d'historique pluie dans la fenêtre donnée.
 *
 * @param contexte - Contexte portant `historiquePluieParZone` et `maintenant`.
 * @param zone - Identifiant de zone.
 * @param fenetreHeures - Durée de la fenêtre (heures).
 * @returns Cumul en mm, ou `null` si indisponible.
 */
function cumulDepuisHistorique(
  contexte: Readonly<ContexteCalcul>,
  zone: string,
  fenetreHeures: number,
): number | null {
  const hist = (contexte as Readonly<Record<string, unknown>>)
    .historiquePluieParZone as
    | Readonly<
        Record<
          string,
          readonly Readonly<{ instant?: string; pluieMm?: number }>[]
        >
      >
    | undefined;
  const series = hist?.[zone];
  const maintenant = lireInstantVerdict(contexte);
  if (series === undefined || maintenant === null) {
    return series === undefined ? null : 0;
  }
  const debutMs = maintenant.getTime() - fenetreHeures * 3_600_000;
  const finMs = maintenant.getTime();
  let total = 0;
  for (const r of series) {
    if (typeof r.instant !== "string" || typeof r.pluieMm !== "number") {
      continue;
    }
    const ms = new Date(r.instant).getTime();
    if (!Number.isNaN(ms) && ms >= debutMs && ms < finMs) {
      total += r.pluieMm;
    }
  }
  return total;
}

function cumulDepuisEntreePluie(
  entree: Dict | undefined,
): number | null | undefined {
  if (!entree) return undefined;
  const cumul = entree.cumul48hMm ?? entree.cumulMm;
  if (typeof cumul === "number" && Number.isFinite(cumul)) return cumul;
  return entree.fraiche === false ? null : undefined;
}

/**
 * Cumul de pluie récente (mm) pour une zone.
 *
 * @param contexte - Contexte.
 * @param zone - Zone.
 * @param fenetreHeures - Fenêtre.
 * @returns Cumul, ou `null` si indisponible.
 */
export function cumulPluieRecenteZone(
  contexte: Readonly<ContexteCalcul>,
  zone: string,
  fenetreHeures: number,
): number | null {
  const dict = contexte as Dict;
  const parZone = dict.pluieRecenteParZone as
    Readonly<Record<string, Dict>> | null | undefined;
  if (parZone === null) return null;
  const direct = cumulDepuisEntreePluie(
    parZone && typeof parZone === "object" ? parZone[zone] : undefined,
  );
  if (direct !== undefined) return direct;
  const cumulZones = dict.cumulPluieParZone as
    | Readonly<
        Record<
          string,
          Readonly<{ disponible?: boolean; cumulMm?: number | null }>
        >
      >
    | undefined;
  const entreeCumul = cumulZones?.[zone];
  if (entreeCumul !== undefined) {
    return entreeCumul.disponible === true &&
      typeof entreeCumul.cumulMm === "number"
      ? entreeCumul.cumulMm
      : null;
  }
  return cumulDepuisHistorique(contexte, zone, fenetreHeures);
}

/**
 * Communes traversées par l'itinéraire.
 *
 * @param contexte - Contexte.
 * @returns Liste de communes.
 */
export function lireCommunesTraversees(
  contexte: Readonly<ContexteCalcul>,
): readonly string[] {
  const trajet = contexte.trajet as
    Readonly<{ communesTraversees?: readonly string[] }> | undefined;
  return trajet?.communesTraversees ?? [];
}
