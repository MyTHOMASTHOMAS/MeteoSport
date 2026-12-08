/**
 * @pendingAudit Vue plein écran par-dessus la page courante (`ECR-TRAIL-04`,
 * `ECR-TRAIL-05`) : la page reste montée, sa position de défilement est conservée.
 *
 * @packageDocumentation
 */
import { type JSX, type ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import styles from './full-screen.module.css';

/** Propriétés de {@link FullScreen}. */
export interface FullScreenProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * Boîte de dialogue plein écran, fermée par « Fermer » ou Échap.
 *
 * @param props Titre, contenu et fermeture.
 * @returns Vue rendue dans `document.body`.
 */
export function FullScreen(props: FullScreenProps): JSX.Element {
  const titleId = useId();
  const boutonRef = useRef<HTMLButtonElement>(null);
  const { onClose } = props;

  useEffect(() => {
    const declencheur = document.activeElement;
    const defilement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    boutonRef.current?.focus();
    return () => {
      document.body.style.overflow = defilement;
      if (declencheur instanceof HTMLElement) {
        declencheur.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    function surTouche(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.vue}>
      <header className={styles.header}>
        <h2 id={titleId} className={styles.titre}>
          {props.title}
        </h2>
        <button ref={boutonRef} type="button" className={styles.fermer} onClick={onClose}>
          Fermer
        </button>
      </header>
      <div className={styles.contenu}>{props.children}</div>
    </div>,
    document.body,
  );
}
