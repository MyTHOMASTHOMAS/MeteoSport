/**
 * [WEB-FT-010] Formulaire de recherche d'itinéraire trail du jour même
 * (`SPEC-TRAIL-01`, `R-18`, `REQ-001`, `REQ-002`, `REQ-008`).
 *
 * @packageDocumentation
 */
import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  type TypeSortie,
} from '@meteosport/shared/constants/trail.constants.js';
import type { ReponseItineraire } from '@meteosport/shared/types/itinerary.types.js';
import {
  heureReunion,
  jourReunion,
  versFuseauReunion,
} from '@meteosport/shared/utils/datetime.utils.js';
import { type FormEvent, type JSX, useId, useState } from 'react';

import { useTrailLandmarks } from '../../../hooks/use-trail-landmarks.hook.js';
import { useTrailSearch } from '../../../hooks/use-trail-search.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { SelectField, type SelectOption } from '../../ui/select-field.js';
import { TextField } from '../../ui/text-field.js';
import styles from './trail-features.module.css';

/** Propriétés du composant {@link TrailSearchForm}. */
export interface TrailSearchFormProps {
  /** Callback déclenché lorsqu'une recherche aboutit avec succès. */
  readonly onSucces?: (reponse: ReponseItineraire) => void;
}

interface ErreursFormulaireRecherche {
  readonly depart?: string;
  readonly arrivee?: string;
  readonly heureDepart?: string;
  readonly deniveleAccepte?: string;
}

const OPTIONS_TYPE_SORTIE: readonly RadioOption[] = Object.freeze([
  { value: TYPE_SORTIE_ALLER_SIMPLE, label: 'Aller simple' },
  { value: TYPE_SORTIE_ALLER_RETOUR, label: 'Aller-retour' },
]);

const OPTIONS_DIFFICULTE: readonly SelectOption[] = Object.freeze([
  { value: '', label: 'Toutes' },
  { value: 'tres_facile', label: 'Très facile' },
  { value: 'facile', label: 'Facile' },
  { value: 'moyen', label: 'Moyen' },
  { value: 'difficile', label: 'Difficile' },
  { value: 'tres_difficile', label: 'Très difficile' },
]);

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;

function formaterJourAffiche(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const j = String(c.jour).padStart(2, '0');
  const m = String(c.mois).padStart(2, '0');
  return `${j}/${m}/${c.annee}`;
}

function normaliserHeureSaisie(brute: string): string | null {
  const texte = brute.trim().replace('h', ':');
  const match = MOTIF_HEURE.exec(texte);
  if (!match) {
    return null;
  }
  return `${match[1]}:${match[2]}`;
}

function construireIsoReunion(instant: Readonly<Date>, hhmm: string): string {
  const jour = jourReunion(instant);
  return `${jour}T${hhmm}:00+04:00`;
}

function validerArrivee(
  depart: string,
  arrivee: string,
  typeSortie: TypeSortie,
): string | undefined {
  if (arrivee.length === 0) {
    return "Le point d'arrivée est obligatoire.";
  }
  if (depart.toLowerCase() !== arrivee.toLowerCase()) {
    return undefined;
  }
  if (typeSortie === TYPE_SORTIE_ALLER_RETOUR) {
    return "L'arrivée doit être différente du départ ; pour une boucle, utilisez la suggestion de trace.";
  }
  return "Départ identique à l'arrivée : choisissez l'aller-retour ou un autre point d'arrivée.";
}

function validerHeure(
  heure: string,
  isHeureModifiee: boolean,
  maintenant: Readonly<Date>,
): string | undefined {
  const normalisee = normaliserHeureSaisie(heure);
  if (normalisee === null) {
    return "L'heure de départ est obligatoire (format HH:MM).";
  }
  if (isHeureModifiee && normalisee < heureReunion(maintenant)) {
    return "L'heure de départ ne peut pas être antérieure à l'heure actuelle.";
  }
  return undefined;
}

function validerDenivele(brute: string): string | undefined {
  const texte = brute.trim();
  if (texte.length === 0) {
    return 'Le dénivelé accepté est obligatoire.';
  }
  const valeur = Number(texte);
  if (!Number.isFinite(valeur) || valeur <= 0) {
    return 'Le dénivelé accepté doit être un nombre strictement positif.';
  }
  return undefined;
}

/** Critères de la dernière recherche, repris au retour par « Modifier ». */
function saisiesInitiales(criteres: unknown): {
  readonly depart: string;
  readonly arrivee: string;
  readonly typeSortie: TypeSortie;
  readonly denivele: string;
  readonly difficulteMaximale: string;
} {
  const c = (criteres ?? {}) as {
    readonly depart?: { readonly nom?: string };
    readonly arrivee?: { readonly nom?: string };
    readonly typeSortie?: TypeSortie;
    readonly deniveleAccepte?: number;
    readonly difficulteMaximale?: string | null;
  };
  return {
    depart: c.depart?.nom ?? '',
    arrivee: c.arrivee?.nom ?? '',
    typeSortie: c.typeSortie ?? TYPE_SORTIE_ALLER_SIMPLE,
    denivele: c.deniveleAccepte === undefined ? '' : String(c.deniveleAccepte),
    difficulteMaximale: c.difficulteMaximale ?? '',
  };
}

/**
 * Formulaire de recherche d'itinéraire trail du jour même (`depart` -> `arrivee`).
 *
 * @param props Propriétés du formulaire.
 * @returns Élément formulaire JSX.
 */
export function TrailSearchForm(props: TrailSearchFormProps): JSX.Element {
  const { rechercher, isChargement, erreur, criteres } = useTrailSearch();
  const [initial] = useState(() => saisiesInitiales(criteres));
  const reperes = useTrailLandmarks();
  const idPoints = useId();
  const [instantOuverture] = useState<Date>(() => new Date());
  const [depart, setDepart] = useState(initial.depart);
  const [arrivee, setArrivee] = useState(initial.arrivee);
  const [heureDepart, setHeureDepart] = useState(() => heureReunion(instantOuverture));
  const [heureModifiee, setHeureModifiee] = useState(false);
  const [typeSortie, setTypeSortie] = useState<TypeSortie>(initial.typeSortie);
  const [denivele, setDenivele] = useState(initial.denivele);
  const [difficulteMaximale, setDifficulteMaximale] = useState(initial.difficulteMaximale);
  const [erreurs, setErreurs] = useState<ErreursFormulaireRecherche>({});

  function handleHeureChange(valeur: string): void {
    setHeureDepart(valeur);
    setHeureModifiee(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const maintenant = new Date();
    const departTrim = depart.trim();
    const arriveeTrim = arrivee.trim();

    const errDepart = departTrim.length === 0 ? 'Le point de départ est obligatoire.' : undefined;
    const errArrivee = validerArrivee(departTrim, arriveeTrim, typeSortie);
    const heureEffective = heureModifiee ? heureDepart : heureReunion(maintenant);
    const errHeure = validerHeure(heureEffective, heureModifiee, maintenant);
    const errDenivele = validerDenivele(denivele);

    if (errDepart || errArrivee || errHeure || errDenivele) {
      setErreurs({
        depart: errDepart,
        arrivee: errArrivee,
        heureDepart: errHeure,
        deniveleAccepte: errDenivele,
      });
      return;
    }

    setErreurs({});
    const hhmm = normaliserHeureSaisie(heureEffective) ?? heureReunion(maintenant);
    const reponse = await rechercher({
      depart: { nom: departTrim },
      arrivee: { nom: arriveeTrim },
      heureDepart: construireIsoReunion(maintenant, hhmm),
      heureModifiee,
      typeSortie,
      deniveleAccepte: Number(denivele.trim()),
      difficulteMaximale: difficulteMaximale.length > 0 ? difficulteMaximale : null,
    });

    if (reponse.ok) {
      props.onSucces?.(reponse.donnees);
    }
  }

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      <p className={styles.dateInfo}>
        Date de la sortie (jour même) : {formaterJourAffiche(instantOuverture)}
      </p>

      <TextField
        label="Départ"
        name="depart"
        list={idPoints}
        autoComplete="off"
        value={depart}
        onChange={setDepart}
        isRequired
        error={erreurs.depart}
      />

      <TextField
        label="Arrivée"
        name="arrivee"
        list={idPoints}
        autoComplete="off"
        value={arrivee}
        onChange={setArrivee}
        isRequired
        error={erreurs.arrivee}
      />

      <datalist id={idPoints}>
        {reperes?.pointsAcces.map((point) => (
          <option key={point} value={point} />
        ))}
      </datalist>

      <TextField
        label="Heure de départ"
        name="heureDepart"
        type="time"
        value={heureDepart}
        onChange={handleHeureChange}
        isRequired
        error={erreurs.heureDepart}
      />

      <RadioGroup
        legend="Type de sortie"
        name="typeSortie"
        options={OPTIONS_TYPE_SORTIE}
        value={typeSortie}
        onChange={(val) => setTypeSortie(val as TypeSortie)}
      />

      <TextField
        label="Dénivelé accepté (m)"
        name="deniveleAccepte"
        type="number"
        min={1}
        value={denivele}
        onChange={setDenivele}
        isRequired
        error={erreurs.deniveleAccepte}
      />

      <SelectField
        label="Difficulté maximale"
        name="difficulteMaximale"
        options={OPTIONS_DIFFICULTE}
        value={difficulteMaximale}
        onChange={setDifficulteMaximale}
      />

      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

      <div className={styles.actions}>
        <Button type="submit" isDisabled={isChargement}>
          Rechercher l&apos;itinéraire
        </Button>
      </div>
    </form>
  );
}
