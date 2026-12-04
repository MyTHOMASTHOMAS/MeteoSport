/**
 * [WEB-PG-018] Écran de route inconnue (`ADR-001`, `CASE-ARCH-20`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { Link, useInRouterContext } from "react-router-dom";

import { Card } from "../components/ui/card.js";
import { ROUTE_ACCUEIL } from "../constants/routes.constants.js";
import styles from "./pages.module.css";

/**
 * Écran affiché lorsqu'aucune route ne correspond à l'URL demandée.
 *
 * @returns Élément page introuvable JSX.
 */
export function NotFoundPage(): JSX.Element {
  const inRouter = useInRouterContext();

  return (
    <section className={styles.page} aria-label="Page introuvable">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Page introuvable</h1>
        <p className={styles.pageSubtitle}>
          L&apos;écran demandé n&apos;existe pas ou a été déplacé.
        </p>
      </header>
      <Card>
        <div className={styles.actionsRow}>
          {inRouter ? (
            <Link to={ROUTE_ACCUEIL} className={styles.inlineLink}>
              Retour à l&apos;accueil
            </Link>
          ) : (
            <a href={ROUTE_ACCUEIL} className={styles.inlineLink}>
              Retour à l&apos;accueil
            </a>
          )}
        </div>
      </Card>
    </section>
  );
}
