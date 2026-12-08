/**
 * [WEB-FT-016] Carte du trajet conseillé sur le panel pilote, changement de
 * secteur éventuel et message d'indisponibilité hors panel (`SPEC-TRAIL-07`).
 *
 * @packageDocumentation
 */
import type { Trajet } from '@meteosport/shared/types/itinerary.types.js';
import { VERDICT_A_RISQUE } from '@meteosport/shared/constants/verdict.constants.js';
import { type JSX, useState } from 'react';

import { normaliserVerdict, presenterVerdict } from '../../../utils/verdict-display.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge, type BadgeTone } from '../../ui/badge.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { formaterDistanceKm } from '../../../utils/distance-format.utils.js';
import { ItinerarySummary } from './itinerary-summary.js';
import styles from './trail-features.module.css';
import { TrailStatusList } from './trail-status-list.js';

/** Propriétés du composant {@link AdvisedRouteCard}. */
export interface AdvisedRouteCardProps {
  /** Trajet conseillé calculé, ou `null` si absent. */
  readonly trajetConseille: Trajet | null;
  /** Message indicatif lorsque le trajet conseillé est indisponible hors panel. */
  readonly messageIndisponibilite?: string | null;
  /** Indique si la demande de trajet conseillé est en cours. */
  readonly isChargement?: boolean;
  /** Message d'erreur réseau ou applicatif éventuel. */
  readonly erreur?: string | null;
  /** Action optionnelle pour solliciter un trajet conseillé. */
  readonly onDemander?: () => void;
  /** Ouvre le détail ailleurs (onglet) au lieu de le déplier dans la carte. */
  readonly onVoirDetail?: () => void;
}

function tonDepuisVerdict(ton: 'succes' | 'danger' | 'avertissement'): BadgeTone {
  if (ton === 'succes') {
    return 'success';
  }
  if (ton === 'danger') {
    return 'danger';
  }
  return 'warning';
}

/**
 * Avertissement « dernier recours » d'un trajet conseillé jugé à risque.
 *
 * @param props Trajet conseillé.
 * @returns Avertissement, ou `null` si le verdict n'est pas « à risque ».
 */
export function AvertissementConseilleARisque(props: {
  readonly trajet: Trajet;
}): JSX.Element | null {
  if (normaliserVerdict(props.trajet.resultats?.verdict)?.valeur !== VERDICT_A_RISQUE) {
    return null;
  }
  return (
    <div data-testid="avertissement-trajet-conseille">
      <AlertBanner tone="warning">
        Avertissement : le trajet conseillé par{' '}
        {props.trajet.sentiers.map((st) => st.nom).join(', ')} est jugé à risque. Il est proposé en
        dernier recours, faute de trajet plus sûr.
      </AlertBanner>
    </div>
  );
}

/**
 * Détail du trajet conseillé, déplié sur place. Le trajet conseillé n'est pas
 * ajustable : le résumé est affiché sans action d'ajustement (`CASE-TRAIL-72`).
 */
function DetailConseille(props: {
  readonly trajet: Trajet;
  readonly libelleVerdict: string | null;
  readonly onVoirDetail?: () => void;
}): JSX.Element {
  const [isOuvert, setIsOuvert] = useState(false);
  const avertissement = <AvertissementConseilleARisque trajet={props.trajet} />;
  if (!isOuvert) {
    return (
      <>
        {avertissement}
        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            onClick={props.onVoirDetail ?? (() => setIsOuvert(true))}
          >
            Voir le détail du trajet conseillé
          </Button>
        </div>
      </>
    );
  }
  return (
    <section
      className={styles.form}
      aria-label="Détail du trajet conseillé"
      data-testid="detail-trajet-conseille"
    >
      {avertissement}
      {props.libelleVerdict ? (
        <p className={styles.itemTitle}>Verdict du trajet conseillé : {props.libelleVerdict}</p>
      ) : null}
      <ItinerarySummary trajet={props.trajet} isListeSentiersMasquee />
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={() => setIsOuvert(false)}>
          Fermer le détail
        </Button>
      </div>
    </section>
  );
}

function nomTrajet(trajet: Trajet): string | null {
  const nom = (trajet as { nom?: unknown }).nom;
  return typeof nom === 'string' && nom.trim().length > 0 ? nom.trim() : null;
}

/**
 * Carte présentant le trajet conseillé ou son indisponibilité hors panel.
 *
 * @complexityExemption Rendu conditionnel multi-états (trajet conseillé, indisponibilité, erreur, action)
 * @param props Propriétés de la carte de trajet conseillé.
 * @returns Élément carte JSX, ou `null` si aucune information à afficher.
 */
export function AdvisedRouteCard(props: AdvisedRouteCardProps): JSX.Element | null {
  const trajet = props.trajetConseille;
  const hasMessage = Boolean(props.messageIndisponibilite);

  if (!trajet && !hasMessage && !props.onDemander && !props.erreur) {
    return null;
  }

  // Sans trajet conseillé : seul le message indicatif est affiché, hors bloc.
  if (!trajet && !props.onDemander && !props.erreur) {
    return <AlertBanner tone="info">{props.messageIndisponibilite}</AlertBanner>;
  }

  const verdict = trajet
    ? normaliserVerdict(trajet.resultats?.verdict ?? (trajet as { verdict?: unknown }).verdict)
    : null;
  const presentation = verdict ? presenterVerdict(verdict) : null;
  const zones = Array.isArray(trajet?.zones) ? trajet.zones : [];
  const avertissements = Array.isArray(trajet?.avertissements) ? trajet.avertissements : [];

  return (
    <Card
      title="Trajet conseillé"
      headerAction={
        presentation ? (
          <Badge tone={tonDepuisVerdict(presentation.ton)}>{presentation.libelle}</Badge>
        ) : undefined
      }
    >
      <div className={styles.form} data-testid="trajet-conseille">
        {props.erreur ? <AlertBanner tone="danger">{props.erreur}</AlertBanner> : null}

        {trajet ? (
          <>
            {nomTrajet(trajet) ? <p className={styles.itemTitle}>{nomTrajet(trajet)}</p> : null}

            {presentation ? (
              <p className={styles.metaText}>
                Verdict du trajet conseillé : {presentation.libelle}
              </p>
            ) : null}

            {zones.length > 0 ? (
              <p className={styles.metaText}>
                Secteur(s) : {zones.map((z) => z.nomZone).join(', ')}
              </p>
            ) : null}

            {Number.isFinite(trajet.longueurTotaleM) ? (
              <div className={styles.summaryGrid}>
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Distance</span>
                  <span className={styles.summaryValue}>
                    {formaterDistanceKm(trajet.longueurTotaleM)}
                  </span>
                </div>
                {trajet.denivelePositifTotalM !== null ? (
                  <div className={styles.summaryStat}>
                    <span className={styles.summaryLabel}>Dénivelé positif</span>
                    <span className={styles.summaryValue}>
                      +{Math.round(trajet.denivelePositifTotalM)} m
                    </span>
                  </div>
                ) : null}
                <div className={styles.summaryStat}>
                  <span className={styles.summaryLabel}>Difficulté</span>
                  <span className={styles.summaryValue}>
                    {trajet.difficulte?.cotationGlobale ?? 'non renseignée'}
                  </span>
                </div>
              </div>
            ) : null}

            {(presentation?.mentions ?? []).map((mention, idx) => (
              <AlertBanner key={`mention-${idx}`} tone="info">
                {mention}
              </AlertBanner>
            ))}

            {avertissements.map((avert, idx) => (
              <AlertBanner key={`avert-${idx}`} tone="warning">
                {avert}
              </AlertBanner>
            ))}
          </>
        ) : null}

        {trajet ? <TrailStatusList trajetChoisi={trajet} /> : null}

        {trajet ? (
          <DetailConseille
            trajet={trajet}
            libelleVerdict={presentation?.libelle ?? null}
            onVoirDetail={props.onVoirDetail}
          />
        ) : null}

        {!trajet && props.messageIndisponibilite ? (
          <AlertBanner tone="info">{props.messageIndisponibilite}</AlertBanner>
        ) : null}

        {props.onDemander ? (
          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              isDisabled={props.isChargement}
              onClick={props.onDemander}
            >
              Voir un trajet conseillé
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
