/**
 * [WEB-FT-018] Quantités d'eau et de nourriture arrondies à l'affichage,
 * avec avertissement sur les valeurs par défaut (`SPEC-CALC-03`, `R-17`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { Quantites, ValeurParDefaut } from '@meteosport/shared/types/assessment.types.js';
import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
} from '@meteosport/shared/utils/display-rounding.utils.js';
import type { JSX } from 'react';

import { AlertBanner } from '../../ui/alert-banner.js';
import { Card } from '../../ui/card.js';
import styles from './calc-features.module.css';

/** Propriétés du composant {@link SuppliesPanel}. */
export interface SuppliesPanelProps {
  /** Quantités exactes calculées par le serveur. */
  readonly quantites: Quantites;
  /** Valeurs par défaut appliquées en l'absence de données de profil. */
  readonly valeursParDefaut?: readonly ValeurParDefaut[];
}

const LIBELLES_CHAMP: Readonly<Record<ValeurParDefaut['champ'], string>> = {
  age: "l'âge",
  poids: 'le poids',
  taille: 'la taille',
  vma: 'la VMA',
};

function formaterEau(litres: number | null): string {
  if (litres === null) {
    return 'Indisponible';
  }
  const arrondi = arrondirEauAffichage(litres);
  return `${arrondi.toFixed(2).replace(/\.?0+$/, '')} L`;
}

function formaterEnergie(kcal: number | null): string {
  if (kcal === null) {
    return 'Indisponible';
  }
  return `${arrondirEnergieAffichage(kcal)} kcal`;
}

/**
 * Affiche les quantités d'eau et d'énergie recommandées avec arrondis d'affichage.
 *
 * @param props Propriétés du panneau d'avitaillement.
 * @returns Élément carte JSX.
 */
export function SuppliesPanel(props: SuppliesPanelProps): JSX.Element {
  const { quantites } = props;
  const valeursParDefaut = props.valeursParDefaut ?? [];
  const hasDefaults = valeursParDefaut.length > 0;

  return (
    <Card title="Eau et nourriture">
      <div className={styles.section} data-testid="supplies-panel">
        <div className={styles.statsGrid}>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Eau recommandée</span>
            <span className={styles.statValue}>{formaterEau(quantites.eauLitres)}</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Apport énergétique</span>
            <span className={styles.statValue}>{formaterEnergie(quantites.energieKcal)}</span>
          </div>
        </div>

        {hasDefaults ? (
          <AlertBanner tone="info">
            Quantités non personnalisées : valeurs par défaut utilisées pour{' '}
            {valeursParDefaut.map((v) => LIBELLES_CHAMP[v.champ]).join(', ')}.
          </AlertBanner>
        ) : null}

        {quantites.zonesSansTemperature.length > 0 ? (
          <AlertBanner tone="warning">
            Correction de chaleur non appliquée faute de température pour :{' '}
            {quantites.zonesSansTemperature.join(', ')}.
          </AlertBanner>
        ) : null}
      </div>
    </Card>
  );
}
