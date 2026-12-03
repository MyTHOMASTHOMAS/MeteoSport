/**
 * [SHD-SCH-010] Schémas du comparateur trail / pêche : demande (temps
 * disponible et point de départ, jour même) et résultat (score justifié par
 * activité, activité recommandée, double défavorable, départage par les
 * sports favoris, alerte prioritaire) (`SPEC-COMP-01` à `SPEC-COMP-03`,
 * `R-12`, `R-19`, `ADR-008`).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { CRITERES_PECHE } from "../constants/fishing.constants.js";
import { ACTIVITES } from "../constants/sport.constants.js";
import {
  NIVEAUX_VERDICT,
  VERDICT_FAVORABLE,
} from "../constants/verdict.constants.js";
import { schemaIdentifiantReferentiel } from "./common.schema.js";
import {
  schemaCreneau,
  schemaDemandeRecommandation,
} from "./fishing.schema.js";
import {
  schemaAlertePrioritaire,
  schemaEtatVigilances,
  schemaIndisponibiliteSecteur,
  schemaJourCivil,
} from "./weather.schema.js";

/** Longueur maximale d'un nom ou d'un message. */
const LONGUEUR_MAX_TEXTE = 2000;

/** Texte lisible. */
const schemaTexte = z.string().trim().min(1).max(LONGUEUR_MAX_TEXTE);

/**
 * Demande du comparateur (`POST /api/comparateur`) : mêmes champs que la
 * demande pêche — point de départ à La Réunion, temps disponible, heure de
 * début facultative (`SPEC-COMP-01` AC-1, AC-4).
 */
export const schemaDemandeComparateur = schemaDemandeRecommandation;

/** Meilleur candidat d'une activité : sentier du panel pilote ou spot. */
export const schemaCandidatActivite = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaTexte,
  distanceKm: z.number().finite().nonnegative(),
});

/**
 * Évaluation d'une activité : score, verdict, justification et meilleur
 * candidat. Une activité non évaluable n'a ni score ni verdict, et aucun
 * candidat n'est inventé (`SPEC-COMP-01` AC-8, `SPEC-COMP-02` AC-7).
 */
export const schemaEvaluationActivite = z
  .object({
    activite: z.enum(ACTIVITES),
    evaluable: z.boolean(),
    score: z.number().finite().nullable(),
    verdict: z.enum(NIVEAUX_VERDICT).nullable(),
    incomplet: z.boolean(),
    meilleurCandidat: schemaCandidatActivite.nullable(),
    justification: z.array(schemaTexte),
    criteresRetires: z.array(z.enum(CRITERES_PECHE)),
  })
  .refine(
    (evaluation) =>
      evaluation.evaluable ===
      (evaluation.score !== null && evaluation.verdict !== null),
    { message: "Seule une activité évaluable porte un score et un verdict." },
  );

/**
 * Résultat du comparateur pour le jour même. Double défavorable : aucune
 * sortie recommandée (`SPEC-COMP-02`) ; vigilance majeure : alerte
 * prioritaire, aucune activité favorable (`R-19`) ; équivalence : départage
 * par l'ordre des sports favoris (`R-12`).
 */
export const schemaResultatComparateur = z
  .object({
    jour: schemaJourCivil,
    creneau: schemaCreneau,
    trail: schemaEvaluationActivite,
    peche: schemaEvaluationActivite,
    activiteRecommandee: z.enum(ACTIVITES).nullable(),
    aucuneSortieRecommandee: z.boolean(),
    departageParFavoris: z.boolean(),
    alertePrioritaire: schemaAlertePrioritaire.nullable(),
    vigilances: schemaEtatVigilances,
    indisponibilites: z.array(schemaIndisponibiliteSecteur),
    message: schemaTexte.nullable(),
  })
  .refine(
    (resultat) =>
      !resultat.aucuneSortieRecommandee ||
      resultat.activiteRecommandee === null,
    {
      message: "Aucune activité n'est recommandée en double défavorable.",
      path: ["activiteRecommandee"],
    },
  )
  .refine(
    (resultat) =>
      resultat.alertePrioritaire === null ||
      (resultat.trail.verdict !== VERDICT_FAVORABLE &&
        resultat.peche.verdict !== VERDICT_FAVORABLE),
    {
      message: "Sous vigilance majeure, aucune sortie n'est favorable.",
      path: ["alertePrioritaire"],
    },
  )
  .refine((resultat) => resultat.trail.activite !== resultat.peche.activite, {
    message: "Les deux activités comparées sont distinctes.",
    path: ["peche"],
  });
