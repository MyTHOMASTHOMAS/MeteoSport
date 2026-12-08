/**
 * [WEB-FT-025] Formulaire de recherche de recommandation de spots de pêche
 * du jour même : créneau sur place et point de départ (`SPEC-PECHE-01`,
 * `R-18`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from '@meteosport/shared/types/fishing.types.js';
import { versFuseauReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { type FormEvent, type JSX, useState } from 'react';

import { useFishing } from '../../../hooks/use-fishing.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import {
  DurationField,
  LIEU_PAR_DEFAUT,
  type LieuDepart,
  PlaceField,
} from '../../ui/place-field.js';
import { TextField } from '../../ui/text-field.js';
import styles from './peche-features.module.css';

/** Propriétés du composant {@link FishingSearchForm}. */
export interface FishingSearchFormProps {
  /** Libellé du bouton de soumission (utile si réutilisé). */
  readonly submitLabel?: string;
  /** Callback déclenché lorsqu'une recommandation aboutit avec succès. */
  readonly onSucces?: (recommandation: RecommandationPeche) => void;
}

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;
const DUREE_PAR_DEFAUT = 180;

function formaterJourAffiche(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const j = String(c.jour).padStart(2, '0');
  const m = String(c.mois).padStart(2, '0');
  return `${j}/${m}/${c.annee}`;
}

function normaliserHeure(brute: string): string | null {
  const propre = brute.trim().replace('h', ':');
  if (propre.length === 0) {
    return null;
  }
  const match = MOTIF_HEURE.exec(propre);
  if (!match) {
    return null;
  }
  return `${match[1]}:${match[2]}`;
}

/**
 * Formulaire de saisie du créneau sur place et du point de départ pour
 * recommander les spots de pêche du jour même.
 *
 * @param props Propriétés du formulaire pêche.
 * @returns Élément formulaire JSX.
 */
export function FishingSearchForm(props: FishingSearchFormProps): JSX.Element {
  const { demande, isChargement, erreur, recommander } = useFishing();

  const [lieu, setLieu] = useState<LieuDepart>(demande?.depart ?? LIEU_PAR_DEFAUT);
  const [dureeMinutes, setDureeMinutes] = useState(demande?.dureeMinutes ?? DUREE_PAR_DEFAUT);
  const [heureDebut, setHeureDebut] = useState(demande?.heureDebut ?? '');
  const [erreurHeure, setErreurHeure] = useState<string>();

  const aujourdHui = new Date();
  const libelleJour = formaterJourAffiche(aujourdHui);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const heure = normaliserHeure(heureDebut);
    const isHeureInvalide = heureDebut.trim().length > 0 && heure === null;
    setErreurHeure(isHeureInvalide ? "Format d'heure attendu : HH:MM." : undefined);
    if (isHeureInvalide) {
      return;
    }

    const demandeValide: DemandeRecommandation = {
      depart: lieu,
      dureeMinutes,
      heureDebut: heure,
    };

    const resultat = await recommander(demandeValide);
    if (resultat.ok && props.onSucces) {
      props.onSucces(resultat.donnees);
    }
  }

  return (
    <Card title="Créneau et point de départ">
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="fishing-search-form"
      >
        <p className={styles.metaText}>
          Sortie prévue pour aujourd&apos;hui : {libelleJour}. Le temps de trajet s&apos;ajoute au
          créneau sur place.
        </p>

        {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

        <PlaceField value={lieu} onChange={setLieu} />

        <div className={styles.fieldGrid}>
          <DurationField value={dureeMinutes} onChange={setDureeMinutes} />
          <TextField
            label="Heure de début sur place (HH:MM, facultatif)"
            name="heureDebut"
            type="time"
            value={heureDebut}
            onChange={setHeureDebut}
            error={erreurHeure}
            hint="Par défaut : heure courante à La Réunion."
          />
        </div>

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={isChargement} isFullWidth>
            {isChargement ? 'Calcul en cours...' : (props.submitLabel ?? 'Recommander des spots')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
