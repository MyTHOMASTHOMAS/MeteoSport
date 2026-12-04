/**
 * [WEB-FT-006] Recueil et retrait du consentement aux données de forme physique
 * avec accès à la politique de confidentialité (`SPEC-AUTH-05`, `CASE-AUTH-27`,
 * `CASE-AUTH-75`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import { CheckboxField } from "../../ui/checkbox-field.js";
import styles from "./auth-features.module.css";

/** Propriétés du composant {@link ConsentForm}. */
export interface ConsentFormProps {
  /** Indique si le consentement est actuellement actif. */
  readonly consentementActif: boolean;
  /** Indique si une opération sur le consentement est en cours. */
  readonly isEnCours?: boolean;
  /** Action déclenchée pour accorder le consentement. */
  readonly onAccorder: () => Promise<void> | void;
  /** Action déclenchée pour retirer le consentement. */
  readonly onRetirer: () => Promise<void> | void;
  /** Action optionnelle pour ouvrir la politique de confidentialité. */
  readonly onOuvrirPolitique?: () => void;
}

/**
 * Composant de gestion du consentement (octroi explicite non pré-coché et retrait).
 *
 * @param props Propriétés du formulaire de consentement.
 * @returns Élément de gestion du consentement JSX.
 */
export function ConsentForm(props: ConsentFormProps): JSX.Element {
  const [isFormulaireOuvert, setIsFormulaireOuvert] = useState(false);
  const [isAccordCoche, setIsAccordCoche] = useState(false);

  if (props.consentementActif) {
    return (
      <div className={styles.form}>
        <AlertBanner tone="success">
          Consentement actif : vos données de forme personnalisent vos calculs.
        </AlertBanner>
        <div className={styles.actions}>
          <Button
            variant="danger"
            isDisabled={props.isEnCours ?? false}
            onClick={() => {
              void props.onRetirer();
            }}
          >
            Retirer mon consentement
          </Button>
          {props.onOuvrirPolitique ? (
            <Button variant="secondary" onClick={props.onOuvrirPolitique}>
              Politique de confidentialité
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.form}>
      <AlertBanner tone="info">
        Donnez votre consentement pour enregistrer vos données de forme physique
        (âge, poids, taille, VMA). Sans consentement, les valeurs par défaut
        s&apos;appliquent.
      </AlertBanner>
      {!isFormulaireOuvert ? (
        <div className={styles.actions}>
          <Button
            variant="primary"
            isDisabled={props.isEnCours ?? false}
            onClick={() => {
              setIsAccordCoche(false);
              setIsFormulaireOuvert(true);
            }}
          >
            Donner mon consentement
          </Button>
          {props.onOuvrirPolitique ? (
            <Button variant="secondary" onClick={props.onOuvrirPolitique}>
              Politique de confidentialité
            </Button>
          ) : null}
        </div>
      ) : (
        <div className={styles.form}>
          <CheckboxField
            label="J'accepte que mes données de forme soient enregistrées et utilisées pour personnaliser mes calculs"
            isChecked={isAccordCoche}
            isDisabled={props.isEnCours ?? false}
            onChange={setIsAccordCoche}
          />
          <div className={styles.actions}>
            <Button
              variant="primary"
              isDisabled={!isAccordCoche || (props.isEnCours ?? false)}
              onClick={() => {
                setIsFormulaireOuvert(false);
                setIsAccordCoche(false);
                void props.onAccorder();
              }}
            >
              Confirmer mon consentement
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setIsFormulaireOuvert(false);
                setIsAccordCoche(false);
              }}
            >
              Annuler
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
