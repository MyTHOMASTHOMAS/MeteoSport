/**
 * [WEB-UI-003] Liste déroulante accessible avec libellé associé (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import { type ChangeEvent, type JSX, useId } from "react";

import styles from "./text-field.module.css";

/** Option d'une liste déroulante {@link SelectField}. */
export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly isDisabled?: boolean;
}

/** Propriétés du composant {@link SelectField}. */
export interface SelectFieldProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly SelectOption[];
  readonly onChange: (value: string) => void;
  readonly id?: string;
  readonly name?: string;
  readonly placeholder?: string;
  readonly error?: string;
  readonly isRequired?: boolean;
  readonly isDisabled?: boolean;
}

/**
 * Liste déroulante mobile-first avec zone tactile de 44 px et libellé associé.
 *
 * @param props Propriétés de la liste déroulante.
 * @returns Élément liste déroulante JSX.
 */
export function SelectField(props: SelectFieldProps): JSX.Element {
  const generatedId = useId();
  const selectId = props.id ?? generatedId;
  const errorId = `${selectId}-error`;
  const hasError = Boolean(props.error);

  function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
    props.onChange(event.target.value);
  }

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={selectId}>
        {props.label}
      </label>
      <select
        id={selectId}
        name={props.name}
        className={[styles.input, hasError ? styles.inputError : undefined]
          .filter((value): value is string => Boolean(value))
          .join(" ")}
        value={props.value}
        required={props.isRequired ?? false}
        disabled={props.isDisabled ?? false}
        aria-invalid={hasError}
        aria-describedby={hasError ? errorId : undefined}
        onChange={handleChange}
      >
        {props.placeholder ? (
          <option value="">{props.placeholder}</option>
        ) : null}
        {props.options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.isDisabled ?? false}
          >
            {option.label}
          </option>
        ))}
      </select>
      {props.error ? (
        <p id={errorId} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}
