/**
 * [WEB-UI-005] Pastille d'état visuelle (neutre, succès, avertissement, danger).
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from "react";

import styles from "./badge.module.css";

/** Ton sémantique d'une pastille {@link Badge}. */
export type BadgeTone = "neutral" | "success" | "warning" | "danger";

/** Propriétés du composant {@link Badge}. */
export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: BadgeTone;
  readonly className?: string;
}

const TONE_CLASS: Readonly<Record<BadgeTone, string | undefined>> = {
  neutral: styles.neutral,
  success: styles.success,
  warning: styles.warning,
  danger: styles.danger,
};

/**
 * Pastille compacte affichant un état ou une catégorie.
 *
 * @param props Propriétés de la pastille.
 * @returns Élément pastille JSX.
 */
export function Badge(props: BadgeProps): JSX.Element {
  const tone = props.tone ?? "neutral";
  const toneClass = TONE_CLASS[tone] ?? styles.neutral;
  const classes = [styles.badge, toneClass, props.className]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  return <span className={classes}>{props.children}</span>;
}
