/**
 * [WEB-FT-023] Prévisions météo heure par heure et par jour sur 3 jours
 * (`SPEC-METEO-03`, `SPEC-METEO-06`, `R-07`, `REQ-104`).
 *
 * @packageDocumentation
 */
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import { useState, type JSX } from "react";

import {
  formaterDateDonnee,
  presenterFraicheur,
} from "../../../utils/freshness-display.utils.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Card } from "../../ui/card.js";
import { EmptyState } from "../../ui/empty-state.js";
import styles from "./meteo-features.module.css";

/** Créneau horaire compatible avec le schéma API et les vues locales. */
export interface CreneauPrevisionAffiche {
  readonly heure?: number;
  readonly heureLocale?: number;
  readonly debutIso?: string;
  readonly indisponible?: boolean;
  readonly disponible?: boolean;
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
}

/** Synthèse journalière affichée. */
export interface SyntheseJourAffichee {
  readonly premiereHeure: number | null;
  readonly temperatureMinC: number | null;
  readonly temperatureMaxC: number | null;
  readonly pluieTotaleMm: number | null;
  readonly ventMoyenMaxKmh: number | null;
  readonly rafalesMaxKmh: number | null;
  readonly partielle: boolean;
}

/** Jour de prévisions sur 3 jours. */
export interface JourPrevisionsAffiche {
  readonly date: string;
  readonly libelle?: string;
  readonly heures: readonly CreneauPrevisionAffiche[];
  readonly synthese: SyntheseJourAffichee;
}

/** Prévisions d'une zone sur 3 jours. */
export interface ZonePrevisionsAffichee {
  readonly zoneId: string;
  readonly nom?: string;
  readonly nomZone?: string;
  readonly dateMiseAJour?: string;
  readonly fraicheur?: Fraicheur;
  readonly jours: readonly JourPrevisionsAffiche[];
  readonly message?: string | null;
}

/** Propriétés du composant {@link ForecastDays}. */
export interface ForecastDaysProps {
  /** Prévisions disponibles par zone météo. */
  readonly zones: readonly ZonePrevisionsAffichee[];
  /** Instant de référence de la consultation. */
  readonly instant?: string;
  /** Mode d'affichage initial (`horaire` ou `jour`). */
  readonly vueInitiale?: "horaire" | "jour";
}

function formatMesure(valeur: number | null, unite: string): string {
  if (valeur === null) {
    return "Indisponible";
  }
  return unite ? `${valeur} ${unite}` : String(valeur);
}

function obtenirHeureCreneau(creneau: CreneauPrevisionAffiche): number {
  return creneau.heureLocale ?? creneau.heure ?? 0;
}

function estCreneauIndisponible(creneau: CreneauPrevisionAffiche): boolean {
  return creneau.indisponible === true || creneau.disponible === false;
}

function obtenirDateMajZone(zone: ZonePrevisionsAffichee): string | null {
  if (zone.fraicheur) {
    return presenterFraicheur(zone.fraicheur).dateFormatee;
  }
  if (zone.dateMiseAJour) {
    return formaterDateDonnee({
      date: zone.dateMiseAJour,
      nature: "producteur",
    });
  }
  return null;
}

function libelleJour(jour: JourPrevisionsAffiche, index: number): string {
  if (jour.libelle) {
    return jour.libelle;
  }
  if (index === 0) {
    return "aujourd'hui";
  }
  if (index === 1) {
    return "demain";
  }
  return "après-demain";
}

function renderVueHoraire(jour: JourPrevisionsAffiche): JSX.Element {
  return (
    <ul className={styles.list}>
      {jour.heures.map((c) => {
        const heure = obtenirHeureCreneau(c);
        const hh = `${String(heure).padStart(2, "0")}:00`;
        const indispo = estCreneauIndisponible(c);
        return (
          <li key={hh} className={styles.itemCard}>
            <div className={styles.headerRow}>
              <span className={styles.itemTitle}>{hh}</span>
            </div>
            {indispo ? (
              <p className={styles.metaText}>Données indisponibles</p>
            ) : (
              <div className={styles.metricsRow}>
                <span>Temp. : {formatMesure(c.temperatureC, "°C")}</span>
                <span>Pluie : {formatMesure(c.pluieMm, "mm")}</span>
                <span>Vent : {formatMesure(c.ventMoyenKmh, "km/h")}</span>
                <span>Rafales : {formatMesure(c.rafalesKmh, "km/h")}</span>
                <span>Soleil : {formatMesure(c.ensoleillement, "")}</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function renderVueJour(
  jour: JourPrevisionsAffiche,
  index: number,
): JSX.Element {
  const { synthese } = jour;
  const estAujourdhui = libelleJour(jour, index) === "aujourd'hui";

  return (
    <div className={styles.itemCard}>
      {estAujourdhui && synthese.premiereHeure !== null ? (
        <p className={styles.metaText}>
          Prévisions à partir de{" "}
          {String(synthese.premiereHeure).padStart(2, "0")}:00
        </p>
      ) : null}
      <div className={styles.metricsRow}>
        <span>Min : {formatMesure(synthese.temperatureMinC, "°C")}</span>
        <span>Max : {formatMesure(synthese.temperatureMaxC, "°C")}</span>
        <span>Pluie : {formatMesure(synthese.pluieTotaleMm, "mm")}</span>
        <span>Vent max : {formatMesure(synthese.ventMoyenMaxKmh, "km/h")}</span>
        <span>
          Rafales max : {formatMesure(synthese.rafalesMaxKmh, "km/h")}
        </span>
      </div>
      {synthese.partielle ? (
        <p className={styles.metaText}>Synthèse partielle</p>
      ) : null}
    </div>
  );
}

/**
 * Affiche les prévisions sur 3 jours par zone, avec bascule entre vue horaire et synthèse.
 *
 * @param props Propriétés des prévisions sur 3 jours.
 * @returns Élément carte JSX.
 */
export function ForecastDays(props: ForecastDaysProps): JSX.Element {
  const [zoneIndex, setZoneIndex] = useState(0);
  const [jourIndex, setJourIndex] = useState(0);
  const [vue, setVue] = useState<"horaire" | "jour">(
    props.vueInitiale ?? "horaire",
  );

  const zoneActive = props.zones[zoneIndex] ?? props.zones[0];

  if (!zoneActive) {
    return (
      <Card title="Prévisions sur 3 jours">
        <EmptyState
          title="Aucune prévision disponible"
          message="Aucune zone météo n'est rattachée."
        />
      </Card>
    );
  }

  const nomZone = zoneActive.nomZone ?? zoneActive.nom ?? zoneActive.zoneId;
  const dateMaj = obtenirDateMajZone(zoneActive);
  const jourActif = zoneActive.jours[jourIndex] ?? zoneActive.jours[0];

  return (
    <div className={styles.section}>
      {props.zones.length > 1 ? (
        <div className={styles.controlsRow} role="group" aria-label="Zones">
          {props.zones.map((z, idx) => {
            const label = z.nomZone ?? z.nom ?? z.zoneId;
            const active = idx === zoneIndex;
            return (
              <button
                key={z.zoneId}
                type="button"
                aria-pressed={active}
                className={`${styles.toggleButton} ${active ? styles.toggleButtonActive : ""}`}
                onClick={() => {
                  setZoneIndex(idx);
                  setJourIndex(0);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}
      <div
        role="region"
        aria-label={`Prévisions météo sur 3 jours — ${nomZone}`}
        data-testid="forecast-days"
      >
        <div data-testid="prevision-zone">
          <Card title={`Prévisions — ${nomZone}`}>
            <div className={styles.section}>
              {dateMaj ? (
                <p className={styles.metaText}>MAJ : {dateMaj}</p>
              ) : null}

              {zoneActive.message ? (
                <AlertBanner tone="warning">
                  <span data-testid="message-secteur-previsions">
                    {zoneActive.message}
                  </span>
                </AlertBanner>
              ) : null}

              <div className={styles.controlsRow} role="group" aria-label="Vue">
                <button
                  type="button"
                  aria-pressed={vue === "horaire"}
                  className={`${styles.toggleButton} ${vue === "horaire" ? styles.toggleButtonActive : ""}`}
                  onClick={() => setVue("horaire")}
                >
                  Heure par heure
                </button>
                <button
                  type="button"
                  aria-pressed={vue === "jour"}
                  className={`${styles.toggleButton} ${vue === "jour" ? styles.toggleButtonActive : ""}`}
                  onClick={() => setVue("jour")}
                >
                  Par jour
                </button>
              </div>

              {zoneActive.jours.length > 0 ? (
                <div
                  className={styles.controlsRow}
                  role="tablist"
                  aria-label="Jours"
                >
                  {zoneActive.jours.map((j, idx) => {
                    const label = libelleJour(j, idx);
                    const active = idx === jourIndex;
                    return (
                      <button
                        key={j.date}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`${styles.toggleButton} ${active ? styles.toggleButtonActive : ""}`}
                        onClick={() => setJourIndex(idx)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {jourActif
                ? vue === "horaire"
                  ? renderVueHoraire(jourActif)
                  : renderVueJour(jourActif, jourIndex)
                : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
