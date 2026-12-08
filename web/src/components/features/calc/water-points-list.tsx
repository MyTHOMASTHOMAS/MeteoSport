/**
 * [WEB-FT-020] Points d'eau indicatifs sur le parcours avec avertissement
 * réglementaire obligatoire (`SPEC-CALC-05`, `R-09`).
 *
 * @packageDocumentation
 */
import type { PointsEauParcours } from "@meteosport/shared/types/assessment.types.js";
import type { JSX } from "react";

import { formaterDateDonnee } from "../../../utils/freshness-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import styles from "./calc-features.module.css";

/** Propriétés du composant {@link WaterPointsList}. */
export interface WaterPointsListProps {
  /** Points d'eau du parcours et avertissement obligatoire. */
  readonly pointsEau: PointsEauParcours;
}

/**
 * Affiche les points d'eau indicatifs d'un itinéraire et l'avertissement `R-09`.
 *
 * @param props Propriétés de la liste des points d'eau.
 * @returns Élément carte JSX.
 */
export function WaterPointsList(props: WaterPointsListProps): JSX.Element {
  const { pointsEau } = props;
  const dateFormatee = formaterDateDonnee(pointsEau.dateSource);

  return (
    <Card title="Points d'eau indicatifs">
      <div className={styles.section} data-testid="points-eau-parcours">
        <AlertBanner tone="warning">{pointsEau.avertissement}</AlertBanner>

        {dateFormatee ? (
          <p className={styles.metaText}>Source : {dateFormatee}</p>
        ) : null}

        {!pointsEau.sourceDisponible || pointsEau.points.length === 0 ? (
          <p className={styles.metaText}>
            {pointsEau.message ?? "Aucun point d'eau recensé sur ce parcours."}
          </p>
        ) : (
          <ul className={styles.list}>
            {pointsEau.points.map((point) => (
              <li key={point.id} className={styles.listItem}>
                <div className={styles.headerRow}>
                  <span className={styles.itemTitle}>
                    {point.nom ?? "Point d'eau indicatif"}
                  </span>
                  <Badge tone="neutral">Indicatif</Badge>
                </div>
                <p className={styles.metaText}>
                  {point.position.altitude !== null &&
                  point.position.altitude !== undefined
                    ? `Altitude : ${Math.round(point.position.altitude)} m`
                    : "Altitude non renseignée"}
                  {point.sourceMajLe ? ` · MAJ : ${point.sourceMajLe}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
