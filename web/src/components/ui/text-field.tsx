/**
 * [WEB-UI-002] Champ texte accessible avec libellé associé et message d'erreur
 * (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import { type ChangeEvent, type JSX, useId } from 'react';

import styles from './text-field.module.css';

/** Propriétés du composant {@link TextField}. */
export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly id?: string;
  readonly name?: string;
  readonly type?:
    'text' | 'email' | 'password' | 'number' | 'time' | 'date' | 'datetime-local' | 'search';
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string;
  readonly isRequired?: boolean;
  readonly isDisabled?: boolean;
  readonly autoComplete?: string;
  /** Identifiant d'une liste de suggestions (`datalist`). */
  readonly list?: string;
  readonly min?: string | number;
  readonly max?: string | number;
  readonly step?: string | number;
  /** Clavier virtuel suggéré (ex. `numeric` pour un champ texte numérique). */
  readonly inputMode?: 'text' | 'numeric' | 'decimal';
}

/**
 * Champ de saisie texte ou numérique avec libellé lié par `useId` et gestion d'erreur.
 *
 * @param props Propriétés du champ texte.
 * @returns Élément champ texte JSX.
 */
export function TextField(props: TextFieldProps): JSX.Element {
  const generatedId = useId();
  const inputId = props.id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const hasError = Boolean(props.error);
  const describedBy = [props.hint ? hintId : undefined, hasError ? errorId : undefined]
    .filter((item): item is string => Boolean(item))
    .join(' ');

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    props.onChange(event.target.value);
  }

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>
        {props.label}
      </label>
      <input
        id={inputId}
        name={props.name}
        type={props.type ?? 'text'}
        className={[styles.input, hasError ? styles.inputError : undefined]
          .filter((value): value is string => Boolean(value))
          .join(' ')}
        value={props.value}
        placeholder={props.placeholder}
        required={props.isRequired ?? false}
        disabled={props.isDisabled ?? false}
        autoComplete={props.autoComplete}
        list={props.list}
        min={props.min}
        max={props.max}
        step={props.step}
        inputMode={props.inputMode}
        aria-invalid={hasError}
        aria-describedby={describedBy.length > 0 ? describedBy : undefined}
        onChange={handleChange}
      />
      {props.hint ? (
        <p id={hintId} className={styles.hint}>
          {props.hint}
        </p>
      ) : null}
      {props.error ? (
        <p id={errorId} className={styles.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}
