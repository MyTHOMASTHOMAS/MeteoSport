/**
 * [WEB-FT-038] Bouton d'installation sur l'écran d'accueil et aide pour iOS /
 * navigateurs sans invite native (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import {
  LABEL_INSTALLER_APP,
  MESSAGE_AIDE_INSTALLATION_GENERIQUE,
  MESSAGE_AIDE_INSTALLATION_IOS,
} from "../../../constants/labels.constants.js";
import { useInstallPrompt } from "../../../hooks/use-install-prompt.hook.js";
import { Button } from "../../ui/button.js";
import styles from "./app-shell.module.css";

/** Propriétés du composant {@link InstallButton}. */
export interface InstallButtonProps {
  /** Classe CSS additionnelle optionnelle. */
  readonly className?: string;
}

/**
 * Affiche le bouton d'installation PWA lorsque le navigateur le permet, ou
 * l'aide adaptée (iOS / générique) sinon.
 *
 * @param props Propriétés du composant d'installation.
 * @returns Élément d'installation JSX ou `null` si déjà installée.
 */
export function InstallButton(
  props: InstallButtonProps = {},
): JSX.Element | null {
  const { isInstallable, isInstallee, isIos, installer } = useInstallPrompt();

  if (isInstallee) {
    return null;
  }

  const wrapperClass = [styles.installWrapper, props.className]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  if (isInstallable) {
    return (
      <div className={wrapperClass}>
        <Button
          variant="secondary"
          onClick={() => {
            void installer();
          }}
        >
          {LABEL_INSTALLER_APP}
        </Button>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <p className={styles.installHelp}>
        {isIos
          ? MESSAGE_AIDE_INSTALLATION_IOS
          : MESSAGE_AIDE_INSTALLATION_GENERIQUE}
      </p>
    </div>
  );
}
