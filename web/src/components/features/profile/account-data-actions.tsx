/**
 * [WEB-FT-009] Export JSON des données personnelles et suppression définitive
 * du compte avec fenêtre de confirmation par mot de passe (`SPEC-AUTH-09`,
 * `SPEC-AUTH-10`, `CASE-AUTH-76/78`).
 *
 * @packageDocumentation
 */
import { type JSX, useId, useState } from 'react';

import { useAccountData } from '../../../hooks/use-account-data.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { Modal } from '../../ui/modal.js';
import styles from './profile-features.module.css';

/** Propriétés du composant {@link AccountDataActions}. */
export interface AccountDataActionsProps {
  /** Compte portant le rôle administrateur : non supprimable ici (`ADR-004`). */
  readonly isAdministrateur?: boolean;
  /** Rappel optionnel après suppression réussie du compte. */
  readonly onApresSuppression?: () => void;
}

/**
 * Expose les actions d'export des données personnelles et de suppression du compte.
 *
 * @param props Propriétés des actions de compte.
 * @returns Élément d'actions de compte JSX.
 */
export function AccountDataActions(props: AccountDataActionsProps = {}): JSX.Element {
  const passwordId = useId();
  const {
    isExportEnCours,
    isSuppressionEnCours,
    erreur,
    exporterDonnees,
    supprimerMonCompte,
    reinitialiserMessages,
  } = useAccountData();

  const [isModalOuverte, setIsModalOuverte] = useState(false);
  const [motDePasse, setMotDePasse] = useState('');
  const [isMotDePasseVisible, setIsMotDePasseVisible] = useState(false);

  function fermerConfirmation(): void {
    setIsModalOuverte(false);
    setMotDePasse('');
    setIsMotDePasseVisible(false);
    reinitialiserMessages();
  }

  async function confirmerSuppression(): Promise<void> {
    const resultat = await supprimerMonCompte({ motDePasse });
    if (resultat.ok) {
      fermerConfirmation();
      props.onApresSuppression?.();
    }
  }

  return (
    <div className={styles.section}>
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      <div className={styles.actions}>
        <Button
          variant="secondary"
          isDisabled={isExportEnCours}
          onClick={() => {
            void exporterDonnees();
          }}
        >
          Exporter mes données (JSON)
        </Button>
        {props.isAdministrateur ? null : (
          <Button
            variant="danger"
            isDisabled={isSuppressionEnCours}
            onClick={() => {
              reinitialiserMessages();
              setIsModalOuverte(true);
            }}
          >
            Supprimer mon compte
          </Button>
        )}
      </div>
      {props.isAdministrateur ? (
        <p>Ce compte administrateur ne peut pas être supprimé ici ; contactez l&apos;équipe.</p>
      ) : null}

      <Modal
        isOpen={isModalOuverte}
        title="Confirmer la suppression du compte"
        onClose={fermerConfirmation}
        footer={
          <div className={styles.actions}>
            <Button variant="secondary" onClick={fermerConfirmation}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isDisabled={isSuppressionEnCours || motDePasse.length === 0}
              onClick={() => {
                void confirmerSuppression();
              }}
            >
              Confirmer la suppression
            </Button>
          </div>
        }
      >
        <p>
          Cette action est irréversible et supprime définitivement votre compte et vos données.
          Saisissez votre mot de passe pour confirmer.
        </p>
        <Button
          variant="secondary"
          isDisabled={isExportEnCours}
          onClick={() => {
            void exporterDonnees();
          }}
        >
          Télécharger mes données avant
        </Button>
        <div className={styles.passwordField}>
          <label className={styles.label} htmlFor={passwordId}>
            Mot de passe
          </label>
          <div className={styles.passwordRow}>
            <input
              id={passwordId}
              name="motDePasseSuppression"
              type={isMotDePasseVisible ? 'text' : 'password'}
              className={styles.passwordInput}
              value={motDePasse}
              autoComplete="current-password"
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
      </Modal>
    </div>
  );
}
