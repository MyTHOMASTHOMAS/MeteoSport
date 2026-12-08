/**
 * [WEB-FT-034] Liste des alertes d'administration avec modification et retrait
 * (`SPEC-ADMIN-02`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type { AlerteAdmin } from '@meteosport/shared/types/admin.types.js';
import { type JSX, useState } from 'react';

import { estAlerteTerminee } from '../../../utils/alert-state.utils.js';
import { formaterInstant } from '../../../utils/reunion-datetime.utils.js';
import { Badge } from '../../ui/badge.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { EmptyState } from '../../ui/empty-state.js';
import { Loader } from '../../ui/loader.js';
import { Modal } from '../../ui/modal.js';
import styles from './admin-features.module.css';

/** Propriétés du composant {@link AdminAlertList}. */
export interface AdminAlertListProps {
  /** Liste des alertes chargées pour l'administration. */
  readonly alertes: readonly AlerteAdmin[];
  /** Noms des activités par identifiant. */
  readonly libelles: ReadonlyMap<string, string>;
  /** Titre affiché quand aucune alerte n'est à montrer. */
  readonly titreVide?: string;
  /** Indique si le chargement initial est en cours. */
  readonly isChargement?: boolean;
  /** Indique si une action de suppression est en cours. */
  readonly isEnCours?: boolean;
  /** Callback déclenché pour éditer une alerte existante. */
  readonly onModifier?: (alerte: AlerteAdmin) => void;
  /** Callback déclenché pour retirer une alerte confirmée. */
  readonly onRetirer: (alerteId: string) => Promise<void> | void;
}

function libelleEtat(isRetiree: boolean, isTerminee: boolean): string {
  if (isRetiree) {
    return 'Retirée';
  }
  return isTerminee ? 'Échue' : 'Active';
}

/**
 * Affiche les alertes d'administration avec leur état, rattachements et
 * actions de modification et de retrait sécurisées par confirmation.
 *
 * @param props Propriétés de la liste des alertes.
 * @returns Élément liste JSX.
 */
export function AdminAlertList(props: AdminAlertListProps): JSX.Element {
  const [alerteARetirer, setAlerteARetirer] = useState<AlerteAdmin | null>(null);

  if (props.isChargement) {
    return <Loader label="Chargement des alertes..." />;
  }

  if (props.alertes.length === 0) {
    return (
      <EmptyState
        title={props.titreVide ?? 'Aucune alerte enregistrée'}
        message="Aucune alerte ne correspond à cet affichage."
      />
    );
  }

  async function confirmerRetrait(): Promise<void> {
    if (!alerteARetirer) {
      return;
    }
    const cible = alerteARetirer;
    setAlerteARetirer(null);
    await props.onRetirer(cible.id);
  }

  return (
    <Card title="Alertes enregistrées">
      <ul className={styles.list} data-testid="admin-alert-list">
        {props.alertes.map((alerte) => {
          const estRetiree = alerte.retireLe !== null;
          const estTerminee = estAlerteTerminee(alerte, new Date());
          return (
            <li key={alerte.id} className={styles.itemCard}>
              <div className={styles.headerRow}>
                <span className={styles.itemTitle}>{alerte.contenu || '(Sans message)'}</span>
                <Badge tone={estTerminee ? 'neutral' : 'warning'}>
                  {libelleEtat(estRetiree, estTerminee)}
                </Badge>
              </div>
              <p className={styles.metaText}>
                Début : {formaterInstant(alerte.debut)}
                {alerte.expireLe
                  ? ` · Échéance : ${formaterInstant(alerte.expireLe)}`
                  : ' · Sans échéance'}
              </p>
              <p className={styles.metaText}>
                Rattachée à :{' '}
                {alerte.activiteIds
                  .map((id) => props.libelles.get(id) ?? 'Activité hors référentiel')
                  .join(', ')}
              </p>
              <div className={styles.actionsRow}>
                {props.onModifier ? (
                  <Button
                    variant="secondary"
                    isDisabled={props.isEnCours}
                    onClick={() => {
                      props.onModifier?.(alerte);
                    }}
                  >
                    Modifier
                  </Button>
                ) : null}
                {!estRetiree ? (
                  <Button
                    variant="danger"
                    isDisabled={props.isEnCours}
                    onClick={() => {
                      setAlerteARetirer(alerte);
                    }}
                  >
                    Retirer
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        isOpen={alerteARetirer !== null}
        title="Confirmer le retrait de l'alerte"
        onClose={() => {
          setAlerteARetirer(null);
        }}
        footer={
          <div className={styles.actionsRow}>
            <Button
              variant="danger"
              isDisabled={props.isEnCours}
              onClick={() => {
                void confirmerRetrait();
              }}
            >
              Confirmer le retrait
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setAlerteARetirer(null);
              }}
            >
              Annuler
            </Button>
          </div>
        }
      >
        <p>Voulez-vous retirer cette alerte ? Elle ne sera plus affichée aux utilisateurs.</p>
      </Modal>
    </Card>
  );
}
