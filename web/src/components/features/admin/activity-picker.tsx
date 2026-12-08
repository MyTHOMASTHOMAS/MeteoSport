/**
 * @pendingAudit Rattachement d'une alerte à des sentiers et des spots choisis
 * un par un, par leur nom (`ECR-ADM-04`, `R-11`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from 'react';

import { correspond } from '../../../utils/search-text.utils.js';
import { Button } from '../../ui/button.js';
import { CheckboxField } from '../../ui/checkbox-field.js';
import { TextField } from '../../ui/text-field.js';
import styles from './admin-features.module.css';

/** Activité proposée au rattachement. */
export interface ActiviteChoisissable {
  readonly id: string;
  readonly libelle: string;
}

/** Propriétés du composant {@link ActivityPicker}. */
export interface ActivityPickerProps {
  /** Sentiers et spots du référentiel. */
  readonly activites: readonly ActiviteChoisissable[];
  /** Identifiants rattachés. */
  readonly selection: readonly string[];
  readonly onChange: (selection: readonly string[]) => void;
  readonly error?: string;
}

const NOMBRE_MAX_PROPOSE = 8;

/**
 * Recherche et coche les activités une par une, sans zone ni secteur.
 *
 * @param props Activités, sélection et rappel.
 * @returns Élément de sélection JSX.
 */
export function ActivityPicker(props: ActivityPickerProps): JSX.Element {
  const [recherche, setRecherche] = useState('');
  const libelles = new Map(props.activites.map((a) => [a.id, a.libelle]));
  const trouvees =
    recherche.trim().length === 0
      ? []
      : props.activites
          .filter((a) => correspond(a.libelle, recherche))
          .slice(0, NOMBRE_MAX_PROPOSE);

  function basculer(id: string, isCochee: boolean): void {
    props.onChange(
      isCochee ? [...props.selection, id] : props.selection.filter((autre) => autre !== id),
    );
  }

  return (
    <div className={styles.section}>
      <TextField
        label="Rattacher un sentier ou un spot"
        type="search"
        value={recherche}
        onChange={setRecherche}
        error={props.error}
      />
      {trouvees.length > 0 ? (
        <div role="group" aria-label="Activités trouvées">
          {trouvees.map((activite) => (
            <CheckboxField
              key={activite.id}
              label={activite.libelle}
              isChecked={props.selection.includes(activite.id)}
              onChange={(isCochee) => basculer(activite.id, isCochee)}
            />
          ))}
        </div>
      ) : null}
      {props.selection.length > 0 ? (
        <ul className={styles.chipList}>
          {props.selection.map((id) => (
            <li key={id} className={styles.chip}>
              <span>{libelles.get(id) ?? 'Activité hors référentiel'}</span>
              <Button
                type="button"
                variant="secondary"
                ariaLabel={`Retirer ${libelles.get(id) ?? 'l’activité'}`}
                onClick={() => basculer(id, false)}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
