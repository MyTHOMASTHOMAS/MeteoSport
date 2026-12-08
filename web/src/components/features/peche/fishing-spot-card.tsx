/**
 * [WEB-FT-026] Carte d'un spot de pêche recommandé avec ses critères justifiés,
 * les critères retirés faute de source, la distance et les alertes
 * (`SPEC-PECHE-02`, `R-10`, `R-11`, `R-19`, `REQ-027`, `REQ-104`).
 *
 * @packageDocumentation
 */
import {
  type CriterePeche,
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_RETIRE,
} from "@meteosport/shared/constants/fishing.constants.js";
import type {
  EvaluationCritere,
  SpotRecommande,
} from "@meteosport/shared/types/fishing.types.js";
import type { JSX } from "react";

import { formaterDateDonnee } from "../../../utils/freshness-display.utils.js";
import {
  libelleVerdict,
  tonVerdict,
} from "../../../utils/verdict-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge, type BadgeTone } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { ActiveAlerts } from "../alerts/active-alerts.js";
import { CoastalRegulationNotice } from "../alerts/coastal-regulation-notice.js";
import styles from "./peche-features.module.css";

/** Propriétés du composant {@link FishingSpotCard}. */
export interface FishingSpotCardProps {
  /** Spot recommandé retourné par l'API. */
  readonly spot: SpotRecommande;
  /** Callback optionnel pour ouvrir la fiche détaillée du spot. */
  readonly onVoirSpot?: (spotId: string) => void;
}

const LIBELLES_CRITERE: Readonly<Record<CriterePeche, string>> = {
  vent: "Vent",
  houle: "Houle",
  maree: "Marée",
  solunaire: "Période solunaire",
  pluie: "Pluie",
  clarte: "Clarté de l'eau (estimation)",
};

function tonBadgeVerdict(spot: SpotRecommande): BadgeTone {
  const ton = tonVerdict(spot.verdict);
  if (ton === "succes") {
    return "success";
  }
  if (ton === "danger") {
    return "danger";
  }
  return "warning";
}

function badgeCritere(critere: EvaluationCritere): {
  readonly label: string;
  readonly tone: BadgeTone;
} {
  if (critere.statut === STATUT_CRITERE_RETIRE) {
    return { label: "Retiré faute de source", tone: "neutral" };
  }
  if (critere.statut !== STATUT_CRITERE_EVALUE || critere.favorable === null) {
    return { label: "Non évaluable", tone: "warning" };
  }
  return critere.favorable
    ? { label: "Favorable", tone: "success" }
    : { label: "Défavorable", tone: "danger" };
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
            {critere.estimation && critere.critere !== "clarte"
              ? " (estimation)"
              : ""}
          </span>
        </p>
      ) : null}
      <p className={styles.metaText}>{critere.explication}</p>
      {dateTexte ? <p className={styles.metaText}>{dateTexte}</p> : null}
    </li>
  );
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
      headerAction={
        <Badge tone={tonBadgeVerdict(spot)}>
          {libelleVerdict(spot.verdict)}
        </Badge>
      }
    >
      <div className={styles.section} data-testid={`fishing-spot-${spot.id}`}>
        {spot.alertePrioritaire ? (
          <AlertBanner tone="danger" title="Vigilance majeure">
            <p>{spot.alertePrioritaire.message}</p>
          </AlertBanner>
        ) : null}

        <div className={styles.metricsRow}>
          <span>Distance : {spot.distanceKm.toFixed(1)} km</span>
          {spot.commune ? <span>Commune : {spot.commune}</span> : null}
          {spot.score !== null ? <span>Score : {spot.score}/100</span> : null}
        </div>

        <ActiveAlerts alertes={spot.alertes} />

        {spot.invitationReglementationLocale ? (
          <CoastalRegulationNotice />
        ) : null}

        <ul className={styles.list}>{spot.criteres.map(renderCritere)}</ul>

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
