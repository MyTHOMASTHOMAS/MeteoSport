/**
 * @pendingAudit Fiche d'un sentier en panneau, ouverte depuis l'itinéraire
 * (`ECR-TRAIL-03` « Fiche sentier », `SPEC-TRAIL-08`). Le forçage est affiché
 * sans auteur ni motif (`R-08`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';

import { AlertBanner } from '../../ui/alert-banner.js';
import { Modal } from '../../ui/modal.js';
import styles from './trail-features.module.css';
import { formaterDateReunion, type SentierEtatNormalise } from './trail-status-list.helper.js';

/** Origine de l'état : forçage daté, information datée, ou aucune. */
function origineEtat(sentier: SentierEtatNormalise): string {
  if (sentier.forcageEtat) {
    const depuis = formaterDateReunion(sentier.forcageDepuis);
    return `forçage administrateur${depuis ? ` depuis le ${depuis}` : ''}`;
  }
  return sentier.dateIso ? 'information automatique' : 'aucune information reçue';
}

/** Propriétés de {@link TrailSheetPanel}. */
export interface TrailSheetPanelProps {
  readonly sentier: SentierEtatNormalise;
  /** Chemin de la page complète (tracé et points d'eau). */
  readonly cheminPage: string;
  readonly onClose: () => void;
}

/**
 * Cotation, état daté et son origine, règles et alertes en cours.
 *
 * @param props Sentier, chemin de sa page et fermeture.
 * @returns Fenêtre modale.
 */
export function TrailSheetPanel(props: TrailSheetPanelProps): JSX.Element {
  const { sentier } = props;
  const inRouter = useInRouterContext();
  const date = formaterDateReunion(sentier.dateIso);
  const libellePage = 'Voir la page du sentier';

  return (
    <Modal isOpen title={sentier.nom} onClose={props.onClose}>
      <p>Cotation officielle : {sentier.cotation ?? 'non renseignée'}</p>
      <p>
        État : {sentier.libelleEtat}
        {date ? ` (information du ${date})` : ''}
      </p>
      <p>Source : {origineEtat(sentier)}</p>
      {sentier.textesAlertes.map((texte) => (
        <AlertBanner key={texte} tone="danger">
          {texte}
        </AlertBanner>
      ))}
      {sentier.textesMessages
        .filter((texte) => texte !== sentier.libelleEtat)
        .map((texte) => (
          <AlertBanner key={texte} tone="warning">
            {texte}
          </AlertBanner>
        ))}
      {sentier.textesAlertes.length === 0 ? (
        <p className={styles.metaText}>Aucune alerte en cours sur ce sentier.</p>
      ) : null}
      {inRouter ? (
        <Link to={props.cheminPage}>{libellePage}</Link>
      ) : (
        <a href={props.cheminPage}>{libellePage}</a>
      )}
    </Modal>
  );
}
