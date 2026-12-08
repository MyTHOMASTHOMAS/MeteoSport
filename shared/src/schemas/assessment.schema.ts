/**
 * [SHD-SCH-007] Schémas des résultats de calcul d'un itinéraire : temps et
 * heures de passage, eau et nourriture, équipement, points d'eau, verdict et
 * critères en cause, explication (`SPEC-CALC-01` à `SPEC-CALC-07`, `ADR-008`,
 * `ADR-009`).
 *
 * Les temps et quantités sont transmis sans arrondi : seul l'affichage
 * arrondit (`display-rounding.utils.ts`, `ADR-008` point 4). Les mentions
 * « verdict incomplet » et « indicatif, sentier non calibré » sont des champs
 * explicites, jamais déduits par le frontend (`ADR-008` point 7).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { ALLURES, SENS_PASSAGE } from "../constants/trail.constants.js";
import {
  ISSUE_REGLE_NON_EVALUABLE,
  ISSUES_REGLE,
  NIVEAUX_VERDICT,
  PORTEES_CRITERE,
  VERDICT_FAVORABLE,
} from "../constants/verdict.constants.js";
import { TYPES_DONNEE_METEO } from "../constants/weather.constants.js";
import {
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaIdentifiantReferentiel,
} from "./common.schema.js";
import { schemaChampForme } from "./profile.schema.js";
import { schemaPointEau } from "./referential.schema.js";
import {
  schemaAlertePrioritaire,
  schemaIndisponibiliteSecteur,
} from "./weather.schema.js";

/** Mention portée par un verdict dont un critère n'est pas évaluable (`SPEC-CALC-06` AC-7). */
export const MENTION_VERDICT_INCOMPLET = "verdict incomplet" as const;

/** Mention portée par un verdict hors panel pilote (`SPEC-CALC-06` AC-4). */
export const MENTION_INDICATIF_NON_CALIBRE =
  "indicatif, sentier non calibré" as const;

/** Avertissement accompagnant tout affichage de points d'eau (`R-09`). */
export const AVERTISSEMENT_POINTS_EAU =
  "Points d'eau indicatifs : leur disponibilité peut varier, il faut emporter toute sa réserve d'eau." as const;

/** Longueur maximale d'un libellé ou d'un code de règle. */
const LONGUEUR_MAX_LIBELLE = 200;

/** Longueur maximale d'un message ou d'un texte d'explication. */
const LONGUEUR_MAX_TEXTE = 10_000;

/** Libellé court (code de règle, palier, équipement, valeur affichée). */
const schemaLibelle = z.string().trim().min(1).max(LONGUEUR_MAX_LIBELLE);

/** Message lisible. */
const schemaTexte = z.string().trim().min(1).max(LONGUEUR_MAX_TEXTE);

/** Durée ou quantité non arrondie, ou `null` si non estimable. */
const schemaGrandeurEstimee = z.number().finite().nonnegative().nullable();

/** Valeur par défaut appliquée à une donnée absente du profil, nommée (`R-17`). */
export const schemaValeurParDefaut = z.object({
  champ: schemaChampForme,
  valeur: z.number().finite().positive(),
});

/** Niveau de l'utilisateur déduit de sa VMA par paliers paramétrés (`SPEC-CALC-02`). */
export const schemaNiveauUtilisateur = z.object({
  code: schemaLibelle,
  libelle: schemaLibelle,
  parDefaut: z.boolean(),
});

/**
 * Temps de parcours (`SPEC-CALC-01`) : durée totale non arrondie, heure
 * d'arrivée estimée et signalements de fin tardive. Un tronçon sans altitude
 * rend la durée et l'arrivée non estimables (`null`).
 */
export const schemaTempsParcours = z.object({
  heureDepart: schemaDateHeureIso,
  dureeTotaleMinutes: schemaGrandeurEstimee,
  heureArriveeEstimee: schemaDateHeureIso.nullable(),
  allure: z.enum(ALLURES),
  niveau: schemaNiveauUtilisateur,
  arriveeApresMinuit: z.boolean().nullable(),
  arriveeApresCoucherSoleil: z.boolean().nullable(),
});

/**
 * Quantités d'eau et de nourriture (`SPEC-CALC-03`). Une zone sans
 * température exploitable est nommée : la correction de chaleur n'a pas
 * été appliquée, aucune température n'est supposée.
 */
export const schemaQuantites = z.object({
  eauLitres: schemaGrandeurEstimee,
  energieKcal: schemaGrandeurEstimee,
  correctionChaleurAppliquee: z.boolean(),
  zonesSansTemperature: z.array(schemaLibelle),
});

/** Motif d'un équipement : condition remplie sur une zone à l'heure de passage. */
export const schemaMotifEquipement = z.object({
  condition: z.enum(TYPES_DONNEE_METEO),
  zoneId: schemaIdentifiantReferentiel,
  nomZone: schemaLibelle,
  heurePassage: schemaDateHeureIso,
  sens: z.enum(SENS_PASSAGE),
});

/** Équipement proposé une seule fois, avec tous ses motifs (`SPEC-CALC-04` AC-1, AC-3). */
export const schemaEquipementPropose = z.object({
  code: schemaLibelle,
  libelle: schemaLibelle,
  motifs: z.array(schemaMotifEquipement).min(1),
});

/** Liste d'équipement et zones dont la prévision manque (`SPEC-CALC-04` AC-4). */
export const schemaEquipement = z.object({
  elements: z.array(schemaEquipementPropose),
  zonesSansPrevision: z.array(schemaLibelle),
});

/**
 * Points d'eau du parcours, toujours accompagnés de l'avertissement `R-09`.
 * Source indisponible ou périmée : aucun point, message nommant le parcours
 * (`SPEC-CALC-05` AC-4).
 */
export const schemaPointsEauParcours = z
  .object({
    sourceDisponible: z.boolean(),
    points: z.array(schemaPointEau),
    dateSource: schemaDateDonnee.nullable(),
    avertissement: z.literal(AVERTISSEMENT_POINTS_EAU),
    message: schemaTexte.nullable(),
  })
  .refine(
    (eau) =>
      (eau.sourceDisponible || eau.points.length === 0) &&
      (eau.points.length > 0 || eau.message !== null),
    {
      message:
        "Sans point d'eau affiché, un message le dit ; source indisponible, aucun point.",
    },
  );

/**
 * Critère du verdict (`SPEC-CALC-06` AC-2) : règle citée, issue, gravité, et
 * rattachement (zone, sentier ou commune) avec heure et sens de passage pour
 * un critère horaire.
 */
export const schemaCritereVerdict = z.object({
  code: schemaLibelle,
  libelle: schemaLibelle,
  issue: z.enum(ISSUES_REGLE),
  gravite: z.enum(NIVEAUX_VERDICT),
  portee: z.enum(PORTEES_CRITERE),
  zoneId: schemaIdentifiantReferentiel.nullable(),
  nomZone: schemaLibelle.nullable(),
  sentierId: schemaIdentifiantReferentiel.nullable(),
  commune: schemaLibelle.nullable(),
  heurePassage: schemaDateHeureIso.nullable(),
  sens: z.enum(SENS_PASSAGE).nullable(),
  valeur: schemaLibelle.nullable(),
  reference: schemaLibelle.nullable(),
});

/**
 * Verdict d'un itinéraire. Cohérences imposées : un critère non évaluable
 * rend le verdict incomplet ; un verdict incomplet ou une alerte prioritaire
 * n'est jamais favorable ; chaque mention accompagne son indicateur.
 */
export const schemaVerdict = z
  .object({
    valeur: z.enum(NIVEAUX_VERDICT),
    criteres: z.array(schemaCritereVerdict),
    incomplet: z.boolean(),
    mentionIncomplet: z.literal(MENTION_VERDICT_INCOMPLET).nullable(),
    indicatifNonCalibre: z.boolean(),
    mentionIndicatif: z.literal(MENTION_INDICATIF_NON_CALIBRE).nullable(),
    alertePrioritaire: schemaAlertePrioritaire.nullable(),
  })
  .superRefine((verdict, contexte) => {
    const hasCritereNonEvaluable = verdict.criteres.some(
      (critere) => critere.issue === ISSUE_REGLE_NON_EVALUABLE,
    );
    const contraintes: readonly (readonly [boolean, string])[] = [
      [
        !hasCritereNonEvaluable || verdict.incomplet,
        "Un critère non évaluable rend le verdict incomplet.",
      ],
      [
        verdict.incomplet === (verdict.mentionIncomplet !== null),
        "Mention « verdict incomplet » incohérente.",
      ],
      [
        verdict.indicatifNonCalibre === (verdict.mentionIndicatif !== null),
        "Mention « indicatif » incohérente.",
      ],
      [
        verdict.valeur !== VERDICT_FAVORABLE ||
          (!verdict.incomplet && verdict.alertePrioritaire === null),
        "Un verdict incomplet ou sous vigilance majeure n'est jamais favorable.",
      ],
    ];
    for (const [isRespectee, message] of contraintes) {
      if (!isRespectee) {
        contexte.addIssue({ code: z.ZodIssueCode.custom, message });
      }
    }
  });

/** Explication en langage courant (`SPEC-CALC-07`) : IA gratuite ou textes types. */
export const schemaExplication = z.object({
  texte: schemaTexte,
  estGenereParIA: z.boolean(),
});

/**
 * Résultats de calcul d'un trajet : temps, quantités, équipement, points
 * d'eau, verdict, explications, valeurs par défaut appliquées et
 * indisponibilités par secteur (`R-07`).
 */
export const schemaResultatsCalcul = z.object({
  temps: schemaTempsParcours,
  quantites: schemaQuantites,
  equipement: schemaEquipement,
  pointsEau: schemaPointsEauParcours,
  verdict: schemaVerdict,
  explicationVerdict: schemaExplication,
  explicationTrajetConseille: schemaExplication.nullable(),
  valeursParDefaut: z.array(schemaValeurParDefaut),
  indisponibilites: z.array(schemaIndisponibiliteSecteur),
});
