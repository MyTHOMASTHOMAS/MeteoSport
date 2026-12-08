/**
 * [WEB-UI-009] Indicateur de chargement accessible.
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';

import { LABEL_CHARGEMENT } from '../../constants/labels.constants.js';
import styles from './loader.module.css';

/** Propriétés du composant {@link Loader}. */
export interface LoaderProps {
  readonly label?: string;
}

/**
 * Indicateur de chargement avec annonce polie pour les lecteurs d'écran.
 *
 * @param props Propriétés de l'indicateur de chargement.
 * @returns Élément indicateur JSX.
 */
export function Loader(props: LoaderProps): JSX.Element {
  return (
    <div role="status" aria-live="polite" className={styles.loader}>
      <span className={styles.spinner} aria-hidden="true" />
      <span>{props.label ?? LABEL_CHARGEMENT}</span>
    </div>
  );
}
