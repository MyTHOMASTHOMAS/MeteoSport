/**
 * [WEB-FT-027] Prévisions météo et marines d'un spot de pêche, avec marée
 * toujours présentée comme une estimation (`SPEC-PECHE-03`, `SPEC-METEO-06`,
 * `R-07`, `R-19`).
 *
 * @packageDocumentation
 */
import type { TendanceMaree } from "@meteosport/shared/constants/fishing.constants.js";
import { ETAT_FRAICHEUR_COURANTE } from "@meteosport/shared/constants/weather.constants.js";
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type {
  CreneauMarin,
  PrevisionsSpot,
} from "@meteosport/shared/types/fishing.types.js";
import type { JSX } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import { ForecastDays } from "../meteo/forecast-days.js";
import { FreshnessNotice } from "../meteo/freshness-notice.js";
import { LABELS_VIGILANCE } from "../../../constants/labels.constants.js";
import { presenterFraicheur } from "../../../utils/freshness-display.utils.js";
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
 * État d'une source du spot : date de la donnée, ou message nommant le spot
 * ou la zone quand la donnée n'est pas courante (`SPEC-METEO-06`, `R-07`).
 *
 * @param props Titre, fraîcheur, message et identifiant de test.
 * @returns Élément JSX.
 */
function EtatSource(props: {
  readonly titre: string;
  readonly fraicheur: Fraicheur;
  readonly message: string | null;
  readonly testId: string;
}): JSX.Element {
  const presentation = presenterFraicheur(props.fraicheur);
  if (props.message !== null) {
    return (
      <AlertBanner tone="warning">
        <span data-testid={props.testId}>{props.message}</span>
        {presentation.dateFormatee ? (
          <> — dernière donnée : {presentation.dateFormatee}</>
        ) : null}
      </AlertBanner>
    );
  }
  return (
    <p className={styles.metaText}>
      {props.titre} : {presentation.dateFormatee ?? presentation.libelleEtat}
    </p>
  );
}

/**
 * Liste des vigilances en cours ; l'absence de vigilance n'est affirmée que
 * si la donnée est courante (`SPEC-METEO-06` cas limite 5).
 *
 * @param props État des vigilances.
 * @returns Élément JSX ou `null`.
 */
function ListeVigilances(props: {
  readonly etat: PrevisionsSpot["vigilances"];
}): JSX.Element | null {
  const { etat } = props;
  if (etat.vigilances.length > 0) {
    return (
      <ul className={styles.list}>
        {etat.vigilances.map((v, index) => (
          <li key={`${v.zoneId ?? v.commune ?? ""}-${index}`}>
            {LABELS_VIGILANCE[v.niveau]}
            {v.phenomene ? ` — ${v.phenomene}` : ""}
          </li>
        ))}
      </ul>
    );
  }
  return etat.fraicheur.etat === ETAT_FRAICHEUR_COURANTE ? (
    <p className={styles.metaText}>Aucune vigilance en cours.</p>
  ) : null;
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

      <EtatSource
        titre="Données marines"
        fraicheur={marines.fraicheur}
        message={marines.message}
        testId="message-secteur-marines"
      />

      <Card title="Conditions marines et marées (estimation)">
        {marines.creneaux.length === 0 ? (
          <p className={styles.metaText}>Aucune donnée marine affichable.</p>
        ) : (
          <ul className={styles.list}>
            {marines.creneaux.map(renderCreneauMarin)}
          </ul>
        )}
      </Card>

      <Card title="Vigilances officielles">
        <EtatSource
          titre="Vigilances"
          fraicheur={previsions.vigilances.fraicheur}
          message={previsions.vigilances.message}
          testId="message-secteur-vigilances"
        />
        <ListeVigilances etat={previsions.vigilances} />
      </Card>
    </div>
  );
}
