/**
 * [SHD-TYP-007] Types dérivés de `assessment.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaCritereVerdict,
  schemaEquipement,
  schemaEquipementPropose,
  schemaExplication,
  schemaMotifEquipement,
  schemaNiveauUtilisateur,
  schemaPointsEauParcours,
  schemaQuantites,
  schemaResultatsCalcul,
  schemaTempsParcours,
  schemaValeurParDefaut,
  schemaVerdict,
} from "../schemas/assessment.schema.js";

/** Valeur par défaut appliquée à une donnée absente du profil. */
export type ValeurParDefaut = z.infer<typeof schemaValeurParDefaut>;

/** Niveau de l'utilisateur déduit de sa VMA. */
export type NiveauUtilisateur = z.infer<typeof schemaNiveauUtilisateur>;

/** Temps de parcours et heure d'arrivée estimée. */
export type TempsParcours = z.infer<typeof schemaTempsParcours>;

/** Quantités d'eau et de nourriture. */
export type Quantites = z.infer<typeof schemaQuantites>;

/** Motif d'un équipement proposé. */
export type MotifEquipement = z.infer<typeof schemaMotifEquipement>;

/** Équipement proposé avec ses motifs. */
export type EquipementPropose = z.infer<typeof schemaEquipementPropose>;

/** Liste d'équipement d'un trajet. */
export type Equipement = z.infer<typeof schemaEquipement>;

/** Points d'eau d'un parcours. */
export type PointsEauParcours = z.infer<typeof schemaPointsEauParcours>;

/** Critère du verdict. */
export type CritereVerdict = z.infer<typeof schemaCritereVerdict>;

/** Verdict d'un itinéraire. */
export type Verdict = z.infer<typeof schemaVerdict>;

/** Explication en langage courant. */
export type Explication = z.infer<typeof schemaExplication>;

/** Résultats de calcul d'un trajet. */
export type ResultatsCalcul = z.infer<typeof schemaResultatsCalcul>;
