/**
 * @pendingAudit Écran « Tracé validé » : récapitulatif, téléchargement et
 * contenu du fichier GPX (`ECR-TRAIL-05`, `SPEC-GPX-01`).
 *
 * @packageDocumentation
 */
import type { TraceValide } from '@meteosport/shared/types/gpx.types.js';
import { type JSX, useState } from 'react';

import { formaterInstant } from '../../../utils/reunion-datetime.utils.js';
import { Button } from '../../ui/button.js';
import { FullScreen } from '../../ui/full-screen.js';
import styles from './gpx-features.module.css';

/** Propriétés de {@link GpxValidatedScreen}. */
export interface GpxValidatedScreenProps {
  readonly traceValide: TraceValide;
  readonly isTelechargementEnCours: boolean;
  readonly erreur: string | null;
  readonly avertissements: readonly string[];
  readonly onTelecharger: () => void;
  readonly onClose: () => void;
}

const LIBELLES_TYPE: Readonly<Record<TraceValide['type'], string>> = Object.freeze({
  trajet_choisi: 'Trajet choisi',
  trajet_conseille: 'Trajet conseillé',
  parcours_proche: 'Parcours proche',
});

/** Ce que contient le fichier, et ce qu'il ne contient pas. */
function ContenuFichier(props: { readonly isAllerRetour: boolean }): JSX.Element {
  return (
    <section aria-label="Contenu du fichier">
      <p>Le fichier contient :</p>
      <ul className={styles.puces}>
        <li>le tracé {props.isAllerRetour ? 'aller puis retour' : 'aller'}</li>
        <li>les points d'eau (indicatifs)</li>
        <li>la mention « aide indicative »</li>
      </ul>
      <p>Il ne contient ni vos données personnelles ni de temps estimé.</p>
      <p>Ni état des sentiers ni météo : à vérifier avant de partir.</p>
    </section>
  );
}

/** Page d'aide statique : importer le fichier sur une montre. */
function AideImport(props: { readonly onRetour: () => void }): JSX.Element {
  return (
    <FullScreen title="Importer sur ma montre" onClose={props.onRetour}>
      <ol className={styles.puces}>
        <li>Téléchargez le fichier .gpx tant que vous avez du réseau.</li>
        <li>Ouvrez-le avec l'application de votre montre ou de votre GPS.</li>
        <li>Synchronisez l'appareil et vérifiez que le tracé y apparaît avant de partir.</li>
      </ol>
      <p>La marche à suivre dépend du modèle : reportez-vous à sa notice.</p>
      <Button type="button" variant="secondary" onClick={props.onRetour}>
        Retour au tracé validé
      </Button>
    </FullScreen>
  );
}

/**
 * Récapitulatif du tracé validé, en plein écran.
 *
 * @param props Tracé validé, état du téléchargement et actions.
 * @returns Boîte de dialogue « Tracé validé ».
 */
export function GpxValidatedScreen(props: GpxValidatedScreenProps): JSX.Element {
  const { traceValide } = props;
  const isAllerRetour = traceValide.typeSortie === 'aller_retour';
  const [isAideOuverte, setAideOuverte] = useState(false);
  if (isAideOuverte) {
    return <AideImport onRetour={() => setAideOuverte(false)} />;
  }
  return (
    <FullScreen title="Tracé validé" onClose={props.onClose}>
      <div>
        <p>
          <strong>
            <span aria-hidden="true">✓ </span>
            {LIBELLES_TYPE[traceValide.type]}
          </strong>
        </p>
        <p>
          {traceValide.nomParcours} · {isAllerRetour ? 'aller-retour' : 'aller simple'}
        </p>
        <p className={styles.metaText}>Préparé le {preparation(traceValide.valideLe)}</p>
      </div>

      {props.erreur ? <p role="alert">{props.erreur}</p> : null}
      {props.avertissements.map((avertissement) => (
        <p key={avertissement} role="status">
          {avertissement}
        </p>
      ))}

      <Button
        type="button"
        variant="primary"
        onClick={props.onTelecharger}
        isDisabled={props.isTelechargementEnCours}
      >
        {props.isTelechargementEnCours ? 'Préparation du fichier…' : 'Télécharger le fichier .gpx'}
      </Button>

      <ContenuFichier isAllerRetour={isAllerRetour} />
      <p>
        Sans réseau sur le sentier, l'application ne fonctionne pas : votre montre suit ce fichier.
      </p>

      <Button type="button" variant="secondary" onClick={() => setAideOuverte(true)}>
        Comment importer sur ma montre ?
      </Button>

      <Button type="button" variant="secondary" onClick={props.onClose}>
        Retour à l'itinéraire
      </Button>
    </FullScreen>
  );
}

/** « JJ/MM à HHhMM », heure de La Réunion. */
function preparation(valideLe: string): string {
  return formaterInstant(valideLe).replace(' ', ' à ');
}
