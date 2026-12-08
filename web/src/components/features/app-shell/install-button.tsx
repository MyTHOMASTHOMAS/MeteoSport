/**
 * [WEB-FT-038] Bouton d'installation sur l'écran d'accueil et aide pour iOS /
 * navigateurs sans invite native (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from 'react';

import {
  LABEL_INSTALLER_APP,
  LABEL_PLUS_TARD,
  MESSAGE_CONNEXION_REQUISE,
  MESSAGE_AIDE_INSTALLATION_GENERIQUE,
  MESSAGE_AIDE_INSTALLATION_IOS,
} from '../../../constants/labels.constants.js';
import { useInstallPrompt } from '../../../hooks/use-install-prompt.hook.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import styles from './app-shell.module.css';

/** Propriétés du composant {@link InstallButton}. */
export interface InstallButtonProps {
  /** Classe CSS additionnelle optionnelle. */
  readonly className?: string;
  /** Entrée repliée du profil, sans « Plus tard » (`ECR-CPT-05`). */
  readonly isEntreeProfil?: boolean;
}

/**
 * Affiche le bouton d'installation PWA lorsque le navigateur le permet, ou
 * l'aide adaptée (iOS / générique) sinon. « Plus tard » masque le bandeau sans
 * rien stocker sur l'appareil (`ECR-TRANS-06`). Dans le profil, l'aide reste
 * accessible à la demande.
 *
 * @param props Propriétés du composant d'installation.
 * @returns Élément d'installation JSX ou `null` si déjà installée ou masqué.
 */
export function InstallButton(props: InstallButtonProps = {}): JSX.Element | null {
  const { isInstallable, isInstallee, isIos, installer } = useInstallPrompt();
  const [isMasque, setIsMasque] = useState(false);

  if (isInstallee || isMasque) {
    return null;
  }

  const wrapperClass = [styles.installWrapper, props.className]
    .filter((value): value is string => Boolean(value))
    .join(' ');

  const contenu = (
    <div className={wrapperClass}>
      {isInstallable ? null : (
        <p className={styles.installHelp}>
          {isIos ? MESSAGE_AIDE_INSTALLATION_IOS : MESSAGE_AIDE_INSTALLATION_GENERIQUE}
        </p>
      )}
      <p className={styles.installHelp}>{MESSAGE_CONNEXION_REQUISE}</p>
      <div className={styles.installActions}>
        {isInstallable ? (
          <Button
            variant="secondary"
            onClick={() => {
              void installer();
            }}
          >
            {LABEL_INSTALLER_APP}
          </Button>
        ) : null}
        {props.isEntreeProfil ? null : (
          <Button
            variant="secondary"
            onClick={() => {
              setIsMasque(true);
            }}
          >
            {LABEL_PLUS_TARD}
          </Button>
        )}
      </div>
    </div>
  );

  if (!props.isEntreeProfil) {
    return contenu;
  }
  return (
    <Card title="Application">
      <details>
        <summary>{LABEL_INSTALLER_APP}</summary>
        {contenu}
      </details>
    </Card>
  );
}
