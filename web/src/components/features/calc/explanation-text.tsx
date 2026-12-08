/**
 * [WEB-FT-021] Explication du verdict et du trajet conseillé en langage courant
 * (`SPEC-CALC-07`, `ADR-009`).
 *
 * @packageDocumentation
 */
import type { Explication } from "@meteosport/shared/types/assessment.types.js";
import type { JSX } from "react";

import { Badge } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import styles from "./calc-features.module.css";

/** Propriétés du composant {@link ExplanationText}. */
export interface ExplanationTextProps {
  /** Explication du verdict de l'itinéraire. */
  readonly explicationVerdict: Explication;
  /** Explication optionnelle du trajet conseillé. */
  readonly explicationTrajetConseille?: Explication | null;
}

/**
 * Affiche l'explication en langage courant du verdict et, le cas échéant, du trajet conseillé.
 *
 * @param props Propriétés de l'explication.
 * @returns Élément carte JSX.
 */
export function ExplanationText(props: ExplanationTextProps): JSX.Element {
  const { explicationVerdict, explicationTrajetConseille } = props;

  return (
    <Card
      title="Explication"
      headerAction={
        <Badge tone="neutral">
          {explicationVerdict.estGenereParIA ? "Synthèse IA" : "Synthèse type"}
        </Badge>
      }
    >
      <div className={styles.section} data-testid="explanation-text">
        <p className={styles.paragraph}>{explicationVerdict.texte}</p>

        {explicationTrajetConseille ? (
          <div className={styles.listItem}>
            <p className={styles.itemTitle}>À propos du trajet conseillé</p>
            <p className={styles.paragraph}>
              {explicationTrajetConseille.texte}
            </p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
