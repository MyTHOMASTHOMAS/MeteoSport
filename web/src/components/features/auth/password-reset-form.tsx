/**
 * [WEB-FT-004] Formulaire de définition d'un nouveau mot de passe à partir
 * du lien de réinitialisation (`SPEC-AUTH-04`, `CASE-AUTH-78`).
 *
 * @packageDocumentation
 */
import { MESSAGE_LIEN_REINITIALISATION_INVALIDE } from '@meteosport/shared/schemas/auth.schema.js';
import { type FormEvent, type JSX, useId, useState } from 'react';

import { AIDE_LONGUEUR_MOT_DE_PASSE } from '../../../constants/labels.constants.js';
import { useAuthForms } from '../../../hooks/use-auth-forms.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import styles from './auth-features.module.css';
import { InvalidResetLink } from './invalid-reset-link.js';

/** Propriétés du composant {@link PasswordResetForm}. */
export interface PasswordResetFormProps {
  /** Jeton de réinitialisation extrait du lien reçu. */
  readonly jeton: string;
  /** Rappel exécuté après confirmation réussie. */
  readonly onSucces?: () => void;
}

/**
 * Formulaire de saisie du nouveau mot de passe après validation du jeton.
 *
 * @param props Propriétés du formulaire de réinitialisation.
 * @returns Élément formulaire JSX.
 */
export function PasswordResetForm(props: PasswordResetFormProps): JSX.Element {
  const passwordId = useId();
  const { isEnCours, erreurGenerale, messageSucces, soumettreConfirmationReinitialisation } =
    useAuthForms();
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const resultat = await soumettreConfirmationReinitialisation({
      jeton: props.jeton,
      nouveauMotDePasse,
    });
    if (resultat?.ok) {
      props.onSucces?.();
    }
  }

  if (erreurGenerale === MESSAGE_LIEN_REINITIALISATION_INVALIDE) {
    return <InvalidResetLink />;
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {messageSucces ? <AlertBanner tone="success">{messageSucces}</AlertBanner> : null}
      {erreurGenerale ? <AlertBanner tone="danger">{erreurGenerale}</AlertBanner> : null}
      <div className={styles.passwordField}>
        <label className={styles.label} htmlFor={passwordId}>
          Nouveau mot de passe
        </label>
        <div className={styles.passwordRow}>
          <input
            id={passwordId}
            name="nouveauMotDePasse"
            type={isVisible ? 'text' : 'password'}
            className={styles.passwordInput}
            value={nouveauMotDePasse}
            autoComplete="new-password"
            required
            onChange={(event) => setNouveauMotDePasse(event.target.value)}
          />
          <button
            type="button"
            className={styles.toggleButton}
            aria-label={isVisible ? 'Masquer la saisie' : 'Afficher la saisie'}
            onClick={() => setIsVisible((prev) => !prev)}
          >
            {isVisible ? 'Masquer' : '👁'}
          </button>
        </div>
        <p className={styles.hint}>{AIDE_LONGUEUR_MOT_DE_PASSE}</p>
      </div>
      <Button type="submit" variant="primary" isFullWidth isDisabled={isEnCours}>
        Enregistrer le nouveau mot de passe
      </Button>
    </form>
  );
}
