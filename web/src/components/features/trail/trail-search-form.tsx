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
import { heureReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { type FormEvent, type JSX, useId, useState } from 'react';

import { useTrailLandmarks } from '../../../hooks/use-trail-landmarks.hook.js';
import { useTrailSearch } from '../../../hooks/use-trail-search.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { RadioGroup, type RadioOption } from '../../ui/radio-group.js';
import { SelectField, type SelectOption } from '../../ui/select-field.js';
import { TextField } from '../../ui/text-field.js';
import { TrailPointField } from './trail-point-field.js';
import {
  construireIsoReunion,
  formaterJourAffiche,
  normaliserHeureSaisie,
  pointEnvoye,
  saisiesInitiales,
  validerArrivee,
  validerDenivele,
  validerHeure,
} from './trail-search-form.helper.js';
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
    const errDepart =
      depart.nom.trim().length === 0 ? 'Le point de départ est obligatoire.' : undefined;
    const errArrivee = validerArrivee(depart, arrivee, typeSortie);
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
      depart: pointEnvoye(depart),
      arrivee: pointEnvoye(arrivee),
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

      <TrailPointField
        label="Départ"
        name="depart"
        list={idPoints}
        value={depart}
        onChange={setDepart}
        error={erreurs.depart}
      />

      <TrailPointField
        label="Arrivée"
        name="arrivee"
        list={idPoints}
        value={arrivee}
        onChange={setArrivee}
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
