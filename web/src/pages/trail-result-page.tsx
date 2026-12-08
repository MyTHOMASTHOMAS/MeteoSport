/**
 * [WEB-PG-008] Résultat d'une recherche trail : carte, itinéraire, état des
 * sentiers, météo au passage, prévisions 3 jours des zones de l'itinéraire
 * (`WEB-FT-023`, `WEB-HK-011`), verdict, quantités, équipement, points d'eau,
 * alertes et export GPX (`SPEC-TRAIL-02..07`, `SPEC-CALC-01..07`, `SPEC-GPX-01..02`).
 * Ordre des blocs, onglets choisi / conseillé et validation fixe (`ECR-TRAIL-03`).
 *
 * @fileExemption Assemblage de l'écran détail : en-tête, deux onglets et leurs blocs (`WEB-PG-008`)
 * @packageDocumentation
 */
import { TYPE_SORTIE_ALLER_RETOUR } from '@meteosport/shared/constants/trail.constants.js';
import type { Trajet } from '@meteosport/shared/types/itinerary.types.js';
import { type JSX, type ReactNode, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';

import { ActiveAlerts } from '../components/features/alerts/active-alerts.js';
import { EquipmentList } from '../components/features/calc/equipment-list.js';
import { ExplanationText } from '../components/features/calc/explanation-text.js';
import { SuppliesPanel } from '../components/features/calc/supplies-panel.js';
import { VerdictCard } from '../components/features/calc/verdict-card.js';
import { WaterPointsList } from '../components/features/calc/water-points-list.js';
import { GpxExportPanel } from '../components/features/gpx/gpx-export-panel.js';
import { ForecastDays } from '../components/features/meteo/forecast-days.js';
import { FreshnessNotice } from '../components/features/meteo/freshness-notice.js';
import { WeatherTimeline } from '../components/features/meteo/weather-timeline.js';
import {
  AdvisedRouteCard,
  AvertissementConseilleARisque,
} from '../components/features/trail/advised-route-card.js';
import { BlockingConstraintsPanel } from '../components/features/trail/blocking-constraints-panel.js';
import { FullScreenMap } from '../components/features/trail/full-screen-map.js';
import { ItinerarySummary } from '../components/features/trail/itinerary-summary.js';
import { TrailMap } from '../components/features/trail/trail-map.js';
import {
  LIBELLE_POINT_CHOISI,
  type PointCriteres,
} from '../components/features/trail/trail-search-form.helper.js';
import { TrailStatusList } from '../components/features/trail/trail-status-list.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Card } from '../components/ui/card.js';
import { EmptyState } from '../components/ui/empty-state.js';
import { Loader } from '../components/ui/loader.js';
import { Tabs } from '../components/ui/tabs.js';
import { ROUTE_TRAIL_RECHERCHE, construireRouteSentier } from '../constants/routes.constants.js';
import { useTrailSearch } from '../hooks/use-trail-search.hook.js';
import { useZoneForecast } from '../hooks/use-zone-forecast.hook.js';
import { formaterHeurePassage } from '../components/features/trail/itinerary-summary.helper.js';
import { normaliserVerdict } from '../utils/verdict-display.utils.js';
import styles from './pages.module.css';
import {
  type TrailResultPageProps,
  extraireAlertesTrajet,
  extraireDonneesResultat,
  construirePassagesMeteo,
  formaterArriveeReunion,
  versPointsEauCarte,
} from '../utils/trail-result.utils.js';

function BlocPrevisionsZone(props: {
  readonly zoneId: string;
  readonly nomZone: string;
}): JSX.Element | null {
  const { etat } = useZoneForecast(props.zoneId);
  if (etat.statut === 'chargement') {
    return <Loader label={`Chargement des prévisions pour ${props.nomZone}...`} />;
  }
  if (etat.statut === 'erreur') {
    return (
      <AlertBanner tone="warning" title={`Prévisions indisponibles — ${props.nomZone}`}>
        {etat.message}
      </AlertBanner>
    );
  }
  return <ForecastDays zones={[etat.donnees]} />;
}

function BlocHorairesArrivee(props: { readonly trajet: Trajet }): JSX.Element | null {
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
          <AlertBanner tone="warning">Arrivée prévue après minuit (le lendemain).</AlertBanner>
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

/** Carte de l'itinéraire et son bouton plein écran (`ECR-TRAIL-04`). */
function BlocCarte(props: {
  readonly trajet: Trajet;
  readonly choisi: Trajet;
  readonly conseille: Trajet | null;
}): JSX.Element {
  const [isPleinEcran, setPleinEcran] = useState(false);
  const pointsEau = props.trajet.resultats?.pointsEau;
  return (
    <>
      <TrailMap
        trajet={props.trajet}
        pointsEau={pointsEau ? versPointsEauCarte(pointsEau.points) : []}
      />
      <Button type="button" variant="secondary" onClick={() => setPleinEcran(true)}>
        Plein écran
      </Button>
      {isPleinEcran ? (
        <FullScreenMap
          choisi={props.choisi}
          conseille={props.conseille}
          pointsEau={pointsEau}
          onClose={() => setPleinEcran(false)}
        />
      ) : null}
    </>
  );
}

/** @complexityExemption Assemblage des sections détaillées du trajet (carte, verdict, sentiers, météo) */
function BlocTrajet(props: {
  readonly trajet: Trajet;
  readonly trajetConseille?: Trajet | null;
  /** Trajet choisi, quand le bloc détaille le trajet conseillé. */
  readonly trajetChoisi?: Trajet;
  readonly isAjustement?: boolean;
  readonly onAjuster?: (remplaceId: string, remplacantId: string) => void;
}): JSX.Element {
  const { trajet } = props;
  const resultats = trajet.resultats;
  const verdict = normaliserVerdict(
    resultats?.verdict ?? (trajet as { verdict?: unknown }).verdict,
  );
  const sentiers = Array.isArray(trajet.sentiers) ? trajet.sentiers : [];

  return (
    <>
      {Array.isArray(trajet.troncons) && trajet.troncons.length > 0 ? (
        <BlocCarte
          trajet={trajet}
          choisi={props.trajetChoisi ?? trajet}
          conseille={props.trajetChoisi ? trajet : (props.trajetConseille ?? null)}
        />
      ) : null}

      {verdict ? <VerdictCard verdict={verdict} /> : null}

      {resultats?.explicationVerdict ? (
        <details className={styles.details}>
          <summary>Pourquoi ?</summary>
          <ExplanationText
            explicationVerdict={resultats.explicationVerdict}
            explicationTrajetConseille={
              resultats.explicationTrajetConseille ??
              props.trajetConseille?.resultats?.explicationVerdict ??
              null
            }
          />
        </details>
      ) : null}

      <ItinerarySummary
        trajet={trajet}
        isListeSentiersMasquee
        onAjuster={props.onAjuster}
        isAjustement={props.isAjustement}
      />

      <BlocHorairesArrivee trajet={trajet} />

      <TrailStatusList
        trajetChoisi={trajet}
        construireLienFiche={construireRouteSentier}
        sentiers={sentiers.length > 0 ? sentiers : undefined}
      />

      <ActiveAlerts alertes={extraireAlertesTrajet(trajet)} titre="Alertes sur les sentiers" />
    </>
  );
}

/** Météo au passage, à emporter, points d'eau et prévisions des zones. */
function BlocPreparation(props: {
  readonly trajet: Trajet;
  readonly passagesMeteo: unknown;
  readonly instant?: string;
}): JSX.Element {
  const resultats = props.trajet.resultats;
  const zones = Array.isArray(props.trajet.zones) ? props.trajet.zones : [];

  return (
    <section className={styles.stack} aria-label="Météo et préparation">
      <WeatherTimeline
        passagesMeteo={props.passagesMeteo}
        instant={props.instant}
        allerRetour={props.trajet.typeSortie === TYPE_SORTIE_ALLER_RETOUR}
      />

      {resultats?.quantites ? (
        <SuppliesPanel
          quantites={resultats.quantites}
          valeursParDefaut={resultats.valeursParDefaut}
        />
      ) : null}

      {resultats?.equipement ? <EquipmentList equipement={resultats.equipement} /> : null}

      {resultats?.pointsEau ? <WaterPointsList pointsEau={resultats.pointsEau} /> : null}

      {resultats?.indisponibilites && resultats.indisponibilites.length > 0 ? (
        <FreshnessNotice indisponibilites={resultats.indisponibilites} />
      ) : null}

      {zones.map((zone) => (
        <BlocPrevisionsZone key={zone.zoneId} zoneId={zone.zoneId} nomZone={zone.nomZone} />
      ))}
    </section>
  );
}

/** Trajet affiché en premier : ses blocs, le résumé du conseillé puis la préparation. */
function VueTrajetChoisi(props: {
  readonly trajet: Trajet;
  readonly trajetConseille: Trajet | null;
  readonly passagesMeteo: unknown;
  readonly instant?: string;
  readonly isAjustement: boolean;
  readonly onAjuster: (remplaceId: string, remplacantId: string) => void;
  readonly conseille: ReactNode;
}): JSX.Element {
  return (
    <div className={styles.stack}>
      <section
        className={styles.stack}
        aria-labelledby="titre-trajet-choisi"
        data-testid="trajet-choisi"
      >
        <h2 id="titre-trajet-choisi" className={styles.sectionTitle}>
          Trajet choisi
        </h2>
        <BlocTrajet
          trajet={props.trajet}
          trajetConseille={props.trajetConseille}
          isAjustement={props.isAjustement}
          onAjuster={props.onAjuster}
        />
      </section>
      {props.conseille}
      <BlocPreparation
        trajet={props.trajet}
        passagesMeteo={props.passagesMeteo}
        instant={props.instant}
      />
    </div>
  );
}

/** Onglet du trajet conseillé : mêmes blocs, sans ajustement (`CASE-TRAIL-72`). */
function VueTrajetConseille(props: {
  readonly trajet: Trajet;
  readonly trajetChoisi: Trajet;
  readonly instant?: string;
  readonly onRetour: () => void;
}): JSX.Element {
  return (
    <section
      className={styles.stack}
      aria-label="Détail du trajet conseillé"
      data-testid="detail-trajet-conseille"
    >
      <AvertissementConseilleARisque trajet={props.trajet} />
      <BlocTrajet trajet={props.trajet} trajetChoisi={props.trajetChoisi} />
      <BlocPreparation
        trajet={props.trajet}
        passagesMeteo={construirePassagesMeteo(props.trajet, null)}
        instant={props.instant}
      />
      <Button type="button" variant="secondary" onClick={props.onRetour}>
        Retour au trajet choisi
      </Button>
    </section>
  );
}

/**
 * Onglets « choisi / conseillé » (quand un trajet conseillé existe), puis la
 * validation du trajet de l'onglet actif, fixée en bas de l'écran.
 *
 * @complexityExemption Bascule des deux onglets et de leurs actions de validation
 */
function EcranTrajet(props: {
  readonly trajet: Trajet;
  readonly trajetConseille: Trajet | null;
  readonly messageConseille: string | null;
  readonly passagesMeteo: unknown;
  readonly instant?: string;
  readonly isAjustement: boolean;
  readonly onAjuster: (remplaceId: string, remplacantId: string) => void;
}): JSX.Element {
  const [onglet, setOnglet] = useState('choisi');
  const conseille = props.trajetConseille;
  const isConseilleActif = conseille !== null && onglet === 'conseille';
  const trajetActif = isConseilleActif ? conseille : props.trajet;
  const choisi = (
    <VueTrajetChoisi
      trajet={props.trajet}
      trajetConseille={conseille}
      passagesMeteo={props.passagesMeteo}
      instant={props.instant}
      isAjustement={props.isAjustement}
      onAjuster={props.onAjuster}
      conseille={
        <AdvisedRouteCard
          trajetConseille={conseille}
          messageIndisponibilite={props.messageConseille}
          onVoirDetail={() => setOnglet('conseille')}
        />
      }
    />
  );

  return (
    <>
      {conseille === null ? (
        choisi
      ) : (
        <Tabs
          ariaLabel="Trajet affiché"
          activeId={onglet}
          onChange={setOnglet}
          items={[
            { id: 'choisi', label: 'Trajet choisi', content: choisi },
            {
              id: 'conseille',
              label: 'Trajet conseillé',
              content: (
                <VueTrajetConseille
                  trajet={conseille}
                  trajetChoisi={props.trajet}
                  instant={props.instant}
                  onRetour={() => setOnglet('choisi')}
                />
              ),
            },
          ]}
        />
      )}
      <GpxExportPanel key={trajetActif.type} typeTrajet={trajetActif.type} isCollant />
    </>
  );
}

/** Titre « départ → arrivée », heure de départ, type de sortie et retour aux critères. */
function EnTete(props: {
  readonly criteres: unknown;
  readonly trajet: Trajet | null;
  readonly inRouter: boolean;
}): JSX.Element {
  const criteres = props.criteres as {
    readonly depart?: PointCriteres;
    readonly arrivee?: PointCriteres;
  } | null;
  const lieux = [criteres?.depart, criteres?.arrivee]
    .map((point) => point && (point.nom ?? (point.latitude && LIBELLE_POINT_CHOISI)))
    .filter(Boolean);
  const heure = formaterHeurePassage(props.trajet?.resultats?.temps?.heureDepart ?? null);
  const sortie =
    props.trajet?.typeSortie === TYPE_SORTIE_ALLER_RETOUR ? 'aller-retour' : 'aller simple';

  return (
    <header className={styles.pageHeader}>
      <h1 className={styles.pageTitle}>
        {lieux.length === 2 ? lieux.join(' → ') : 'Résultat de la recherche'}
      </h1>
      {props.trajet ? (
        <p className={styles.pageSubtitle}>{heure ? `départ ${heure} · ${sortie}` : sortie}</p>
      ) : null}
      {props.trajet ? (
        <LienNavigation
          chemin={ROUTE_TRAIL_RECHERCHE}
          libelle="Modifier"
          inRouter={props.inRouter}
        />
      ) : null}
    </header>
  );
}

/**
 * Nature de l'alternative proche : une suggestion de trace (critères avec
 * `mode`) propose une trace, une recherche propose un parcours.
 *
 * @param criteres - Critères de la dernière demande, s'ils sont connus.
 * @returns `"trace"` ou `"parcours"`.
 */
function natureProche(criteres: unknown): 'trace' | 'parcours' {
  const mode = (criteres as { readonly mode?: unknown } | null)?.mode;
  return typeof mode === 'string' ? 'trace' : 'parcours';
}

/**
 * Page de résultat d'une recherche ou suggestion d'itinéraire trail.
 *
 * @param props Propriétés optionnelles de compatibilité.
 * @returns Élément page résultat trail JSX.
 */
export function TrailResultPage(props: TrailResultPageProps = {}): JSX.Element {
  const inRouter = useInRouterContext();
  const { resultat, criteres, isAjustement, erreur, ajuster } = useTrailSearch();
  const [resultatInitial] = useState(resultat);
  const [utiliserProche, setUtiliserProche] = useState(false);
  const magasinMaj = resultat !== resultatInitial && resultat !== null;
  const donnees = extraireDonneesResultat(props, resultat, magasinMaj);
  const trajetAffiche = donnees.trajetChoisi ?? (utiliserProche ? donnees.parcoursProche : null);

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
      <EnTete criteres={criteres} trajet={trajetAffiche} inRouter={inRouter} />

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
        <EcranTrajet
          trajet={trajetAffiche}
          trajetConseille={donnees.trajetConseille}
          messageConseille={donnees.messageTrajetConseille}
          passagesMeteo={donnees.passagesMeteo}
          instant={donnees.itineraire?.jour}
          isAjustement={isAjustement}
          onAjuster={handleAjuster}
        />
      ) : (
        <AdvisedRouteCard
          trajetConseille={donnees.trajetConseille}
          messageIndisponibilite={donnees.messageTrajetConseille}
        />
      )}
    </section>
  );
}
