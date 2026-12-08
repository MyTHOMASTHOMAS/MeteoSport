/**
 * [WEB-FT-029] Panneau de validation du tracé (avec confirmation explicite si
 * sentier fermé/inconnu ou verdict non favorable) et téléchargement du `.gpx`
 * (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`).
 *
 * @packageDocumentation
 */
import type { TypeTrajet } from '@meteosport/shared/constants/trail.constants.js';
import type { RappelValidation, SentierRappele } from '@meteosport/shared/types/gpx.types.js';
import { type JSX, useState } from 'react';

import { useGpxExport } from '../../../hooks/use-gpx-export.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { ActiveAlerts } from '../alerts/active-alerts.js';
import { AdvisedRouteCard } from '../trail/advised-route-card.js';
import styles from './gpx-features.module.css';
import { GpxValidatedScreen } from './gpx-validated-screen.js';

/** Propriétés du composant {@link GpxExportPanel}. */
export interface GpxExportPanelProps {
  /** Type du tracé actuellement affiché à valider et exporter. */
  readonly typeTrajet: TypeTrajet;
  /** Fixe le panneau en bas de l'écran, sans carte (`ECR-TRAIL-03`). */
  readonly isCollant?: boolean;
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

function renderRappelConfirmation(
  rappel: RappelValidation,
  isEnCours: boolean,
  onConfirmer: () => void,
  onAnnuler: () => void,
): JSX.Element {
  return (
    <AlertBanner tone="warning" title="Confirmation requise avant export GPX">
      <div className={styles.section} data-testid="gpx-confirmation-rappel">
        <p className={styles.metaText}>{rappel.message}</p>
        {rappel.alertePrioritaire ? (
          <AlertBanner tone="danger" title="Vigilance majeure">
            {rappel.alertePrioritaire.message}
          </AlertBanner>
        ) : null}
        {renderSentiersRappeles('Sentiers fermés ou désactivés :', rappel.sentiersDesactives)}
        {renderSentiersRappeles('Sentiers à état inconnu :', rappel.sentiersEtatInconnu)}
        <ActiveAlerts alertes={rappel.alertes} />
        <div className={styles.actions}>
          <Button type="button" variant="primary" isDisabled={isEnCours} onClick={onConfirmer}>
            Confirmer et valider
          </Button>
          <Button type="button" variant="secondary" isDisabled={isEnCours} onClick={onAnnuler}>
            Annuler
          </Button>
        </div>
      </div>
    </AlertBanner>
  );
}

/** Actions du tracé validé, une fois l'écran récapitulatif refermé. */
function ActionsTraceValide(props: {
  readonly isTelechargementEnCours: boolean;
  readonly onTelecharger: () => void;
  readonly onRouvrir: () => void;
}): JSX.Element {
  return (
    <>
      <Button
        type="button"
        variant="primary"
        isDisabled={props.isTelechargementEnCours}
        onClick={props.onTelecharger}
      >
        Télécharger le fichier .gpx
      </Button>
      <Button type="button" variant="secondary" onClick={props.onRouvrir}>
        Voir le contenu du fichier
      </Button>
    </>
  );
}

/**
 * Gère la validation préalable d'un tracé trail et le téléchargement du fichier `.gpx`.
 *
 * @complexityExemption Enchaînement validation, confirmation, écran validé et téléchargement.
 * @param props Propriétés du panneau d'export GPX.
 * @returns Élément carte JSX.
 */
export function GpxExportPanel(props: GpxExportPanelProps): JSX.Element {
  const gpx = useGpxExport();
  const traceValide = gpx.traceValide?.type === props.typeTrajet ? gpx.traceValide : null;
  const [isEcranFerme, setEcranFerme] = useState(false);
  // Une confirmation ou un refus au téléchargement se lit dans le panneau.
  const isEcranOuvert =
    traceValide !== null &&
    !isEcranFerme &&
    gpx.rappelConfirmation === null &&
    gpx.trajetConseilleRecalcule === null;

  function valider(isConfirmation: boolean): void {
    setEcranFerme(false);
    void gpx.valider(props.typeTrajet, isConfirmation);
  }

  function telecharger(): void {
    void gpx.telecharger(gpx.rappelConfirmation !== null);
  }

  const contenu = (
    <div className={styles.section} data-testid="gpx-export-panel">
      {gpx.erreur && !isEcranOuvert ? <AlertBanner tone="danger">{gpx.erreur}</AlertBanner> : null}

      {(isEcranOuvert ? [] : gpx.avertissements).map((avert, idx) => (
        <AlertBanner key={`gpx-avert-${idx}`} tone="warning">
          {avert}
        </AlertBanner>
      ))}

      {gpx.rappelConfirmation
        ? renderRappelConfirmation(
            gpx.rappelConfirmation,
            gpx.isValidationEnCours,
            () => valider(true),
            gpx.annulerValidation,
          )
        : null}

      {traceValide ? (
        <p className={styles.metaText}>Tracé validé : {traceValide.nomParcours}</p>
      ) : null}

      <div className={styles.actions}>
        {traceValide === null ? (
          <Button
            type="button"
            variant="primary"
            isDisabled={gpx.isValidationEnCours}
            onClick={() => valider(false)}
          >
            Valider le tracé
          </Button>
        ) : null}
        {traceValide !== null && !isEcranOuvert ? (
          <ActionsTraceValide
            isTelechargementEnCours={gpx.isTelechargementEnCours}
            onTelecharger={telecharger}
            onRouvrir={() => setEcranFerme(false)}
          />
        ) : null}
      </div>

      {isEcranOuvert ? (
        <GpxValidatedScreen
          traceValide={traceValide}
          isTelechargementEnCours={gpx.isTelechargementEnCours}
          erreur={gpx.erreur}
          avertissements={gpx.avertissements}
          onTelecharger={telecharger}
          onClose={() => setEcranFerme(true)}
        />
      ) : null}

      {gpx.trajetConseilleRecalcule ? (
        <AdvisedRouteCard trajetConseille={gpx.trajetConseilleRecalcule} />
      ) : null}
    </div>
  );

  return props.isCollant ? (
    <div className={styles.collant}>{contenu}</div>
  ) : (
    <Card title="Export GPX">{contenu}</Card>
  );
}
