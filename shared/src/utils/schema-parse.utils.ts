/**
 * [SHD-UTL-004] Validation d'une valeur `unknown` par un schéma Zod, renvoyant
 * un résultat typé (succès ou motif) sans lever d'exception (`SPEC-ARCH-08`,
 * `ADR-012`).
 *
 * Utilisé aux frontières : corps de requête côté backend, réponse HTTP côté
 * frontend. Le motif ne reprend jamais la valeur reçue (aucune donnée
 * personnelle ni secret recopié), seulement le chemin et la nature de l'écart.
 *
 * @packageDocumentation
 */
import type { ZodIssue, ZodTypeAny, output } from "zod";

/** Écart de validation localisé. */
export interface ProblemeValidation {
  /** Chemin du champ en cause (`racine` pour la valeur entière). */
  readonly chemin: string;
  /** Nature de l'écart. */
  readonly message: string;
}

/** Validation réussie : la valeur typée, issue du schéma. */
export interface AnalyseReussie<T> {
  readonly succes: true;
  readonly valeur: T;
}

/** Validation échouée : motif lisible et liste des écarts. */
export interface AnalyseEchouee {
  readonly succes: false;
  readonly motif: string;
  readonly problemes: readonly ProblemeValidation[];
}

/** Résultat d'une validation par schéma. */
export type ResultatAnalyse<T> = AnalyseReussie<T> | AnalyseEchouee;

/** Libellé du chemin désignant la valeur entière. */
const CHEMIN_RACINE = "racine";

/** Motif renvoyé quand l'argument `schema` n'est pas un schéma Zod. */
const MOTIF_SCHEMA_INVALIDE = "schéma de validation invalide";

/**
 * Convertit un écart Zod en écart localisé.
 *
 * @param issue - Écart produit par Zod.
 * @returns L'écart avec son chemin pointé (`a.b.0`).
 */
function versProbleme(issue: Readonly<ZodIssue>): ProblemeValidation {
  const chemin =
    issue.path.length === 0 ? CHEMIN_RACINE : issue.path.map(String).join(".");
  return Object.freeze({ chemin, message: issue.message });
}

/**
 * Construit un échec de validation.
 *
 * @param problemes - Écarts relevés (au moins un).
 * @returns L'échec, de motif « chemin : message » du premier écart.
 */
function echec(problemes: readonly ProblemeValidation[]): AnalyseEchouee {
  const premier = problemes[0];
  const motif =
    premier === undefined
      ? MOTIF_SCHEMA_INVALIDE
      : `${premier.chemin} : ${premier.message}`;
  return Object.freeze({
    succes: false,
    motif,
    problemes: Object.freeze([...problemes]),
  });
}

/**
 * Indique si une valeur expose l'interface de validation d'un schéma Zod.
 *
 * @param schema - Valeur reçue comme schéma.
 * @returns `true` si `safeParse` est appelable.
 */
function estSchema(schema: unknown): schema is ZodTypeAny {
  return (
    typeof schema === "object" &&
    schema !== null &&
    typeof (schema as { readonly safeParse?: unknown }).safeParse === "function"
  );
}

/**
 * Valide une valeur inconnue par un schéma Zod, sans exception.
 *
 * @param schema - Schéma Zod source de vérité du contrat.
 * @param valeur - Valeur non typée (corps JSON, réponse HTTP, ligne lue…).
 * @returns `{ succes: true, valeur }` typé par le schéma, ou
 *   `{ succes: false, motif, problemes }` sans recopie de la valeur reçue.
 */
export function parserSchema<S extends ZodTypeAny>(
  schema: S,
  valeur: unknown,
): ResultatAnalyse<output<S>> {
  if (!estSchema(schema)) {
    return echec([{ chemin: CHEMIN_RACINE, message: MOTIF_SCHEMA_INVALIDE }]);
  }
  const resultat = schema.safeParse(valeur);
  if (resultat.success) {
    return Object.freeze({ succes: true, valeur: resultat.data as output<S> });
  }
  return echec(resultat.error.issues.map(versProbleme));
}
