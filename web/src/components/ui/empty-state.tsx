/**
 * [WEB-UI-010] Affichage d'un état vide avec titre, message et action optionnelle.
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from "react";

import styles from "./empty-state.module.css";

/** Propriétés du composant {@link EmptyState}. */
export interface EmptyStateProps {
  readonly title: string;
  readonly message?: string;
  readonly action?: ReactNode;
}

/**
 * Bloc d'état vide centré pour informer l'utilisateur de l'absence de résultat.
 *
 * @param props Propriétés de l'état vide.
 * @returns Élément état vide JSX.
 */
export function EmptyState(props: EmptyStateProps): JSX.Element {
  return (
    <div className={styles.container}>
      <p className={styles.title}>{props.title}</p>
      {props.message ? <p className={styles.message}>{props.message}</p> : null}
      {props.action ? (
        <div className={styles.action}>{props.action}</div>
      ) : null}
    </div>
  );
}
