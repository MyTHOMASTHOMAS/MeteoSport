/**
 * [SRV-DOM-022] Point d'entrée public du sous-domaine `auth/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6, `SPEC-AUTH-01`, `SPEC-AUTH-04`,
 * `SPEC-AUTH-10`).
 *
 * Exporte les règles de compte (âge, robustesse, suppression) et le moteur
 * de décision de blocage après échecs.
 *
 * @packageDocumentation
 */

export {
  AGE_MINIMAL_INSCRIPTION_ANS,
  MESSAGE_ATTESTATION_AGE,
  MESSAGE_SUPPRESSION_ADMINISTRATEUR,
  autoriserSuppressionCompte,
  evaluerAttestationAge,
  messageRobustesseMotDePasse,
  verifierRobustesseMotDePasse,
} from './account-rules.engine.js';

export {
  calculerFinBlocage,
  deciderApresEchec,
  doitRefuserSansCompter,
  estCompteBloque,
  etatApresExpirationBlocage,
  etatApresRemiseAZero,
  type DecisionApresEchec,
  type EtatBlocageCompte,
  type ParametresBlocage,
} from './lockout.engine.js';
