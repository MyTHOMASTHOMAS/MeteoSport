/**
 * [WEB-PG-011] Saisie du créneau et recommandation des spots de pêche du jour
 * même (`SPEC-PECHE-01..02`, `REQ-027`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { useInRouterContext, useNavigate } from "react-router-dom";

import { CoastalRegulationNotice } from "../components/features/alerts/coastal-regulation-notice.js";
import { FreshnessNotice } from "../components/features/meteo/freshness-notice.js";
import { FishingSearchForm } from "../components/features/peche/fishing-search-form.js";
import { FishingSpotCard } from "../components/features/peche/fishing-spot-card.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { Card } from "../components/ui/card.js";
import { EmptyState } from "../components/ui/empty-state.js";
import { Loader } from "../components/ui/loader.js";
import { construireRouteSpot } from "../constants/routes.constants.js";
import { useFishing } from "../hooks/use-fishing.hook.js";
import styles from "./pages.module.css";

function FishingPageContenu(props: {
  readonly onVoirSpot?: (spotId: string) => void;
}): JSX.Element {
  const { recommandation, isChargement, erreur } = useFishing();

  return (
    <section className={styles.page} aria-label="Recommandation pêche">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Pêche</h1>
        <p className={styles.pageSubtitle}>
          Consultez les spots recommandés pour votre créneau selon le vent, la
          houle, les marées estimées et les vigilances.
        </p>
      </header>

      <Card title="Rechercher des spots">
        <FishingSearchForm />
      </Card>

      <CoastalRegulationNotice />

      {isChargement ? (
        <Loader label="Calcul des recommandations pêche..." />
      ) : null}

      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

      {recommandation ? (
        <div className={styles.stack}>
          {recommandation.message ? (
            <AlertBanner tone="info">{recommandation.message}</AlertBanner>
          ) : null}

          {recommandation.indisponibilites.length > 0 ? (
            <FreshnessNotice
              indisponibilites={recommandation.indisponibilites}
            />
          ) : null}

          {recommandation.criteresRetires.length > 0 ? (
            <AlertBanner tone="warning" title="Critères retirés">
              Faute de source gratuite disponible :{" "}
              {recommandation.criteresRetires.join(", ")}.
            </AlertBanner>
          ) : null}

          {recommandation.spots.length === 0 ? (
            <EmptyState
              title="Aucun spot recommandé"
              message={
                recommandation.message ??
                "Aucun spot ne correspond à votre recherche pour ce créneau."
              }
            />
          ) : (
            recommandation.spots.map((spot) => (
              <FishingSpotCard
                key={spot.id}
                spot={spot}
                onVoirSpot={props.onVoirSpot}
              />
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}

function FishingPageRouteur(): JSX.Element {
  const navigate = useNavigate();

  return (
    <FishingPageContenu
      onVoirSpot={(spotId) => {
        void navigate(construireRouteSpot(spotId));
      }}
    />
  );
}

/**
 * Page de recherche et de recommandation de spots de pêche.
 *
 * @returns Élément page pêche JSX.
 */
export function FishingPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <FishingPageRouteur />;
  }
  return <FishingPageContenu />;
}
