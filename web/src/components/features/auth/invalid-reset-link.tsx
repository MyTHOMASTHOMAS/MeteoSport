/**
 * @pendingAudit Lien de réinitialisation refusé : invitation à refaire une
 * demande (`ECR-CPT-03` B, `SPEC-AUTH-03` AC-3 et AC-4).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';

import { ROUTE_REINITIALISATION_DEMANDE } from '../../../constants/routes.constants.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import styles from './auth-features.module.css';

/**
 * Explique pourquoi le lien ne sert plus et propose une nouvelle demande.
 *
 * @returns Élément JSX.
 */
export function InvalidResetLink(): JSX.Element {
  return (
    <div className={styles.form}>
      <AlertBanner tone="warning">
        Ce lien n&apos;est plus valable (expiré, déjà utilisé ou remplacé par une demande plus
        récente).
      </AlertBanner>
      <a href={ROUTE_REINITIALISATION_DEMANDE}>Faire une nouvelle demande</a>
    </div>
  );
}
