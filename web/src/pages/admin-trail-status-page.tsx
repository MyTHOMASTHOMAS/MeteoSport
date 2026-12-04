/**
 * [WEB-PG-015] Administration de l'état des sentiers (forçages)
 * (`SPEC-ADMIN-02`, `SPEC-TRAIL-04`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import { TrailStatusForm } from "../components/features/admin/trail-status-form.js";
import styles from "./pages.module.css";

/**
 * Page d'administration permettant de forcer ou de rétablir l'état d'un sentier.
 *
 * @returns Élément page d'administration de l'état des sentiers JSX.
 */
export function AdminTrailStatusPage(): JSX.Element {
  return (
    <section
      className={styles.page}
      aria-label="Administration de l'état des sentiers"
    >
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>État des sentiers</h1>
        <p className={styles.pageSubtitle}>
          Forcer la fermeture ou la réouverture d&apos;un sentier avec motif
          obligatoire.
        </p>
      </header>
      <TrailStatusForm />
    </section>
  );
}
