/**
 * [WEB-UI-006] Carte de contenu mobile-first (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from 'react';

import styles from './card.module.css';

/** Propriétés du composant {@link Card}. */
export interface CardProps {
  readonly children: ReactNode;
  readonly title?: string;
  readonly headerAction?: ReactNode;
  readonly className?: string;
}

/**
 * Conteneur carte structuré avec titre et action d'en-tête optionnels.
 *
 * @param props Propriétés de la carte.
 * @returns Élément carte JSX.
 */
export function Card(props: CardProps): JSX.Element {
  const classes = [styles.card, props.className]
    .filter((value): value is string => Boolean(value))
    .join(' ');

  return (
    <section className={classes}>
      {props.title || props.headerAction ? (
        <header className={styles.header}>
          {props.title ? <h2 className={styles.title}>{props.title}</h2> : null}
          {props.headerAction ?? null}
        </header>
      ) : null}
      {props.children}
    </section>
  );
}
