/**
 * @pendingAudit Filtres de la liste des alertes : en cours ou terminées, puis
 * type d'activité rattachée (`ECR-ADM-04`, `SPEC-ADMIN-03` AC-4).
 *
 * @packageDocumentation
 */
import type { AlerteAdmin } from '@meteosport/shared/types/admin.types.js';
import { type JSX, useState } from 'react';

import { estAlerteTerminee } from '../../../utils/alert-state.utils.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { AdminAlertList, type AdminAlertListProps } from './admin-alert-list.js';

const OPTIONS_ETAT: readonly RadioOption[] = Object.freeze([
  { value: 'en_cours', label: 'En cours' },
  { value: 'terminees', label: 'Expirées ou retirées' },
]);

const OPTIONS_TYPE: readonly RadioOption[] = Object.freeze([
  { value: 'toutes', label: 'Toutes' },
  { value: 'sentiers', label: 'Sentiers' },
  { value: 'spots', label: 'Spots' },
]);

/** Propriétés de {@link AdminAlertFilteredList}. */
export interface AdminAlertFilteredListProps extends AdminAlertListProps {
  /** Identifiants des sentiers du référentiel. */
  readonly sentierIds: ReadonlySet<string>;
  /** Identifiants des spots du référentiel. */
  readonly spotIds: ReadonlySet<string>;
}

function concerne(alerte: AlerteAdmin, ids: ReadonlySet<string> | null): boolean {
  return ids === null || alerte.activiteIds.some((id) => ids.has(id));
}

/**
 * Liste des alertes avec ses deux filtres.
 *
 * @param props - Liste complète et identifiants par type d'activité.
 * @returns Filtres puis liste.
 */
export function AdminAlertFilteredList(props: AdminAlertFilteredListProps): JSX.Element {
  const [etat, setEtat] = useState('en_cours');
  const [type, setType] = useState('toutes');
  const parType: Readonly<Record<string, ReadonlySet<string> | null>> = {
    toutes: null,
    sentiers: props.sentierIds,
    spots: props.spotIds,
  };
  const maintenant = new Date();
  const visibles = props.alertes.filter(
    (alerte) =>
      estAlerteTerminee(alerte, maintenant) === (etat === 'terminees') &&
      concerne(alerte, parType[type] ?? null),
  );

  return (
    <>
      <RadioGroup legend="État" value={etat} options={OPTIONS_ETAT} onChange={setEtat} />
      <RadioGroup legend="Activités" value={type} options={OPTIONS_TYPE} onChange={setType} />
      <AdminAlertList
        {...props}
        alertes={visibles}
        titreVide={etat === 'en_cours' ? 'Aucune alerte en cours' : 'Aucune alerte terminée'}
      />
    </>
  );
}
