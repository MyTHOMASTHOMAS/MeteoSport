/**
 * [SRV-CFG-005] Schéma des tables de règles (`SPEC-CALC-08`, `SPEC-REF-05`,
 * `R-05`, `ADR-008`) : en-tête commun (identifiant, version, référence
 * publique, date de validation client) et lignes de règle (donnée nommée,
 * agrégation, opérateur de comparaison, seuil, résultat). Couvre la grille
 * générale du verdict, la grille d'équipement et le critère de sécurité d'un
 * sentier du panel pilote (sensibilité, condition, zone météo, période et
 * statut de validation à la recette).
 *
 * Les seuils ne sont jamais écrits ici : ils viennent des fichiers JSON de
 * `server/data/regles/`. Les grilles de temps de parcours, ravitaillement,
 * barème pêche et comparateur sont dans `rule-tables-grids.config.ts`.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
} from "@meteosport/shared/constants/verdict.constants.js";
import { NIVEAUX_VIGILANCE } from "@meteosport/shared/constants/weather.constants.js";

/** Opérateurs de comparaison admis dans une ligne de règle. */
export const OPERATEURS_COMPARAISON = [">=", ">", "<=", "<", "=="] as const;

/** Opérateur de comparaison. */
export type OperateurComparaison = (typeof OPERATEURS_COMPARAISON)[number];

/**
 * Agrégations admises : valeur à l'heure de passage (`R-03`), cumul sur la
 * fenêtre paramétrée des pluies récentes (`R-10`), cumul sur une période
 * propre au critère (`SPEC-REF-05`).
 */
export const AGREGATIONS_REGLE = [
  "valeur_a_heure_passage",
  "cumul_fenetre",
  "cumul_periode",
] as const;

/** Agrégation d'une ligne de règle. */
export type AgregationRegle = (typeof AGREGATIONS_REGLE)[number];

/** Résultats possibles d'une ligne de la grille du verdict (`R-19`). */
export const RESULTATS_LIGNE_VERDICT = [
  VERDICT_DEFAVORABLE,
  VERDICT_A_RISQUE,
] as const;

/** Sévérités d'une ligne de la grille du verdict. */
export const SEVERITES_LIGNE_VERDICT = ["inconfort", "danger"] as const;

/**
 * Statuts de validation à la recette d'un critère de sécurité (`REQ-023`) :
 * un critère non validé n'est pas activé en service (`SPEC-REF-05` AC-6).
 */
export const STATUTS_VALIDATION_RECETTE = ["valide", "non_valide"] as const;

/** Statut de validation à la recette. */
export type StatutValidationRecette =
  (typeof STATUTS_VALIDATION_RECETTE)[number];

/** Longueur maximale d'une sensibilité (MPD `critere_securite.sensibilite VARCHAR(100)`). */
export const LONGUEUR_MAX_SENSIBILITE = 100;

/** Longueur maximale d'un identifiant de zone (MPD `VARCHAR(50)`). */
const LONGUEUR_MAX_ZONE = 50;

/** Texte obligatoire non vide. */
const schemaTexteRenseigne = z.string().trim().min(1);

/** Date calendaire `AAAA-MM-JJ`. */
const schemaDateCalendaire = z
  .string()
  .date("Date invalide : format AAAA-MM-JJ attendu.");

/** En-tête commun à toute table de règles (`ADR-008` point 5, `R-05`). */
export const schemaEnTeteTableRegles = z.object({
  identifiant: schemaTexteRenseigne,
  version: schemaTexteRenseigne,
  referencePublique: schemaTexteRenseigne,
  dateValidationClient: schemaDateCalendaire.nullable(),
});

/** Condition commune d'une ligne : donnée, agrégation, opérateur, seuil, unité. */
const formeConditionRegle = {
  donnee: schemaTexteRenseigne,
  agregation: z.enum(AGREGATIONS_REGLE),
  operateur: z.enum(OPERATEURS_COMPARAISON),
  seuil: z.number().finite(),
  unite: z.string().trim(),
  libelleCondition: schemaTexteRenseigne,
};

/** Ligne de la grille générale du verdict. */
export const schemaLigneVerdict = z.object({
  ...formeConditionRegle,
  resultat: z.enum(RESULTATS_LIGNE_VERDICT),
  severite: z.enum(SEVERITES_LIGNE_VERDICT),
});

/** Grille générale du verdict (`SPEC-CALC-06`, `R-19`). */
export const schemaTableVerdict = schemaEnTeteTableRegles.extend({
  vigilanceMajeure: z.object({
    niveaux: z.array(z.enum(NIVEAUX_VIGILANCE)).min(1),
    inclureAlertesCycloniques: z.boolean(),
    resultat: z.enum(RESULTATS_LIGNE_VERDICT),
  }),
  lignes: z.array(schemaLigneVerdict).min(1),
});

/** Ligne de la grille d'équipement : article recommandé si la condition est remplie. */
export const schemaLigneEquipement = z.object({
  ...formeConditionRegle,
  article: schemaTexteRenseigne,
});

/** Grille d'équipement et liste de base (`SPEC-CALC-04`, `REQ-012`). */
export const schemaTableEquipement = schemaEnTeteTableRegles.extend({
  listeBase: z.array(schemaTexteRenseigne).min(1),
  lignes: z.array(schemaLigneEquipement),
});

/** Période d'un critère évalué sur une durée (cumul). */
const schemaPeriodeCritere = z.object({
  dureeHeures: z.number().finite().positive(),
});

/**
 * Critère de sécurité d'un sentier du panel pilote (`SPEC-REF-05`, `R-06`).
 *
 * La sensibilité est obligatoire ; la condition (donnée, agrégation,
 * opérateur, seuil, unité, période) est arrêtée à la recette et n'est donc
 * pas figée à un nombre de champs : si l'un de `donnee`, `operateur`, `seuil`
 * est donné, les trois le sont ; un cumul sur période porte sa période. La
 * zone météo est déduite du tronçon (`R-03`) ou désignée explicitement
 * (hypothèse d'équipe) ; une zone explicite porte son identifiant. Le statut
 * de validation à la recette est porté par `valideALaRecette` et, s'il est
 * donné, par `statutValidationRecette`, qui doivent concorder. Les champs
 * additionnels de la condition validée à la recette sont conservés.
 */
export const schemaCritereSentier = z
  .object({
    id: schemaTexteRenseigne,
    sentierId: schemaTexteRenseigne.optional(),
    sensibilite: schemaTexteRenseigne.max(LONGUEUR_MAX_SENSIBILITE),
    donnee: schemaTexteRenseigne.optional(),
    agregation: z.enum(AGREGATIONS_REGLE).optional(),
    operateur: z.enum(OPERATEURS_COMPARAISON).optional(),
    seuil: z.number().finite().optional(),
    unite: z.string().trim().optional(),
    periode: schemaPeriodeCritere.optional(),
    zoneId: schemaTexteRenseigne.max(LONGUEUR_MAX_ZONE).optional(),
    zoneDediee: z.boolean().optional(),
    zoneDeduiteDuTroncon: z.boolean().optional(),
    valideALaRecette: z.boolean().default(false),
    statutValidationRecette: z.enum(STATUTS_VALIDATION_RECETTE).optional(),
    dateValidationRecette: schemaDateCalendaire.optional(),
  })
  .passthrough()
  .superRefine((critere, contexte) => {
    const motifs = motifsIncoherenceCritere(critere);
    for (const motif of motifs) {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Critère « ${critere.id} » : ${motif}.`,
      });
    }
  });

/** Champs d'un critère utiles au contrôle de cohérence. */
interface FormeCritereControle {
  readonly donnee?: string;
  readonly operateur?: string;
  readonly seuil?: number;
  readonly agregation?: string;
  readonly periode?: unknown;
  readonly zoneId?: string;
  readonly zoneDediee?: boolean;
  readonly zoneDeduiteDuTroncon?: boolean;
  readonly valideALaRecette: boolean;
  readonly statutValidationRecette?: StatutValidationRecette;
}

/**
 * Relève les incohérences de la condition d'un critère (donnée, opérateur,
 * seuil, agrégation et période).
 *
 * @param critere - Critère dont la forme a été validée.
 * @returns Les motifs d'incohérence (liste vide si la condition est cohérente).
 */
function motifsCondition(critere: FormeCritereControle): string[] {
  const motifs: string[] = [];
  const presents = [critere.donnee, critere.operateur, critere.seuil].filter(
    (champ) => champ !== undefined,
  ).length;
  if (presents > 0 && presents < 3) {
    motifs.push(
      "condition incomplète (donnée, opérateur et seuil vont ensemble)",
    );
  }
  if (critere.agregation === "cumul_periode" && critere.periode === undefined) {
    motifs.push("un cumul sur période exige sa période");
  }
  return motifs;
}

/**
 * Relève les incohérences de zone météo et de statut de validation à la
 * recette d'un critère.
 *
 * @param critere - Critère dont la forme a été validée.
 * @returns Les motifs d'incohérence (liste vide si la zone et le statut sont cohérents).
 */
function motifsZoneEtRecette(critere: FormeCritereControle): string[] {
  const motifs: string[] = [];
  if (critere.zoneDediee === true && critere.zoneId === undefined) {
    motifs.push("une zone météo dédiée exige son identifiant");
  }
  if (critere.zoneDediee === true && critere.zoneDeduiteDuTroncon === true) {
    motifs.push("zone météo à la fois dédiée et déduite du tronçon");
  }
  const statutAttendu = critere.valideALaRecette ? "valide" : "non_valide";
  if (
    critere.statutValidationRecette !== undefined &&
    critere.statutValidationRecette !== statutAttendu
  ) {
    motifs.push("statut de validation à la recette contradictoire");
  }
  return motifs;
}

/**
 * Relève les incohérences d'un critère de sentier.
 *
 * @param critere - Critère dont la forme a été validée.
 * @returns Les motifs d'incohérence (liste vide si le critère est cohérent).
 */
function motifsIncoherenceCritere(critere: FormeCritereControle): string[] {
  return [...motifsCondition(critere), ...motifsZoneEtRecette(critere)];
}

/** Critère de sécurité de sentier validé. */
export type CritereSentier = z.infer<typeof schemaCritereSentier>;

/** Grille générale du verdict validée. */
export type TableVerdict = z.infer<typeof schemaTableVerdict>;

/** Grille d'équipement validée. */
export type TableEquipement = z.infer<typeof schemaTableEquipement>;
