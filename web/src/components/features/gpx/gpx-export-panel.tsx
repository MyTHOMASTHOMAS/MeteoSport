/**
 * [WEB-FT-029] Panneau de validation du tracé (avec confirmation explicite si
 * sentier fermé/inconnu ou verdict non favorable) et téléchargement du `.gpx`
 * (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`).
 *
 * @packageDocumentation
 */
import type { TypeTrajet } from "@meteosport/shared/constants/trail.constants.js";
import type {
  RappelValidation,
  SentierRappele,
} from "@meteosport/shared/types/gpx.types.js";
import type { JSX } from "react";

import { useGpxExport } from "../../../hooks/use-gpx-export.hook.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { ActiveAlerts } from "../alerts/active-alerts.js";
import { AdvisedRouteCard } from "../trail/advised-route-card.js";
import styles from "./gpx-features.module.css";

/** Propriétés du composant {@link GpxExportPanel}. */
export interface GpxExportPanelProps {
  /** Type du tracé actuellement affiché à valider et exporter. */
  readonly typeTrajet: TypeTrajet;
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
        {renderSentiersRappeles(
          "Sentiers fermés ou désactivés :",
          rappel.sentiersDesactives,
        )}
        {renderSentiersRappeles(
          "Sentiers à état inconnu :",
          rappel.sentiersEtatInconnu,
        )}
        <ActiveAlerts alertes={rappel.alertes} />
        <div className={styles.actions}>
          <Button
            type="button"
            variant="primary"
            isDisabled={isEnCours}
            onClick={onConfirmer}
          >
            Confirmer et valider
          </Button>
          <Button
            type="button"
            variant="secondary"
            isDisabled={isEnCours}
            onClick={onAnnuler}
          >
            Annuler
          </Button>
        </div>
      </div>
    </AlertBanner>
  );
}

/**
 * Gère la validation préalable d'un tracé trail et le téléchargement du fichier `.gpx`.
 *
 * @param props Propriétés du panneau d'export GPX.
 * @returns Élément carte JSX.
 */
export function GpxExportPanel(props: GpxExportPanelProps): JSX.Element {
  const gpx = useGpxExport();

  return (
    <Card title="Export GPX">
      <div className={styles.section} data-testid="gpx-export-panel">
        {gpx.erreur ? (
          <AlertBanner tone="danger">{gpx.erreur}</AlertBanner>
        ) : null}

        {gpx.avertissements.map((avert, idx) => (
          <AlertBanner key={`gpx-avert-${idx}`} tone="warning">
            {avert}
          </AlertBanner>
        ))}

        {gpx.rappelConfirmation
          ? renderRappelConfirmation(
              gpx.rappelConfirmation,
              gpx.isValidationEnCours,
              () => void gpx.valider(props.typeTrajet, true),
              gpx.annulerValidation,
            )
          : null}

        {gpx.traceValide ? (
          <p className={styles.metaText}>
            Tracé validé : {gpx.traceValide.nomParcours}
          </p>
        ) : null}

        <div className={styles.actions}>
          {!gpx.estTraceValide ? (
            <Button
              type="button"
              variant="primary"
              isDisabled={gpx.isValidationEnCours}
              onClick={() => void gpx.valider(props.typeTrajet, false)}
            >
              Valider le tracé
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              isDisabled={gpx.isTelechargementEnCours}
              onClick={() =>
                void gpx.telecharger(gpx.rappelConfirmation !== null)
              }
            >
              Télécharger le fichier .gpx
            </Button>
          )}
        </div>

        {gpx.trajetConseilleRecalcule ? (
          <AdvisedRouteCard trajetConseille={gpx.trajetConseilleRecalcule} />
        ) : null}
      </div>
    </Card>
  );
}
