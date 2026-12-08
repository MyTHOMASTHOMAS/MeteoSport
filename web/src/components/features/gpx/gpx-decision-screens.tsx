/**
 * @pendingAudit Écrans de décision de l'export : confirmation renforcée et
 * validation annulée (`ECR-TRAIL-05` A et C, `SPEC-GPX-01`, `SPEC-GPX-02`).
 *
 * @packageDocumentation
 */
import type { RappelValidation, SentierRappele } from '@meteosport/shared/types/gpx.types.js';
import type { JSX } from 'react';

import { LABELS_VERDICT } from '../../../constants/labels.constants.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { FullScreen } from '../../ui/full-screen.js';
import { ActiveAlerts } from '../alerts/active-alerts.js';
import styles from './gpx-features.module.css';

/** Propriétés de {@link GpxConfirmationScreen}. */
export interface GpxConfirmationScreenProps {
  /** Rappel de sécurité à confirmer. */
  readonly rappel: RappelValidation;
  /** Indique qu'une demande est en cours. */
  readonly isEnCours: boolean;
  /** Confirme malgré le rappel. */
  readonly onConfirmer: () => void;
  /** Abandonne la validation. */
  readonly onAnnuler: () => void;
}

/** Propriétés de {@link GpxRefusalScreen}. */
export interface GpxRefusalScreenProps {
  /** Motif d'annulation donné par le serveur. */
  readonly motif: string;
  /** Revient à l'itinéraire. */
  readonly onRevoir: () => void;
}

function renderSentiersRappeles(
  titre: string,
  sentiers: readonly SentierRappele[],
): JSX.Element | null {
  if (sentiers.length === 0) {
    return null;
  }
  return (
    <div>
      <p className={styles.metaText}>{titre}</p>
      <ul className={styles.list}>
        {sentiers.map((s) => (
          <li key={s.id} className={styles.metaText}>
            {s.nom} ({s.etat})
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Rappelle le verdict et les alertes avant une validation à risque.
 *
 * @param props - Rappel et actions.
 * @returns Écran plein.
 */
export function GpxConfirmationScreen(props: GpxConfirmationScreenProps): JSX.Element {
  const { rappel } = props;
  return (
    <FullScreen title="Valider ce tracé ?" onClose={props.onAnnuler}>
      <div className={styles.section} data-testid="gpx-confirmation-rappel">
        <p>Verdict : {LABELS_VERDICT[rappel.verdict]}</p>
        <p className={styles.metaText}>{rappel.message}</p>
        {rappel.alertePrioritaire ? (
          <AlertBanner tone="danger" title="Vigilance majeure">
            {rappel.alertePrioritaire.message}
          </AlertBanner>
        ) : null}
        {renderSentiersRappeles('Sentiers fermés ou désactivés :', rappel.sentiersDesactives)}
        {renderSentiersRappeles('Sentiers à état inconnu :', rappel.sentiersEtatInconnu)}
        <ActiveAlerts alertes={rappel.alertes} />
        <p>Vous partez sous votre responsabilité.</p>
        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            isDisabled={props.isEnCours}
            onClick={props.onAnnuler}
          >
            Annuler
          </Button>
          <Button
            type="button"
            variant="primary"
            isDisabled={props.isEnCours}
            onClick={props.onConfirmer}
          >
            Confirmer et valider
          </Button>
        </div>
      </div>
    </FullScreen>
  );
}

/**
 * Annonce que la validation a été annulée et qu'aucun fichier n'existe.
 *
 * @param props - Motif et retour.
 * @returns Écran plein.
 */
export function GpxRefusalScreen(props: GpxRefusalScreenProps): JSX.Element {
  return (
    <FullScreen title="La validation a été annulée" onClose={props.onRevoir}>
      <div className={styles.section}>
        <AlertBanner tone="danger">{props.motif}</AlertBanner>
        <p>Aucun fichier n&apos;a été produit.</p>
        <Button type="button" variant="primary" onClick={props.onRevoir}>
          Revoir l&apos;itinéraire
        </Button>
      </div>
    </FullScreen>
  );
}
