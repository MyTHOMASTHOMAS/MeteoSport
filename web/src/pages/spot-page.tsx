/**
 * [WEB-PG-012] Page d'un spot de pêche : prévisions, données marines, alertes
 * et invitation réglementaire du littoral (`SPEC-PECHE-03`, `REQ-027`,
 * `SPEC-METEO-06`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';
import { Link, useInRouterContext, useParams } from 'react-router-dom';

import { ActiveAlerts } from '../components/features/alerts/active-alerts.js';
import { CoastalRegulationNotice } from '../components/features/alerts/coastal-regulation-notice.js';
import { SpotForecast } from '../components/features/peche/spot-forecast.js';
import { SlotConditions, SpotLocation } from '../components/features/peche/spot-overview.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Loader } from '../components/ui/loader.js';
import { ROUTE_PECHE } from '../constants/routes.constants.js';
import { useFishing } from '../hooks/use-fishing.hook.js';
import { useSpotPage } from '../hooks/use-spot-page.hook.js';
import styles from './pages.module.css';

/** Propriétés optionnelles de {@link SpotPage}. */
export interface SpotPageProps {
  /** Identifiant de spot explicite (utile hors routeur). */
  readonly spotId?: string;
}

function SpotPageContenu(props: { readonly spotId?: string }): JSX.Element {
  const inRouter = useInRouterContext();
  const { etat, recharger } = useSpotPage(props.spotId);
  const { demande, recommandation } = useFishing();

  if (etat.statut === 'chargement') {
    return <Loader label="Chargement de la fiche spot..." />;
  }

  if (etat.statut === 'erreur') {
    return (
      <section className={styles.page} aria-label="Erreur fiche spot">
        <AlertBanner tone="danger" title="Impossible de charger le spot">
          <p>{etat.message}</p>
        </AlertBanner>
        <div className={styles.actionsRow}>
          <Button
            onClick={() => {
              void recharger();
            }}
          >
            Réessayer
          </Button>
        </div>
      </section>
    );
  }

  const donnees = etat.donnees;
  const recommande = recommandation?.spots.find((spot) => spot.id === donnees.id) ?? null;

  return (
    <section className={styles.page} aria-label={`Spot ${donnees.nom}`} data-testid="spot-page">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>{donnees.nom}</h1>
        {donnees.commune ? (
          <p className={styles.pageSubtitle}>Commune : {donnees.commune}</p>
        ) : null}
      </header>

      <ActiveAlerts alertes={donnees.alertes} titre="Alertes en cours" />

      {donnees.invitationReglementationLocale ? (
        <AlertBanner tone="info" title="Réglementation locale">
          {donnees.invitationReglementationLocale}
        </AlertBanner>
      ) : (
        <CoastalRegulationNotice />
      )}

      <SpotLocation
        nom={donnees.nom}
        position={donnees.position}
        distanceKm={recommande?.distanceKm ?? null}
        depart={demande?.depart.libelle ?? null}
      />

      {recommandation && recommande ? (
        <SlotConditions
          spot={recommande}
          debutIso={recommandation.creneau.debutIso}
          finIso={recommandation.creneau.finIso}
        />
      ) : null}

      <SpotForecast previsions={donnees.previsions} />

      <div className={styles.actionsRow}>
        <Button
          variant="secondary"
          onClick={() => {
            void recharger();
          }}
        >
          Actualiser les prévisions
        </Button>
        {inRouter ? (
          <Link to={ROUTE_PECHE} className={styles.inlineLink}>
            Retour aux recommandations pêche
          </Link>
        ) : (
          <a href={ROUTE_PECHE} className={styles.inlineLink}>
            Retour aux recommandations pêche
          </a>
        )}
      </div>
    </section>
  );
}

function SpotPageRouteur(props: SpotPageProps): JSX.Element {
  const params = useParams();
  return <SpotPageContenu spotId={props.spotId ?? params.id} />;
}

/**
 * Page détaillée d'un spot de pêche.
 *
 * @param props Propriétés optionnelles de la page spot.
 * @returns Élément page spot JSX.
 */
export function SpotPage(props: SpotPageProps = {}): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <SpotPageRouteur {...props} />;
  }
  return <SpotPageContenu spotId={props.spotId} />;
}
