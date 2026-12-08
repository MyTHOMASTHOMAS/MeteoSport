/**
 * [SRV-DOM-025] Point d'entrée public du sous-domaine `admin/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6, `SPEC-ADMIN-02`, `SPEC-ADMIN-03`,
 * `SPEC-ADMIN-04`, `R-08`, `R-11`).
 *
 * Exporte la vigueur des forçages d'état et la visibilité des alertes
 * (dont l'invitation réglementaire du littoral).
 *
 * @packageDocumentation
 */

export {
  forcageEnVigueur,
  type EntreeForcageEnVigueur,
  type ForcageTemporel,
} from './forcing.engine.js';

export {
  alertesActives,
  estAlerteEnCours,
  invitationReglementationLocale,
  type AlerteCandidat,
  type EntreeAlertesActives,
  type TexteInvitationLittoral,
} from './alert-visibility.engine.js';
