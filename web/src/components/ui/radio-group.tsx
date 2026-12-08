/**
 * [WEB-UI-012] Groupe de boutons radio sans valeur par défaut imposée
 * (`SPEC-AUTH-05` AC-1, `CASE-AUTH-27`).
 *
 * @packageDocumentation
 */
import { type JSX, useId } from "react";

import styles from "./radio-group.module.css";

/** Option d'un groupe de boutons radio {@link RadioGroup}. */
export interface RadioOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
}

/** Propriétés du composant {@link RadioGroup}. */
export interface RadioGroupProps {
  readonly legend: string;
  readonly options: readonly RadioOption[];
  readonly value: string | undefined;
  readonly onChange: (value: string) => void;
  readonly name?: string;
  readonly error?: string;
  readonly isDisabled?: boolean;
}

/**
 * Groupe de boutons radio accessible ; aucune option n'est pré-cochée si `value` est `undefined`.
 *
 * @param props Propriétés du groupe radio.
 * @returns Élément fieldset radio JSX.
 */
export function RadioGroup(props: RadioGroupProps): JSX.Element {
  const generatedName = useId();
  const groupName = props.name ?? generatedName;
  const errorId = `${generatedName}-error`;

  return (
    <fieldset
      className={styles.fieldset}
      aria-invalid={Boolean(props.error)}
      aria-describedby={props.error ? errorId : undefined}
    >
      <legend className={styles.legend}>{props.legend}</legend>
      {props.options.map((option) => {
        const optionId = `${generatedName}-${option.value}`;
        return (
          <label
            key={option.value}
            className={styles.option}
            htmlFor={optionId}
          >
            <input
              id={optionId}
              type="radio"
              name={groupName}
              value={option.value}
              className={styles.radio}
              checked={props.value === option.value}
              disabled={props.isDisabled ?? false}
              onChange={() => props.onChange(option.value)}
            />
            <span className={styles.content}>
              <span className={styles.label}>{option.label}</span>
              {option.description ? (
                <span className={styles.description}>{option.description}</span>
              ) : null}
            </span>
          </label>
        );
      })}
      {props.error ? (
        <p id={errorId} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </fieldset>
  );
}
