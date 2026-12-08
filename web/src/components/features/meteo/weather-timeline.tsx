/**
 * [WEB-FT-022] Météo de chaque zone à l'heure de passage, aller et retour
 * affichés séparément (`SPEC-METEO-04`, `SPEC-METEO-06`, `R-07`).
 *
 * @packageDocumentation
 */
import type { DateDonnee } from '@meteosport/shared/types/common.types.js';
import { versFuseauReunion } from '@meteosport/shared/utils/datetime.utils.js';
import type { JSX } from 'react';

import { formaterDateDonnee } from '../../../utils/freshness-display.utils.js';
import { Badge } from '../../ui/badge.js';
import { Card } from '../../ui/card.js';
import { EmptyState } from '../../ui/empty-state.js';
import styles from './meteo-features.module.css';

/** Ligne de météo à l'heure de passage sur un tronçon. */
export interface PassageMeteoAffiche {
  readonly n?: number;
  readonly ligne?: number;
  readonly sentierId?: string;
  readonly sentier?: string;
  readonly sens: 'aller' | 'retour';
  readonly zoneId?: string | null;
  readonly zoneNom?: string | null;
  readonly nomZone?: string | null;
  readonly passageDebut?: string;
  readonly passageFin?: string;
  readonly heurePassageDebut?: string;
  readonly heurePassageFin?: string;
  readonly heurePrevision?: string | null;
  readonly creneauIso?: string | null;
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
  readonly dateMiseAJour?: string | null;
  readonly dateDonnee?: DateDonnee | null;
  readonly indisponible?: boolean;
  readonly disponible?: boolean;
  readonly motif?: string | null;
  readonly motifIndisponibilite?: string | null;
  readonly portion?: string | null;
}

/** Propriétés du composant {@link WeatherTimeline}. */
export interface WeatherTimelineProps {
  /** Passages météo classés dans l'ordre du parcours. */
  readonly passagesMeteo: unknown;
  /** Instant de référence de la consultation. */
  readonly instant?: string;
  /** Indique si l'itinéraire comporte un trajet retour. */
  readonly allerRetour?: boolean;
}

function formaterHeure(iso: string | null | undefined): string | null {
  if (!iso) {
    return null;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  const c = versFuseauReunion(d);
  return `${String(c.heure).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`;
}

function formaterMesure(valeur: number | null, unite: string): string {
  if (valeur === null) {
    return 'Indisponible';
  }
  // Les secondes d'ensoleillement interpolées arrivent avec des décimales.
  const affichee = unite === 's' ? Math.round(valeur) : valeur;
  return unite ? `${affichee} ${unite}` : String(affichee);
}

function estIndisponible(ligne: PassageMeteoAffiche): boolean {
  if (ligne.indisponible === true) {
    return true;
  }
  if (ligne.disponible === false) {
    return true;
  }
  return false;
}

function obtenirDateMaj(ligne: PassageMeteoAffiche): string | null {
  if (ligne.dateDonnee) {
    return formaterDateDonnee(ligne.dateDonnee);
  }
  if (ligne.dateMiseAJour) {
    return formaterDateDonnee({
      date: ligne.dateMiseAJour,
      nature: 'producteur',
    });
  }
  return null;
}

function renderLignePassage(ligne: PassageMeteoAffiche, index: number): JSX.Element {
  const nomSentier = ligne.sentier ?? ligne.sentierId ?? `Tronçon ${index + 1}`;
  const numero = ligne.ligne ?? ligne.n ?? index + 1;
  const nomZone = ligne.zoneNom ?? ligne.nomZone ?? null;
  const heurePrev = formaterHeure(ligne.heurePrevision ?? ligne.creneauIso);
  const indispo = estIndisponible(ligne);
  const motif = ligne.motif ?? ligne.motifIndisponibilite ?? null;
  const estHorsZones = motif === 'hors_zones';
  const dateMaj = estHorsZones ? null : obtenirDateMaj(ligne);

  return (
    <li
      key={`passage-${numero}-${ligne.sens}-${index}`}
      className={styles.itemCard}
      data-testid={`meteo-ligne-${numero}`}
      data-sentier={nomSentier}
      data-sens={ligne.sens}
    >
      <div className={styles.headerRow}>
        <span className={styles.itemTitle}>
          {nomSentier} · {ligne.sens}
          {!estHorsZones && nomZone ? ` — ${nomZone}` : ''}
        </span>
        {heurePrev && !estHorsZones ? <Badge tone="neutral">{heurePrev}</Badge> : null}
      </div>

      {indispo ? (
        <p className={styles.metaText}>
          {estHorsZones
            ? `${ligne.portion ? `${ligne.portion} · ` : ''}Hors des zones météo couvertes`
            : 'Données météo indisponibles pour ce créneau'}
        </p>
      ) : (
        <div className={styles.metricsRow}>
          <span>Temp. : {formaterMesure(ligne.temperatureC, '°C')}</span>
          <span>Pluie : {formaterMesure(ligne.pluieMm, 'mm')}</span>
          <span>Vent : {formaterMesure(ligne.ventMoyenKmh, 'km/h')}</span>
          <span>Rafales : {formaterMesure(ligne.rafalesKmh, 'km/h')}</span>
          <span>Soleil : {formaterMesure(ligne.ensoleillement, 's')}</span>
        </div>
      )}

      {dateMaj ? <p className={styles.metaText}>MAJ : {dateMaj}</p> : null}
    </li>
  );
}

/**
 * Affiche la météo à l'heure de passage pour chaque tronçon, en séparant aller et retour.
 *
 * @param props Propriétés de la chronologie météo.
 * @returns Élément carte JSX.
 */
export function WeatherTimeline(props: WeatherTimelineProps): JSX.Element {
  const passages = Array.isArray(props.passagesMeteo)
    ? (props.passagesMeteo as readonly PassageMeteoAffiche[])
    : [];
  const passagesAller = passages.filter((p) => p.sens === 'aller');
  const passagesRetour = passages.filter((p) => p.sens === 'retour');
  const afficherRetour = Boolean(props.allerRetour) || passagesRetour.length > 0;

  return (
    <Card title="Météo à l'heure de passage">
      <div
        className={styles.section}
        data-testid="weather-timeline"
        role="region"
        aria-label="Météo à l'heure de passage"
      >
        {passages.length === 0 ? (
          <EmptyState
            title="Aucun passage météo"
            message="Aucune donnée de passage disponible pour cet itinéraire."
          />
        ) : null}

        {passagesAller.length > 0 ? (
          <>
            <h3 className={styles.groupHeading}>Aller</h3>
            <ul className={styles.list}>{passagesAller.map(renderLignePassage)}</ul>
          </>
        ) : null}

        {afficherRetour && passagesRetour.length > 0 ? (
          <>
            <h3 className={styles.groupHeading}>Retour</h3>
            <ul className={styles.list}>{passagesRetour.map(renderLignePassage)}</ul>
          </>
        ) : null}
      </div>
    </Card>
  );
}
