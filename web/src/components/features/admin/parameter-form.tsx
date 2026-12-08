/**
 * [WEB-FT-035] Formulaire de modification d'un paramètre métier avec contrôle
 * des bornes et motif obligatoire (`SPEC-ADMIN-03`, `SPEC-ARCH-05`, `ADR-003`).
 *
 * @packageDocumentation
 */
import type {
  DemandeModificationParametre,
  Parametre,
} from "@meteosport/shared/types/admin.types.js";
import type { ValeurJson } from "@meteosport/shared/types/common.types.js";
import { type FormEvent, type JSX, useState } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Badge } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { EmptyState } from "../../ui/empty-state.js";
import { Loader } from "../../ui/loader.js";
import { SelectField, type SelectOption } from "../../ui/select-field.js";
import { TextField } from "../../ui/text-field.js";
import styles from "./admin-features.module.css";

/** Propriétés du composant {@link ParameterForm}. */
export interface ParameterFormProps {
  /** Liste des paramètres métier administrables. */
  readonly parametres: readonly Parametre[];
  /** Indique si le chargement des paramètres est en cours. */
  readonly isChargement?: boolean;
  /** Indique si une modification est en cours d'enregistrement. */
  readonly isEnCours?: boolean;
  /** Message d'erreur serveur éventuel. */
  readonly erreur?: string | null;
  /** Callback appelé lors de la soumission d'une modification valide. */
  readonly onModifier: (
    corps: DemandeModificationParametre,
  ) => Promise<void> | void;
}

interface ErreursParametre {
  readonly valeur?: string;
  readonly motif?: string;
}

const LONGUEUR_MAX_MOTIF = 500;

function formaterValeurInitiale(valeur: ValeurJson): string {
  if (typeof valeur === "string") {
    return valeur;
  }
  return JSON.stringify(valeur);
}

/** @complexityExemption Validation typée multi-formats (nombre/bornes, booléen, JSON/chaîne) */
function parserValeurParametre(
  brute: string,
  parametre: Parametre,
): { readonly valeur?: ValeurJson; readonly erreur?: string } {
  const trim = brute.trim();
  if (trim.length === 0) {
    return { erreur: "La valeur est obligatoire." };
  }

  if (typeof parametre.valeur === "number") {
    const nombre = Number(trim.replace(",", "."));
    if (!Number.isFinite(nombre)) {
      return { erreur: "Valeur numérique invalide." };
    }
    if (parametre.borneMin !== null && nombre < parametre.borneMin) {
      return {
        erreur: `Valeur inférieure au minimum (${parametre.borneMin}).`,
      };
    }
    if (parametre.borneMax !== null && nombre > parametre.borneMax) {
      return {
        erreur: `Valeur supérieure au maximum (${parametre.borneMax}).`,
      };
    }
    return { valeur: nombre };
  }

  if (typeof parametre.valeur === "boolean") {
    if (trim === "true") {
      return { valeur: true };
    }
    if (trim === "false") {
      return { valeur: false };
    }
    return { erreur: "Valeur booléenne attendue (true ou false)." };
  }

  return { valeur: trim };
}

/**
 * Formulaire d'administration permettant de sélectionner un paramètre métier,
 * d'en modifier la valeur dans ses bornes autorisées et de fournir un motif.
 *
 * @param props Propriétés du formulaire de paramètres.
 * @returns Élément formulaire JSX.
 */
export function ParameterForm(props: ParameterFormProps): JSX.Element {
  const [cleSelectionnee, setCleSelectionnee] = useState(
    props.parametres[0]?.cle ?? "",
  );
  const parametreCourant =
    props.parametres.find((p) => p.cle === cleSelectionnee) ??
    props.parametres[0];

  const [saisie, setSaisie] = useState<{
    readonly cle: string;
    readonly valeur: string;
  } | null>(null);
  const [motif, setMotif] = useState("");
  const [erreurs, setErreurs] = useState<ErreursParametre>({});

  if (props.isChargement) {
    return <Loader label="Chargement des paramètres..." />;
  }

  if (!parametreCourant) {
    return (
      <EmptyState
        title="Aucun paramètre configurable"
        message="Aucun paramètre métier n'a été retourné par le serveur."
      />
    );
  }

  const valeurSaisie =
    saisie !== null && saisie.cle === parametreCourant.cle
      ? saisie.valeur
      : formaterValeurInitiale(parametreCourant.valeur);

  const optionsParametres: readonly SelectOption[] = props.parametres.map(
    (p) => ({
      value: p.cle,
      label: `${p.libelle} (${p.cle})`,
    }),
  );

  function handleSelectParametre(nouvelleCle: string): void {
    setCleSelectionnee(nouvelleCle);
    setSaisie(null);
    setErreurs({});
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (!parametreCourant) {
      return;
    }
    const parsed = parserValeurParametre(valeurSaisie, parametreCourant);
    const motifTrim = motif.trim();
    const nouvellesErreurs: { valeur?: string; motif?: string } = {};
    if (parsed.erreur) {
      nouvellesErreurs.valeur = parsed.erreur;
    }
    if (motifTrim.length === 0) {
      nouvellesErreurs.motif = "Le motif est obligatoire.";
    } else if (motifTrim.length > LONGUEUR_MAX_MOTIF) {
      nouvellesErreurs.motif = "Le motif ne doit pas dépasser 500 caractères.";
    }

    setErreurs(nouvellesErreurs);
    if (
      Object.keys(nouvellesErreurs).length > 0 ||
      parsed.valeur === undefined
    ) {
      return;
    }

    await props.onModifier({
      cle: parametreCourant.cle,
      valeur: parsed.valeur,
      motif: motifTrim,
    });
    setSaisie(null);
    setMotif("");
  }

  return (
    <Card
      title="Paramètres métier"
      headerAction={<Badge tone="neutral">{parametreCourant.domaine}</Badge>}
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="admin-parameter-form"
      >
        {props.erreur ? (
          <AlertBanner tone="danger">{props.erreur}</AlertBanner>
        ) : null}

        <SelectField
          label="Paramètre à modifier"
          name="cleParametre"
          value={parametreCourant.cle}
          options={optionsParametres}
          onChange={handleSelectParametre}
        />

        <p className={styles.metaText}>
          Unité : {parametreCourant.unite ?? "aucune"} · Bornes :{" "}
          {parametreCourant.borneMin ?? "—"} à{" "}
          {parametreCourant.borneMax ?? "—"}
        </p>

        <TextField
          label="Nouvelle valeur"
          name="valeurParametre"
          value={valeurSaisie}
          onChange={(valeur) => {
            setSaisie({ cle: parametreCourant.cle, valeur });
          }}
          error={erreurs.valeur}
          isRequired
        />

        <TextField
          label="Motif de la modification"
          name="motifParametre"
          value={motif}
          onChange={setMotif}
          error={erreurs.motif}
          isRequired
        />

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={props.isEnCours}>
            {props.isEnCours ? "Enregistrement..." : "Enregistrer le paramètre"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
