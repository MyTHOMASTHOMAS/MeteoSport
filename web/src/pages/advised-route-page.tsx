/**
 * [WEB-PG-009] Trajet conseillé sur le panel pilote, avec son explication et
 * son export GPX (`SPEC-TRAIL-07`, `SPEC-GPX-01..02`, `ADR-007`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { Link, useInRouterContext } from "react-router-dom";

import { ExplanationText } from "../components/features/calc/explanation-text.js";
import { VerdictCard } from "../components/features/calc/verdict-card.js";
import { GpxExportPanel } from "../components/features/gpx/gpx-export-panel.js";
import { AdvisedRouteCard } from "../components/features/trail/advised-route-card.js";
import { ItinerarySummary } from "../components/features/trail/itinerary-summary.js";
import { TrailMap } from "../components/features/trail/trail-map.js";
import { ROUTE_TRAIL_RECHERCHE } from "../constants/routes.constants.js";
import { useAdvisedRoute } from "../hooks/use-advised-route.hook.js";
import { versPointsEauCarte } from "../utils/trail-result.utils.js";
import styles from "./pages.module.css";

/**
 * Page présentant le trajet conseillé sur le panel pilote, son explication et son export GPX.
 *
 * @returns Élément page trajet conseillé JSX.
 */
export function AdvisedRoutePage(): JSX.Element {
  const inRouter = useInRouterContext();
  const {
    trajetConseille,
    messageIndisponibilite,
    isChargement,
    erreur,
    demanderTrajetConseille,
  } = useAdvisedRoute();

  const pointsEauCarte = trajetConseille
    ? versPointsEauCarte(trajetConseille.resultats.pointsEau.points)
    : [];

  return (
    <section
      className={styles.page}
      aria-label="Trajet conseillé"
      data-testid="advised-route-page"
    >
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Trajet conseillé</h1>
        <p className={styles.pageSubtitle}>
          Proposition sur le panel pilote lorsque le réseau principal est
          perturbé.
        </p>
      </header>

      <AdvisedRouteCard
        trajetConseille={trajetConseille}
        messageIndisponibilite={messageIndisponibilite}
        isChargement={isChargement}
        erreur={erreur}
        onDemander={() => {
          void demanderTrajetConseille();
        }}
      />

      {trajetConseille ? (
        <div className={styles.stack}>
          <TrailMap trajet={trajetConseille} pointsEau={pointsEauCarte} />
          <ItinerarySummary trajet={trajetConseille} />
          <VerdictCard verdict={trajetConseille.resultats.verdict} />
          <ExplanationText
            explicationVerdict={trajetConseille.resultats.explicationVerdict}
          />
          <GpxExportPanel typeTrajet={trajetConseille.type} />
        </div>
      ) : null}

      <div className={styles.actionsRow}>
        {inRouter ? (
          <Link to={ROUTE_TRAIL_RECHERCHE} className={styles.inlineLink}>
            Retour à la recherche trail
          </Link>
        ) : (
          <a href={ROUTE_TRAIL_RECHERCHE} className={styles.inlineLink}>
            Retour à la recherche trail
          </a>
        )}
      </div>
    </section>
  );
}
