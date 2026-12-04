/**
 * [WEB-UI-007] Fenêtre modale de confirmation accessible (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import { type JSX, type ReactNode, useEffect, useId } from "react";

import styles from "./modal.module.css";

/** Propriétés du composant {@link Modal}. */
export interface ModalProps {
  readonly isOpen: boolean;
  readonly title: string;
  readonly children: ReactNode;
  readonly onClose: () => void;
  readonly footer?: ReactNode;
  readonly closeLabel?: string;
}

/**
 * Fenêtre modale accessible (`role="dialog"`, `aria-modal`) fermable par Échap ou bouton.
 *
 * @param props Propriétés de la fenêtre modale.
 * @returns Élément modale JSX ou `null` si fermée.
 */
export function Modal(props: ModalProps): JSX.Element | null {
  const titleId = useId();
  const { isOpen, onClose } = props;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles.dialog}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {props.title}
          </h2>
          <button
            type="button"
            className={styles.closeButton}
            aria-label={props.closeLabel ?? "Fermer"}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div>{props.children}</div>
        {props.footer ? (
          <footer className={styles.footer}>{props.footer}</footer>
        ) : null}
      </div>
    </div>
  );
}
