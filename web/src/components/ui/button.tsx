/**
 * [WEB-UI-001] Bouton d'action accessible avec zone tactile minimale de 44 px
 * (`SPEC-ARCH-06` AC-1, `REQ-101`).
 *
 * @packageDocumentation
 */
import type { JSX, MouseEventHandler, ReactNode } from "react";

import styles from "./button.module.css";

/** Variante visuelle du bouton. */
export type ButtonVariant = "primary" | "secondary" | "danger";

/** Propriétés du composant {@link Button}. */
export interface ButtonProps {
  readonly children: ReactNode;
  readonly variant?: ButtonVariant;
  readonly type?: "button" | "submit" | "reset";
  readonly isDisabled?: boolean;
  readonly isFullWidth?: boolean;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly onClick?: MouseEventHandler<HTMLButtonElement>;
}

const VARIANT_CLASS: Readonly<Record<ButtonVariant, string | undefined>> = {
  primary: styles.primary,
  secondary: styles.secondary,
  danger: styles.danger,
};

/**
 * Bouton atomique mobile-first respectant une hauteur tactile minimale de 44 px.
 *
 * @param props Propriétés du bouton.
 * @returns Élément bouton JSX.
 */
export function Button(props: ButtonProps): JSX.Element {
  const variant = props.variant ?? "primary";
  const variantClass = VARIANT_CLASS[variant] ?? styles.primary;
  const classes = [
    styles.button,
    variantClass,
    props.isFullWidth ? styles.fullWidth : undefined,
    props.className,
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  return (
    <button
      type={props.type ?? "button"}
      className={classes}
      disabled={props.isDisabled ?? false}
      aria-label={props.ariaLabel}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}
