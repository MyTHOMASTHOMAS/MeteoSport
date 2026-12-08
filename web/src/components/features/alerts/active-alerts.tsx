/**
 * [WEB-FT-030] Alertes en cours rattachées à un sentier ou un spot de pêche
 * (`SPEC-ADMIN-04`, `SPEC-TRAIL-08`, `R-11`).
 *
 * @packageDocumentation
 */
import type { AlerteAffichee } from '@meteosport/shared/types/referential.types.js';
import type { JSX } from 'react';

import { formaterInstant } from '../../../utils/reunion-datetime.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import styles from './alerts-features.module.css';

/** Propriétés du composant {@link ActiveAlerts}. */
export interface ActiveAlertsProps {
  /** Liste des alertes actives à afficher. */
  readonly alertes: readonly AlerteAffichee[];
  /** Titre optionnel de la section d'alertes. */
  readonly titre?: string;
}

/**
 * Affiche les alertes en cours d'un sentier ou d'un spot sans donnée d'administration.
 *
 * @param props Propriétés des alertes actives.
 * @returns Liste d'alertes JSX ou `null` si aucune alerte active.
 */
export function ActiveAlerts(props: ActiveAlertsProps): JSX.Element | null {
  if (props.alertes.length === 0) {
    return null;
  }

  return (
    <section aria-label={props.titre ?? 'Alertes en cours'}>
      <ul className={styles.list}>
        {props.alertes.map((alerte) => (
          <li key={alerte.id}>
            <AlertBanner tone="warning" title={props.titre ?? 'Alerte en cours'}>
              <p>{alerte.contenu}</p>
              <p className={styles.alertDate}>
                Début : {formaterInstant(alerte.debut)}
                {alerte.expireLe
                  ? ` · Fin prévue : ${formaterInstant(alerte.expireLe)}`
                  : ' · Sans limite (jusqu’au retrait)'}
              </p>
            </AlertBanner>
          </li>
        ))}
      </ul>
    </section>
  );
}
