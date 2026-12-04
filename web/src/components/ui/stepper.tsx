/**
 * [WEB-UI-014] Indicateur d'étapes d'un formulaire multi-écrans.
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import styles from "./stepper.module.css";

/** Étape affichée dans le composant {@link Stepper}. */
export interface StepperStep {
  readonly id: string;
  readonly label: string;
}

/** Propriétés du composant {@link Stepper}. */
export interface StepperProps {
  readonly steps: readonly StepperStep[];
  readonly currentIndex: number;
  readonly ariaLabel?: string;
}

/**
 * Indicateur de progression en plusieurs étapes pour les parcours guidés.
 *
 * @param props Propriétés de l'indicateur d'étapes.
 * @returns Élément de navigation d'étapes JSX.
 */
export function Stepper(props: StepperProps): JSX.Element {
  return (
    <nav aria-label={props.ariaLabel ?? "Étapes du formulaire"}>
      <ol className={styles.list}>
        {props.steps.map((step, index) => {
          const isCurrent = index === props.currentIndex;
          const isCompleted = index < props.currentIndex;
          const stepClass = [
            styles.step,
            isCurrent ? styles.active : undefined,
            isCompleted ? styles.completed : undefined,
          ]
            .filter((value): value is string => Boolean(value))
            .join(" ");

          return (
            <li
              key={step.id}
              className={stepClass}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className={styles.index}>{index + 1}.</span>
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
