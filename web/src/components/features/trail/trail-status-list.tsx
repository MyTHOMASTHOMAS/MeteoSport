/**
 * [WEB-FT-014] Liste des états de chaque sentier emprunté avec date en heure
 * de La Réunion, forçage éventuel (sans auteur ni motif, `R-08`), règles
 * déclenchées / non évaluables, alertes (`SPEC-TRAIL-05`) et passages sur le
 * sentier dans l'ordre du parcours (`ECR-TRAIL-03`).
 *
 * @packageDocumentation
 */
import type {
  SentierItineraire,
  Trajet,
  Troncon,
} from '@meteosport/shared/types/itinerary.types.js';
import { type JSX, useState } from 'react';

import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge, type BadgeTone } from '../../ui/badge.js';
import { Card } from '../../ui/card.js';
import { formaterDistanceKm } from '../../../utils/distance-format.utils.js';
import { formaterHeurePassage } from './itinerary-summary.helper.js';
import styles from './trail-features.module.css';
import { formaterDateReunion, normaliserSentier } from './trail-status-list.helper.js';
import { TrailSheetPanel } from './trail-sheet-panel.js';

/** Propriétés du composant {@link TrailStatusList}. */
export interface TrailStatusListProps {
  /** Chemin de la page d'un sentier : le nom ouvre sa fiche en panneau quand fourni. */
  readonly construireLienFiche?: (sentierId: string) => string;
  /** Liste canonique des sentiers d'un trajet. */
  readonly sentiers?: readonly (SentierItineraire | Readonly<Record<string, unknown>>)[];
  /** Trajet choisi éventuel contenant les sentiers. */
  readonly trajetChoisi?: Trajet | Readonly<Record<string, unknown>> | null;
  /** Alias compatible pour les passages. */
  readonly passages?: readonly Readonly<Record<string, unknown>>[];
  /** Alias compatible pour les états de sentiers. */
  readonly etatsSentiers?: readonly Readonly<Record<string, unknown>>[];
}

function NomSentier(props: { readonly nom: string; readonly onOuvrir?: () => void }): JSX.Element {
  if (!props.onOuvrir) {
    return <span className={styles.itemTitle}>{props.nom}</span>;
  }
  return (
    <button type="button" className={styles.sheetButton} onClick={props.onOuvrir}>
      {props.nom}
    </button>
  );
}

function tonBadgeEtat(etatCode: string): BadgeTone {
  if (etatCode === 'ouvert') {
    return 'success';
  }
  if (etatCode === 'ferme' || etatCode === 'desactive') {
    return 'danger';
  }
  return 'warning';
}

/** Passages d'un sentier : sens, heure et longueur de chaque tronçon. */
function PassagesSentier(props: {
  readonly troncons: readonly Troncon[];
  readonly sentierId: string;
}): JSX.Element | null {
  const passages = props.troncons.filter((troncon) => troncon.sentierId === props.sentierId);
  if (passages.length === 0) {
    return null;
  }
  return (
    <ul className={styles.list} aria-label="Passages">
      {passages.map((troncon) => {
        const heure = formaterHeurePassage(troncon.heurePassage);
        return (
          <li key={`${troncon.ordre}-${troncon.sens}`} className={styles.metaText}>
            {troncon.sens}
            {heure ? ` à ${heure}` : ''} · {formaterDistanceKm(troncon.longueurM, 2)}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Liste des états des sentiers empruntés avec dates et alertes.
 *
 * @param props Propriétés de la liste d'états.
 * @returns Élément liste JSX, ou `null` si aucun sentier.
 */
export function TrailStatusList(props: TrailStatusListProps): JSX.Element | null {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const trajetObj: Readonly<Record<string, unknown>> | null | undefined = props.trajetChoisi;
  const brut =
    props.etatsSentiers ??
    props.sentiers ??
    props.passages ??
    (Array.isArray(trajetObj?.sentiers)
      ? (trajetObj.sentiers as readonly Readonly<Record<string, unknown>>[])
      : null) ??
    (Array.isArray(trajetObj?.etatsSentiers)
      ? (trajetObj.etatsSentiers as readonly Readonly<Record<string, unknown>>[])
      : null) ??
    [];

  if (brut.length === 0) {
    return null;
  }
  const troncons = Array.isArray(trajetObj?.troncons)
    ? (trajetObj.troncons as readonly Troncon[])
    : [];

  const items = brut.map((item, idx) =>
    normaliserSentier(item as Readonly<Record<string, unknown>>, idx),
  );

  const sentierOuvert = items.find((item) => item.id === ouvert);
  const { construireLienFiche } = props;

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
                <NomSentier
                  nom={item.nom}
                  onOuvrir={construireLienFiche ? () => setOuvert(item.id) : undefined}
                />
                <Badge tone={tonBadgeEtat(item.etatCode)}>{item.libelleEtat}</Badge>
              </div>

              {item.cotation ? <p className={styles.metaText}>Cotation : {item.cotation}</p> : null}

              {dateFormatee ? (
                <p className={styles.metaText}>Information d&apos;état du {dateFormatee}</p>
              ) : null}

              {item.forcageEtat ? (
                <p className={styles.metaText}>
                  Forçage administrateur : {item.forcageEtat}
                  {dateForcage ? ` depuis le ${dateForcage}` : ''}
                </p>
              ) : null}

              <PassagesSentier troncons={troncons} sentierId={item.id} />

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
      {sentierOuvert && construireLienFiche ? (
        <TrailSheetPanel
          sentier={sentierOuvert}
          cheminPage={construireLienFiche(sentierOuvert.id)}
          onClose={() => setOuvert(null)}
        />
      ) : null}
    </Card>
  );
}
