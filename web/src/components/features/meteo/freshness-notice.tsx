/**
 * [WEB-FT-024] Date de mise à jour et message d'indisponibilité ou de péremption
 * par secteur nommé (`SPEC-METEO-06`, `REQ-103`, `REQ-104`).
 *
 * @packageDocumentation
 */
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";
import type { JSX } from "react";

import {
  formaterDateDonnee,
  presenterFraicheur,
  presenterIndisponibilite,
} from "../../../utils/freshness-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Card } from "../../ui/card.js";
import styles from "./meteo-features.module.css";

/** Information de fraîcheur générique rattachée à un élément nommé. */
export interface InfoFraicheurSecteur {
  readonly element: string;
  readonly dateMiseAJour?: string | null;
  readonly dateReception?: string | null;
  readonly typeHorodatage?: "mise_a_jour" | "reception" | null;
  readonly panne?: boolean;
  readonly indisponible?: boolean;
  readonly messagePanne?: string | null;
  readonly messageIndisponible?: string | null;
}

/** Propriétés du composant {@link FreshnessNotice}. */
export interface FreshnessNoticeProps {
  /** Liste structurée d'informations de fraîcheur par secteur. */
  readonly infos?: readonly InfoFraicheurSecteur[];
  /** Indisponibilités par secteur retournées par l'API. */
  readonly indisponibilites?: readonly IndisponibiliteSecteur[];
  /** État de fraîcheur global d'un élément nommé. */
  readonly fraicheur?: Fraicheur;
  /** Nom explicite de l'élément rattaché à `fraicheur`. */
  readonly nomElement?: string;
}

function formaterDateIsoSimple(
  iso: string,
  nature: "producteur" | "reception",
): string {
  return formaterDateDonnee({ date: iso, nature }) ?? iso;
}

function construireDateInfo(info: InfoFraicheurSecteur): string | null {
  if (info.dateMiseAJour) {
    return formaterDateIsoSimple(info.dateMiseAJour, "producteur");
  }
  if (info.dateReception) {
    return formaterDateIsoSimple(info.dateReception, "reception");
  }
  return null;
}

/**
 * Affiche la fraîcheur des données et les messages de panne ou d'indisponibilité
 * en nommant explicitement chaque secteur concerné.
 *
 * @param props Propriétés de fraîcheur et d'indisponibilité.
 * @returns Élément JSX ou `null` si aucune information n'est fournie.
 */
export function FreshnessNotice(
  props: FreshnessNoticeProps,
): JSX.Element | null {
  const infos = props.infos ?? [];
  const indisponibilites = props.indisponibilites ?? [];
  const hasGlobal = Boolean(props.fraicheur);

  if (infos.length === 0 && indisponibilites.length === 0 && !hasGlobal) {
    return null;
  }

  const globalPres = props.fraicheur
    ? presenterFraicheur(props.fraicheur)
    : null;

  return (
    <Card title="Fraîcheur et disponibilité des données">
      <div className={styles.section} data-testid="freshness-notice">
        {globalPres ? (
          <div className={styles.itemCard} data-testid="freshness-global">
            <p className={styles.itemTitle}>
              {props.nomElement ? `${props.nomElement} — ` : ""}
              {globalPres.libelleEtat}
            </p>
            {globalPres.dateFormatee ? (
              <p className={styles.metaText}>{globalPres.dateFormatee}</p>
            ) : null}
          </div>
        ) : null}

        {indisponibilites.map((indispo, index) => {
          const pres = presenterIndisponibilite(indispo);
          return (
            <AlertBanner
              key={`indispo-${indispo.typeDonnee}-${index}`}
              tone="warning"
              title={pres.nomSecteur}
            >
              <div data-testid={`freshness-indispo-${index}`}>
                <p className={styles.metaText}>{pres.message}</p>
                {pres.derniereDonneeFormatee ? (
                  <p className={styles.metaText}>
                    Dernière donnée connue : {pres.derniereDonneeFormatee}
                  </p>
                ) : null}
              </div>
            </AlertBanner>
          );
        })}

        {infos.map((info, index) => {
          const dateTexte = construireDateInfo(info);
          const hasAlerte = Boolean(info.panne || info.indisponible);
          return (
            <div
              key={`info-${info.element}-${index}`}
              className={styles.itemCard}
              data-testid={`freshness-info-${index}`}
            >
              <p className={styles.itemTitle}>{info.element}</p>
              {dateTexte ? (
                <p className={styles.metaText}>{dateTexte}</p>
              ) : null}
              {hasAlerte && info.messagePanne ? (
                <AlertBanner tone="warning">{info.messagePanne}</AlertBanner>
              ) : null}
              {hasAlerte && info.messageIndisponible ? (
                <AlertBanner tone="warning">
                  {info.messageIndisponible}
                </AlertBanner>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
