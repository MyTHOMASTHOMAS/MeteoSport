/**
 * [WEB-UI-004] Case à cocher accessible avec libellé associé (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import { type ChangeEvent, type JSX, useId } from 'react';

import styles from './checkbox-field.module.css';

/** Propriétés du composant {@link CheckboxField}. */
export interface CheckboxFieldProps {
  readonly label: string;
  readonly isChecked: boolean;
  readonly onChange: (isChecked: boolean) => void;
  readonly id?: string;
  readonly name?: string;
  readonly error?: string;
  readonly isDisabled?: boolean;
}

/**
 * Case à cocher tactile (zone >= 44 px) avec libellé associé et message d'erreur éventuel.
 *
 * @param props Propriétés de la case à cocher.
 * @returns Élément case à cocher JSX.
 */
export function CheckboxField(props: CheckboxFieldProps): JSX.Element {
  const generatedId = useId();
  const checkboxId = props.id ?? generatedId;
  const errorId = `${checkboxId}-error`;
  const hasError = Boolean(props.error);

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    props.onChange(event.target.checked);
  }

  return (
    <div className={styles.wrapper}>
      <label className={styles.row} htmlFor={checkboxId}>
        <input
          id={checkboxId}
          name={props.name}
          type="checkbox"
          className={styles.checkbox}
          checked={props.isChecked}
          disabled={props.isDisabled ?? false}
          aria-invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          onChange={handleChange}
        />
        <span className={styles.label}>{props.label}</span>
      </label>
      {props.error ? (
        <p id={errorId} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}
