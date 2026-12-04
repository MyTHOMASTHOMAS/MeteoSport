/**
 * @pendingAudit Formulaire d'ajustement extrait de `itinerary-summary.tsx` (`SPEC-TRAIL-02`), à inscrire à l'inventaire des signatures web.
 * [WEB-FT-013] Formulaire d'ajustement du trajet choisi : remplacement d'un
 * sentier emprunté par un autre sentier du référentiel (`SPEC-TRAIL-02`).
 * Le serveur valide le remplacement (référentiel, continuité) ; un refus est
 * affiché par la page sans modifier le trajet.
 *
 * @packageDocumentation
 */
import { type JSX, useState } from "react";

import { Button } from "../../ui/button.js";
import { SelectField, type SelectOption } from "../../ui/select-field.js";
import { TextField } from "../../ui/text-field.js";
import styles from "./trail-features.module.css";

/** Propriétés du composant {@link RouteAdjustForm}. */
export interface RouteAdjustFormProps {
  /** Sentiers empruntés par le trajet choisi. */
  readonly sentiers: readonly { readonly id: string; readonly nom: string }[];
  /** Sentiers de remplacement proposés ; sans liste, saisie de l'identifiant. */
  readonly sentiersAlternatifs?: readonly SelectOption[];
  /** Indique si un ajustement est en cours. */
  readonly isAjustement?: boolean;
  /** Envoie la demande d'ajustement. */
  readonly onAjuster: (
    sentierRemplaceId: string,
    sentierRemplacantId: string,
  ) => void;
}

/**
 * Action « Ajuster le trajet » et choix du remplacement d'un sentier.
 *
 * @param props Propriétés du formulaire.
 * @returns Élément formulaire JSX.
 */
export function RouteAdjustForm(props: RouteAdjustFormProps): JSX.Element {
  const [isOuvert, setIsOuvert] = useState(false);
  const [sentierRemplaceId, setSentierRemplaceId] = useState("");
  const [sentierRemplacantId, setSentierRemplacantId] = useState("");
  const remplacant = sentierRemplacantId.trim();
  const isIncomplet =
    !sentierRemplaceId || !remplacant || sentierRemplaceId === remplacant;

  const alternatifs = props.sentiersAlternatifs ?? [];
  const boutonAjuster = (
    <div className={styles.actions}>
      <Button
        type="button"
        variant="secondary"
        isDisabled={props.isAjustement}
        onClick={() => setIsOuvert(true)}
      >
        Ajuster le trajet
      </Button>
    </div>
  );
  if (!isOuvert) return boutonAjuster;

  return (
    <>
      {boutonAjuster}
      <form
        className={styles.fieldGroup}
        aria-label="Ajustement du trajet"
        onSubmit={(evenement) => {
          evenement.preventDefault();
          if (!isIncomplet) props.onAjuster(sentierRemplaceId, remplacant);
        }}
      >
        <SelectField
          label="Sentier à remplacer"
          value={sentierRemplaceId}
          options={props.sentiers.map((s) => ({ value: s.id, label: s.nom }))}
          placeholder="Choisir un sentier"
          onChange={setSentierRemplaceId}
        />
        {alternatifs.length > 0 ? (
          <SelectField
            label="Sentier de remplacement"
            value={sentierRemplacantId}
            options={alternatifs}
            placeholder="Choisir une alternative"
            onChange={setSentierRemplacantId}
          />
        ) : (
          <TextField
            label="Sentier de remplacement"
            hint="Identifiant du sentier officiel qui relie les mêmes points."
            value={sentierRemplacantId}
            onChange={setSentierRemplacantId}
          />
        )}
        <div className={styles.actions}>
          <Button
            type="submit"
            variant="primary"
            isDisabled={props.isAjustement || isIncomplet}
          >
            Appliquer l'ajustement
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsOuvert(false)}
          >
            Annuler
          </Button>
        </div>
      </form>
    </>
  );
}
