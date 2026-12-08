/**
 * @pendingAudit Carte plein écran de l'itinéraire : départ, arrivée, tracés
 * choisi et conseillé, état des sentiers, points d'eau et légende (`ECR-TRAIL-04`).
 *
 * @fileExemption La carte, ses commandes et sa légende partagent le même état.
 * @packageDocumentation
 */
import type { Trajet } from '@meteosport/shared/types/itinerary.types.js';
import type { Map as CarteLeaflet } from 'leaflet';
import { type JSX, useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';

import {
  creerIconeTexte,
  initialiserIconesLeaflet,
  obtenirOptionsTuiles,
} from '../../../libs/map/leaflet-setup.lib.js';
import { obtenirConfigWeb } from '../../../services/config.service.js';
import type { FondCarte } from '../../../types/map.types.js';
import { formaterDateDonnee } from '../../../utils/freshness-display.utils.js';
import {
  type EtatTrace,
  LIBELLES_ETAT_TRACE,
  PICTOS_ETAT_TRACE,
  extremitesTrajet,
  positionsTroncon,
  reperesEtat,
  tracesParEtat,
} from '../../../utils/itinerary-map.utils.js';
import { FullScreen } from '../../ui/full-screen.js';
import styles from './full-screen-map.module.css';

type PointsEau = NonNullable<Trajet['resultats']>['pointsEau'];

/** Propriétés de {@link FullScreenMap}. */
export interface FullScreenMapProps {
  /** Trajet tracé en trait plein. */
  readonly choisi: Trajet;
  /** Trajet tracé en pointillés, s'il existe. */
  readonly conseille: Trajet | null;
  /** Points d'eau du trajet consulté. */
  readonly pointsEau: PointsEau | undefined;
  readonly onClose: () => void;
}

const COULEURS: Readonly<Record<EtatTrace, string>> = Object.freeze({
  ouvert: '#1e4d39',
  ferme: '#b3261e',
  desactive: '#8a4b00',
  inconnu: '#5f6368',
});
const MOTIFS: Readonly<Record<EtatTrace, string | undefined>> = Object.freeze({
  ouvert: undefined,
  ferme: undefined,
  desactive: '2 9',
  inconnu: undefined,
});
const STYLE_CONSEILLE = { color: '#1565c0', weight: 4, dashArray: '10 10' };

/** Tracé choisi, ses extrémités et les repères d'état. */
function CoucheChoisi(props: { readonly trajet: Trajet }): JSX.Element {
  const { depart, arrivee } = extremitesTrajet(props.trajet);
  return (
    <>
      {tracesParEtat(props.trajet).map((trace) => (
        <Polyline
          key={trace.cle}
          positions={[...trace.positions]}
          pathOptions={{ color: COULEURS[trace.etat], weight: 5, dashArray: MOTIFS[trace.etat] }}
        />
      ))}
      {reperesEtat(props.trajet).map((repere) => {
        const titre = `${repere.nom} : ${LIBELLES_ETAT_TRACE[repere.etat]}`;
        return (
          <Marker
            key={repere.sentierId}
            position={repere.position}
            title={titre}
            icon={creerIconeTexte(PICTOS_ETAT_TRACE[repere.etat], styles.repere ?? '')}
          >
            <Popup>{titre}</Popup>
          </Marker>
        );
      })}
      {depart ? (
        <Marker
          position={[depart[0], depart[1]]}
          title="Départ"
          icon={creerIconeTexte('D', styles.extremite ?? '')}
        />
      ) : null}
      {arrivee ? (
        <Marker
          position={[arrivee[0], arrivee[1]]}
          title="Arrivée"
          icon={creerIconeTexte('A', styles.extremite ?? '')}
        />
      ) : null}
    </>
  );
}

function CouchePointsEau(props: { readonly pointsEau: PointsEau | undefined }): JSX.Element {
  return (
    <>
      {(props.pointsEau?.points ?? []).map((point) => {
        const nom = point.nom ?? 'sans nom';
        const { lat, lon, altitude } = point.position;
        return (
          <Marker
            key={point.id}
            position={[lat, lon]}
            title={`Point d'eau : ${nom}`}
            icon={creerIconeTexte('💧', styles.eau ?? '')}
          >
            <Popup>
              <strong>{nom}</strong>
              <br />
              {lat.toFixed(4)}, {lon.toFixed(4)}
              {altitude === undefined || altitude === null ? '' : ` · ${Math.round(altitude)} m`}
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

/** Mention « points d'eau indicatifs » et date de la source, jamais repliées. */
function MentionPointsEau(props: {
  readonly pointsEau: PointsEau | undefined;
}): JSX.Element | null {
  const { pointsEau } = props;
  if (!pointsEau) {
    return null;
  }
  const date = formaterDateDonnee(pointsEau.dateSource);
  return (
    <div className={styles.mention}>
      {pointsEau.message ? <p>{pointsEau.message}</p> : null}
      <p>{pointsEau.avertissement}</p>
      {date ? <p>Source du {date}</p> : null}
    </div>
  );
}

function Legende(props: { readonly isConseille: boolean }): JSX.Element {
  const etats = Object.keys(LIBELLES_ETAT_TRACE) as EtatTrace[];
  return (
    <details className={styles.legende} open>
      <summary>Légende</summary>
      <ul>
        <li>Trait plein : trajet choisi</li>
        {props.isConseille ? <li>Pointillés bleus : trajet conseillé</li> : null}
        <li>D : départ · A : arrivée · 💧 : point d'eau</li>
        {etats.map((etat) => (
          <li key={etat}>
            <span style={{ color: COULEURS[etat] }} aria-hidden="true">
              {PICTOS_ETAT_TRACE[etat]}
            </span>{' '}
            Sentier {etat === 'inconnu' ? 'à ' : ''}
            {LIBELLES_ETAT_TRACE[etat]}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Fond de carte : bascule sur le second fournisseur si aucune tuile n'arrive. */
function useFondDeSecours(): {
  readonly fond: FondCarte;
  readonly isIndisponible: boolean;
  readonly surTuile: () => void;
  readonly surErreur: () => void;
} {
  const [fond, setFond] = useState<FondCarte>('ign');
  const [isIndisponible, setIndisponible] = useState(false);
  const hasTuile = useRef(false);
  return {
    fond,
    isIndisponible,
    surTuile: () => {
      hasTuile.current = true;
    },
    surErreur: () => {
      if (hasTuile.current) return;
      if (fond === 'ign') setFond('osm');
      else setIndisponible(true);
    },
  };
}

/** Cadre la carte sur tous les tracés affichés. */
function recentrer(carte: CarteLeaflet | null, trajets: readonly (Trajet | null)[]): void {
  const positions = trajets.flatMap((trajet) => (trajet?.troncons ?? []).flatMap(positionsTroncon));
  // Sans taille connue (carte masquée), Leaflet ne sait pas cadrer.
  if (carte === null || positions.length === 0 || carte.getSize().x === 0) {
    return;
  }
  carte.fitBounds(positions, { padding: [24, 24] });
}

/** Zoom et recentrage, au-dessus de la carte. */
function Commandes(props: {
  readonly carte: CarteLeaflet | null;
  readonly onRecentrer: () => void;
}): JSX.Element {
  const commandes = [
    { libelle: 'Zoom avant', picto: '⊕', action: () => props.carte?.zoomIn() },
    { libelle: 'Zoom arrière', picto: '⊖', action: () => props.carte?.zoomOut() },
    { libelle: 'Recentrer', picto: '⌖', action: props.onRecentrer },
  ];
  return (
    <div className={styles.commandes}>
      {commandes.map((commande) => (
        <button
          key={commande.libelle}
          type="button"
          className={styles.commande}
          aria-label={commande.libelle}
          title={commande.libelle}
          onClick={() => void commande.action()}
        >
          {commande.picto}
        </button>
      ))}
    </div>
  );
}

/**
 * Carte de l'itinéraire en plein écran.
 *
 * @complexityExemption Assemblage de la carte, de ses commandes et de la légende.
 * @param props Trajets, points d'eau et fermeture.
 * @returns Boîte de dialogue plein écran.
 */
export function FullScreenMap(props: FullScreenMapProps): JSX.Element {
  const [carte, setCarte] = useState<CarteLeaflet | null>(null);
  const [isConseilleVisible, setConseilleVisible] = useState(true);
  const secours = useFondDeSecours();
  const tuiles = obtenirOptionsTuiles(secours.fond, obtenirConfigWeb().carte);
  const { choisi, conseille } = props;
  const depart = extremitesTrajet(choisi).depart;

  useEffect(() => {
    initialiserIconesLeaflet();
  }, []);

  useEffect(() => {
    recentrer(carte, [choisi, conseille]);
  }, [carte, choisi, conseille]);

  return (
    <FullScreen title="Carte de l'itinéraire" onClose={props.onClose}>
      {conseille ? (
        <label className={styles.bascule}>
          <input
            type="checkbox"
            checked={isConseilleVisible}
            onChange={(event) => setConseilleVisible(event.target.checked)}
          />
          Afficher le trajet conseillé
        </label>
      ) : null}
      {secours.isIndisponible ? (
        <p role="status">Fond de carte indisponible : seuls les tracés sont affichés.</p>
      ) : null}
      <Commandes carte={carte} onRecentrer={() => recentrer(carte, [choisi, conseille])} />
      <div className={styles.cadre}>
        <MapContainer
          ref={setCarte}
          center={depart ? [depart[0], depart[1]] : [-21.1151, 55.5364]}
          zoom={13}
          zoomControl={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            key={secours.fond}
            url={tuiles.url}
            attribution={tuiles.attribution}
            maxZoom={tuiles.maxZoom}
            eventHandlers={{ tileload: secours.surTuile, tileerror: secours.surErreur }}
          />
          {conseille && isConseilleVisible
            ? conseille.troncons.map((troncon) => (
                <Polyline
                  key={`conseille-${troncon.sens}-${troncon.ordre}`}
                  positions={positionsTroncon(troncon)}
                  pathOptions={STYLE_CONSEILLE}
                />
              ))
            : null}
          <CoucheChoisi trajet={choisi} />
          <CouchePointsEau pointsEau={props.pointsEau} />
        </MapContainer>
      </div>
      <MentionPointsEau pointsEau={props.pointsEau} />
      <Legende isConseille={conseille !== null} />
    </FullScreen>
  );
}
