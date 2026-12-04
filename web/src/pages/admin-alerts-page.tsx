/**
 * [WEB-PG-016] Administration des alertes (`SPEC-ADMIN-02`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type {
  AlerteAdmin,
  DemandeAlerte,
} from "@meteosport/shared/types/admin.types.js";
import { type JSX, useEffect, useState } from "react";

import { AdminAlertForm } from "../components/features/admin/admin-alert-form.js";
import { AdminAlertList } from "../components/features/admin/admin-alert-list.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { useAdminAlerts } from "../hooks/use-admin-alerts.hook.js";
import styles from "./pages.module.css";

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

  const [alerteEnEdition, setAlerteEnEdition] = useState<AlerteAdmin | null>(
    null,
  );

  useEffect(() => {
    void chargerAlertes();
  }, [chargerAlertes]);

  async function handleSoumettre(
    corps: DemandeAlerte,
    alerteId?: string,
  ): Promise<void> {
    const resultat = alerteId
      ? await modifierAlerte(alerteId, corps)
      : await creerAlerte(corps);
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
      <AdminAlertForm
        alerteInitiale={alerteEnEdition}
        isEnCours={isEnCours}
        erreur={erreur}
        onSoumettre={handleSoumettre}
        onAnnuler={() => setAlerteEnEdition(null)}
      />
      <AdminAlertList
        alertes={alertes}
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
