/**
 * [WEB-FT-003] Formulaire de demande du lien de réinitialisation du mot de passe
 * (`SPEC-AUTH-04`, `ECR-CPT-03`).
 *
 * @packageDocumentation
 */
import { type FormEvent, type JSX, useState } from 'react';

import { ROUTE_CONNEXION } from '../../../constants/routes.constants.js';
import { useAuthForms } from '../../../hooks/use-auth-forms.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { TextField } from '../../ui/text-field.js';
import styles from './auth-features.module.css';

/** Propriétés du composant {@link PasswordResetRequestForm}. */
export interface PasswordResetRequestFormProps {
  /** Rappel optionnel vers l'écran de connexion. */
  readonly onRetourConnexion?: () => void;
}

/**
 * Formulaire permettant de demander l'envoi d'un lien de réinitialisation par e-mail.
 *
 * @param props Propriétés du formulaire de demande de réinitialisation.
 * @returns Élément formulaire JSX.
 */
export function PasswordResetRequestForm(props: PasswordResetRequestFormProps = {}): JSX.Element {
  const {
    isEnCours,
    erreurGenerale,
    erreursChamps,
    messageSucces,
    soumettreDemandeReinitialisation,
  } = useAuthForms();
  const [identifiant, setIdentifiant] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    await soumettreDemandeReinitialisation({ identifiant: identifiant.trim() });
  }

  const retour = (
    <a
      href={ROUTE_CONNEXION}
      onClick={(event) => {
        if (props.onRetourConnexion) {
          event.preventDefault();
          props.onRetourConnexion();
        }
      }}
    >
      Retour à la connexion
    </a>
  );

  // La demande est partie : plus rien à saisir.
  if (messageSucces) {
    return (
      <div className={styles.form}>
        <AlertBanner tone="success">{messageSucces}</AlertBanner>
        {retour}
      </div>
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {erreurGenerale ? <AlertBanner tone="danger">{erreurGenerale}</AlertBanner> : null}
      <TextField
        label="Identifiant (e-mail)"
        name="identifiant"
        type="email"
        value={identifiant}
        error={erreursChamps.identifiant}
        onChange={setIdentifiant}
        autoComplete="username"
        isRequired
      />
      <Button type="submit" variant="primary" isFullWidth isDisabled={isEnCours}>
        Envoyer le lien de réinitialisation
      </Button>
      {retour}
    </form>
  );
}
