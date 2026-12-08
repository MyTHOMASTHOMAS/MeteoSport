/**
 * [WEB-FT-033] Formulaire d'administration pour créer ou modifier une alerte
 * et ses rattachements aux activités ciblées (`SPEC-ADMIN-02`, `R-11`).
 *
 * @packageDocumentation
 */
import type {
  AlerteAdmin,
  DemandeAlerte,
} from "@meteosport/shared/types/admin.types.js";
import { type FormEvent, type JSX, useState } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { CheckboxField } from "../../ui/checkbox-field.js";
import { TextField } from "../../ui/text-field.js";
import styles from "./admin-features.module.css";

/** Propriétés du composant {@link AdminAlertForm}. */
export interface AdminAlertFormProps {
  /** Alerte existante à modifier, ou `null`/`undefined` pour une création. */
  readonly alerteInitiale?: AlerteAdmin | null;
  /** Indique si la soumission est en cours. */
  readonly isEnCours?: boolean;
  /** Message d'erreur serveur éventuel. */
  readonly erreur?: string | null;
  /** Callback de soumission du formulaire. */
  readonly onSoumettre: (
    corps: DemandeAlerte,
    alerteId?: string,
  ) => Promise<void> | void;
  /** Callback d'annulation en mode édition. */
  readonly onAnnuler?: () => void;
}

interface ErreursAlerte {
  readonly activiteIds?: string;
  readonly contenu?: string;
  readonly debut?: string;
  readonly expireLe?: string;
}

const MOTIF_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const LONGUEUR_MAX_CONTENU = 2000;

function validerDatesAlerte(
  debut: string,
  expireLe: string,
  isSansEcheance: boolean,
): { readonly debut?: string; readonly expireLe?: string } {
  const erreurs: { debut?: string; expireLe?: string } = {};
  const debutTrim = debut.trim();
  const expireTrim = expireLe.trim();

  const debutMs = debutTrim.length > 0 ? Date.parse(debutTrim) : null;
  if (debutTrim.length > 0 && Number.isNaN(debutMs)) {
    erreurs.debut = "Date de début ISO invalide.";
  }

  if (!isSansEcheance) {
    const expireMs = Date.parse(expireTrim);
    if (expireTrim.length === 0 || Number.isNaN(expireMs)) {
      erreurs.expireLe = "Date d'échéance ISO invalide.";
    } else if (
      debutMs !== null &&
      !Number.isNaN(debutMs) &&
      expireMs <= debutMs
    ) {
      erreurs.expireLe = "L'échéance doit suivre le début de l'alerte.";
    }
  }
  return erreurs;
}

function validerFormulaireAlerte(saisie: {
  readonly activiteIds: readonly string[];
  readonly contenu: string;
  readonly debut: string;
  readonly expireLe: string;
  readonly sansEcheance: boolean;
}): ErreursAlerte {
  const erreurs: {
    activiteIds?: string;
    contenu?: string;
    debut?: string;
    expireLe?: string;
  } = {};

  if (saisie.activiteIds.length === 0) {
    erreurs.activiteIds = "Une alerte est rattachée à au moins une activité.";
  }
  if (saisie.contenu.trim().length > LONGUEUR_MAX_CONTENU) {
    erreurs.contenu = "Le contenu ne doit pas dépasser 2000 caractères.";
  }

  const errDates = validerDatesAlerte(
    saisie.debut,
    saisie.expireLe,
    saisie.sansEcheance,
  );
  if (errDates.debut) {
    erreurs.debut = errDates.debut;
  }
  if (errDates.expireLe) {
    erreurs.expireLe = errDates.expireLe;
  }

  return erreurs;
}

/**
 * Formulaire d'administration pour créer ou modifier une alerte rattachée à
 * des sentiers ou spots précis.
 *
 * @param props Propriétés du formulaire d'alerte.
 * @returns Élément formulaire JSX.
 */
export function AdminAlertForm(props: AdminAlertFormProps): JSX.Element {
  const initiale = props.alerteInitiale ?? null;

  const [activiteIds, setActiviteIds] = useState<readonly string[]>(
    initiale ? [...initiale.activiteIds] : [],
  );
  const [nouvelId, setNouvelId] = useState("");
  const [erreurId, setErreurId] = useState<string | undefined>(undefined);
  const [contenu, setContenu] = useState(initiale?.contenu ?? "");
  const [debut, setDebut] = useState(initiale?.debut ?? "");
  const [sansEcheance, setSansEcheance] = useState(
    initiale ? initiale.expireLe === null : true,
  );
  const [expireLe, setExpireLe] = useState(initiale?.expireLe ?? "");
  const [erreurs, setErreurs] = useState<ErreursAlerte>({});

  function handleAjouterActivite(): void {
    const idTrim = nouvelId.trim();
    if (!MOTIF_UUID.test(idTrim)) {
      setErreurId("Identifiant UUID invalide.");
      return;
    }
    if (activiteIds.includes(idTrim)) {
      setErreurId("Cette activité est déjà rattachée.");
      return;
    }
    setErreurId(undefined);
    setActiviteIds((prev) => [...prev, idTrim]);
    setNouvelId("");
  }

  function handleRetirerActivite(idCible: string): void {
    setActiviteIds((prev) => prev.filter((id) => id !== idCible));
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const validation = validerFormulaireAlerte({
      activiteIds,
      contenu,
      debut,
      expireLe,
      sansEcheance,
    });
    setErreurs(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const corps: DemandeAlerte = {
      activiteIds: [...activiteIds],
      expireLe: sansEcheance ? null : new Date(expireLe.trim()).toISOString(),
      contenu: contenu.trim(),
      ...(debut.trim().length > 0
        ? { debut: new Date(debut.trim()).toISOString() }
        : {}),
    };

    await props.onSoumettre(corps, initiale?.id);
  }

  return (
    <Card
      title={
        initiale ? "Modifier une alerte" : "Créer une alerte d'administration"
      }
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="admin-alert-form"
      >
        {props.erreur ? (
          <AlertBanner tone="danger">{props.erreur}</AlertBanner>
        ) : null}

        <div className={styles.inlineAddRow}>
          <div className={styles.inlineAddField}>
            <TextField
              label="Ajouter une activité (UUID)"
              name="nouvelActiviteId"
              value={nouvelId}
              onChange={setNouvelId}
              error={erreurId ?? erreurs.activiteIds}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={handleAjouterActivite}
          >
            Ajouter
          </Button>
        </div>

        {activiteIds.length > 0 ? (
          <ul className={styles.chipList}>
            {activiteIds.map((id) => (
              <li key={id} className={styles.chip}>
                <span>{id}</span>
                <Button
                  type="button"
                  variant="secondary"
                  ariaLabel={`Retirer ${id}`}
                  onClick={() => {
                    handleRetirerActivite(id);
                  }}
                >
                  ×
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        <TextField
          label="Message de l'alerte"
          name="contenu"
          value={contenu}
          onChange={setContenu}
          error={erreurs.contenu}
        />

        <TextField
          label="Début (ISO 8601, facultatif)"
          name="debut"
          value={debut}
          onChange={setDebut}
          placeholder="2026-12-04T08:00:00+04:00"
          error={erreurs.debut}
        />

        <CheckboxField
          label="Sans date d'échéance"
          name="sansEcheance"
          isChecked={sansEcheance}
          onChange={setSansEcheance}
        />

        {!sansEcheance ? (
          <TextField
            label="Échéance (ISO 8601)"
            name="expireLe"
            value={expireLe}
            onChange={setExpireLe}
            placeholder="2026-12-05T18:00:00+04:00"
            error={erreurs.expireLe}
            isRequired
          />
        ) : null}

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={props.isEnCours}>
            {props.isEnCours
              ? "Enregistrement..."
              : initiale
                ? "Mettre à jour l'alerte"
                : "Créer l'alerte"}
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
