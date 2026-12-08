/**
 * [WEB-FT-029] Panneau de validation du tracé (avec confirmation explicite si
 * sentier fermé/inconnu ou verdict non favorable) et téléchargement du `.gpx`
 * (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`).
 *
 * @packageDocumentation
 */
import type { TypeTrajet } from '@meteosport/shared/constants/trail.constants.js';
import { type JSX, useState } from 'react';

import { useGpxExport } from '../../../hooks/use-gpx-export.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { AdvisedRouteCard } from '../trail/advised-route-card.js';
import { GpxConfirmationScreen, GpxRefusalScreen } from './gpx-decision-screens.js';
import styles from './gpx-features.module.css';
import { GpxValidatedScreen } from './gpx-validated-screen.js';

/** Propriétés du composant {@link GpxExportPanel}. */
export interface GpxExportPanelProps {
  /** Type du tracé actuellement affiché à valider et exporter. */
  readonly typeTrajet: TypeTrajet;
  /** Fixe le panneau en bas de l'écran, sans carte (`ECR-TRAIL-03`). */
  readonly isCollant?: boolean;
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
  // Une confirmation demandée au téléchargement remplace l'écran validé.
  const isEcranOuvert = traceValide !== null && !isEcranFerme && gpx.rappelConfirmation === null;

  function valider(isConfirmation: boolean): void {
    setEcranFerme(false);
    void gpx.valider(props.typeTrajet, isConfirmation);
  }

  function telecharger(): void {
    void gpx.telecharger(false);
  }

  /** Confirme à l'étape en cours : validation, ou téléchargement déjà validé. */
  function confirmer(): void {
    if (traceValide === null) {
      valider(true);
      return;
    }
    void gpx.telecharger(true);
  }

  const contenu = (
    <div className={styles.section} data-testid="gpx-export-panel">
      {gpx.erreur && !isEcranOuvert ? <AlertBanner tone="danger">{gpx.erreur}</AlertBanner> : null}

      {(isEcranOuvert ? [] : gpx.avertissements).map((avert, idx) => (
        <AlertBanner key={`gpx-avert-${idx}`} tone="warning">
          {avert}
        </AlertBanner>
      ))}

      {gpx.rappelConfirmation ? (
        <GpxConfirmationScreen
          rappel={gpx.rappelConfirmation}
          isEnCours={gpx.isValidationEnCours}
          onConfirmer={confirmer}
          onAnnuler={gpx.annulerValidation}
        />
      ) : null}

      {gpx.refus ? <GpxRefusalScreen motif={gpx.refus} onRevoir={gpx.fermerRefus} /> : null}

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
