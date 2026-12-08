/**
 * [SRV-DOM-058] Point d'entrée public du sous-domaine `explanation/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6, `SPEC-CALC-07`, `ADR-009`, `REQ-009`).
 *
 * Exporte la construction des faits sans donnée personnelle, la rédaction
 * déterministe des textes types et le contrôle mécanique de fidélité.
 * L'appel à l'IA locale reste hors de ce sous-domaine (`services/calc`).
 *
 * @packageDocumentation
 */

export type {
  ClePersonnelleInterdite,
  ConseilleDetailFaits,
  CritereFaits,
  EntreeConstructionFaits,
  FaitsExplication,
  SentierEviteFaits,
  VigilanceFaits,
} from './explanation-facts.engine.js';

export {
  construireFaits,
  formaterValeurObservee,
  libelleVerdictFrancais,
} from './explanation-facts.engine.js';

export {
  appliquerGabarit,
  GABARIT_AUCUNE_ALTERNATIVE,
  GABARIT_AUTRE_SECTEUR,
  GABARIT_CRITERE,
  GABARIT_DONNEES_MANQUANTES,
  GABARIT_ECART_SUGGESTION,
  GABARIT_ECART_SUGGESTION_DUREE,
  GABARIT_EVITE_FERMETURE,
  GABARIT_EVITE_FORCAGE,
  GABARIT_EVITE_REGLE,
  GABARIT_FAVORABLE_BREF,
  GABARIT_INDICATIF_NON_CALIBRE,
  GABARIT_SENTIER_NON_CALIBRE,
  GABARIT_TRAJET_EVITE,
  GABARIT_VERDICT,
  GABARIT_VERDICT_INCOMPLET,
  GABARIT_VIGILANCE,
  MOTIF_AUCUNE_ALTERNATIVE_DEFAUT,
} from './explanation-templates.constants.js';

export { rediger, type ResultatRedaction } from './explanation-writer.engine.js';

export {
  controler,
  MIN_CHARS_FIDELITE,
  type ResultatControleFidelite,
} from './fidelity-check.engine.js';
