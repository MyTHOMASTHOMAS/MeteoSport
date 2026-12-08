/**
 * @pendingAudit Liste des critères de pêche d'un spot avec leur statut, leur
 * explication et la date de la donnée (`SPEC-PECHE-02`, `R-10`, `REQ-104`).
 *
 * @packageDocumentation
 */
import {
  type CriterePeche,
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_RETIRE,
} from '@meteosport/shared/constants/fishing.constants.js';
import type { EvaluationCritere } from '@meteosport/shared/types/fishing.types.js';
import type { JSX } from 'react';

import { formaterDateDonnee } from '../../../utils/freshness-display.utils.js';
import { Badge, type BadgeTone } from '../../ui/badge.js';
import styles from './peche-features.module.css';

const LIBELLES_CRITERE: Readonly<Record<CriterePeche, string>> = {
  vent: 'Vent',
  houle: 'Houle',
  maree: 'Marée',
  solunaire: 'Période solunaire',
  pluie: 'Pluie',
  clarte: "Clarté de l'eau (estimation)",
};

function badgeCritere(critere: EvaluationCritere): {
  readonly label: string;
  readonly tone: BadgeTone;
} {
  if (critere.statut === STATUT_CRITERE_RETIRE) {
    return { label: 'Retiré faute de source', tone: 'neutral' };
  }
  if (critere.statut !== STATUT_CRITERE_EVALUE || critere.favorable === null) {
    return { label: 'Non évaluable', tone: 'warning' };
  }
  return critere.favorable
    ? { label: 'Favorable', tone: 'success' }
    : { label: 'Défavorable', tone: 'danger' };
}

function renderCritere(critere: EvaluationCritere): JSX.Element {
  const statutBadge = badgeCritere(critere);
  const dateTexte = formaterDateDonnee(critere.dateDonnee);
  const libelle = LIBELLES_CRITERE[critere.critere];

  return (
    <li key={critere.critere} className={styles.itemCard}>
      <div className={styles.headerRow}>
        <span className={styles.itemTitle}>{libelle}</span>
        <Badge tone={statutBadge.tone}>{statutBadge.label}</Badge>
      </div>
      {critere.valeur ? (
        <p className={styles.metricsRow}>
          <span>
            {critere.valeur}
            {critere.estimation && !critere.valeur.includes('estim') && critere.critere !== 'clarte'
              ? ' (estimation)'
              : ''}
          </span>
        </p>
      ) : null}
      <p className={styles.metaText}>{critere.explication}</p>
      {dateTexte ? <p className={styles.metaText}>{dateTexte}</p> : null}
    </li>
  );
}

/**
 * Critères d'un spot sur le créneau demandé.
 *
 * @param props Évaluations renvoyées par la recommandation.
 * @returns Liste des critères.
 */
export function CriteriaList(props: {
  readonly criteres: readonly EvaluationCritere[];
}): JSX.Element {
  return <ul className={styles.list}>{props.criteres.map(renderCritere)}</ul>;
}
