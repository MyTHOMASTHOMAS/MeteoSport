/**
 * [WEB-FT-013] Résumé détaillé d'un itinéraire trail : sentiers, cotations,
 * difficulté globale déduite, distances, dénivelés, temps estimé, heures de
 * passage, avertissements (`R-17`) et ajustement (`SPEC-TRAIL-02`, `SPEC-TRAIL-06`).
 *
 * @packageDocumentation
 */
import type { Trajet } from '@meteosport/shared/types/itinerary.types.js';
import type { JSX } from 'react';

import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge } from '../../ui/badge.js';
import { Card } from '../../ui/card.js';
import type { SelectOption } from '../../ui/select-field.js';
import { formaterDistanceKm } from '../../../utils/distance-format.utils.js';
import { formaterHeurePassage, normaliserResume } from './itinerary-summary.helper.js';
import { RouteAdjustForm } from './route-adjust-form.js';
import styles from './trail-features.module.css';

/** Propriétés du composant {@link ItinerarySummary}. */
export interface ItinerarySummaryProps {
  /** Trajet principal à résumer. */
  readonly trajet?: Trajet | null;
  /** Alias compatible pour le trajet choisi. */
  readonly trajetChoisi?: Trajet | Readonly<Record<string, unknown>> | null;
  /** Alias compatible pour un itinéraire passé directement. */
  readonly itineraire?: Readonly<Record<string, unknown>> | null;
  /** Résultat complet éventuel. */
  readonly resultat?: Readonly<Record<string, unknown>> | null;
  /** Réponse brute éventuelle. */
  readonly reponse?: Readonly<Record<string, unknown>> | null;
  /** Passages explicites éventuels. */
  readonly passages?: readonly Readonly<Record<string, unknown>>[];
  /** Action optionnelle d'ajustement d'un sentier. */
  readonly onAjuster?: (sentierRemplaceId: string, sentierRemplacantId: string) => void;
  /** Indique si un ajustement est en cours. */
  readonly isAjustement?: boolean;
  /** Masque la liste des sentiers quand l'écran l'affiche déjà avec leur état. */
  readonly isListeSentiersMasquee?: boolean;
  /** Sentiers alternatifs proposés pour le remplacement. */
  readonly sentiersAlternatifs?: readonly SelectOption[];
}

/**
 * Résumé détaillé d'un itinéraire trail et de sa difficulté globale.
 *
 * @complexityExemption Affichage des sections conditionnelles du résumé (cotations, tronçons, ajustement)
 * @param props Propriétés du résumé.
 * @returns Élément résumé JSX, ou `null` si aucun trajet.
 */
export function ItinerarySummary(props: ItinerarySummaryProps): JSX.Element | null {
  const resume = normaliserResume(props);

  if (resume === null) {
    return null;
  }

  const estPartiel =
    resume.sentiersSansCotation.length > 0 && resume.difficulte.toLowerCase() !== 'non renseignée';
  // L'écran qui masque les sentiers affiche les passages sur leurs cartes d'état.
  const troncons = props.isListeSentiersMasquee ? [] : (props.trajet?.troncons ?? []);
  const nomsSentiers = new Map(resume.sentiers.map((sentier) => [sentier.id, sentier.nom]));

  return (
    <Card title="Résumé de l'itinéraire">
      <div className={styles.form}>
        <div className={styles.summaryGrid}>
          {resume.longueurM !== null ? (
            <div className={styles.summaryStat}>
              <span className={styles.summaryLabel}>Distance totale</span>
              <span className={styles.summaryValue}>{formaterDistanceKm(resume.longueurM)}</span>
            </div>
          ) : null}
          {resume.denivelePositifM !== null ? (
            <div className={styles.summaryStat}>
              <span className={styles.summaryLabel}>Dénivelé positif</span>
              <span className={styles.summaryValue}>+{Math.round(resume.denivelePositifM)} m</span>
            </div>
          ) : null}
          {resume.deniveleNegatifM !== null ? (
            <div className={styles.summaryStat}>
              <span className={styles.summaryLabel}>Dénivelé négatif</span>
              <span className={styles.summaryValue}>-{Math.round(resume.deniveleNegatifM)} m</span>
            </div>
          ) : null}
          {resume.dureeMin !== null ? (
            <div className={styles.summaryStat}>
              <span className={styles.summaryLabel}>Temps estimé</span>
              <span className={styles.summaryValue}>{Math.round(resume.dureeMin)} min</span>
            </div>
          ) : null}
        </div>

        <section
          className={styles.itemCard}
          data-testid="difficulte-parcours"
          aria-label="Difficulté du parcours"
        >
          <p className={styles.itemTitle}>Difficulté du parcours : {resume.difficulte}</p>
          {resume.mentionDedduite ? <p className={styles.metaText}>{resume.texteMention}</p> : null}
          {estPartiel ? (
            <AlertBanner tone="warning">
              Calcul partiel : cotation manquante pour {resume.sentiersSansCotation.join(', ')}.
            </AlertBanner>
          ) : null}
        </section>

        {props.isListeSentiersMasquee ? null : (
          <ul className={styles.list} aria-label="Sentiers empruntés">
            {resume.sentiers.map((sentier) => (
              <li
                key={sentier.id}
                className={styles.itemCard}
                data-testid={`sentier-${sentier.id}`}
                data-sentier-id={sentier.id}
              >
                <div className={styles.itemHeader}>
                  <span className={styles.itemTitle}>{sentier.nom}</span>
                  <Badge tone={sentier.cotation ? 'neutral' : 'warning'}>
                    {sentier.cotation ?? 'cotation non renseignée'}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}

        {troncons.length > 0 ? (
          <ul className={styles.list} aria-label="Tronçons et passages">
            {troncons.map((troncon) => {
              const heure = formaterHeurePassage(troncon.heurePassage);
              return (
                <li
                  key={`${troncon.ordre}-${troncon.sentierId}-${troncon.sens}`}
                  className={styles.metaText}
                >
                  Tronçon {troncon.ordre + 1} : {nomsSentiers.get(troncon.sentierId)} (
                  {troncon.sens}) — {formaterDistanceKm(troncon.longueurM, 2)}
                  {troncon.dureeMinutes !== null
                    ? ` · ${Math.round(troncon.dureeMinutes)} min`
                    : ''}
                  {heure ? ` · passage à ${heure}` : ''}
                </li>
              );
            })}
          </ul>
        ) : null}

        {resume.avertissements.map((avertissement, index) => (
          <AlertBanner key={`avert-${index}`} tone="warning">
            {avertissement}
          </AlertBanner>
        ))}

        {props.onAjuster ? (
          <RouteAdjustForm
            sentiers={resume.sentiers}
            sentiersAlternatifs={props.sentiersAlternatifs}
            isAjustement={props.isAjustement}
            onAjuster={props.onAjuster}
          />
        ) : null}
      </div>
    </Card>
  );
}
