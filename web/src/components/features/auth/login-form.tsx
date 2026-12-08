/**
 * [WEB-FT-001] Formulaire de connexion avec message neutre en cas de refus
 * et bouton d'affichage du mot de passe (`SPEC-AUTH-02`, `SPEC-AUTH-04` AC-6).
 *
 * @packageDocumentation
 */
import { type FormEvent, type JSX, useId, useState } from 'react';

import { LABEL_SESSION_EXPIREE } from '../../../constants/labels.constants.js';
import {
  MOTIF_MOT_DE_PASSE_MODIFIE,
  MOTIF_SESSION_EXPIREE,
  ROUTE_INSCRIPTION,
  ROUTE_REINITIALISATION_DEMANDE,
} from '../../../constants/routes.constants.js';
import { useSession } from '../../../hooks/use-session.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { TextField } from '../../ui/text-field.js';
import styles from './auth-features.module.css';

/** Propriétés du composant {@link LoginForm}. */
export interface LoginFormProps {
  /** Motif de redirection transmis dans l'URL (ex. `session_expiree`). */
  readonly motifRedirection?: string | null;
  /** Rappel exécuté après une connexion réussie. */
  readonly onSucces?: () => void;
  /** Rappel optionnel vers la demande de réinitialisation. */
  readonly onDemanderReinitialisation?: () => void;
  /** Rappel optionnel vers l'inscription. */
  readonly onAllerInscription?: () => void;
}

/**
 * Formulaire d'authentification par identifiant (e-mail) et mot de passe.
 *
 * @param props Propriétés du formulaire de connexion.
 * @returns Élément formulaire de connexion JSX.
 */
export function LoginForm(props: LoginFormProps = {}): JSX.Element {
  const passwordId = useId();
  const { isEnCours, erreur, connecter } = useSession();
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [isMotDePasseVisible, setIsMotDePasseVisible] = useState(false);
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErreurLocale(null);
    if (identifiant.trim().length === 0 || motDePasse.length === 0) {
      setErreurLocale('Veuillez saisir votre identifiant et votre mot de passe.');
      return;
    }
    const resultat = await connecter({
      identifiant: identifiant.trim(),
      motDePasse,
    });
    if (resultat.ok) {
      props.onSucces?.();
    }
  }

  const erreurAffichee = erreurLocale ?? erreur;

  return (
    <form
      className={styles.form}
      aria-label="Connexion"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {props.motifRedirection === MOTIF_SESSION_EXPIREE ? (
        <AlertBanner tone="warning">{LABEL_SESSION_EXPIREE}</AlertBanner>
      ) : null}
      {props.motifRedirection === MOTIF_MOT_DE_PASSE_MODIFIE ? (
        <AlertBanner tone="success">Mot de passe modifié, connectez-vous.</AlertBanner>
      ) : null}
      <TextField
        label="Adresse électronique"
        name="identifiant"
        type="email"
        value={identifiant}
        onChange={setIdentifiant}
        autoComplete="username"
        isRequired
      />
      <div className={styles.passwordField}>
        <label className={styles.label} htmlFor={passwordId}>
          Mot de passe
        </label>
        <div className={styles.passwordRow}>
          <input
            id={passwordId}
            name="motDePasse"
            type={isMotDePasseVisible ? 'text' : 'password'}
            className={styles.passwordInput}
            value={motDePasse}
            autoComplete="current-password"
            required
            onChange={(event) => setMotDePasse(event.target.value)}
          />
          <button
            type="button"
            className={styles.toggleButton}
            aria-label={isMotDePasseVisible ? 'Masquer la saisie' : 'Afficher la saisie'}
            onClick={() => setIsMotDePasseVisible((prev) => !prev)}
          >
            {isMotDePasseVisible ? 'Masquer' : '👁'}
          </button>
        </div>
      </div>
      <p className={styles.forgotten}>
        <a
          href={ROUTE_REINITIALISATION_DEMANDE}
          onClick={(event) => {
            if (props.onDemanderReinitialisation) {
              event.preventDefault();
              props.onDemanderReinitialisation();
            }
          }}
        >
          Mot de passe oublié
        </a>
      </p>
      {erreurAffichee ? <AlertBanner tone="danger">{erreurAffichee}</AlertBanner> : null}
      <Button type="submit" variant="primary" isFullWidth isDisabled={isEnCours}>
        Se connecter
      </Button>
      <div className={styles.links}>
        <span>Pas encore de compte ?</span>
        <a
          href={ROUTE_INSCRIPTION}
          onClick={(event) => {
            if (props.onAllerInscription) {
              event.preventDefault();
              props.onAllerInscription();
            }
          }}
        >
          Créer un compte
        </a>
      </div>
    </form>
  );
}
