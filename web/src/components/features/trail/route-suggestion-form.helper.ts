/**
 * @pendingAudit Sous-module d'aide pure extrait de `route-suggestion-form.tsx` pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import {
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type { RadioOption } from "../../ui/radio-group.js";
import type { SelectOption } from "../../ui/select-field.js";

/** Erreurs de validation du formulaire de suggestion de trace. */
export interface ErreursSuggestion {
  readonly depart?: string;
  readonly heureDepart?: string;
  readonly distanceMin?: string;
  readonly distanceMax?: string;
  readonly plageDistance?: string;
  readonly niveau?: string;
  readonly denivele?: string;
}

/** Niveaux de difficulté proposés par défaut. */
export const NIVEAUX_DEFAUT: readonly string[] = Object.freeze([
  "debutant",
  "intermediaire",
  "confirme",
]);

/** Libellés français associés aux niveaux de pratique. */
export const LIBELLES_NIVEAUX: Readonly<Record<string, string>> = Object.freeze(
  {
    debutant: "Débutant",
    intermediaire: "Intermédiaire",
    confirme: "Confirmé",
  },
);

/** Options de mode de recherche pour la suggestion de trace. */
export const OPTIONS_MODE_SUGGESTION: readonly RadioOption[] = Object.freeze([
  { value: MODE_RECHERCHE_DISTANCE, label: "Par distance" },
  { value: MODE_RECHERCHE_NIVEAU, label: "Par niveau" },
]);

/** Options de type de sortie pour la suggestion de trace. */
export const OPTIONS_TYPE_SORTIE_SUGGESTION: readonly RadioOption[] =
  Object.freeze([
    { value: TYPE_SORTIE_ALLER_SIMPLE, label: "Aller simple" },
    { value: TYPE_SORTIE_ALLER_RETOUR, label: "Aller-retour" },
  ]);

/** Options de difficulté maximale pour la suggestion de trace. */
export const OPTIONS_DIFFICULTE_SUGGESTION: readonly SelectOption[] =
  Object.freeze([
    { value: "", label: "Toutes" },
    { value: "tres_facile", label: "Très facile" },
    { value: "facile", label: "Facile" },
    { value: "moyen", label: "Moyen" },
    { value: "difficile", label: "Difficile" },
    { value: "tres_difficile", label: "Très difficile" },
  ]);

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;

/**
 * Formate un instant en date calendaire de La Réunion (`JJ/MM/AAAA`).
 *
 * @param instant - Instant.
 * @returns Valeur de type `string`.
 */
export function formaterJourSuggestion(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  return `${String(c.jour).padStart(2, "0")}/${String(c.mois).padStart(2, "0")}/${c.annee}`;
}

/**
 * Normalise une heure saisie vers `HH:MM`, ou `null` si invalide.
 *
 * @param brute - Brute.
 * @returns Valeur de type `string | null`.
 */
export function normaliserHeureSuggestion(brute: string): string | null {
  const match = MOTIF_HEURE.exec(brute.trim().replace("h", ":"));
  return match ? `${match[1]}:${match[2]}` : null;
}

/**
 * Valide une plage de distance en kilomètres.
 *
 * @param minBrut - Min brut.
 * @param maxBrut - Max brut.
 * @returns Valeur de type `Pick<ErreursSuggestion, "distanceMin" | "distanceMax" | "plageDistance">`.
 */
export function validerPlageDistance(
  minBrut: string,
  maxBrut: string,
): Pick<ErreursSuggestion, "distanceMin" | "distanceMax" | "plageDistance"> {
  const minVal = Number(minBrut.trim());
  const maxVal = Number(maxBrut.trim());
  const minValide =
    minBrut.trim().length > 0 && Number.isFinite(minVal) && minVal > 0;
  const maxValide =
    maxBrut.trim().length > 0 && Number.isFinite(maxVal) && maxVal > 0;
  if (!minValide || !maxValide) {
    return {
      distanceMin: minValide ? undefined : "Distance minimale valide requise.",
      distanceMax: maxValide ? undefined : "Distance maximale valide requise.",
      plageDistance:
        "Renseignez deux bornes de distance strictement positives.",
    };
  }
  if (minVal > maxVal) {
    const msg =
      "La distance minimale ne peut pas dépasser la distance maximale.";
    return { distanceMin: msg, distanceMax: msg, plageDistance: msg };
  }
  return {};
}

/**
 * Valide un dénivelé optionnel (vide autorisé, sinon strictement positif).
 *
 * @param brute - Brute.
 * @returns Valeur de type `string | undefined`.
 */
export function validerDeniveleOptionnel(brute: string): string | undefined {
  const texte = brute.trim();
  if (texte.length === 0) {
    return undefined;
  }
  const valeur = Number(texte);
  return Number.isFinite(valeur) && valeur > 0
    ? undefined
    : "Le dénivelé accepté doit être un nombre strictement positif.";
}

/** Entrées brutes du formulaire de suggestion à valider avant envoi. */
export interface EntreesSuggestion {
  readonly mode: string;
  readonly depart: string;
  readonly heureDepart: string;
  readonly heureModifiee: boolean;
  readonly distanceMinKm: string;
  readonly distanceMaxKm: string;
  readonly niveauSouhaite: string;
  readonly denivele: string;
  readonly typeSortie: string;
  readonly difficulteMaximale: string;
  readonly heureCouranteReunion: string;
  readonly jourCourantReunion: string;
}

/**
 * Valide les entrées et construit le corps JSON de suggestion, ou les erreurs.
 *
 * @complexityExemption Validation multi-champs selon le mode de suggestion (distance ou niveau)
 * @param entrees - Entrees.
 * @returns Valeur de type `| { readonly ok: true; readonly corps: Readonly<Record<string, unknown>> } | { readonly ok: false; readonly erreurs: ErreursSuggestion }`.
 */
export function preparerRequeteSuggestion(
  entrees: EntreesSuggestion,
):
  | { readonly ok: true; readonly corps: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly erreurs: ErreursSuggestion } {
  const departTrim = entrees.depart.trim();
  const errDepart =
    departTrim.length === 0 ? "Le point de départ est obligatoire." : undefined;
  const hhmm = normaliserHeureSuggestion(
    entrees.heureModifiee ? entrees.heureDepart : entrees.heureCouranteReunion,
  );
  const errHeure =
    hhmm === null
      ? "L'heure de départ est obligatoire (format HH:MM)."
      : entrees.heureModifiee && hhmm < entrees.heureCouranteReunion
        ? "L'heure de départ ne peut pas être antérieure à l'heure actuelle."
        : undefined;
  const errDenivele = validerDeniveleOptionnel(entrees.denivele);
  const errPlage =
    entrees.mode === MODE_RECHERCHE_DISTANCE
      ? validerPlageDistance(entrees.distanceMinKm, entrees.distanceMaxKm)
      : {};
  const errNiveau =
    entrees.mode === MODE_RECHERCHE_NIVEAU &&
    entrees.niveauSouhaite.trim().length === 0
      ? "Le niveau souhaité est obligatoire."
      : undefined;

  if (
    errDepart ||
    errHeure ||
    errDenivele ||
    errPlage.plageDistance ||
    errNiveau
  ) {
    return {
      ok: false,
      erreurs: {
        depart: errDepart,
        heureDepart: errHeure,
        denivele: errDenivele,
        niveau: errNiveau,
        ...errPlage,
      },
    };
  }

  const base = {
    depart: { nom: departTrim },
    heureDepart: `${entrees.jourCourantReunion}T${hhmm ?? entrees.heureCouranteReunion}:00+04:00`,
    heureModifiee: entrees.heureModifiee,
    typeSortie: entrees.typeSortie,
    mode: entrees.mode,
    deniveleAccepte:
      entrees.denivele.trim().length > 0
        ? Number(entrees.denivele.trim())
        : null,
    difficulteMaximale:
      entrees.difficulteMaximale.length > 0 ? entrees.difficulteMaximale : null,
  };
  const corps =
    entrees.mode === MODE_RECHERCHE_DISTANCE
      ? {
          ...base,
          distanceMinKm: Number(entrees.distanceMinKm.trim()),
          distanceMaxKm: Number(entrees.distanceMaxKm.trim()),
        }
      : { ...base, niveauSouhaite: entrees.niveauSouhaite };

  return { ok: true, corps };
}
