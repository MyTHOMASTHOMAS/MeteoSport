/**
 * [WEB-PG-010] Page d'un sentier : cotation, état, points d'eau, alertes en
 * cours (`SPEC-TRAIL-08`, `REQ-026`, `R-08`, `R-09`).
 *
 * @packageDocumentation
 */
import { AVERTISSEMENT_POINTS_EAU } from "@meteosport/shared/schemas/assessment.schema.js";
import type {
  AlerteAffichee,
  PageSentier,
} from "@meteosport/shared/types/referential.types.js";
import type { JSX } from "react";
import { Link, useInRouterContext, useParams } from "react-router-dom";

import { ActiveAlerts } from "../components/features/alerts/active-alerts.js";
import { WaterPointsList } from "../components/features/calc/water-points-list.js";
import { TrailMap } from "../components/features/trail/trail-map.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { Badge, type BadgeTone } from "../components/ui/badge.js";
import { Button } from "../components/ui/button.js";
import { Card } from "../components/ui/card.js";
import { Loader } from "../components/ui/loader.js";
import { ROUTE_TRAIL_RECHERCHE } from "../constants/routes.constants.js";
import { useTrailPage } from "../hooks/use-trail-page.hook.js";
import { formaterDateDonnee } from "../utils/freshness-display.utils.js";
import { versPointsEauCarte } from "../utils/trail-result.utils.js";
import styles from "./pages.module.css";

/** Propriétés optionnelles de {@link TrailPage}. */
export interface TrailPageProps {
  /** Identifiant de sentier explicite (utile hors routeur). */
  readonly sentierId?: string;
  /** Compatibilité d'injection de composant d'alertes pour les tests. */
  readonly ActiveAlerts?: unknown;
  /** Alias d'injection de composant d'alertes pour les tests. */
  readonly activeAlerts?: unknown;
}

function tonEtatSentier(etat: string): BadgeTone {
  if (etat === "ouvert") {
    return "success";
  }
  if (etat === "ferme" || etat === "desactive") {
    return "danger";
  }
  return "warning";
}

function libelleEtatSentier(etat: string): string {
  if (etat === "ouvert") {
    return "Ouvert";
  }
  if (etat === "ferme") {
    return "Fermé";
  }
  if (etat === "desactive") {
    return "Désactivé";
  }
  return "État inconnu";
}

function premierTexte(
  obj: Readonly<Record<string, unknown>>,
  cles: readonly string[],
): string {
  for (const cle of cles) {
    const val = obj[cle];
    if (typeof val === "string" && val.length > 0) {
      return val;
    }
  }
  return "";
}

function extraireAlertesSentier(
  donnees: PageSentier,
): readonly AlerteAffichee[] {
  const source = Array.isArray(donnees.alertes)
    ? donnees.alertes
    : (donnees as unknown as { alertesEnCours?: readonly unknown[] })
        .alertesEnCours;
  if (!Array.isArray(source)) {
    return [];
  }
  const clesTexte = ["contenu", "titre", "texte", "message", "libelle"];
  return source.map((item, idx) => {
    const obj = item as Readonly<Record<string, unknown>>;
    return {
      id: typeof obj.id === "string" ? obj.id : `alerte-${idx}`,
      contenu: premierTexte(obj, clesTexte),
      debut: typeof obj.debut === "string" ? obj.debut : "",
      expireLe: typeof obj.expireLe === "string" ? obj.expireLe : null,
    };
  });
}

function TrailPageContenu(props: { readonly sentierId?: string }): JSX.Element {
  const inRouter = useInRouterContext();
  const { etat, recharger } = useTrailPage(props.sentierId);

  if (etat.statut === "chargement") {
    return <Loader label="Chargement de la fiche sentier..." />;
  }

  if (etat.statut === "erreur") {
    return (
      <section className={styles.page} aria-label="Erreur fiche sentier">
        <AlertBanner tone="danger" title="Impossible de charger le sentier">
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
  const alertes = extraireAlertesSentier(donnees);
  const pointsEau = Array.isArray(donnees.pointsEau) ? donnees.pointsEau : [];
  const dateEtat = donnees.etat?.miseAJour
    ? formaterDateDonnee(donnees.etat.miseAJour)
    : null;

  return (
    <section className={styles.page} aria-label={`Sentier ${donnees.nom}`}>
      <header className={styles.pageHeader}>
        <div className={styles.actionsRow}>
          <h1 className={styles.pageTitle}>{donnees.nom}</h1>
          {donnees.etat ? (
            <Badge tone={tonEtatSentier(donnees.etat.etat)}>
              {libelleEtatSentier(donnees.etat.etat)}
            </Badge>
          ) : null}
        </div>
        {dateEtat ? (
          <p className={styles.pageSubtitle}>État mis à jour : {dateEtat}</p>
        ) : null}
      </header>

      <Card title="Caractéristiques du sentier">
        <div className={styles.stack}>
          <p className={styles.statusMessage}>
            Cotation officielle :{" "}
            <strong>{donnees.cotation ?? "Non renseignée"}</strong>
          </p>
          <p className={styles.statusMessage}>
            Longueur : {(donnees.longueur / 1000).toFixed(2)} km · D+ :{" "}
            {Math.round(donnees.denivelePositif)} m · D- :{" "}
            {Math.round(donnees.deniveleNegatif)} m
          </p>
        </div>
      </Card>

      <ActiveAlerts alertes={alertes} titre="Alertes en cours" />

      {donnees.trace ? (
        <TrailMap
          troncons={[
            {
              ordre: 0,
              sentierId: donnees.id,
              sens: "aller",
              longueurM: donnees.longueur,
              denivelePositifM: donnees.denivelePositif,
              deniveleNegatifM: donnees.deniveleNegatif,
              altitudeConnue: true,
              heurePassage: null,
              dureeMinutes: null,
              meteo: {
                zoneId: null,
                nomZone: null,
                creneauIso: null,
                disponible: false,
                temperatureC: null,
                pluieMm: null,
                ventMoyenKmh: null,
                rafalesKmh: null,
                ensoleillement: null,
                dateDonnee: null,
                motifIndisponibilite: "hors_zone",
              },
              trace: donnees.trace,
            },
          ]}
          pointsEau={versPointsEauCarte(pointsEau)}
        />
      ) : null}

      <WaterPointsList
        pointsEau={{
          sourceDisponible: true,
          points: pointsEau,
          dateSource: null,
          avertissement: AVERTISSEMENT_POINTS_EAU,
          message:
            pointsEau.length === 0
              ? `Aucun point d'eau recensé sur ${donnees.nom}.`
              : null,
        }}
      />

      <div className={styles.actionsRow}>
        {inRouter ? (
          <Link to={ROUTE_TRAIL_RECHERCHE} className={styles.inlineLink}>
            Rechercher un itinéraire
          </Link>
        ) : (
          <a href={ROUTE_TRAIL_RECHERCHE} className={styles.inlineLink}>
            Rechercher un itinéraire
          </a>
        )}
      </div>
    </section>
  );
}

function TrailPageRouteur(props: TrailPageProps): JSX.Element {
  const params = useParams();
  return <TrailPageContenu sentierId={props.sentierId ?? params.id} />;
}

/**
 * Page détaillée d'un sentier : cotation, état, points d'eau et alertes en cours.
 *
 * @param props Propriétés optionnelles de la page sentier.
 * @returns Élément page sentier JSX.
 */
export function TrailPage(props: TrailPageProps = {}): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <TrailPageRouteur {...props} />;
  }
  return <TrailPageContenu sentierId={props.sentierId} />;
}
