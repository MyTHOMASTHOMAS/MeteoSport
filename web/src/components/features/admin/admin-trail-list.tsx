/**
 * @pendingAudit Liste des sentiers de l'administration avec recherche et
 * filtres (`ECR-ADM-02`, `R-08`).
 *
 * @packageDocumentation
 */
import type { ActivitesAdmin } from '@meteosport/shared/types/admin.types.js';
import { type JSX, useState } from 'react';

import { correspond } from '../../../utils/search-text.utils.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { TextField } from '../../ui/text-field.js';
import { decrireEtat } from '../../../utils/trail-state-text.utils.js';
import styles from './admin-features.module.css';

type Sentier = ActivitesAdmin['sentiers'][number];

/** Propriétés du composant {@link AdminTrailList}. */
export interface AdminTrailListProps {
  /** Sentiers du référentiel. */
  readonly sentiers: readonly Sentier[];
  /** Ouvre la fiche d'un sentier. */
  readonly onChoisir: (sentierId: string) => void;
}

const FILTRES: readonly RadioOption[] = Object.freeze([
  { value: 'tous', label: 'Tous' },
  { value: 'forces', label: 'Forcés' },
  { value: 'sans_etat', label: 'Sans état reçu' },
]);

const RETENUS: Readonly<Record<string, (sentier: Sentier) => boolean>> = Object.freeze({
  tous: () => true,
  forces: (sentier: Sentier) => sentier.forcage !== null,
  sans_etat: (sentier: Sentier) => sentier.etatRecu === null,
});

/**
 * Recherche un sentier par son nom et affiche son état effectif.
 *
 * @param props Sentiers et action d'ouverture.
 * @returns Élément liste JSX.
 */
export function AdminTrailList(props: AdminTrailListProps): JSX.Element {
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState('tous');
  const retenu = RETENUS[filtre] ?? (() => true);
  const visibles = props.sentiers.filter((s) => retenu(s) && correspond(s.nom, recherche));

  if (props.sentiers.length === 0) {
    return <p className={styles.metaText}>Aucun sentier dans le référentiel</p>;
  }

  return (
    <div className={styles.section}>
      <TextField
        label="Rechercher un sentier"
        type="search"
        value={recherche}
        onChange={setRecherche}
      />
      <RadioGroup legend="Afficher" value={filtre} options={FILTRES} onChange={setFiltre} />
      <ul className={styles.list}>
        {visibles.map((sentier) => {
          const etat = decrireEtat(sentier);
          return (
            <li key={sentier.id}>
              <button
                type="button"
                className={styles.itemButton}
                onClick={() => props.onChoisir(sentier.id)}
              >
                <span className={styles.itemTitle}>
                  {sentier.nom}
                  {sentier.panelPilote ? ' · panel pilote' : ''}
                </span>
                <span>{etat.libelle}</span>
                <span className={styles.metaText}>{etat.origine}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {visibles.length === 0 ? <p className={styles.metaText}>Aucun sentier trouvé.</p> : null}
    </div>
  );
}
