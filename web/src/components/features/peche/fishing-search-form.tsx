/**
 * [WEB-FT-025] Formulaire de recherche de recommandation de spots de pêche
 * du jour même : créneau sur place et point de départ (`SPEC-PECHE-01`,
 * `R-18`, `ADR-005`).
 *
 * @packageDocumentation
 */
import { EMPRISE_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from "@meteosport/shared/types/fishing.types.js";
import {
  jourReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";
import { type FormEvent, type JSX, useState } from "react";

import { useFishing } from "../../../hooks/use-fishing.hook.js";
import { AlertBanner } from "../../ui/alert-banner.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { TextField } from "../../ui/text-field.js";
import styles from "./peche-features.module.css";

/** Propriétés du composant {@link FishingSearchForm}. */
export interface FishingSearchFormProps {
  /** Libellé du bouton de soumission (utile si réutilisé). */
  readonly submitLabel?: string;
  /** Callback déclenché lorsqu'une recommandation aboutit avec succès. */
  readonly onSucces?: (recommandation: RecommandationPeche) => void;
}

interface ErreursFormulairePeche {
  readonly latitude?: string;
  readonly longitude?: string;
  readonly dureeMinutes?: string;
  readonly heureDebut?: string;
}

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;
const DUREE_MAX_MINUTES = 24 * 60;

function formaterJourAffiche(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const j = String(c.jour).padStart(2, "0");
  const m = String(c.mois).padStart(2, "0");
  return `${j}/${m}/${c.annee}`;
}

function normaliserHeure(brute: string): string | null {
  const propre = brute.trim().replace("h", ":");
  if (propre.length === 0) {
    return null;
  }
  const match = MOTIF_HEURE.exec(propre);
  if (!match) {
    return null;
  }
  return `${match[1]}:${match[2]}`;
}

function validerCoordonnee(
  brute: string,
  min: number,
  max: number,
  nom: string,
): string | undefined {
  const valeur = Number(brute.trim().replace(",", "."));
  if (brute.trim().length === 0 || !Number.isFinite(valeur)) {
    return `${nom} invalide.`;
  }
  if (valeur < min || valeur > max) {
    return `${nom} hors de La Réunion.`;
  }
  return undefined;
}

function validerFormulairePeche(saisie: {
  readonly latitude: string;
  readonly longitude: string;
  readonly dureeMinutes: string;
  readonly heureDebut: string;
}): ErreursFormulairePeche {
  const erreurs: {
    latitude?: string;
    longitude?: string;
    dureeMinutes?: string;
    heureDebut?: string;
  } = {};

  const errLat = validerCoordonnee(
    saisie.latitude,
    EMPRISE_REUNION.sud,
    EMPRISE_REUNION.nord,
    "Latitude",
  );
  if (errLat) {
    erreurs.latitude = errLat;
  }

  const errLon = validerCoordonnee(
    saisie.longitude,
    EMPRISE_REUNION.ouest,
    EMPRISE_REUNION.est,
    "Longitude",
  );
  if (errLon) {
    erreurs.longitude = errLon;
  }

  const duree = Number(saisie.dureeMinutes.trim());
  if (!Number.isInteger(duree) || duree <= 0 || duree > DUREE_MAX_MINUTES) {
    erreurs.dureeMinutes =
      "La durée doit être un entier entre 1 et 1440 minutes.";
  }

  const heureTrim = saisie.heureDebut.trim();
  if (heureTrim.length > 0 && normaliserHeure(heureTrim) === null) {
    erreurs.heureDebut = "Format d'heure attendu : HH:MM.";
  }

  return erreurs;
}

/**
 * Formulaire de saisie du créneau sur place et du point de départ pour
 * recommander les spots de pêche du jour même.
 *
 * @param props Propriétés du formulaire pêche.
 * @returns Élément formulaire JSX.
 */
export function FishingSearchForm(props: FishingSearchFormProps): JSX.Element {
  const { demande, isChargement, erreur, recommander } = useFishing();

  const [libelleDepart, setLibelleDepart] = useState(
    demande?.depart.libelle ?? "",
  );
  const [latitude, setLatitude] = useState(
    demande ? String(demande.depart.latitude) : "-21.0097",
  );
  const [longitude, setLongitude] = useState(
    demande ? String(demande.depart.longitude) : "55.2697",
  );
  const [dureeMinutes, setDureeMinutes] = useState(
    demande ? String(demande.dureeMinutes) : "180",
  );
  const [heureDebut, setHeureDebut] = useState(demande?.heureDebut ?? "");
  const [erreurs, setErreurs] = useState<ErreursFormulairePeche>({});

  const aujourdHui = new Date();
  const libelleJour = `${formaterJourAffiche(aujourdHui)} (${jourReunion(aujourdHui)})`;

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const validation = validerFormulairePeche({
      latitude,
      longitude,
      dureeMinutes,
      heureDebut,
    });
    setErreurs(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const demandeValide: DemandeRecommandation = {
      depart: {
        latitude: Number(latitude.trim().replace(",", ".")),
        longitude: Number(longitude.trim().replace(",", ".")),
        libelle: libelleDepart.trim().length > 0 ? libelleDepart.trim() : null,
      },
      dureeMinutes: Number(dureeMinutes.trim()),
      heureDebut: normaliserHeure(heureDebut),
    };

    const resultat = await recommander(demandeValide);
    if (resultat.ok && props.onSucces) {
      props.onSucces(resultat.donnees);
    }
  }

  return (
    <Card title="Créneau et point de départ">
      <form
        className={styles.form}
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        noValidate
        data-testid="fishing-search-form"
      >
        <p className={styles.metaText}>
          Sortie prévue pour aujourd&apos;hui : {libelleJour}. Le temps de
          trajet s&apos;ajoute au créneau sur place.
        </p>

        {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

        <TextField
          label="Lieu de départ (facultatif)"
          name="libelleDepart"
          value={libelleDepart}
          onChange={setLibelleDepart}
          placeholder="Ex. Saint-Gilles-les-Bains"
        />

        <div className={styles.fieldGrid}>
          <TextField
            label="Latitude de départ"
            name="latitude"
            type="number"
            step="0.0001"
            value={latitude}
            onChange={setLatitude}
            error={erreurs.latitude}
            isRequired
          />
          <TextField
            label="Longitude de départ"
            name="longitude"
            type="number"
            step="0.0001"
            value={longitude}
            onChange={setLongitude}
            error={erreurs.longitude}
            isRequired
          />
        </div>

        <div className={styles.fieldGrid}>
          <TextField
            label="Durée sur place (minutes)"
            name="dureeMinutes"
            type="number"
            min={1}
            max={DUREE_MAX_MINUTES}
            value={dureeMinutes}
            onChange={setDureeMinutes}
            error={erreurs.dureeMinutes}
            isRequired
          />
          <TextField
            label="Heure de début sur place (HH:MM, facultatif)"
            name="heureDebut"
            type="time"
            value={heureDebut}
            onChange={setHeureDebut}
            error={erreurs.heureDebut}
            hint="Par défaut : heure courante à La Réunion."
          />
        </div>

        <div className={styles.actionsRow}>
          <Button type="submit" isDisabled={isChargement} isFullWidth>
            {isChargement
              ? "Calcul en cours..."
              : (props.submitLabel ?? "Recommander des spots")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
