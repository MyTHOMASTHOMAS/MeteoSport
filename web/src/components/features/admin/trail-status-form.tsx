/**
 * [WEB-FT-032] Formulaire d'administration pour le forçage temporaire ou
 * permanent de l'état d'un sentier avec motif obligatoire (`SPEC-ADMIN-02`,
 * `R-08`, `ADR-004`).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  type EtatSentierSignalable,
} from '@meteosport/shared/constants/trail.constants.js';
import type { Forcage } from '@meteosport/shared/types/admin.types.js';
import { type FormEvent, type JSX, useState } from 'react';

import { useAdminTrailStatus } from '../../../hooks/use-admin-trail-status.hook.js';
import { depuisSaisieLocale } from '../../../utils/reunion-datetime.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { TextField } from '../../ui/text-field.js';
import styles from './admin-features.module.css';

/** Propriétés du composant {@link TrailStatusForm}. */
export interface TrailStatusFormProps {
  /** Identifiant du sentier choisi dans la liste. */
  readonly sentierId: string;
  /** Un forçage est en vigueur et peut être levé. */
  readonly isForce: boolean;
  /** Callback déclenché après un forçage réussi. */
  readonly onSucces?: (forcage: Forcage) => void;
  /** Callback déclenché après la levée du forçage. */
  readonly onRetrait?: (sentierId: string) => void;
}

interface ErreursForcage {
  readonly etat?: string;
  readonly duree?: string;
  readonly motif?: string;
  readonly expireLe?: string;
}

const OPTIONS_ETAT: readonly RadioOption[] = Object.freeze([
  { value: ETAT_SENTIER_OUVERT, label: 'Ouvert' },
  { value: ETAT_SENTIER_FERME, label: 'Fermé' },
]);

const DUREE_LIMITEE = 'limitee';
const DUREE_SANS_LIMITE = 'sans_limite';

const OPTIONS_DUREE: readonly RadioOption[] = Object.freeze([
  { value: DUREE_LIMITEE, label: "Jusqu'au" },
  { value: DUREE_SANS_LIMITE, label: 'Sans limite' },
]);

const LONGUEUR_MAX_MOTIF = 500;

function erreurMotif(motif: string): string | undefined {
  if (motif.trim().length === 0) {
    return 'Le motif est obligatoire.';
  }
  return motif.trim().length > LONGUEUR_MAX_MOTIF
    ? 'Le motif ne doit pas dépasser 500 caractères.'
    : undefined;
}

function validerForcage(saisie: {
  readonly etat: string;
  readonly duree: string;
  readonly expireLe: string;
  readonly motif: string;
}): ErreursForcage {
  return {
    etat: saisie.etat === '' ? 'Choisissez le nouvel état.' : undefined,
    duree: saisie.duree === '' ? 'Choisissez une durée.' : undefined,
    expireLe:
      saisie.duree === DUREE_LIMITEE && saisie.expireLe === ''
        ? 'Indiquez la date et l’heure de fin.'
        : undefined,
    motif: erreurMotif(saisie.motif),
  };
}

/**
 * Formulaire permettant à un administrateur de forcer (temporairement ou sans
 * limite) ou de rétablir l'état d'un sentier avec motif obligatoire. Aucun
 * état ni aucune durée n'est présélectionné.
 *
 * @param props Propriétés du formulaire de forçage.
 * @returns Élément formulaire JSX.
 */
export function TrailStatusForm(props: TrailStatusFormProps): JSX.Element {
  const { isEnCours, erreur, forcerSentier, leverForcage } = useAdminTrailStatus();

  const [etat, setEtat] = useState('');
  const [duree, setDuree] = useState('');
  const [expireLe, setExpireLe] = useState('');
  const [motif, setMotif] = useState('');
  const [erreurs, setErreurs] = useState<ErreursForcage>({});
  const [messageConfirmation, setMessageConfirmation] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setMessageConfirmation(null);
    const validation = validerForcage({ etat, duree, expireLe, motif });
    setErreurs(validation);
    if (Object.values(validation).some(Boolean)) {
      return;
    }

    const resultat = await forcerSentier(props.sentierId, {
      etat: etat as EtatSentierSignalable,
      expireLe: duree === DUREE_LIMITEE ? depuisSaisieLocale(expireLe) : null,
      motif: motif.trim(),
    });
    if (resultat.ok) {
      setMessageConfirmation('État forcé enregistré.');
      props.onSucces?.(resultat.donnees);
    }
  }

  async function handleLeverForcage(): Promise<void> {
    setMessageConfirmation(null);
    setErreurs({});
    const resultat = await leverForcage(props.sentierId);
    if (resultat.ok) {
      setMessageConfirmation('Le forçage du sentier a été levé.');
      props.onRetrait?.(props.sentierId);
    }
  }

  return (
    <Card title="Forcer l'état">
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="admin-trail-status-form"
      >
        {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
        {messageConfirmation ? (
          <AlertBanner tone="success">{messageConfirmation}</AlertBanner>
        ) : null}

        <RadioGroup
          legend="Nouvel état"
          value={etat}
          options={OPTIONS_ETAT}
          onChange={setEtat}
          error={erreurs.etat}
        />

        <RadioGroup
          legend="Durée"
          value={duree}
          options={OPTIONS_DUREE}
          onChange={setDuree}
          error={erreurs.duree}
        />

        {duree === DUREE_LIMITEE ? (
          <TextField
            label="Fin du forçage"
            type="datetime-local"
            value={expireLe}
            onChange={setExpireLe}
            error={erreurs.expireLe}
            isRequired
          />
        ) : null}

        <TextField
          label="Motif obligatoire"
          name="motif"
          value={motif}
          onChange={setMotif}
          error={erreurs.motif}
          isRequired
        />

        <p className={styles.metaText}>
          Un forçage « ouvert » ne lève pas une désactivation par une règle de sécurité.
        </p>

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={isEnCours}>
            {isEnCours ? 'Enregistrement...' : "Forcer l'état"}
          </Button>
          {props.isForce ? (
            <Button
              type="button"
              variant="secondary"
              isDisabled={isEnCours}
              onClick={() => {
                void handleLeverForcage();
              }}
            >
              Lever le forçage
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
