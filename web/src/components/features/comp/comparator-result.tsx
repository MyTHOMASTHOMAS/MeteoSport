/**
 * [WEB-FT-028] Résultat du comparateur trail / pêche : score comparatif,
 * justification, départage par les sports favoris et cas « aucune sortie
 * recommandée » (`SPEC-COMP-01..03`, `R-12`, `R-19`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { CriterePeche } from '@meteosport/shared/constants/fishing.constants.js';
import type { Activite } from '@meteosport/shared/constants/sport.constants.js';
import type {
  EvaluationActivite,
  ResultatComparateur,
} from '@meteosport/shared/types/comparator.types.js';
import type { JSX } from 'react';
import { Link } from 'react-router-dom';

import { ROUTE_PECHE, ROUTE_TRAIL_RECHERCHE } from '../../../constants/routes.constants.js';
import { libelleVerdict, tonVerdict } from '../../../utils/verdict-display.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge, type BadgeTone } from '../../ui/badge.js';
import { Card } from '../../ui/card.js';
import { FreshnessNotice } from '../meteo/freshness-notice.js';
import styles from './comp-features.module.css';

/** Propriétés du composant {@link ComparatorResult}. */
export interface ComparatorResultProps {
  /** Résultat comparatif calculé par le serveur. */
  readonly resultat: ResultatComparateur;
}

const LIBELLES_ACTIVITE: Readonly<Record<Activite, string>> = {
  trail: 'Trail',
  peche: 'Pêche',
};

const LIBELLES_CRITERE_PECHE: Readonly<Record<CriterePeche, string>> = {
  vent: 'Vent',
  houle: 'Houle',
  maree: 'Marée',
  solunaire: 'Période solunaire',
  pluie: 'Pluie',
  clarte: "Clarté de l'eau",
};

function tonBadgeActivite(evaluation: EvaluationActivite): BadgeTone {
  if (!evaluation.evaluable || evaluation.verdict === null) {
    return 'neutral';
  }
  const ton = tonVerdict(evaluation.verdict);
  if (ton === 'succes') {
    return 'success';
  }
  if (ton === 'danger') {
    return 'danger';
  }
  return 'warning';
}

function renderEvaluation(evaluation: EvaluationActivite, isRecommandee: boolean): JSX.Element {
  const titre = LIBELLES_ACTIVITE[evaluation.activite];
  const badgeTexte =
    evaluation.evaluable && evaluation.verdict !== null
      ? libelleVerdict(evaluation.verdict)
      : 'Non évaluable';

  return (
    <Card
      key={evaluation.activite}
      title={titre}
      headerAction={<Badge tone={tonBadgeActivite(evaluation)}>{badgeTexte}</Badge>}
    >
      <div className={styles.section} data-testid={`comparator-activity-${evaluation.activite}`}>
        <div className={styles.metricsRow}>
          {isRecommandee ? <Badge tone="success">Activité recommandée</Badge> : null}
          {evaluation.incomplet ? <Badge tone="warning">Évaluation incomplète</Badge> : null}
          {evaluation.score !== null ? (
            <span>Score : {Math.round(evaluation.score)}/100</span>
          ) : null}
        </div>

        {evaluation.meilleurCandidat ? (
          <p className={styles.metaText}>
            Meilleur candidat : <strong>{evaluation.meilleurCandidat.nom}</strong> (
            {evaluation.meilleurCandidat.distanceKm.toFixed(1)} km)
          </p>
        ) : null}

        {evaluation.justification.length > 0 ? (
          <ul className={styles.list}>
            {evaluation.justification.map((ligne, index) => (
              <li key={index} className={styles.metaText}>
                {ligne}
              </li>
            ))}
          </ul>
        ) : null}

        {evaluation.criteresRetires.length > 0 ? (
          <p className={styles.metaText}>
            Critères retirés faute de source :{' '}
            {evaluation.criteresRetires.map((c) => LIBELLES_CRITERE_PECHE[c]).join(', ')}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

const SORTIES: Readonly<Record<Activite, { route: string; libelle: string }>> = {
  trail: { route: ROUTE_TRAIL_RECHERCHE, libelle: 'Préparer une sortie trail' },
  peche: { route: ROUTE_PECHE, libelle: 'Voir les spots' },
};

function renderSorties(recommandee: Activite): JSX.Element {
  const autre: Activite = recommandee === 'trail' ? 'peche' : 'trail';
  return (
    <div className={styles.exits}>
      <Link to={SORTIES[recommandee].route} className={styles.primaryExit}>
        {SORTIES[recommandee].libelle}
      </Link>
      <Link to={SORTIES[autre].route} className={styles.secondaryExit}>
        {SORTIES[autre].libelle} quand même
      </Link>
    </div>
  );
}

/**
 * Affiche le résultat du comparateur trail / pêche pour le créneau demandé.
 *
 * @param props Propriétés du résultat comparatif.
 * @returns Élément JSX.
 */
export function ComparatorResult(props: ComparatorResultProps): JSX.Element {
  const { resultat } = props;
  const { activiteRecommandee } = resultat;

  return (
    <div className={styles.section} data-testid="comparator-result">
      {resultat.alertePrioritaire ? (
        <AlertBanner tone="danger" title="Vigilance majeure">
          <p>{resultat.alertePrioritaire.message}</p>
        </AlertBanner>
      ) : null}

      {resultat.aucuneSortieRecommandee ? (
        <AlertBanner tone="warning" title="Aucune sortie recommandée">
          <p>{resultat.message ?? "Aucune des deux activités n'est favorable sur ce créneau."}</p>
        </AlertBanner>
      ) : activiteRecommandee ? (
        <AlertBanner
          tone="success"
          title={`Activité recommandée : ${LIBELLES_ACTIVITE[activiteRecommandee]}`}
        >
          {resultat.departageParFavoris ? (
            <p>Départagé selon l&apos;ordre de vos sports favoris.</p>
          ) : null}
          {resultat.message ? <p>{resultat.message}</p> : null}
        </AlertBanner>
      ) : null}

      <div className={styles.grid}>
        {renderEvaluation(resultat.trail, activiteRecommandee === resultat.trail.activite)}
        {renderEvaluation(resultat.peche, activiteRecommandee === resultat.peche.activite)}
      </div>

      {!resultat.aucuneSortieRecommandee && activiteRecommandee
        ? renderSorties(activiteRecommandee)
        : null}

      {resultat.indisponibilites.length > 0 ? (
        <FreshnessNotice indisponibilites={resultat.indisponibilites} />
      ) : null}
    </div>
  );
}
