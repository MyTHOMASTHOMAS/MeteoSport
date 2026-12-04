/**
 * [WEB-FT-014] Liste des états de chaque sentier emprunté avec date en heure
 * de La Réunion, forçage éventuel (sans auteur ni motif, `R-08`), règles
 * déclenchées / non évaluables et alertes (`SPEC-TRAIL-05`).
 *
 * @packageDocumentation
 */
import type {
  SentierItineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type { JSX } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge, type BadgeTone } from "../../ui/badge.js";
import { Card } from "../../ui/card.js";
import styles from "./trail-features.module.css";
import {
  formaterDateReunion,
  normaliserSentier,
} from "./trail-status-list.helpers.js";

/** Propriétés du composant {@link TrailStatusList}. */
export interface TrailStatusListProps {
  /** Liste canonique des sentiers d'un trajet. */
  readonly sentiers?: readonly (
    SentierItineraire | Readonly<Record<string, unknown>>
  )[];
  /** Trajet choisi éventuel contenant les sentiers. */
  readonly trajetChoisi?: Trajet | Readonly<Record<string, unknown>> | null;
  /** Alias compatible pour les passages. */
  readonly passages?: readonly Readonly<Record<string, unknown>>[];
  /** Alias compatible pour les états de sentiers. */
  readonly etatsSentiers?: readonly Readonly<Record<string, unknown>>[];
}

function tonBadgeEtat(etatCode: string): BadgeTone {
  if (etatCode === "ouvert") {
    return "success";
  }
  if (etatCode === "ferme" || etatCode === "desactive") {
    return "danger";
  }
  return "warning";
}

/**
 * Liste des états des sentiers empruntés avec dates et alertes.
 *
 * @param props Propriétés de la liste d'états.
 * @returns Élément liste JSX, ou `null` si aucun sentier.
 */
export function TrailStatusList(
  props: TrailStatusListProps,
): JSX.Element | null {
  const trajetObj: Readonly<Record<string, unknown>> | null | undefined =
    props.trajetChoisi;
  const brut =
    props.etatsSentiers ??
    props.sentiers ??
    props.passages ??
    (Array.isArray(trajetObj?.sentiers)
      ? (trajetObj.sentiers as readonly Readonly<Record<string, unknown>>[])
      : null) ??
    (Array.isArray(trajetObj?.etatsSentiers)
      ? (trajetObj.etatsSentiers as readonly Readonly<
          Record<string, unknown>
        >[])
      : null) ??
    [];

  if (brut.length === 0) {
    return null;
  }

  const items = brut.map((item, idx) =>
    normaliserSentier(item as Readonly<Record<string, unknown>>, idx),
  );

  return (
    <Card title="État des sentiers empruntés">
      <ul className={styles.list}>
        {items.map((item) => {
          const dateFormatee = formaterDateReunion(item.dateIso);
          const dateForcage = formaterDateReunion(item.forcageDepuis);
          return (
            <li
              key={item.id}
              className={styles.itemCard}
              data-testid={`etat-sentier-${item.id}`}
              data-sentier-id={item.id}
            >
              <div className={styles.itemHeader}>
                <span className={styles.itemTitle}>{item.nom}</span>
                <Badge tone={tonBadgeEtat(item.etatCode)}>
                  {item.libelleEtat}
                </Badge>
              </div>

              {dateFormatee ? (
                <p className={styles.metaText}>
                  Information d&apos;état du {dateFormatee}
                </p>
              ) : null}

              {item.forcageEtat ? (
                <p className={styles.metaText}>
                  Forçage administrateur : {item.forcageEtat}
                  {dateForcage ? ` depuis le ${dateForcage}` : ""}
                </p>
              ) : null}

              {item.textesAlertes.map((alerte, idx) => (
                <AlertBanner key={`alerte-${item.id}-${idx}`} tone="danger">
                  {alerte}
                </AlertBanner>
              ))}

              {item.textesMessages.map((msg, idx) => (
                <AlertBanner key={`msg-${item.id}-${idx}`} tone="warning">
                  {msg}
                </AlertBanner>
              ))}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
