/**
 * @pendingAudit Fiche d'administration d'un sentier : état effectif, forçage,
 * alertes et historique (`ECR-ADM-03`, `R-08`, `R-11`).
 *
 * @packageDocumentation
 */
import type { ActivitesAdmin } from '@meteosport/shared/types/admin.types.js';
import { type JSX, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { ROUTE_ADMIN_ALERTES } from '../../../constants/routes.constants.js';
import { useAdminAlerts } from '../../../hooks/use-admin-alerts.hook.js';
import { useForcingHistory } from '../../../hooks/use-admin-activities.hook.js';
import { formaterInstant } from '../../../utils/reunion-datetime.utils.js';
import { Card } from '../../ui/card.js';
import { decrireEtat, libelleDuree, libelleEtat } from '../../../utils/trail-state-text.utils.js';
import { TrailStatusForm } from './trail-status-form.js';
import styles from './admin-features.module.css';

/** Propriétés du composant {@link AdminTrailSheet}. */
export interface AdminTrailSheetProps {
  /** Sentier affiché. */
  readonly sentier: ActivitesAdmin['sentiers'][number];
  /** Relit la liste après un forçage ou un retrait. */
  readonly onChangement: () => void;
}

function AlertesDuSentier(props: { readonly sentierId: string }): JSX.Element {
  const { alertes, chargerAlertes } = useAdminAlerts();
  const [maintenant] = useState(() => Date.now());

  useEffect(() => {
    void chargerAlertes();
  }, [chargerAlertes]);

  const enCours = alertes.filter(
    (alerte) =>
      alerte.activiteIds.includes(props.sentierId) &&
      alerte.retireLe === null &&
      (alerte.expireLe === null || Date.parse(alerte.expireLe) > maintenant),
  );

  return (
    <Card title="Alertes en cours">
      {enCours.length === 0 ? (
        <p className={styles.metaText}>Aucune alerte en cours.</p>
      ) : (
        <ul className={styles.list} aria-label="Alertes en cours">
          {enCours.map((alerte) => (
            <li key={alerte.id} className={styles.itemCard}>
              <span>{alerte.contenu || '(Sans message)'}</span>
              <span className={styles.metaText}>{libelleDuree(alerte.expireLe)}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to={`${ROUTE_ADMIN_ALERTES}?activite=${props.sentierId}`}>
        Nouvelle alerte sur ce sentier
      </Link>
    </Card>
  );
}

/**
 * Fiche d'un sentier. Aucune donnée du référentiel n'y est modifiable.
 *
 * @param props Sentier et rappel de rechargement.
 * @returns Élément fiche JSX.
 */
export function AdminTrailSheet(props: AdminTrailSheetProps): JSX.Element {
  const { sentier } = props;
  const [version, setVersion] = useState(0);
  const historique = useForcingHistory(sentier.id, version);
  const etat = decrireEtat(sentier);

  function actualiser(): void {
    setVersion((precedente) => precedente + 1);
    props.onChangement();
  }

  return (
    <div className={styles.section}>
      <Card title={sentier.nom}>
        <p className={styles.metaText}>
          Panel pilote : {sentier.panelPilote ? 'oui' : 'non'} · cotation : {sentier.cotation}
        </p>
        <p className={styles.itemTitle}>État effectif : {etat.libelle}</p>
        <p className={styles.metaText}>{etat.origine}</p>
        {sentier.forcage !== null && sentier.etatRecu !== null ? (
          <p className={styles.metaText}>
            État reçu de la source : {libelleEtat(sentier.etatRecu.etat)} ·{' '}
            {sentier.etatRecu.source} · {formaterInstant(sentier.etatRecu.majLe)}
          </p>
        ) : null}
      </Card>

      <AlertesDuSentier sentierId={sentier.id} />

      <TrailStatusForm
        sentierId={sentier.id}
        isForce={sentier.forcage !== null}
        onSucces={actualiser}
        onRetrait={actualiser}
      />

      <Card title="Historique des forçages">
        {historique.length === 0 ? (
          <p className={styles.metaText}>Aucun forçage enregistré.</p>
        ) : (
          <ul className={styles.list} aria-label="Historique des forçages">
            {historique.map((forcage) => (
              <li key={forcage.id} className={styles.itemCard}>
                <span>{formaterInstant(forcage.poseLe)} · Administrateur</span>
                <span>
                  {libelleEtat(forcage.etat)}, {libelleDuree(forcage.expireLe)}
                </span>
                <span className={styles.metaText}>« {forcage.motif} »</span>
                {forcage.retireLe !== null ? (
                  <span className={styles.metaText}>
                    Retiré le {formaterInstant(forcage.retireLe)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
