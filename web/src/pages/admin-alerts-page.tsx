/**
 * [WEB-PG-016] Administration des alertes (`SPEC-ADMIN-02`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type { AlerteAdmin, DemandeAlerte } from '@meteosport/shared/types/admin.types.js';
import { type JSX, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { AdminAlertFilteredList } from '../components/features/admin/admin-alert-filtered-list.js';
import { AdminAlertForm } from '../components/features/admin/admin-alert-form.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { useAdminActivities } from '../hooks/use-admin-activities.hook.js';
import { useAdminAlerts } from '../hooks/use-admin-alerts.hook.js';
import styles from './pages.module.css';

/**
 * Page d'administration pour créer, modifier et retirer des alertes.
 *
 * @returns Élément page d'administration des alertes JSX.
 */
export function AdminAlertsPage(): JSX.Element {
  const {
    alertes,
    isChargement,
    isEnCours,
    erreur,
    chargerAlertes,
    creerAlerte,
    modifierAlerte,
    retirerAlerte,
  } = useAdminAlerts();

  const [alerteEnEdition, setAlerteEnEdition] = useState<AlerteAdmin | null>(null);
  const [parametres] = useSearchParams();
  const demandee = parametres.get('activite');
  const { activites, erreur: erreurActivites } = useAdminActivities();
  const choisissables = [
    ...(activites?.sentiers ?? []).map((s) => ({ id: s.id, libelle: `Sentier ${s.nom}` })),
    ...(activites?.spots ?? []).map((s) => ({
      id: s.id,
      libelle: `Spot ${s.nom}${s.commune ? ` (${s.commune})` : ''}`,
    })),
  ];

  useEffect(() => {
    void chargerAlertes();
  }, [chargerAlertes]);

  async function handleSoumettre(corps: DemandeAlerte, alerteId?: string): Promise<void> {
    const resultat = alerteId ? await modifierAlerte(alerteId, corps) : await creerAlerte(corps);
    if (resultat.ok) {
      setAlerteEnEdition(null);
    }
  }

  return (
    <section className={styles.page} aria-label="Administration des alertes">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Alertes</h1>
        <p className={styles.pageSubtitle}>
          Publiez, modifiez ou retirez les alertes destinées aux pratiquants.
        </p>
      </header>
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      {erreurActivites ? <AlertBanner tone="danger">{erreurActivites}</AlertBanner> : null}
      <AdminAlertForm
        key={alerteEnEdition?.id ?? 'nouvelle'}
        activites={choisissables}
        rattachementsInitiaux={demandee ? [demandee] : []}
        alerteInitiale={alerteEnEdition}
        isEnCours={isEnCours}
        erreur={erreur}
        onSoumettre={handleSoumettre}
        onAnnuler={() => setAlerteEnEdition(null)}
      />
      <AdminAlertFilteredList
        sentierIds={new Set((activites?.sentiers ?? []).map((s) => s.id))}
        spotIds={new Set((activites?.spots ?? []).map((s) => s.id))}
        alertes={alertes}
        libelles={new Map(choisissables.map((a) => [a.id, a.libelle]))}
        isChargement={isChargement}
        isEnCours={isEnCours}
        onModifier={setAlerteEnEdition}
        onRetirer={async (alerteId) => {
          await retirerAlerte(alerteId);
        }}
      />
    </section>
  );
}
