/**
 * [WEB-FT-033] Formulaire d'administration pour créer ou modifier une alerte
 * et ses rattachements aux activités ciblées (`SPEC-ADMIN-02`, `R-11`).
 *
 * @packageDocumentation
 */
import type { AlerteAdmin, DemandeAlerte } from '@meteosport/shared/types/admin.types.js';
import { type FormEvent, type JSX, useState } from 'react';

import {
  composerContenu,
  decomposerContenu,
  INVITATION_REGLEMENTATION,
  MODELES_ALERTE,
  preremplirTexte,
} from '../../../utils/alert-model.utils.js';
import { depuisSaisieLocale, versSaisieLocale } from '../../../utils/reunion-datetime.utils.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Card } from '../../ui/card.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { TextField } from '../../ui/text-field.js';
import { ActivityPicker, type ActiviteChoisissable } from './activity-picker.js';
import styles from './admin-features.module.css';

/** Propriétés du composant {@link AdminAlertForm}. */
export interface AdminAlertFormProps {
  /** Alerte existante à modifier, ou `null`/`undefined` pour une création. */
  readonly alerteInitiale?: AlerteAdmin | null;
  /** Sentiers et spots proposés au rattachement. */
  readonly activites: readonly ActiviteChoisissable[];
  /** Activités déjà rattachées à une nouvelle alerte. */
  readonly rattachementsInitiaux?: readonly string[];
  /** Indique si la soumission est en cours. */
  readonly isEnCours?: boolean;
  /** Message d'erreur serveur éventuel. */
  readonly erreur?: string | null;
  /** Callback de soumission du formulaire. */
  readonly onSoumettre: (corps: DemandeAlerte, alerteId?: string) => Promise<void> | void;
  /** Callback d'annulation en mode édition. */
  readonly onAnnuler?: () => void;
}

interface SaisieAlerte {
  readonly activiteIds: readonly string[];
  readonly contenu: string;
  readonly modele: string;
  readonly debut: string;
  readonly duree: string;
  readonly expireLe: string;
}

interface ErreursAlerte {
  readonly activiteIds?: string;
  readonly contenu?: string;
  readonly duree?: string;
  readonly expireLe?: string;
}

const DUREE_LIMITEE = 'limitee';
const DUREE_SANS_LIMITE = 'sans_limite';

const OPTIONS_DUREE: readonly RadioOption[] = Object.freeze([
  { value: DUREE_LIMITEE, label: "Jusqu'au" },
  { value: DUREE_SANS_LIMITE, label: 'Sans limite' },
]);

const LONGUEUR_MAX_CONTENU = 2000;

function erreurEcheance(saisie: SaisieAlerte): string | undefined {
  if (saisie.duree !== DUREE_LIMITEE) {
    return undefined;
  }
  if (saisie.expireLe === '') {
    return 'Indiquez la date et l’heure de fin.';
  }
  return saisie.debut !== '' && saisie.expireLe <= saisie.debut
    ? "L'échéance doit suivre le début de l'alerte."
    : undefined;
}

function validerFormulaireAlerte(saisie: SaisieAlerte): ErreursAlerte {
  return {
    activiteIds:
      saisie.activiteIds.length === 0
        ? 'Une alerte est rattachée à au moins une activité.'
        : undefined,
    contenu:
      composerContenu(saisie.contenu, saisie.modele).length > LONGUEUR_MAX_CONTENU
        ? 'Le contenu ne doit pas dépasser 2000 caractères.'
        : undefined,
    duree: saisie.duree === '' ? 'Choisissez une durée.' : undefined,
    expireLe: erreurEcheance(saisie),
  };
}

function saisiesInitiales(
  initiale: AlerteAdmin | null,
  rattachements: readonly string[],
): SaisieAlerte {
  if (initiale === null) {
    return {
      activiteIds: rattachements,
      contenu: '',
      modele: 'libre',
      debut: '',
      duree: '',
      expireLe: '',
    };
  }
  const { modele, texte } = decomposerContenu(initiale.contenu);
  return {
    activiteIds: [...initiale.activiteIds],
    contenu: texte,
    modele,
    debut: versSaisieLocale(initiale.debut),
    duree: initiale.expireLe === null ? DUREE_SANS_LIMITE : DUREE_LIMITEE,
    expireLe: initiale.expireLe === null ? '' : versSaisieLocale(initiale.expireLe),
  };
}

function libelleEnvoi(isEnCours: boolean | undefined, isModification: boolean): string {
  if (isEnCours) {
    return 'Enregistrement...';
  }
  return isModification ? "Mettre à jour l'alerte" : "Créer l'alerte";
}

/**
 * Formulaire d'administration pour créer ou modifier une alerte rattachée à
 * des sentiers ou spots précis. Aucune durée n'est présélectionnée.
 *
 * @param props Propriétés du formulaire d'alerte.
 * @returns Élément formulaire JSX.
 */
export function AdminAlertForm(props: AdminAlertFormProps): JSX.Element {
  const initiale = props.alerteInitiale ?? null;
  const [saisie, setSaisie] = useState(() =>
    saisiesInitiales(initiale, props.rattachementsInitiaux ?? []),
  );
  const [erreurs, setErreurs] = useState<ErreursAlerte>({});

  function modifier(partiel: Partial<SaisieAlerte>): void {
    setSaisie((precedente) => ({ ...precedente, ...partiel }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const validation = validerFormulaireAlerte(saisie);
    setErreurs(validation);
    if (Object.values(validation).some(Boolean)) {
      return;
    }

    const corps: DemandeAlerte = {
      activiteIds: [...saisie.activiteIds],
      expireLe: saisie.duree === DUREE_LIMITEE ? depuisSaisieLocale(saisie.expireLe) : null,
      contenu: composerContenu(saisie.contenu, saisie.modele),
      ...(saisie.debut === '' ? {} : { debut: depuisSaisieLocale(saisie.debut) }),
    };

    await props.onSoumettre(corps, initiale?.id);
  }

  return (
    <Card title={initiale ? 'Modifier une alerte' : "Créer une alerte d'administration"}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="admin-alert-form"
      >
        {props.erreur ? <AlertBanner tone="danger">{props.erreur}</AlertBanner> : null}

        <ActivityPicker
          activites={props.activites}
          selection={saisie.activiteIds}
          onChange={(activiteIds) => modifier({ activiteIds })}
          error={erreurs.activiteIds}
        />

        <RadioGroup
          legend="Modèle"
          value={saisie.modele}
          options={MODELES_ALERTE}
          onChange={(modele) =>
            modifier({ modele, contenu: preremplirTexte(saisie.contenu, modele) })
          }
        />

        <TextField
          label="Message de l'alerte"
          name="contenu"
          value={saisie.contenu}
          onChange={(contenu) => modifier({ contenu })}
          error={erreurs.contenu}
        />
        {saisie.modele === 'libre' ? null : (
          <AlertBanner tone="info">Ajouté au message : {INVITATION_REGLEMENTATION}</AlertBanner>
        )}

        <TextField
          label="Début (facultatif)"
          type="datetime-local"
          value={saisie.debut}
          onChange={(debut) => modifier({ debut })}
        />

        <RadioGroup
          legend="Durée"
          value={saisie.duree}
          options={OPTIONS_DUREE}
          onChange={(duree) => modifier({ duree })}
          error={erreurs.duree}
        />

        {saisie.duree === DUREE_LIMITEE ? (
          <TextField
            label="Fin de l'alerte"
            type="datetime-local"
            value={saisie.expireLe}
            onChange={(expireLe) => modifier({ expireLe })}
            error={erreurs.expireLe}
            isRequired
          />
        ) : null}

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={props.isEnCours}>
            {libelleEnvoi(props.isEnCours, initiale !== null)}
          </Button>
          {props.onAnnuler ? (
            <Button
              type="button"
              variant="secondary"
              isDisabled={props.isEnCours}
              onClick={props.onAnnuler}
            >
              Annuler
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
