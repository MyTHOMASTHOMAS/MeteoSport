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
} from "@meteosport/shared/constants/trail.constants.js";
import type {
  DemandeForcage,
  Forcage,
} from "@meteosport/shared/types/admin.types.js";
import { type FormEvent, type JSX, useState } from "react";

import { useAdminTrailStatus } from "../../../hooks/use-admin-trail-status.hook.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { CheckboxField } from "../../ui/checkbox-field.js";
import { RadioGroup, type RadioOption } from "../../ui/radio-group.js";
import { TextField } from "../../ui/text-field.js";
import styles from "./admin-features.module.css";

/** Propriétés du composant {@link TrailStatusForm}. */
export interface TrailStatusFormProps {
  /** Identifiant du sentier pré-sélectionné (facultatif). */
  readonly sentierId?: string;
  /** Nom du sentier affiché à titre indicatif (facultatif). */
  readonly nomSentier?: string;
  /** Callback déclenché après un forçage réussi. */
  readonly onSucces?: (forcage: Forcage) => void;
  /** Callback déclenché après la levée du forçage. */
  readonly onRetrait?: (sentierId: string) => void;
}

interface ErreursForcage {
  readonly sentierId?: string;
  readonly motif?: string;
  readonly expireLe?: string;
}

const OPTIONS_ETAT: readonly RadioOption[] = Object.freeze([
  { value: ETAT_SENTIER_FERME, label: "Fermé" },
  { value: ETAT_SENTIER_OUVERT, label: "Ouvert" },
]);

const MOTIF_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const LONGUEUR_MAX_MOTIF = 500;

function validerForcage(saisie: {
  readonly sentierId: string;
  readonly permanent: boolean;
  readonly expireLe: string;
  readonly motif: string;
}): ErreursForcage {
  const erreurs: { sentierId?: string; motif?: string; expireLe?: string } = {};
  if (!MOTIF_UUID.test(saisie.sentierId.trim())) {
    erreurs.sentierId = "Identifiant UUID du sentier invalide.";
  }
  const motifTrim = saisie.motif.trim();
  if (motifTrim.length === 0) {
    erreurs.motif = "Le motif est obligatoire.";
  } else if (motifTrim.length > LONGUEUR_MAX_MOTIF) {
    erreurs.motif = "Le motif ne doit pas dépasser 500 caractères.";
  }
  if (!saisie.permanent) {
    const parsed = Date.parse(saisie.expireLe.trim());
    if (saisie.expireLe.trim().length === 0 || Number.isNaN(parsed)) {
      erreurs.expireLe = "Date d'échéance ISO invalide.";
    }
  }
  return erreurs;
}

function normaliserIsoDate(brute: string): string {
  const parsed = new Date(brute.trim());
  return parsed.toISOString();
}

/**
 * Formulaire permettant à un administrateur de forcer (temporairement ou de
 * façon permanente) ou de rétablir l'état d'un sentier avec motif obligatoire.
 *
 * @param props Propriétés du formulaire de forçage.
 * @returns Élément formulaire JSX.
 */
export function TrailStatusForm(props: TrailStatusFormProps): JSX.Element {
  const { isEnCours, dernierForcage, erreur, forcerSentier, leverForcage } =
    useAdminTrailStatus();

  const [sentierId, setSentierId] = useState(props.sentierId ?? "");
  const [etat, setEtat] = useState<EtatSentierSignalable>(ETAT_SENTIER_FERME);
  const [permanent, setPermanent] = useState(true);
  const [expireLe, setExpireLe] = useState("");
  const [motif, setMotif] = useState("");
  const [erreurs, setErreurs] = useState<ErreursForcage>({});
  const [messageConfirmation, setMessageConfirmation] = useState<string | null>(
    null,
  );

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setMessageConfirmation(null);
    const validation = validerForcage({
      sentierId,
      permanent,
      expireLe,
      motif,
    });
    setErreurs(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const corps: DemandeForcage = {
      etat,
      expireLe: permanent ? null : normaliserIsoDate(expireLe),
      motif: motif.trim(),
    };
    const resultat = await forcerSentier(sentierId.trim(), corps);
    if (resultat.ok) {
      setMessageConfirmation(
        `État forcé enregistré (${resultat.donnees.etat}).`,
      );
      props.onSucces?.(resultat.donnees);
    }
  }

  async function handleLeverForcage(): Promise<void> {
    setMessageConfirmation(null);
    if (!MOTIF_UUID.test(sentierId.trim())) {
      setErreurs({ sentierId: "Identifiant UUID du sentier invalide." });
      return;
    }
    setErreurs({});
    const resultat = await leverForcage(sentierId.trim());
    if (resultat.ok) {
      setMessageConfirmation("Le forçage du sentier a été levé.");
      props.onRetrait?.(sentierId.trim());
    }
  }

  return (
    <Card
      title={
        props.nomSentier
          ? `Forçage d'état : ${props.nomSentier}`
          : "Forçage de l'état d'un sentier"
      }
    >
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

        {!props.sentierId ? (
          <TextField
            label="Identifiant UUID du sentier"
            name="sentierId"
            value={sentierId}
            onChange={setSentierId}
            error={erreurs.sentierId}
            isRequired
          />
        ) : null}

        <RadioGroup
          legend="État forcé"
          name="etatForcage"
          value={etat}
          options={OPTIONS_ETAT}
          onChange={(valeur) => {
            if (
              valeur === ETAT_SENTIER_FERME ||
              valeur === ETAT_SENTIER_OUVERT
            ) {
              setEtat(valeur);
            }
          }}
        />

        <CheckboxField
          label="Forçage permanent (sans date d'échéance)"
          name="forcagePermanent"
          isChecked={permanent}
          onChange={setPermanent}
        />

        {!permanent ? (
          <TextField
            label="Échéance du forçage (ISO 8601)"
            name="expireLe"
            value={expireLe}
            onChange={setExpireLe}
            placeholder="2026-12-31T18:00:00+04:00"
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

        {dernierForcage ? (
          <p className={styles.metaText}>
            Dernier forçage : {dernierForcage.etat} (posé le{" "}
            {dernierForcage.poseLe})
          </p>
        ) : null}

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={isEnCours}>
            {isEnCours ? "Enregistrement..." : "Forcer l'état"}
          </Button>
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
        </div>
      </form>
    </Card>
  );
}
