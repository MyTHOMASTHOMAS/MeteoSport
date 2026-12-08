/**
 * [SRV-DOM-036] Points d'eau indicatifs situés à moins de la distance
 * maximale du tracé, dédupliqués, avec avertissement R-09 permanent
 * (`SPEC-CALC-05`, `REQ-014`, `R-07`, `R-09`, `ADR-008`).
 *
 * @packageDocumentation
 */
import { AVERTISSEMENT_POINTS_EAU } from "@meteosport/shared/schemas/assessment.schema.js";

import type { ContexteCalcul } from "./calculation-context.types.js";
import type {
  AvertissementR09,
  PointEauAffiche,
  ResultatPointsEau,
} from "./calculation-engines.types.js";

/** Candidat point d'eau fourni en entrée. */
interface CandidatPointEau {
  readonly identifiant?: string;
  readonly id?: string;
  readonly nom?: string;
  readonly distanceAuTraceM?: number;
  readonly sentier?: string;
  readonly statutSentier?: string;
  readonly sens?: string;
  readonly source?: Readonly<{
    readonly type?: string;
    readonly dateMiseAJour?: string;
  }>;
  readonly [cle: string]: unknown;
}

/** Source globale des points d'eau. */
interface SourcePointsEau {
  readonly etat?: string;
  readonly fraiche?: boolean;
  readonly dateMiseAJour?: string;
}

/** Avertissement R-09 figé. */
const AVERTISSEMENT_R09: AvertissementR09 = Object.freeze({
  texte: AVERTISSEMENT_POINTS_EAU,
  masquable: false,
  present: true,
});

/**
 * Lit le rayon maximal paramétré.
 *
 * @param contexte - Contexte.
 * @returns Distance en mètres (défaut large si absent).
 */
function lireRayonMaxM(contexte: Readonly<ContexteCalcul>): number {
  const p = contexte.parametres;
  const brut = p?.distanceMaxPointEauMetres ?? p?.rayonMaxM;
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut;
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Instant de référence injecté (horloge / instant).
 *
 * @param contexte - Contexte.
 * @returns Date, ou `null`.
 */
function lireMaintenant(contexte: Readonly<ContexteCalcul>): Date | null {
  const horloge = (contexte as Readonly<Record<string, unknown>>).horloge as
    { maintenant?: () => Date } | undefined;
  if (horloge?.maintenant !== undefined) {
    return horloge.maintenant();
  }
  const ctx = contexte as Readonly<Record<string, unknown>>;
  // Contexte de calcul complet : instant courant lu depuis l'horloge injectée.
  const instant = ctx.maintenant ?? ctx.instant;
  if (instant instanceof Date) {
    return instant;
  }
  if (typeof instant === "string") {
    const d = new Date(instant);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Vérifie si la source dépasse son âge maximal configuré.
 *
 * @param source - Source points d'eau.
 * @param contexte - Contexte portant `ageMaxPointsEauJours` et `maintenant`.
 * @returns `true` si la source est périmée.
 */
function isSourceDepassee(
  source: Readonly<SourcePointsEau>,
  contexte: Readonly<ContexteCalcul>,
): boolean {
  const ageMaxJours = contexte.parametres?.ageMaxPointsEauJours;
  const maintenant = lireMaintenant(contexte);
  if (
    typeof ageMaxJours !== "number" ||
    maintenant === null ||
    typeof source.dateMiseAJour !== "string"
  ) {
    return false;
  }
  const maj = new Date(source.dateMiseAJour);
  if (Number.isNaN(maj.getTime())) {
    return false;
  }
  return maintenant.getTime() - maj.getTime() > ageMaxJours * 24 * 3_600_000;
}

/**
 * Indique si la source des points d'eau est indisponible ou périmée.
 *
 * @param contexte - Contexte.
 * @returns `true` si aucun point ne doit être affiché.
 */
function isSourceIndisponible(contexte: Readonly<ContexteCalcul>): boolean {
  const source = (contexte as Readonly<Record<string, unknown>>)
    .sourcePointsEau as SourcePointsEau | null | undefined;
  if (source === null || source === undefined || source.fraiche === false) {
    return true;
  }
  const etat = String(source.etat ?? "").toLowerCase();
  if (etat === "indisponible" || etat === "perimee" || etat === "périmée") {
    return true;
  }
  return isSourceDepassee(source, contexte);
}

/**
 * Libellé d'itinéraire pour les messages SPEC-METEO-06.
 *
 * @param contexte - Contexte.
 * @returns Nom du parcours / sentier.
 */
function libelleItineraire(contexte: Readonly<ContexteCalcul>): string {
  const trajet = contexte.trajet as
    Readonly<Record<string, unknown>> | undefined;
  if (trajet === undefined) {
    return "parcours";
  }
  const nom = trajet.nom ?? trajet.libelle;
  if (typeof nom === "string" && nom.length > 0) {
    return nom;
  }
  const sentiers = trajet.sentiers;
  if (Array.isArray(sentiers) && typeof sentiers[0] === "string") {
    return sentiers[0];
  }
  return "parcours";
}

function convertirCandidatPointEau(
  candidat: CandidatPointEau,
  id: string,
): PointEauAffiche {
  const source = candidat.source;
  const dateExterne =
    source?.type === "externe" && typeof source.dateMiseAJour === "string"
      ? source.dateMiseAJour
      : null;
  return {
    identifiant: id,
    nom: candidat.nom,
    distanceAuTraceM: candidat.distanceAuTraceM,
    sentier: candidat.sentier,
    statutSentier: candidat.statutSentier,
    dateMiseAJourSource: dateExterne,
    source,
  };
}

function filtrerEtDedoublonnerPointsEau(
  candidats: readonly CandidatPointEau[],
  rayon: number,
): PointEauAffiche[] {
  const vus = new Set<string>();
  const retenus: PointEauAffiche[] = [];
  for (const candidat of candidats) {
    const id = String(candidat.identifiant ?? candidat.id ?? "");
    const distance = candidat.distanceAuTraceM;
    const horsRayon = typeof distance === "number" && distance > rayon;
    if (id.length === 0 || horsRayon || vus.has(id)) {
      continue;
    }
    vus.add(id);
    retenus.push(convertirCandidatPointEau(candidat, id));
  }
  return retenus;
}

/**
 * Sélectionne et déduplique les points d'eau du parcours.
 *
 * @param contexte - Candidats, rayon, source, paramètres.
 * @returns Points retenus + avertissement R-09.
 * @throws Ne lève pas.
 */
export function calculerPointsEau(
  contexte: Readonly<ContexteCalcul>,
): ResultatPointsEau {
  const avertissementObligatoireR09 = AVERTISSEMENT_R09;

  if (isSourceIndisponible(contexte)) {
    const itineraire = libelleItineraire(contexte);
    const message =
      `La source des points d'eau n'a pas pu être obtenue ou est périmée ` +
      `pour « ${itineraire} » : aucun point d'eau n'est affiché.`;
    const source = (contexte as Readonly<Record<string, unknown>>)
      .sourcePointsEau as SourcePointsEau | null | undefined;
    return {
      ...(typeof source?.dateMiseAJour === "string"
        ? { dateDerniereMiseAJour: source.dateMiseAJour }
        : {}),
      pointsEau: [],
      points: [],
      liste: [],
      avertissementObligatoireR09,
      avertissementR09: avertissementObligatoireR09,
      sourceIndisponible: true,
      message,
      messageSource: message,
      messages: [message],
      signalements: [message],
      trace: {
        pointsEau: [],
        sourceIndisponible: true,
        avertissementObligatoireR09,
        messages: [message],
        manques: [message],
      },
    };
  }

  const rayon = lireRayonMaxM(contexte);
  const candidats = ((contexte as Readonly<Record<string, unknown>>)
    .pointsEau ?? []) as readonly CandidatPointEau[];
  const retenus = filtrerEtDedoublonnerPointsEau(candidats, rayon);

  if (retenus.length === 0) {
    const message =
      "Aucun point d'eau n'est connu sur ce parcours ; " +
      "emportez toute votre réserve d'eau.";
    return {
      pointsEau: [],
      points: [],
      liste: [],
      avertissementObligatoireR09,
      avertissementR09: avertissementObligatoireR09,
      sourceIndisponible: false,
      message,
      messageAbsence: message,
      messages: [message],
      trace: {
        pointsEau: [],
        sourceIndisponible: false,
        avertissementObligatoireR09,
        messages: [message],
      },
    };
  }

  return {
    pointsEau: retenus,
    points: retenus,
    liste: retenus,
    avertissementObligatoireR09,
    avertissementR09: avertissementObligatoireR09,
    sourceIndisponible: false,
    trace: {
      pointsEau: retenus,
      sourceIndisponible: false,
      avertissementObligatoireR09,
    },
  };
}
