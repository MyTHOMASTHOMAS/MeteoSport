/**
 * Schémas des grilles de calcul chargées depuis `server/data/regles/`
 * (`ADR-008`, `R-05`) : temps de parcours (kilomètre-effort, `SPEC-CALC-01`),
 * ravitaillement en eau et nourriture (`SPEC-CALC-03`), barème des critères
 * de pêche (`SPEC-PECHE-02`, `REQ-024`) et formule du comparateur
 * (`SPEC-COMP-01..03`, `REQ-028`). Chaque grille reprend l'en-tête commun
 * des tables de règles ; aucun coefficient n'est écrit ici.
 *
 * @pendingAudit Sous-module extrait de `rule-tables.config.ts` (SRV-CFG-005)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { TENDANCES_MAREE } from "@meteosport/shared/constants/fishing.constants.js";

import { schemaEnTeteTableRegles } from "./rule-tables.config.js";

/** Nombre fini positif ou nul. */
const schemaPositifOuNul = z.number().finite().nonnegative();

/** Nombre fini strictement positif. */
const schemaStrictementPositif = z.number().finite().positive();

/** Clé d'un paramètre métier référencé par une grille (`<GROUPE>.<nom>`). */
const schemaCleParametreReferencee = z.string().regex(/^[A-Z]+\.[a-z0-9_]+$/u, {
  message: "Clé de paramètre attendue au format GROUPE.nom.",
});

/** Grille du temps de parcours en kilomètre-effort (`SPEC-CALC-01`). */
export const schemaTableTempsParcours = schemaEnTeteTableRegles.extend({
  kmEffortPar100mDenivelePositif: schemaPositifOuNul,
  kmEffortPar100mDeniveleNegatif: schemaPositifOuNul,
  allures: z.object({
    randonnee: z.object({
      parametrePourcentageVma: schemaCleParametreReferencee,
    }),
    trail: z.object({ parametrePourcentageVma: schemaCleParametreReferencee }),
  }),
  pasArrondiAffichageMin: schemaStrictementPositif,
});

/** Tranche de température et coefficient d'eau associé (`[min ; max[`, `null` : sans limite). */
const schemaCoefficientThermique = z
  .object({
    temperatureMinC: z.number().finite().nullable(),
    temperatureMaxC: z.number().finite().nullable(),
    coefficient: schemaStrictementPositif,
  })
  .refine(
    (tranche) =>
      tranche.temperatureMinC === null ||
      tranche.temperatureMaxC === null ||
      tranche.temperatureMinC < tranche.temperatureMaxC,
    { message: "Tranche de température vide ou inversée." },
  );

/**
 * Indique si des tranches de température se suivent sans trou ni
 * recouvrement, de « sans limite basse » à « sans limite haute ».
 *
 * @param tranches - Tranches dans l'ordre croissant.
 * @returns `true` si les tranches pavent toutes les températures.
 */
function isPavageTemperatures(
  tranches: readonly z.infer<typeof schemaCoefficientThermique>[],
): boolean {
  const premiere = tranches[0];
  const derniere = tranches[tranches.length - 1];
  if (
    premiere?.temperatureMinC !== null ||
    derniere?.temperatureMaxC !== null
  ) {
    return false;
  }
  return tranches.every((tranche, index) => {
    const suivante = tranches[index + 1];
    return (
      suivante === undefined ||
      tranche.temperatureMaxC === suivante.temperatureMinC
    );
  });
}

/** Grille du ravitaillement en eau et nourriture (`SPEC-CALC-03`). */
export const schemaTableRavitaillement = schemaEnTeteTableRegles.extend({
  eauBaseMlParKgParHeure: schemaStrictementPositif,
  nourritureKcalParKgParHeure: schemaStrictementPositif,
  pasArrondiEauL: schemaStrictementPositif,
  pasArrondiNourritureKcal: schemaStrictementPositif,
  coefficientsThermiquesEau: z
    .array(schemaCoefficientThermique)
    .min(1)
    .refine(isPavageTemperatures, {
      message:
        "Coefficients thermiques : tranches continues de « sans limite basse » à « sans limite haute » attendues.",
    }),
});

/** Message d'une borne favorable non inférieure à la borne défavorable. */
const MESSAGE_BORNES_CRITERE =
  "La borne favorable doit être inférieure à la borne défavorable.";

/** Bornes du critère vent (km/h). */
const schemaBornesVent = z
  .object({
    favorableMaxKmH: schemaPositifOuNul,
    defavorableMinKmH: schemaPositifOuNul,
  })
  .refine((vent) => vent.favorableMaxKmH < vent.defavorableMinKmH, {
    message: MESSAGE_BORNES_CRITERE,
  });

/** Bornes du critère houle (m). */
const schemaBornesHoule = z
  .object({
    favorableMaxM: schemaPositifOuNul,
    defavorableMinM: schemaPositifOuNul,
  })
  .refine((houle) => houle.favorableMaxM < houle.defavorableMinM, {
    message: MESSAGE_BORNES_CRITERE,
  });

/** Barème des critères de pêche (`SPEC-PECHE-02`, `REQ-024`). */
export const schemaTableBaremePeche = schemaEnTeteTableRegles.extend({
  vent: schemaBornesVent,
  houle: schemaBornesHoule,
  maree: z.object({
    tendancesFavorables: z.array(z.enum(TENDANCES_MAREE)).min(1),
  }),
  solunaire: z.object({
    coefficientMinFavorable: z.number().finite().min(0).max(100),
  }),
  pluie: z.object({ favorableMaxMmH: schemaPositifOuNul }),
  clarte: z
    .object({
      parametreFenetre: schemaCleParametreReferencee,
      claireEstimeeMaxCumulMm: schemaPositifOuNul,
      defavorableMinCumulMm: schemaPositifOuNul,
    })
    .refine(
      (clarte) => clarte.claireEstimeeMaxCumulMm < clarte.defavorableMinCumulMm,
      {
        message:
          "Clarté : seuil « claire » inférieur au seuil défavorable attendu.",
      },
    ),
  distance: z.object({
    penaliteLineaireParKm: schemaPositifOuNul,
    exclusionAutomatique: z.boolean(),
  }),
});

/** Formule du score comparatif trail / pêche (`SPEC-COMP-01..03`, `R-12`). */
export const schemaTableComparateur = schemaEnTeteTableRegles.extend({
  formuleScoreCandidat: z.object({
    base: schemaStrictementPositif,
    penaliteParCritereDefavorable: schemaPositifOuNul,
    scoreARisque: schemaPositifOuNul,
  }),
  aggregationActivite: z.literal("meilleur_score_candidats_proches"),
  pecheDefavorableSous: schemaPositifOuNul,
  trailDefavorableSiTousAuMoinsDefavorables: z.boolean(),
});

/** Grille du temps de parcours validée. */
export type TableTempsParcours = z.infer<typeof schemaTableTempsParcours>;

/** Grille du ravitaillement validée. */
export type TableRavitaillement = z.infer<typeof schemaTableRavitaillement>;

/** Barème des critères de pêche validé. */
export type TableBaremePeche = z.infer<typeof schemaTableBaremePeche>;

/** Formule du comparateur validée. */
export type TableComparateur = z.infer<typeof schemaTableComparateur>;
