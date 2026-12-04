/**
 * [WEB-FT-016] Carte du trajet conseillé sur le panel pilote, changement de
 * secteur éventuel et message d'indisponibilité hors panel (`SPEC-TRAIL-07`).
 *
 * @packageDocumentation
 */
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { JSX } from "react";

import { presenterVerdict } from "../../../utils/verdict-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge, type BadgeTone } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import styles from "./trail-features.module.css";

/** Propriétés du composant {@link AdvisedRouteCard}. */
export interface AdvisedRouteCardProps {
  /** Trajet conseillé calculé, ou `null` si absent. */
  readonly trajetConseille: Trajet | null;
  /** Message indicatif lorsque le trajet conseillé est indisponible hors panel. */
  readonly messageIndisponibilite?: string | null;
  /** Indique si la demande de trajet conseillé est en cours. */
  readonly isChargement?: boolean;
  /** Message d'erreur réseau ou applicatif éventuel. */
  readonly erreur?: string | null;
  /** Action optionnelle pour solliciter un trajet conseillé. */
  readonly onDemander?: () => void;
}

function tonDepuisVerdict(
  ton: "succes" | "danger" | "avertissement",
): BadgeTone {
  if (ton === "succes") {
    return "success";
  }
  if (ton === "danger") {
    return "danger";
  }
  return "warning";
}

/**
 * Carte présentant le trajet conseillé ou son indisponibilité hors panel.
 *
 * @complexityExemption Rendu conditionnel multi-états (trajet conseillé, indisponibilité, erreur, action)
 * @param props Propriétés de la carte de trajet conseillé.
 * @returns Élément carte JSX, ou `null` si aucune information à afficher.
 */
export function AdvisedRouteCard(
  props: AdvisedRouteCardProps,
): JSX.Element | null {
  const trajet = props.trajetConseille;
  const hasMessage = Boolean(props.messageIndisponibilite);

  if (!trajet && !hasMessage && !props.onDemander && !props.erreur) {
    return null;
  }

  const presentation = trajet
    ? presenterVerdict(trajet.resultats.verdict)
    : null;

  return (
    <Card
      title="Trajet conseillé"
      headerAction={
        presentation ? (
          <Badge tone={tonDepuisVerdict(presentation.ton)}>
            {presentation.libelle}
          </Badge>
        ) : undefined
      }
    >
      <div className={styles.form} data-testid="trajet-conseille">
        {props.erreur ? (
          <AlertBanner tone="danger">{props.erreur}</AlertBanner>
        ) : null}

        {trajet && presentation ? (
          <>
            <p className={styles.itemTitle}>
              {trajet.sentiers.map((s) => s.nom).join(" → ")}
            </p>

            {trajet.zones.length > 0 ? (
              <p className={styles.metaText}>
                Secteur(s) : {trajet.zones.map((z) => z.nomZone).join(", ")}
              </p>
            ) : null}

            <div className={styles.summaryGrid}>
              <div className={styles.summaryStat}>
                <span className={styles.summaryLabel}>Distance</span>
                <span className={styles.summaryValue}>
                  {(trajet.longueurTotaleM / 1000).toFixed(1)} km
                </span>
              </div>
              {trajet.denivelePositifTotalM !== null ? (
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Dénivelé positif</span>
                  <span className={styles.summaryValue}>
                    +{Math.round(trajet.denivelePositifTotalM)} m
                  </span>
                </div>
              ) : null}
              <div className={styles.summaryStat}>
                <span className={styles.summaryLabel}>Difficulté</span>
                <span className={styles.summaryValue}>
                  {trajet.difficulte.cotationGlobale ?? "non renseignée"}
                </span>
              </div>
            </div>

            {presentation.mentions.map((mention, idx) => (
              <AlertBanner key={`mention-${idx}`} tone="info">
                {mention}
              </AlertBanner>
            ))}

            {trajet.avertissements.map((avert, idx) => (
              <AlertBanner key={`avert-${idx}`} tone="warning">
                {avert}
              </AlertBanner>
            ))}
          </>
        ) : null}

        {!trajet && props.messageIndisponibilite ? (
          <AlertBanner tone="info">{props.messageIndisponibilite}</AlertBanner>
        ) : null}

        {props.onDemander ? (
          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              isDisabled={props.isChargement}
              onClick={props.onDemander}
            >
              Voir un trajet conseillé
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
