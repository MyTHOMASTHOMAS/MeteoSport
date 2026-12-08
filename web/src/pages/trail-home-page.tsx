/**
 * @pendingAudit Accueil Trail (`ECR-TRAIL-01`, `R-18`) : les deux modes de
 * recherche, les parcours pilotes et le rappel d'export `.gpx`.
 *
 * @packageDocumentation
 */
import type { ReperesTrail } from '@meteosport/shared/types/referential.types.js';
import { versFuseauReunion } from '@meteosport/shared/utils/datetime.utils.js';
import type { JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Card } from '../components/ui/card.js';
import { ROUTE_TRAIL_RECHERCHE } from '../constants/routes.constants.js';
import { useTrailLandmarks } from '../hooks/use-trail-landmarks.hook.js';
import { trailSearchStore } from '../stores/trail-search.store.js';
import styles from './pages.module.css';

const MODES = Object.freeze([
  {
    to: ROUTE_TRAIL_RECHERCHE,
    titre: 'Départ → arrivée',
    texte: 'Je sais où je vais',
  },
  {
    to: `${ROUTE_TRAIL_RECHERCHE}?mode=suggestion`,
    titre: 'Par distance ou niveau',
    texte: 'Ex. 40 à 50 km depuis La Possession',
  },
]);

function jourMois(instant: Readonly<Date>): string {
  const { jour, mois } = versFuseauReunion(instant);
  return `${String(jour).padStart(2, '0')}/${String(mois).padStart(2, '0')}`;
}

function ParcoursPilotes(props: {
  readonly parcours: ReperesTrail['parcoursPilotes'];
}): JSX.Element {
  const navigate = useNavigate();

  function preparer(parcours: ReperesTrail['parcoursPilotes'][number]): void {
    trailSearchStore.definirCriteres({
      depart: { nom: parcours.depart ?? '' },
      arrivee: { nom: parcours.arrivee ?? '' },
    });
    void navigate(ROUTE_TRAIL_RECHERCHE);
  }

  if (props.parcours.length === 0) {
    return <p className={styles.statusMessage}>Aucun parcours chargé</p>;
  }
  return (
    <ul className={styles.choiceList}>
      {props.parcours.map((parcours) => (
        <li key={parcours.id}>
          <button type="button" className={styles.choiceCard} onClick={() => preparer(parcours)}>
            <strong>{parcours.nom}</strong>
            <span>Cotation officielle : {parcours.cotation ?? 'non renseignée'}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Accueil du volet trail : toujours pour le jour même, sans verdict ni météo
 * tant qu'aucune recherche n'est lancée.
 *
 * @returns Élément page JSX.
 */
export function TrailHomePage(): JSX.Element {
  const reperes = useTrailLandmarks();

  return (
    <section className={styles.page} aria-label="Accueil Trail">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Trail</h1>
        <p className={styles.pageSubtitle}>Aujourd&apos;hui {jourMois(new Date())}</p>
      </header>

      <Card title="Préparer ma sortie du jour">
        <ul className={styles.choiceList}>
          {MODES.map((mode) => (
            <li key={mode.to}>
              <Link to={mode.to} className={styles.choiceCard}>
                <strong>{mode.titre}</strong>
                <span>{mode.texte}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {reperes ? (
        <Card title="Parcours pilotes (règles de sécurité calibrées)">
          <ParcoursPilotes parcours={reperes.parcoursPilotes} />
        </Card>
      ) : null}

      <p className={styles.statusMessage}>
        Sans réseau sur le terrain : exportez votre tracé .gpx avant de partir.
      </p>
    </section>
  );
}
