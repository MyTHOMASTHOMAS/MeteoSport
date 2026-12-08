/**
 * [WEB-FT-036] Écran hors connexion invitant à se reconnecter sans aucune
 * donnée personnelle (`SPEC-ARCH-06` AC-2, `REQ-109`, `CASE-ARCH-21`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';

import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
  MESSAGE_SUIVRE_GPX,
  LABEL_REESSAYER,
  MESSAGE_HORS_CONNEXION,
} from '../../../constants/labels.constants.js';
import { useConnectivity } from '../../../hooks/use-connectivity.hook.js';
import { Button } from '../../ui/button.js';
import styles from './app-shell.module.css';

/** Propriétés du composant {@link OfflineScreen}. */
export interface OfflineScreenProps {
  /** Action de reprise personnalisée (optionnelle). */
  readonly onRetry?: () => void;
  /** Indique si une vérification réseau est en cours. */
  readonly isRetrying?: boolean;
}

/**
 * Écran dédié affiché lorsque le navigateur est hors connexion (`REQ-109`).
 *
 * @param props Propriétés de l'écran hors connexion.
 * @returns Élément écran hors connexion JSX.
 */
export function OfflineScreen(props: OfflineScreenProps = {}): JSX.Element {
  const { isVerificationEnCours, reessayer } = useConnectivity();
  const enCours = props.isRetrying ?? isVerificationEnCours;

  function handleRetry(): void {
    if (props.onRetry) {
      props.onRetry();
      return;
    }
    void reessayer();
  }

  return (
    <main className={styles.screen} aria-labelledby="offline-title">
      <h1 id="offline-title" className={styles.title}>
        {LABEL_HORS_CONNEXION}
      </h1>
      <p className={styles.message}>{MESSAGE_HORS_CONNEXION}</p>
      <p className={styles.message}>{LABEL_RECONNECTER}</p>
      <p className={styles.message}>{MESSAGE_SUIVRE_GPX}</p>
      <Button variant="primary" isDisabled={enCours} onClick={handleRetry}>
        {LABEL_REESSAYER}
      </Button>
    </main>
  );
}
