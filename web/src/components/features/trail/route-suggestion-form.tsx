/**
 * [WEB-FT-011] Formulaire de suggestion d'une trace trail par distance ou par
 * niveau (`SPEC-TRAIL-04`, `SPEC-TRAIL-01` R-18, `R-17`).
 *
 * @packageDocumentation
 */
import {
  MODE_RECHERCHE_DISTANCE,
  type ModeRecherche,
  TYPE_SORTIE_ALLER_SIMPLE,
  type TypeSortie,
} from '@meteosport/shared/constants/trail.constants.js';
import type { ReponseItineraire } from '@meteosport/shared/types/itinerary.types.js';
import { heureReunion, jourReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { type FormEvent, type JSX, useState } from 'react';

import { useRouteSuggestion } from '../../../hooks/use-route-suggestion.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { RadioGroup } from '../../ui/radio-group.js';
import { SelectField } from '../../ui/select-field.js';
import { TextField } from '../../ui/text-field.js';
import {
  type ErreursSuggestion,
  LIBELLES_NIVEAUX,
  NIVEAUX_DEFAUT,
  OPTIONS_DIFFICULTE_SUGGESTION,
  OPTIONS_MODE_SUGGESTION,
  OPTIONS_TYPE_SORTIE_SUGGESTION,
  formaterJourSuggestion,
  preparerRequeteSuggestion,
} from './route-suggestion-form.helper.js';
import styles from './trail-features.module.css';

/** Profil minimal lu par le formulaire de suggestion (lecture seule). */
export interface ProfilSuggestion {
  readonly vma?: number | null;
}

/** Propriétés du composant {@link RouteSuggestionForm}. */
export interface RouteSuggestionFormProps {
  /** Profil utilisateur en lecture seule (VMA éventuelle). */
  readonly profil?: ProfilSuggestion | null;
  /** Niveau calculé d'après la VMA du profil lorsqu'elle est renseignée. */
  readonly niveauSelonVma?: string | null;
  /** Niveau par défaut proposé lorsque la VMA est absente. */
  readonly niveauParDefaut?: string;
  /** Liste des niveaux disponibles à la sélection. */
  readonly niveaux?: readonly string[];
  /** VMA par défaut (km/h) mentionnée lorsque la VMA est absente. */
  readonly vmaParDefautKmH?: number;
  /** Callback déclenché lorsqu'une suggestion réussit. */
  readonly onSucces?: (reponse: ReponseItineraire) => void;
}

function niveauInitial(props: RouteSuggestionFormProps): string {
  const niveaux = props.niveaux ?? NIVEAUX_DEFAUT;
  const vmaPresente = props.profil?.vma !== null && props.profil?.vma !== undefined;
  if (vmaPresente && props.niveauSelonVma) {
    return props.niveauSelonVma;
  }
  return props.niveauParDefaut ?? niveaux[0] ?? 'debutant';
}

/**
 * Formulaire de suggestion d'une trace trail par plage de distance ou par niveau.
 *
 * @param props Propriétés du formulaire de suggestion.
 * @returns Élément formulaire JSX.
 */
export function RouteSuggestionForm(props: RouteSuggestionFormProps): JSX.Element {
  const { suggerer, isChargement, erreur } = useRouteSuggestion();
  const [instantOuverture] = useState<Date>(() => new Date());
  const niveauxDisponibles = props.niveaux ?? NIVEAUX_DEFAUT;
  const isVmaAbsente = props.profil?.vma === null || props.profil?.vma === undefined;

  const [mode, setMode] = useState<ModeRecherche>(MODE_RECHERCHE_DISTANCE);
  const [depart, setDepart] = useState('');
  const [heureDepart, setHeureDepart] = useState(() => heureReunion(instantOuverture));
  const [heureModifiee, setHeureModifiee] = useState(false);
  const [typeSortie, setTypeSortie] = useState<TypeSortie>(TYPE_SORTIE_ALLER_SIMPLE);
  const [distanceMinKm, setDistanceMinKm] = useState('');
  const [distanceMaxKm, setDistanceMaxKm] = useState('');
  const [niveauSouhaite, setNiveauSouhaite] = useState(() => niveauInitial(props));
  const [denivele, setDenivele] = useState('');
  const [difficulteMaximale, setDifficulteMaximale] = useState('');
  const [erreurs, setErreurs] = useState<ErreursSuggestion>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const maintenant = new Date();
    const preparation = preparerRequeteSuggestion({
      mode,
      depart,
      heureDepart,
      heureModifiee,
      distanceMinKm,
      distanceMaxKm,
      niveauSouhaite,
      denivele,
      typeSortie,
      difficulteMaximale,
      heureCouranteReunion: heureReunion(maintenant),
      jourCourantReunion: jourReunion(maintenant),
    });

    if (!preparation.ok) {
      setErreurs(preparation.erreurs);
      return;
    }

    setErreurs({});
    const reponse = await suggerer(preparation.corps);
    if (reponse.ok) {
      props.onSucces?.(reponse.donnees);
    }
  }

  return (
    <form className={styles.form} noValidate onSubmit={(e) => void handleSubmit(e)}>
      <p className={styles.dateInfo}>
        Date de la sortie (jour même) : {formaterJourSuggestion(instantOuverture)}
      </p>

      <div role="tablist" aria-label="Mode de suggestion" className={styles.actions}>
        {OPTIONS_MODE_SUGGESTION.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={mode === option.value}
            className={styles.modeTab}
            onClick={() => {
              setMode(option.value as ModeRecherche);
              setErreurs({});
            }}
          >
            {option.label}
          </button>
        ))}
      </div>

      <fieldset
        className={styles.fieldGroup}
        aria-invalid={Boolean(erreurs.plageDistance)}
        hidden={mode !== MODE_RECHERCHE_DISTANCE}
      >
        <legend className={styles.groupLegend}>Plage de distance</legend>
        <div className={styles.row}>
          <TextField
            label="Distance minimale (km)"
            name="distanceMinKm"
            type="number"
            min={0.1}
            step="0.5"
            value={distanceMinKm}
            onChange={setDistanceMinKm}
            error={erreurs.distanceMin}
          />
          <TextField
            label="Distance maximale (km)"
            name="distanceMaxKm"
            type="number"
            min={0.1}
            step="0.5"
            value={distanceMaxKm}
            onChange={setDistanceMaxKm}
            error={erreurs.distanceMax}
          />
        </div>
        {erreurs.plageDistance ? (
          <p className={styles.errorText} role="alert">
            {erreurs.plageDistance}
          </p>
        ) : null}
      </fieldset>

      {mode === MODE_RECHERCHE_DISTANCE ? null : (
        <div className={styles.form}>
          {isVmaAbsente ? (
            <AlertBanner tone="warning">
              VMA absente du profil : valeur par défaut appliquée (VMA par défaut{' '}
              {props.vmaParDefautKmH ?? 10} km/h), niveau modifiable ci-dessous.
            </AlertBanner>
          ) : null}
          <SelectField
            label="Niveau souhaité"
            name="niveauSouhaite"
            options={niveauxDisponibles.map((c) => ({
              value: c,
              label: LIBELLES_NIVEAUX[c] ?? c,
            }))}
            value={niveauSouhaite}
            onChange={setNiveauSouhaite}
            error={erreurs.niveau}
          />
        </div>
      )}

      <TextField
        label="Départ"
        name="depart"
        value={depart}
        onChange={setDepart}
        isRequired
        error={erreurs.depart}
      />
      <TextField
        label="Heure de départ"
        name="heureDepart"
        type="time"
        value={heureDepart}
        onChange={(val) => {
          setHeureDepart(val);
          setHeureModifiee(true);
        }}
        isRequired
        error={erreurs.heureDepart}
      />
      <RadioGroup
        legend="Type de sortie"
        name="typeSortie"
        options={OPTIONS_TYPE_SORTIE_SUGGESTION}
        value={typeSortie}
        onChange={(val) => setTypeSortie(val as TypeSortie)}
      />
      <details className={styles.details} open={erreurs.denivele ? true : undefined}>
        <summary>Options (facultatif)</summary>
        <div className={styles.form}>
          <TextField
            label="Dénivelé accepté (m)"
            name="deniveleAccepte"
            inputMode="numeric"
            value={denivele}
            onChange={setDenivele}
            error={erreurs.denivele}
          />
          <SelectField
            label="Difficulté maximale"
            name="difficulteMaximale"
            options={OPTIONS_DIFFICULTE_SUGGESTION}
            value={difficulteMaximale}
            onChange={setDifficulteMaximale}
          />
        </div>
      </details>
      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      <div className={styles.actions}>
        <Button type="submit" isDisabled={isChargement}>
          Suggérer une trace
        </Button>
      </div>
    </form>
  );
}
