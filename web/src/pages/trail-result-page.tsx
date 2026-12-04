/**
 * [WEB-PG-008] Résultat d'une recherche trail : carte, itinéraire, état des
 * sentiers, météo au passage, prévisions 3 jours des zones de l'itinéraire
 * (`WEB-FT-023`, `WEB-HK-011`), verdict, quantités, équipement, points d'eau,
 * alertes et export GPX (`SPEC-TRAIL-02..07`, `SPEC-CALC-01..07`, `SPEC-GPX-01..02`).
 *
 * @packageDocumentation
 */
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import { type JSX, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";

import { ActiveAlerts } from "../components/features/alerts/active-alerts.js";
import { EquipmentList } from "../components/features/calc/equipment-list.js";
import { ExplanationText } from "../components/features/calc/explanation-text.js";
import { SuppliesPanel } from "../components/features/calc/supplies-panel.js";
import { VerdictCard } from "../components/features/calc/verdict-card.js";
import { WaterPointsList } from "../components/features/calc/water-points-list.js";
import { GpxExportPanel } from "../components/features/gpx/gpx-export-panel.js";
import { ForecastDays } from "../components/features/meteo/forecast-days.js";
import { FreshnessNotice } from "../components/features/meteo/freshness-notice.js";
import { WeatherTimeline } from "../components/features/meteo/weather-timeline.js";
import { AdvisedRouteCard } from "../components/features/trail/advised-route-card.js";
import { BlockingConstraintsPanel } from "../components/features/trail/blocking-constraints-panel.js";
import { ItinerarySummary } from "../components/features/trail/itinerary-summary.js";
import { TrailMap } from "../components/features/trail/trail-map.js";
import { TrailStatusList } from "../components/features/trail/trail-status-list.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { Card } from "../components/ui/card.js";
import { EmptyState } from "../components/ui/empty-state.js";
import { Loader } from "../components/ui/loader.js";
import {
  ROUTE_TRAIL_RECHERCHE,
  construireRouteSentier,
} from "../constants/routes.constants.js";
import { useTrailSearch } from "../hooks/use-trail-search.hook.js";
import { useZoneForecast } from "../hooks/use-zone-forecast.hook.js";
import { normaliserVerdict } from "../utils/verdict-display.utils.js";
import styles from "./pages.module.css";
import {
  type TrailResultPageProps,
  extraireAlertesTrajet,
  extraireDonneesResultat,
  formaterArriveeReunion,
  versPointsEauCarte,
} from "../utils/trail-result.utils.js";

function BlocPrevisionsZone(props: {
  readonly zoneId: string;
  readonly nomZone: string;
}): JSX.Element | null {
  const { etat } = useZoneForecast(props.zoneId);
  if (etat.statut === "chargement") {
    return (
      <Loader label={`Chargement des prévisions pour ${props.nomZone}...`} />
    );
  }
  if (etat.statut === "erreur") {
    return (
      <AlertBanner
        tone="warning"
        title={`Prévisions indisponibles — ${props.nomZone}`}
      >
        {etat.message}
      </AlertBanner>
    );
  }
  return <ForecastDays zones={[etat.donnees]} />;
}

function BlocHorairesArrivee(props: {
  readonly trajet: Trajet;
}): JSX.Element | null {
  const temps = props.trajet.resultats?.temps;
  if (!temps) return null;
  const arrivee = formaterArriveeReunion(temps.heureArriveeEstimee);
  const hasAlerte = temps.arriveeApresCoucherSoleil || temps.arriveeApresMinuit;
  if (!arrivee && !hasAlerte) return null;
  return (
    <Card title="Horaires estimés">
      <div className={styles.stack}>
        {arrivee ? (
          <p className={styles.statusMessage}>
            Arrivée estimée : <strong>{arrivee}</strong>
          </p>
        ) : null}
        {temps.arriveeApresCoucherSoleil ? (
          <AlertBanner tone="warning">
            Arrivée prévue après le coucher du soleil : prévoyez un éclairage.
          </AlertBanner>
        ) : null}
        {temps.arriveeApresMinuit ? (
          <AlertBanner tone="warning">
            Arrivée prévue après minuit (le lendemain).
          </AlertBanner>
        ) : null}
      </div>
    </Card>
  );
}

function LienNavigation(props: {
  readonly chemin: string;
  readonly libelle: string;
  readonly inRouter: boolean;
}): JSX.Element {
  return props.inRouter ? (
    <Link to={props.chemin} className={styles.inlineLink}>
      {props.libelle}
    </Link>
  ) : (
    <a href={props.chemin} className={styles.inlineLink}>
      {props.libelle}
    </a>
  );
}

/** @complexityExemption Assemblage des sections détaillées du trajet (carte, météo, sécurité, GPX) */
function BlocDetailsTrajet(props: {
  readonly trajet: Trajet;
  readonly trajetConseille: Trajet | null;
  readonly passagesMeteo: unknown;
  readonly instant?: string;
  readonly isAjustement: boolean;
  readonly onAjuster: (remplaceId: string, remplacantId: string) => void;
}): JSX.Element {
  const { trajet } = props;
  const resultats = trajet.resultats;
  const pointsEauCarte = resultats?.pointsEau
    ? versPointsEauCarte(resultats.pointsEau.points)
    : [];
  const alertes = extraireAlertesTrajet(trajet);
  const verdict = normaliserVerdict(
    resultats?.verdict ?? (trajet as { verdict?: unknown }).verdict,
  );
  const zones = Array.isArray(trajet.zones) ? trajet.zones : [];
  const sentiers = Array.isArray(trajet.sentiers) ? trajet.sentiers : [];

  return (
    <>
      <section
        className={styles.stack}
        aria-labelledby="titre-trajet-choisi"
        data-testid="trajet-choisi"
      >
        <h2 id="titre-trajet-choisi" className={styles.sectionTitle}>
          Trajet choisi
        </h2>
        {Array.isArray(trajet.troncons) && trajet.troncons.length > 0 ? (
          <TrailMap trajet={trajet} pointsEau={pointsEauCarte} />
        ) : null}

        <ItinerarySummary
          trajet={trajet}
          isListeSentiersMasquee
          onAjuster={props.onAjuster}
          isAjustement={props.isAjustement}
        />

        <BlocHorairesArrivee trajet={trajet} />

        {verdict ? <VerdictCard verdict={verdict} /> : null}

        {resultats?.explicationVerdict ? (
          <ExplanationText
            explicationVerdict={resultats.explicationVerdict}
            explicationTrajetConseille={
              resultats.explicationTrajetConseille ??
              props.trajetConseille?.resultats?.explicationVerdict ??
              null
            }
          />
        ) : null}

        <TrailStatusList
          trajetChoisi={trajet}
          construireLienFiche={construireRouteSentier}
          sentiers={sentiers.length > 0 ? sentiers : undefined}
        />

        <ActiveAlerts alertes={alertes} titre="Alertes sur les sentiers" />

        <GpxExportPanel typeTrajet={trajet.type ?? "choisi"} />
      </section>

      <section className={styles.stack} aria-label="Météo et préparation">
        <WeatherTimeline
          passagesMeteo={props.passagesMeteo}
          instant={props.instant}
          allerRetour={trajet.typeSortie === "aller_retour"}
        />

        {zones.map((zone) => (
          <BlocPrevisionsZone
            key={zone.zoneId}
            zoneId={zone.zoneId}
            nomZone={zone.nomZone}
          />
        ))}

        {resultats?.indisponibilites &&
        resultats.indisponibilites.length > 0 ? (
          <FreshnessNotice indisponibilites={resultats.indisponibilites} />
        ) : null}

        {resultats?.quantites ? (
          <SuppliesPanel
            quantites={resultats.quantites}
            valeursParDefaut={resultats.valeursParDefaut}
          />
        ) : null}

        {resultats?.equipement ? (
          <EquipmentList equipement={resultats.equipement} />
        ) : null}

        {resultats?.pointsEau ? (
          <WaterPointsList pointsEau={resultats.pointsEau} />
        ) : null}
      </section>
    </>
  );
}

/**
 * Nature de l'alternative proche : une suggestion de trace (critères avec
 * `mode`) propose une trace, une recherche propose un parcours.
 *
 * @param criteres - Critères de la dernière demande, s'ils sont connus.
 * @returns `"trace"` ou `"parcours"`.
 */
function natureProche(criteres: unknown): "trace" | "parcours" {
  const mode = (criteres as { readonly mode?: unknown } | null)?.mode;
  return typeof mode === "string" ? "trace" : "parcours";
}

/**
 * Page de résultat d'une recherche ou suggestion d'itinéraire trail.
 *
 * @param props Propriétés optionnelles de compatibilité.
 * @returns Élément page résultat trail JSX.
 */
export function TrailResultPage(props: TrailResultPageProps = {}): JSX.Element {
  const inRouter = useInRouterContext();
  const { resultat, criteres, isAjustement, erreur, ajuster } =
    useTrailSearch();
  const [resultatInitial] = useState(resultat);
  const [utiliserProche, setUtiliserProche] = useState(false);
  const magasinMaj = resultat !== resultatInitial && resultat !== null;
  const donnees = extraireDonneesResultat(props, resultat, magasinMaj);
  const trajetAffiche =
    donnees.trajetChoisi ?? (utiliserProche ? donnees.parcoursProche : null);

  function handleAjuster(remplaceId: string, remplacantId: string): void {
    void ajuster({
      ...(criteres ?? {}),
      sentierRemplaceId: remplaceId,
      sentierRemplacantId: remplacantId,
    });
  }

  const hasContenu =
    trajetAffiche !== null ||
    donnees.contraintes.length > 0 ||
    donnees.trajetConseille !== null ||
    donnees.messageTrajetConseille !== null;

  return (
    <section className={styles.page} aria-label="Résultat trail">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Résultat de la recherche</h1>
      </header>

      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

      {!hasContenu ? (
        <EmptyState
          title="Aucun itinéraire calculé"
          message="Lancez une recherche ou une suggestion de trace pour afficher les résultats."
          action={
            <LienNavigation
              chemin={ROUTE_TRAIL_RECHERCHE}
              libelle="Aller à la recherche trail"
              inRouter={inRouter}
            />
          }
        />
      ) : null}

      {donnees.contraintes.length > 0 ? (
        <BlockingConstraintsPanel
          contraintes={donnees.contraintes}
          parcoursProche={donnees.parcoursProche}
          onUtiliserParcoursProche={() => setUtiliserProche(true)}
          nature={natureProche(criteres)}
        />
      ) : null}

      {trajetAffiche ? (
        <BlocDetailsTrajet
          trajet={trajetAffiche}
          trajetConseille={donnees.trajetConseille}
          passagesMeteo={donnees.passagesMeteo}
          instant={donnees.itineraire?.jour}
          isAjustement={isAjustement}
          onAjuster={handleAjuster}
        />
      ) : null}

      <AdvisedRouteCard
        trajetConseille={donnees.trajetConseille}
        messageIndisponibilite={donnees.messageTrajetConseille}
      />
    </section>
  );
}
