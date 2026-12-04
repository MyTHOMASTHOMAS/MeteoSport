/**
 * [WEB-PG-012] Page d'un spot de pêche : prévisions, données marines, alertes
 * et invitation réglementaire du littoral (`SPEC-PECHE-03`, `REQ-027`,
 * `SPEC-METEO-06`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { PrevisionsSpot } from "@meteosport/shared/types/fishing.types.js";
import type {
  AlerteAffichee,
  PageSpot,
} from "@meteosport/shared/types/referential.types.js";
import type { JSX } from "react";
import { Link, useInRouterContext, useParams } from "react-router-dom";

import { ActiveAlerts } from "../components/features/alerts/active-alerts.js";
import { CoastalRegulationNotice } from "../components/features/alerts/coastal-regulation-notice.js";
import {
  FreshnessNotice,
  type InfoFraicheurSecteur,
} from "../components/features/meteo/freshness-notice.js";
import { SpotForecast } from "../components/features/peche/spot-forecast.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { Button } from "../components/ui/button.js";
import { Card } from "../components/ui/card.js";
import { Loader } from "../components/ui/loader.js";
import { ROUTE_PECHE } from "../constants/routes.constants.js";
import { useSpotPage } from "../hooks/use-spot-page.hook.js";
import styles from "./pages.module.css";

/** Propriétés optionnelles de {@link SpotPage}. */
export interface SpotPageProps {
  /** Identifiant de spot explicite (utile hors routeur). */
  readonly spotId?: string;
}

function asRecord(val: unknown): Readonly<Record<string, unknown>> | null {
  return typeof val === "object" && val !== null
    ? (val as Readonly<Record<string, unknown>>)
    : null;
}

/** @complexityExemption Extraction des champs de fraîcheur depuis les différents formats de secteur */
function extraireInfoSecteur(
  brut: unknown,
  elementDefaut: string,
): InfoFraicheurSecteur | null {
  const obj = asRecord(brut);
  if (!obj) {
    return null;
  }
  const element =
    (typeof obj.element === "string" && obj.element) ||
    (typeof obj.zone === "string" && obj.zone) ||
    elementDefaut;
  return {
    element,
    dateMiseAJour:
      typeof obj.dateMiseAJour === "string" ? obj.dateMiseAJour : null,
    dateReception:
      typeof obj.dateReception === "string" ? obj.dateReception : null,
    panne: Boolean(obj.panne),
    indisponible: Boolean(obj.indisponible),
    messagePanne:
      typeof obj.message === "string" && (obj.panne || obj.indisponible)
        ? obj.message
        : null,
  };
}

function extraireInfosFraicheur(
  donnees: PageSpot,
): readonly InfoFraicheurSecteur[] {
  const brut = donnees as unknown as Readonly<Record<string, unknown>>;
  const nomZone = typeof brut.nomZone === "string" ? brut.nomZone : donnees.nom;
  const candidats = [
    extraireInfoSecteur(brut.previsions, nomZone),
    extraireInfoSecteur(brut.donneesMarines, donnees.nom),
    extraireInfoSecteur(brut.vigilances, nomZone),
  ];
  return candidats.filter((c): c is InfoFraicheurSecteur => c !== null);
}

function extrairePrevisionsSpot(donnees: PageSpot): PrevisionsSpot | null {
  const brut = donnees as unknown as Readonly<Record<string, unknown>>;
  if (brut.marines && (brut.meteo || brut.indisponibiliteMeteo)) {
    return brut as unknown as PrevisionsSpot;
  }
  return null;
}

function extraireAlertesSpot(donnees: PageSpot): readonly AlerteAffichee[] {
  return Array.isArray(donnees.alertes) ? donnees.alertes : [];
}

function SpotPageContenu(props: { readonly spotId?: string }): JSX.Element {
  const inRouter = useInRouterContext();
  const { etat, recharger } = useSpotPage(props.spotId);

  if (etat.statut === "chargement") {
    return <Loader label="Chargement de la fiche spot..." />;
  }

  if (etat.statut === "erreur") {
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
  const previsionsSpot = extrairePrevisionsSpot(donnees);
  const infosFraicheur = extraireInfosFraicheur(donnees);
  const alertes = extraireAlertesSpot(donnees);

  return (
    <section
      className={styles.page}
      aria-label={`Spot ${donnees.nom}`}
      data-testid="spot-page"
    >
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>{donnees.nom}</h1>
        {donnees.commune ? (
          <p className={styles.pageSubtitle}>Commune : {donnees.commune}</p>
        ) : null}
      </header>

      {donnees.invitationReglementationLocale ? (
        <AlertBanner tone="info" title="Réglementation locale">
          {donnees.invitationReglementationLocale}
        </AlertBanner>
      ) : (
        <CoastalRegulationNotice />
      )}

      <ActiveAlerts alertes={alertes} titre="Alertes en cours" />

      {previsionsSpot ? <SpotForecast previsions={previsionsSpot} /> : null}

      {infosFraicheur.length > 0 ? (
        <FreshnessNotice infos={infosFraicheur} />
      ) : null}

      {!previsionsSpot && infosFraicheur.length === 0 ? (
        <Card title="Localisation du spot">
          <p className={styles.statusMessage}>
            Position : {donnees.position?.lat ?? "—"},{" "}
            {donnees.position?.lon ?? "—"}
          </p>
        </Card>
      ) : null}

      <div className={styles.actionsRow}>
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
