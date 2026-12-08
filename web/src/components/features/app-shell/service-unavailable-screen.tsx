/**
 * [WEB-FT-037] Écran affiché lorsque le serveur backend ne répond pas (`502` / `504`)
 * (`SPEC-ARCH-06` cas limite 1).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import {
  LABEL_REESSAYER,
  LABEL_SERVICE_INDISPONIBLE,
  MESSAGE_SERVICE_INDISPONIBLE,
} from "../../../constants/labels.constants.js";
import { useConnectivity } from "../../../hooks/use-connectivity.hook.js";
import { Button } from "../../ui/button.js";
import styles from "./app-shell.module.css";

/** Propriétés du composant {@link ServiceUnavailableScreen}. */
export interface ServiceUnavailableScreenProps {
  /** Action de reprise personnalisée (optionnelle). */
  readonly onRetry?: () => void;
  /** Indique si une nouvelle tentative est en cours. */
  readonly isRetrying?: boolean;
}

/**
 * Écran distinct de l'état hors connexion lorsque le serveur est momentanément injoignable.
 *
 * @param props Propriétés de l'écran d'indisponibilité serveur.
 * @returns Élément écran service indisponible JSX.
 */
export function ServiceUnavailableScreen(
  props: ServiceUnavailableScreenProps = {},
): JSX.Element {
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
    <main className={styles.screen} aria-labelledby="service-unavailable-title">
      <h1 id="service-unavailable-title" className={styles.title}>
        {LABEL_SERVICE_INDISPONIBLE}
      </h1>
      <p className={styles.message}>{MESSAGE_SERVICE_INDISPONIBLE}</p>
      <Button variant="primary" isDisabled={enCours} onClick={handleRetry}>
        {LABEL_REESSAYER}
      </Button>
    </main>
  );
}
