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

import { LABELS_CONTRAINTE_BLOQUANTE } from "../../../constants/labels.constants.js";
import {
  normaliserVerdict,
  presenterVerdict,
} from "../../../utils/verdict-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { formaterDistanceKm } from "../../../utils/distance-format.utils.js";
import styles from "./trail-features.module.css";

/** Propriétés du composant {@link BlockingConstraintsPanel}. */
export interface BlockingConstraintsPanelProps {
  /** Contraintes bloquantes renvoyées par le moteur de routage. */
  readonly contraintes: readonly Contrainte[];
  /** Parcours proche réalisable proposé lorsque disponible. */
  readonly parcoursProche?: Trajet | null;
  /** Callback optionnel pour sélectionner le parcours proche. */
  readonly onUtiliserParcoursProche?: (parcours: Trajet) => void;
  /**
   * Recherche départ → arrivée (« parcours proche », `SPEC-TRAIL-03`) ou
   * suggestion par distance ou niveau (« trace proche », `SPEC-TRAIL-04`).
   */
  readonly nature?: "parcours" | "trace";
}

/** Libellés du résultat proche selon la nature de la demande. */
const LIBELLES_PROCHE = Object.freeze({
  parcours: Object.freeze({
    titre: "Parcours proche réalisable",
    absent: "Aucun parcours proche n'a été trouvé.",
    action: "Voir ce parcours",
  }),
  trace: Object.freeze({
    titre: "Trace proche réalisable",
    absent: "Aucune trace proche n'a été trouvée.",
    action: "Voir cette trace",
  }),
});

function tonBadgeVerdict(
  ton: "succes" | "danger" | "avertissement",
): "success" | "danger" | "warning" {
  if (ton === "succes") {
    return "success";
  }
  return ton === "danger" ? "danger" : "warning";
}

/**
 * Affiche les contraintes bloquantes nommées et le parcours proche réalisable.
 *
 * @complexityExemption Rendu conditionnel du parcours proche (verdict, résumé, action) selon les données reçues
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
  const libelles = LIBELLES_PROCHE[props.nature ?? "parcours"];
  const verdictProche = proche
    ? normaliserVerdict(
        proche.resultats?.verdict ?? (proche as { verdict?: unknown }).verdict,
      )
    : null;
  const presentationProche = verdictProche
    ? presenterVerdict(verdictProche)
    : null;

  return (
    <div className={styles.form}>
      <section
        aria-label="Contraintes bloquantes"
        data-testid="contraintes-bloquantes"
      >
        <AlertBanner tone="danger" title="Itinéraire impossible en l'état">
          <ul className={styles.list}>
            {props.contraintes.map((contrainte, index) => (
              <li key={`${contrainte.code}-${index}`}>
                <strong>
                  {LABELS_CONTRAINTE_BLOQUANTE[contrainte.code]} :{" "}
                </strong>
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
      </section>

      {proche ? null : <p className={styles.metaText}>{libelles.absent}</p>}

      {proche ? (
        <Card
          title={libelles.titre}
          headerAction={
            presentationProche ? (
              <Badge tone={tonBadgeVerdict(presentationProche.ton)}>
                {presentationProche.libelle}
              </Badge>
            ) : undefined
          }
        >
          <div className={styles.form}>
            {proche.sentiers.length > 0 ? (
              <p className={styles.metaText}>
                Sentiers : {proche.sentiers.map((st) => st.nom).join(", ")}
              </p>
            ) : null}
            {Number.isFinite(proche.longueurTotaleM) ? (
              <div className={styles.summaryGrid}>
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Distance</span>
                  <span className={styles.summaryValue}>
                    {formaterDistanceKm(proche.longueurTotaleM)}
                  </span>
                </div>
                {proche.denivelePositifTotalM !== null ? (
                  <div className={styles.summaryStat}>
                    <span className={styles.summaryLabel}>
                      Dénivelé positif
                    </span>
                    <span className={styles.summaryValue}>
                      +{Math.round(proche.denivelePositifTotalM)} m
                    </span>
                  </div>
                ) : null}
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Difficulté</span>
                  <span className={styles.summaryValue}>
                    {proche.difficulte?.cotationGlobale ?? "non renseignée"}
                  </span>
                </div>
              </div>
            ) : null}

            {props.onUtiliserParcoursProche ? (
              <div className={styles.actions}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => props.onUtiliserParcoursProche?.(proche)}
                >
                  {libelles.action}
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
