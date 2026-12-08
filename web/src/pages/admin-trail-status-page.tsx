/**
 * [WEB-PG-015] Administration de l'état des sentiers : liste puis fiche
 * (`SPEC-ADMIN-02`, `ECR-ADM-02`, `ECR-ADM-03`, `ADR-004`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from 'react';

import { AdminTrailList } from '../components/features/admin/admin-trail-list.js';
import { AdminTrailSheet } from '../components/features/admin/admin-trail-sheet.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Loader } from '../components/ui/loader.js';
import { useAdminActivities } from '../hooks/use-admin-activities.hook.js';
import styles from './pages.module.css';

/**
 * Page d'administration permettant de forcer ou de rétablir l'état d'un sentier.
 *
 * @returns Élément page d'administration de l'état des sentiers JSX.
 */
export function AdminTrailStatusPage(): JSX.Element {
  const { activites, erreur, recharger } = useAdminActivities();
  const [choisiId, setChoisiId] = useState<string | null>(null);
  const choisi = activites?.sentiers.find((sentier) => sentier.id === choisiId);

  return (
    <section className={styles.page} aria-label="Administration de l'état des sentiers">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>État des sentiers</h1>
        <p className={styles.pageSubtitle}>
          Forcer la fermeture ou la réouverture d&apos;un sentier avec motif obligatoire.
        </p>
      </header>
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      {!activites && !erreur ? <Loader label="Chargement des sentiers..." /> : null}
      {choisi ? (
        <>
          <Button variant="secondary" onClick={() => setChoisiId(null)}>
            Retour à la liste
          </Button>
          <AdminTrailSheet
            key={choisi.id}
            sentier={choisi}
            onChangement={() => {
              void recharger();
            }}
          />
        </>
      ) : null}
      {activites && !choisi ? (
        <AdminTrailList sentiers={activites.sentiers} onChoisir={setChoisiId} />
      ) : null}
    </section>
  );
}
