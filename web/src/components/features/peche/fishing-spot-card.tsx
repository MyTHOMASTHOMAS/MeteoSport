/**
 * [WEB-FT-026] Carte d'un spot de pêche recommandé avec ses critères justifiés,
 * les critères retirés faute de source, la distance et les alertes
 * (`SPEC-PECHE-02`, `R-10`, `R-11`, `R-19`, `REQ-027`, `REQ-104`).
 *
 * @packageDocumentation
 */
import type { SpotRecommande } from '@meteosport/shared/types/fishing.types.js';
import type { JSX } from 'react';

import { libelleVerdict, tonVerdict } from '../../../utils/verdict-display.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge, type BadgeTone } from '../../ui/badge.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { ActiveAlerts } from '../alerts/active-alerts.js';
import { CoastalRegulationNotice } from '../alerts/coastal-regulation-notice.js';
import { CriteriaList } from './criteria-list.js';
import styles from './peche-features.module.css';

/** Propriétés du composant {@link FishingSpotCard}. */
export interface FishingSpotCardProps {
  /** Spot recommandé retourné par l'API. */
  readonly spot: SpotRecommande;
  /** Callback optionnel pour ouvrir la fiche détaillée du spot. */
  readonly onVoirSpot?: (spotId: string) => void;
}

function tonBadgeVerdict(spot: SpotRecommande): BadgeTone {
  const ton = tonVerdict(spot.verdict);
  if (ton === 'succes') {
    return 'success';
  }
  if (ton === 'danger') {
    return 'danger';
  }
  return 'warning';
}

/**
 * Affiche un spot de pêche recommandé, son verdict, ses critères justifiés,
 * ses alertes en cours et l'invitation réglementaire du littoral.
 *
 * @param props Propriétés de la carte de spot recommandé.
 * @returns Élément carte JSX.
 */
export function FishingSpotCard(props: FishingSpotCardProps): JSX.Element {
  const { spot } = props;
  const titre = `#${spot.rang} · ${spot.nom}`;

  return (
    <Card
      title={titre}
      headerAction={<Badge tone={tonBadgeVerdict(spot)}>{libelleVerdict(spot.verdict)}</Badge>}
    >
      <div className={styles.section} data-testid={`fishing-spot-${spot.id}`}>
        {spot.alertePrioritaire ? (
          <AlertBanner tone="danger" title="Vigilance majeure">
            <p>{spot.alertePrioritaire.message}</p>
          </AlertBanner>
        ) : null}

        {spot.rang === 1 ? <p className={styles.itemTitle}>Meilleures conditions</p> : null}

        <div className={styles.metricsRow}>
          <span>Distance : {spot.distanceKm.toFixed(1)} km</span>
          {spot.commune ? <span>Commune : {spot.commune}</span> : null}
        </div>

        <ActiveAlerts alertes={spot.alertes} />

        {spot.invitationReglementationLocale ? <CoastalRegulationNotice /> : null}

        <CriteriaList criteres={spot.criteres} />

        {props.onVoirSpot ? (
          <div className={styles.actionsRow}>
            <Button
              variant="secondary"
              onClick={() => {
                props.onVoirSpot?.(spot.id);
              }}
            >
              Voir les prévisions du spot
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
