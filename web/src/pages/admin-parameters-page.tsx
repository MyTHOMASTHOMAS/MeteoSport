/**
 * [WEB-PG-017] Administration des paramètres métier (`SPEC-ADMIN-03`,
 * `SPEC-ARCH-05`, `ADR-003`).
 *
 * @packageDocumentation
 */
import { type JSX, useEffect } from "react";

import { ParameterForm } from "../components/features/admin/parameter-form.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { useAdminParameters } from "../hooks/use-admin-parameters.hook.js";
import styles from "./pages.module.css";

/**
 * Page d'administration permettant de consulter et modifier les paramètres
 * métier avec contrôle des bornes et motif obligatoire.
 *
 * @returns Élément page d'administration des paramètres JSX.
 */
export function AdminParametersPage(): JSX.Element {
  const {
    parametres,
    isChargement,
    isEnCours,
    erreur,
    chargerParametres,
    modifierParametre,
  } = useAdminParameters();

  useEffect(() => {
    void chargerParametres();
  }, [chargerParametres]);

  return (
    <section className={styles.page} aria-label="Administration des paramètres">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Paramètres métier</h1>
        <p className={styles.pageSubtitle}>
          Ajustez les seuils et paramètres de l&apos;application dans leurs
          bornes autorisées.
        </p>
      </header>
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      <ParameterForm
        parametres={parametres}
        isChargement={isChargement}
        isEnCours={isEnCours}
        erreur={erreur}
        onModifier={async (corps) => {
          await modifierParametre(corps);
        }}
      />
    </section>
  );
}
