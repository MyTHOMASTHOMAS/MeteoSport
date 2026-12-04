/**
 * [WEB-PG-006] Accueil connecté : choix entre trail, pêche et comparateur
 * (`SPEC-ARCH-06`, `ADR-006`, `CASE-ARCH-20`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { Link, useInRouterContext } from "react-router-dom";

import {
  ROUTE_COMPARATEUR,
  ROUTE_PECHE,
  ROUTE_PROFIL,
  ROUTE_TRAIL_RECHERCHE,
} from "../constants/routes.constants.js";
import styles from "./pages.module.css";

interface EntreeActivite {
  readonly route: string;
  readonly titre: string;
  readonly description: string;
}

const ACTIVITES_ACCUEIL: readonly EntreeActivite[] = Object.freeze([
  Object.freeze({
    route: ROUTE_TRAIL_RECHERCHE,
    titre: "Trail",
    description:
      "Planifiez un itinéraire, consultez l'état des sentiers, la météo au passage et exportez en GPX.",
  }),
  Object.freeze({
    route: ROUTE_PECHE,
    titre: "Pêche",
    description:
      "Découvrez les spots recommandés selon la houle, les marées, la clarté de l'eau et les alertes.",
  }),
  Object.freeze({
    route: ROUTE_COMPARATEUR,
    titre: "Comparateur",
    description:
      "Comparez les conditions du jour entre trail et pêche pour choisir la meilleure sortie.",
  }),
]);

function CarteActivite(props: {
  readonly entree: EntreeActivite;
  readonly isDansRouteur: boolean;
}): JSX.Element {
  if (props.isDansRouteur) {
    return (
      <Link to={props.entree.route} className={styles.activityCard}>
        <h2 className={styles.activityTitle}>{props.entree.titre}</h2>
        <p className={styles.activityDesc}>{props.entree.description}</p>
      </Link>
    );
  }
  return (
    <a href={props.entree.route} className={styles.activityCard}>
      <h2 className={styles.activityTitle}>{props.entree.titre}</h2>
      <p className={styles.activityDesc}>{props.entree.description}</p>
    </a>
  );
}

/**
 * Écran d'accueil connecté permettant de choisir une activité.
 *
 * @returns Élément page d'accueil JSX.
 */
export function HomePage(): JSX.Element {
  const inRouter = useInRouterContext();

  return (
    <section className={styles.page} aria-label="Accueil">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Aujourd&apos;hui</h1>
        <p className={styles.pageSubtitle}>
          Choisissez votre activité pour consulter les recommandations météo et
          terrain.
        </p>
      </header>
      <div className={styles.cardGrid}>
        {ACTIVITES_ACCUEIL.map((entree) => (
          <CarteActivite
            key={entree.route}
            entree={entree}
            isDansRouteur={inRouter}
          />
        ))}
      </div>
      <div className={styles.actionsRow}>
        {inRouter ? (
          <Link to={ROUTE_PROFIL} className={styles.inlineLink}>
            Gérer mon profil et mes préférences
          </Link>
        ) : (
          <a href={ROUTE_PROFIL} className={styles.inlineLink}>
            Gérer mon profil et mes préférences
          </a>
        )}
      </div>
    </section>
  );
}
