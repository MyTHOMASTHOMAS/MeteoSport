/**
 * [WEB-FT-017] Carte du verdict d'un itinéraire, critères en cause, mentions
 * « verdict incomplet » et « indicatif, sentier non calibré », et alerte
 * prioritaire de vigilance majeure (`SPEC-CALC-06`, `R-19`).
 *
 * @packageDocumentation
 */
import type {
  CritereVerdict,
  Verdict,
} from "@meteosport/shared/types/assessment.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";
import type { NiveauVerdict } from "@meteosport/shared/constants/verdict.constants.js";
import type { JSX } from "react";

import {
  normaliserVerdict,
  presenterVerdict,
  type TonVerdict,
} from "../../../utils/verdict-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge, type BadgeTone } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import styles from "./calc-features.module.css";

/** Propriétés du composant {@link VerdictCard}. */
export interface VerdictCardProps {
  /** Verdict calculé par le serveur. */
  readonly verdict: Verdict | NiveauVerdict;
}

function tonBadge(ton: TonVerdict): BadgeTone {
  if (ton === "succes") {
    return "success";
  }
  if (ton === "danger") {
    return "danger";
  }
  return "warning";
}

function tonGravite(gravite: CritereVerdict["gravite"]): BadgeTone {
  if (gravite === "defavorable") {
    return "danger";
  }
  if (gravite === "a_risque") {
    return "warning";
  }
  return "neutral";
}

function libelleIssue(issue: CritereVerdict["issue"]): string {
  if (issue === "non_evaluable") {
    return "Non évaluable";
  }
  if (issue === "declenchee") {
    return "Déclenchée";
  }
  return "Non déclenchée";
}

function formaterHeureReunion(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const c = versFuseauReunion(date);
  return `${String(c.heure).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`;
}

function decrireCritere(critere: CritereVerdict): string {
  const details: string[] = [];
  if (critere.nomZone) {
    details.push(critere.nomZone);
  }
  if (critere.commune) {
    details.push(critere.commune);
  }
  const heure = formaterHeureReunion(critere.heurePassage);
  if (heure) {
    const sens = critere.sens ? `${critere.sens} à ` : "";
    details.push(`${sens}${heure}`);
  }
  if (critere.valeur) {
    const ref = critere.reference ? ` (seuil ${critere.reference})` : "";
    details.push(`${critere.valeur}${ref}`);
  }
  return details.join(" · ");
}

/**
 * Affiche le verdict d'un itinéraire, ses mentions officielles et les critères évalués.
 *
 * @param props Propriétés de la carte de verdict.
 * @returns Élément carte JSX.
 */
export function VerdictCard(props: VerdictCardProps): JSX.Element {
  const verdict: Verdict = normaliserVerdict(props.verdict) ?? {
    valeur: "defavorable",
    criteres: [],
    incomplet: false,
    mentionIncomplet: null,
    indicatifNonCalibre: false,
    mentionIndicatif: null,
    alertePrioritaire: null,
  };
  const presentation = presenterVerdict(verdict);
  const criteresEnCause = verdict.criteres.filter(
    (critere) => critere.issue !== "non_declenchee",
  );

  return (
    <Card
      title="Verdict de la sortie"
      headerAction={
        <Badge tone={tonBadge(presentation.ton)}>{presentation.libelle}</Badge>
      }
    >
      <div className={styles.section} data-testid="verdict-card">
        {verdict.alertePrioritaire ? (
          <AlertBanner tone="danger" title="Vigilance majeure en cours">
            <p className={styles.paragraph}>
              {verdict.alertePrioritaire.message}
            </p>
          </AlertBanner>
        ) : null}

        {presentation.mentions.map((mention, index) => (
          <AlertBanner key={`mention-${index}`} tone="warning">
            {mention}
          </AlertBanner>
        ))}

        {criteresEnCause.length > 0 ? (
          <ul className={styles.list} aria-label="Critères en cause">
            {criteresEnCause.map((critere, index) => {
              const description = decrireCritere(critere);
              return (
                <li
                  key={`${critere.code}-${index}`}
                  className={styles.listItem}
                >
                  <div className={styles.headerRow}>
                    <span className={styles.itemTitle}>{critere.libelle}</span>
                    <Badge tone={tonGravite(critere.gravite)}>
                      {libelleIssue(critere.issue)}
                    </Badge>
                  </div>
                  {description ? (
                    <p className={styles.metaText}>{description}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.metaText}>
            Aucun critère météorologique ou de sécurité en cause.
          </p>
        )}
      </div>
    </Card>
  );
}
