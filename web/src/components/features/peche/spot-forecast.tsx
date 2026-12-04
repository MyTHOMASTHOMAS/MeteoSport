/**
 * [WEB-FT-027] Prévisions météo et marines d'un spot de pêche, avec marée
 * toujours présentée comme une estimation (`SPEC-PECHE-03`, `SPEC-METEO-06`,
 * `R-07`, `R-19`).
 *
 * @packageDocumentation
 */
import type { TendanceMaree } from "@meteosport/shared/constants/fishing.constants.js";
import type {
  CreneauMarin,
  PrevisionsSpot,
} from "@meteosport/shared/types/fishing.types.js";
import type { JSX } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import { EmptyState } from "../../ui/empty-state.js";
import { ForecastDays } from "../meteo/forecast-days.js";
import { FreshnessNotice } from "../meteo/freshness-notice.js";
import styles from "./peche-features.module.css";

/** Propriétés du composant {@link SpotForecast}. */
export interface SpotForecastProps {
  /** Prévisions météo et marines du spot retournées par l'API. */
  readonly previsions: PrevisionsSpot;
}

const LIBELLES_TENDANCE: Readonly<Record<TendanceMaree, string>> = {
  montante: "Marée montante",
  descendante: "Marée descendante",
  etale: "Étale",
};

function renderCreneauMarin(creneau: CreneauMarin): JSX.Element {
  const heure = `${String(creneau.heureLocale).padStart(2, "0")}:00`;
  const houle =
    creneau.houleM !== null ? `${creneau.houleM} m` : "Indisponible";
  const maree =
    creneau.mareeM !== null
      ? `${creneau.mareeM} m (estimation)`
      : "Indisponible";
  const tendance = creneau.tendanceMaree
    ? LIBELLES_TENDANCE[creneau.tendanceMaree]
    : null;

  return (
    <li key={creneau.debutIso} className={styles.itemCard}>
      <div className={styles.headerRow}>
        <span className={styles.itemTitle}>{heure}</span>
        {tendance ? <Badge tone="neutral">{tendance}</Badge> : null}
      </div>
      {creneau.disponible ? (
        <div className={styles.metricsRow}>
          <span>Houle : {houle}</span>
          <span>Marée estimée : {maree}</span>
        </div>
      ) : (
        <p className={styles.metaText}>Données marines indisponibles.</p>
      )}
    </li>
  );
}

/**
 * Affiche les prévisions météo de la zone du spot ainsi que ses données
 * marines datées (houle et marée présentée comme estimation).
 *
 * @param props Propriétés des prévisions du spot.
 * @returns Élément JSX.
 */
export function SpotForecast(props: SpotForecastProps): JSX.Element {
  const { previsions } = props;
  const { marines } = previsions;

  return (
    <div className={styles.section} data-testid="spot-forecast">
      {previsions.alertePrioritaire ? (
        <AlertBanner tone="danger" title="Vigilance majeure">
          <p>{previsions.alertePrioritaire.message}</p>
        </AlertBanner>
      ) : null}

      {previsions.meteo ? (
        <ForecastDays zones={[previsions.meteo]} />
      ) : previsions.indisponibiliteMeteo ? (
        <FreshnessNotice indisponibilites={[previsions.indisponibiliteMeteo]} />
      ) : null}

      <FreshnessNotice
        fraicheur={marines.fraicheur}
        nomElement="Données marines"
      />

      <Card title="Conditions marines et marées (estimation)">
        {marines.message ? (
          <AlertBanner tone="warning">{marines.message}</AlertBanner>
        ) : null}
        {marines.creneaux.length === 0 ? (
          <EmptyState
            title="Aucune donnée marine affichable"
            message={
              marines.message ??
              "Les prévisions marines ne sont pas disponibles pour ce spot."
            }
          />
        ) : (
          <ul className={styles.list}>
            {marines.creneaux.map(renderCreneauMarin)}
          </ul>
        )}
      </Card>
    </div>
  );
}
