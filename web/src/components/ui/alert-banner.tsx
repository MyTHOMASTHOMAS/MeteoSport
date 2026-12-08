/**
 * [WEB-UI-008] Bandeau d'information, d'avertissement ou d'erreur.
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from 'react';

import styles from './alert-banner.module.css';

/** Niveau de criticité d'un bandeau {@link AlertBanner}. */
export type AlertBannerTone = 'info' | 'success' | 'warning' | 'danger';

/** Propriétés du composant {@link AlertBanner}. */
export interface AlertBannerProps {
  readonly children: ReactNode;
  readonly tone?: AlertBannerTone;
  readonly title?: string;
  readonly className?: string;
}

const TONE_CLASS: Readonly<Record<AlertBannerTone, string | undefined>> = {
  info: styles.info,
  success: styles.success,
  warning: styles.warning,
  danger: styles.danger,
};

/**
 * Bandeau d'alerte ou d'information avec rôle ARIA adapté à la criticité.
 *
 * @param props Propriétés du bandeau.
 * @returns Élément bandeau JSX.
 */
export function AlertBanner(props: AlertBannerProps): JSX.Element {
  const tone = props.tone ?? 'info';
  const toneClass = TONE_CLASS[tone] ?? styles.info;
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status';
  const classes = [styles.banner, toneClass, props.className]
    .filter((value): value is string => Boolean(value))
    .join(' ');

  return (
    <div role={role} className={classes}>
      {props.title ? <p className={styles.title}>{props.title}</p> : null}
      <div className={styles.body}>{props.children}</div>
    </div>
  );
}
