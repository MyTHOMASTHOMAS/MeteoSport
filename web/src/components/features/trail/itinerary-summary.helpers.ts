/**
 * @pendingAudit Sous-module d'aide pure extrait de `itinerary-summary.tsx` pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

/** Passage sentier simplifié pour l'affichage du résumé. */
export interface PassageResume {
  readonly id: string;
  readonly nom: string;
  readonly cotation: string | null;
}

/** Résumé normalisé d'un trajet pour l'affichage. */
export interface ResumeNormalise {
  readonly sentiers: readonly PassageResume[];
  readonly difficulte: string;
  readonly mentionDedduite: boolean;
  readonly texteMention: string;
  readonly sentiersSansCotation: readonly string[];
  readonly longueurM: number | null;
  readonly denivelePositifM: number | null;
  readonly deniveleNegatifM: number | null;
  readonly dureeMin: number | null;
  readonly avertissements: readonly string[];
}

/** Sources possibles passées au composant de résumé. */
export interface SourcesResume {
  readonly trajet?: Trajet | null;
  readonly trajetChoisi?: Trajet | Readonly<Record<string, unknown>> | null;
  readonly itineraire?: Readonly<Record<string, unknown>> | null;
  readonly resultat?: Readonly<Record<string, unknown>> | null;
  readonly reponse?: Readonly<Record<string, unknown>> | null;
  readonly passages?: readonly Readonly<Record<string, unknown>>[];
}

const MENTION_PAR_DEFAUT =
  "difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés";

function lireChaine(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function lireNombre(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function extraireSentiers(
  source: Readonly<Record<string, unknown>>,
  passagesProp?: readonly Readonly<Record<string, unknown>>[],
): readonly PassageResume[] {
  const brut =
    (Array.isArray(source.sentiers) ? source.sentiers : null) ??
    (Array.isArray(source.passages) ? source.passages : null) ??
    passagesProp ??
    [];
  return brut.map((item, idx) => {
    const obj = item as Readonly<Record<string, unknown>>;
    const id =
      lireChaine(obj.id) ?? lireChaine(obj.sentierId) ?? `sentier-${idx + 1}`;
    return {
      id,
      nom: lireChaine(obj.nom) ?? id,
      cotation: lireChaine(obj.cotation),
    };
  });
}

/**
 * Normalise les différentes formes de trajet/réponse vers un résumé homogène.
 *
 * @complexityExemption Normalisation rétro-compatible des différentes formes de payload de trajet
 * @param sources - Propriétés sources reçues par le composant.
 * @returns Résumé normalisé ou `null` si aucun trajet.
 */
export function normaliserResume(
  sources: SourcesResume,
): ResumeNormalise | null {
  const brut =
    sources.trajet ??
    sources.trajetChoisi ??
    sources.itineraire ??
    (sources.resultat?.trajetChoisi as
      Readonly<Record<string, unknown>> | undefined) ??
    (sources.reponse?.trajetChoisi as
      Readonly<Record<string, unknown>> | undefined) ??
    null;
  if (brut === null) {
    return null;
  }
  const source = brut as Readonly<Record<string, unknown>>;
  const sentiers = extraireSentiers(source, sources.passages);
  const diffBrute = source.difficulte;
  const diffObj =
    diffBrute && typeof diffBrute === "object"
      ? (diffBrute as Readonly<Record<string, unknown>>)
      : null;
  const difficulte =
    (diffObj ? lireChaine(diffObj.cotationGlobale) : lireChaine(diffBrute)) ??
    lireChaine(source.difficulteGlobale) ??
    "non renseignée";

  const sansCotationBrut =
    (diffObj && Array.isArray(diffObj.sentiersSansCotation)
      ? diffObj.sentiersSansCotation
      : null) ??
    (Array.isArray(source.sentiersSansCotation)
      ? source.sentiersSansCotation
      : null) ??
    sentiers.filter((s) => s.cotation === null).map((s) => s.id);
  const sentiersSansCotation = sansCotationBrut.filter(
    (v): v is string => typeof v === "string",
  );

  const estNonRenseignee = difficulte.toLowerCase() === "non renseignée";
  const mentionExplicit =
    typeof source.mentionDifficulteDedduite === "boolean"
      ? source.mentionDifficulteDedduite
      : !estNonRenseignee;
  const mentionObj =
    source.mention && typeof source.mention === "object"
      ? (source.mention as Readonly<Record<string, unknown>>)
      : null;
  const resultats =
    source.resultats && typeof source.resultats === "object"
      ? (source.resultats as Readonly<Record<string, unknown>>)
      : null;

  return {
    sentiers,
    difficulte,
    mentionDedduite: mentionExplicit && !estNonRenseignee,
    texteMention:
      (mentionObj ? lireChaine(mentionObj.texte) : null) ?? MENTION_PAR_DEFAUT,
    sentiersSansCotation,
    longueurM:
      lireNombre(source.longueurTotaleM) ?? lireNombre(source.longueurM),
    denivelePositifM:
      lireNombre(source.denivelePositifTotalM) ??
      lireNombre(source.denivelePositifM),
    deniveleNegatifM:
      lireNombre(source.deniveleNegatifTotalM) ??
      lireNombre(source.deniveleNegatifM),
    dureeMin:
      (resultats ? lireNombre(resultats.dureeTotaleMinutes) : null) ??
      lireNombre(source.dureeEstimeeMin),
    avertissements: Array.isArray(source.avertissements)
      ? source.avertissements.filter((a): a is string => typeof a === "string")
      : [],
  };
}

/**
 * Formate une heure ISO de passage au fuseau de La Réunion (`HHhMM`).
 *
 * @param iso - Date ISO ou `null`.
 * @returns Heure formatée ou `null`.
 */
export function formaterHeurePassage(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const c = versFuseauReunion(date);
  return `${String(c.heure).padStart(2, "0")}h${String(c.minute).padStart(2, "0")}`;
}
