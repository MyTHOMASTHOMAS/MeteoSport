/**
 * [WEB-FT-005] Formulaire de changement du mot de passe depuis le profil
 * (`SPEC-AUTH-11`, `CASE-AUTH-78`).
 *
 * @packageDocumentation
 */
import { type FormEvent, type JSX, useId, useState } from "react";

import { useAccountData } from "../../../hooks/use-account-data.hook.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import styles from "./auth-features.module.css";

/** Propriétés du composant {@link PasswordChangeForm}. */
export interface PasswordChangeFormProps {
  /** Rappel optionnel après changement réussi. */
  readonly onSucces?: () => void;
  /** Replie le formulaire derrière l'action « Modifier mon mot de passe ». */
  readonly repliable?: boolean;
}

/**
 * Formulaire permettant de modifier le mot de passe en cours de session ;
 * replié derrière une action dédiée si `repliable` est demandé.
 *
 * @param props Propriétés du formulaire de changement de mot de passe.
 * @returns Élément formulaire JSX.
 */
export function PasswordChangeForm(
  props: PasswordChangeFormProps = {},
): JSX.Element {
  const [isOuvert, setIsOuvert] = useState(!props.repliable);
  if (!isOuvert) {
    return (
      <Button variant="secondary" onClick={() => setIsOuvert(true)}>
        Modifier mon mot de passe
      </Button>
    );
  }
  return (
    <>
      <FormulaireMotDePasse onSucces={props.onSucces} />
      {props.repliable ? (
        <Button variant="secondary" onClick={() => setIsOuvert(false)}>
          Fermer
        </Button>
      ) : null}
    </>
  );
}

function FormulaireMotDePasse(props: {
  readonly onSucces?: () => void;
}): JSX.Element {
  const currentId = useId();
  const nextId = useId();
  const { isChangementEnCours, erreur, messageSucces, modifierMotDePasse } =
    useAccountData();
  const [motDePasseActuel, setMotDePasseActuel] = useState("");
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState("");
  const [isActuelVisible, setIsActuelVisible] = useState(false);
  const [isNouveauVisible, setIsNouveauVisible] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const resultat = await modifierMotDePasse({
      motDePasseActuel,
      nouveauMotDePasse,
    });
    if (resultat.ok) {
      setMotDePasseActuel("");
      setNouveauMotDePasse("");
      props.onSucces?.();
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {messageSucces ? (
        <AlertBanner tone="success">{messageSucces}</AlertBanner>
      ) : null}
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      <div className={styles.passwordField}>
        <label className={styles.label} htmlFor={currentId}>
          Mot de passe actuel
        </label>
        <div className={styles.passwordRow}>
          <input
            id={currentId}
            name="motDePasseActuel"
            type={isActuelVisible ? "text" : "password"}
            className={styles.passwordInput}
            value={motDePasseActuel}
            autoComplete="current-password"
            required
            onChange={(event) => setMotDePasseActuel(event.target.value)}
          />
          <button
            type="button"
            className={styles.toggleButton}
            aria-label={
              isActuelVisible
                ? "Masquer le mot de passe actuel"
                : "Afficher le mot de passe actuel"
            }
            onClick={() => setIsActuelVisible((prev) => !prev)}
          >
            {isActuelVisible ? "Masquer" : "👁"}
          </button>
        </div>
      </div>
      <div className={styles.passwordField}>
        <label className={styles.label} htmlFor={nextId}>
          Nouveau mot de passe
        </label>
        <div className={styles.passwordRow}>
          <input
            id={nextId}
            name="nouveauMotDePasse"
            type={isNouveauVisible ? "text" : "password"}
            className={styles.passwordInput}
            value={nouveauMotDePasse}
            autoComplete="new-password"
            required
            onChange={(event) => setNouveauMotDePasse(event.target.value)}
          />
          <button
            type="button"
            className={styles.toggleButton}
            aria-label={
              isNouveauVisible
                ? "Masquer le nouveau mot de passe"
                : "Afficher le nouveau mot de passe"
            }
            onClick={() => setIsNouveauVisible((prev) => !prev)}
          >
            {isNouveauVisible ? "Masquer" : "👁"}
          </button>
        </div>
      </div>
      <Button
        type="submit"
        variant="secondary"
        isDisabled={isChangementEnCours}
      >
        Changer le mot de passe
      </Button>
    </form>
  );
}
