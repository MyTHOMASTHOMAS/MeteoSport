/**
 * [WEB-FT-015] Panneau des contraintes bloquantes nommées et du parcours proche
 * réalisable (`SPEC-TRAIL-03`, `SPEC-TRAIL-04`).
 *
 * @packageDocumentation
 */
import type {
  Contrainte,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type { JSX } from "react";

import { presenterVerdict } from "../../../utils/verdict-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import styles from "./trail-features.module.css";

/** Propriétés du composant {@link BlockingConstraintsPanel}. */
export interface BlockingConstraintsPanelProps {
  /** Contraintes bloquantes renvoyées par le moteur de routage. */
  readonly contraintes: readonly Contrainte[];
  /** Parcours proche réalisable proposé lorsque disponible. */
  readonly parcoursProche?: Trajet | null;
  /** Callback optionnel pour sélectionner le parcours proche. */
  readonly onUtiliserParcoursProche?: (parcours: Trajet) => void;
}

/**
 * Affiche les contraintes bloquantes nommées et le parcours proche réalisable.
 *
 * @param props Propriétés du panneau de contraintes.
 * @returns Élément panneau JSX, ou `null` sans contrainte.
 */
export function BlockingConstraintsPanel(
  props: BlockingConstraintsPanelProps,
): JSX.Element | null {
  if (props.contraintes.length === 0) {
    return null;
  }

  const proche = props.parcoursProche ?? null;
  const presentationProche = proche
    ? presenterVerdict(proche.resultats.verdict)
    : null;

  return (
    <section
      className={styles.form}
      aria-label="Contraintes bloquantes"
      data-testid="contraintes-bloquantes"
    >
      <AlertBanner tone="danger" title="Itinéraire impossible en l'état">
        <ul className={styles.list}>
          {props.contraintes.map((contrainte, index) => (
            <li key={`${contrainte.code}-${index}`}>
              <span>{contrainte.message}</span>
              {contrainte.valeurNecessaire !== null ? (
                <span className={styles.metaText}>
                  {" "}
                  (valeur nécessaire : {String(contrainte.valeurNecessaire)})
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </AlertBanner>

      {proche && presentationProche ? (
        <Card
          title="Parcours proche réalisable"
          headerAction={
            <Badge
              tone={
                presentationProche.ton === "succes"
                  ? "success"
                  : presentationProche.ton === "danger"
                    ? "danger"
                    : "warning"
              }
            >
              {presentationProche.libelle}
            </Badge>
          }
        >
          <div className={styles.form}>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryStat}>
                <span className={styles.summaryLabel}>Distance</span>
                <span className={styles.summaryValue}>
                  {(proche.longueurTotaleM / 1000).toFixed(1)} km
                </span>
              </div>
              {proche.denivelePositifTotalM !== null ? (
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Dénivelé positif</span>
                  <span className={styles.summaryValue}>
                    +{Math.round(proche.denivelePositifTotalM)} m
                  </span>
                </div>
              ) : null}
              <div className={styles.summaryStat}>
                <span className={styles.summaryLabel}>Difficulté</span>
                <span className={styles.summaryValue}>
                  {proche.difficulte.cotationGlobale ?? "non renseignée"}
                </span>
              </div>
            </div>

            {props.onUtiliserParcoursProche ? (
              <div className={styles.actions}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => props.onUtiliserParcoursProche?.(proche)}
                >
                  Consulter ce parcours proche
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </section>
  );
}
