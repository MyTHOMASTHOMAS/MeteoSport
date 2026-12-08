/**
 * [WEB-FT-002] Formulaire d'inscription en quatre étapes sans persistance locale
 * (`SPEC-AUTH-01`, `SPEC-AUTH-05`, `CASE-AUTH-07/27/31/49/63/72/78`).
 *
 * @fileExemption Formulaire d'inscription guidé en 4 étapes avec consultation des documents légaux (`WEB-FT-002`)
 * @packageDocumentation
 */
import { schemaIdentifiantCompte } from '@meteosport/shared/schemas/auth.schema.js';
import { schemaClassementSports } from '@meteosport/shared/schemas/profile.schema.js';
import type { Activite } from '@meteosport/shared/constants/sport.constants.js';
import { type FormEvent, type JSX, useId, useState } from 'react';

import { AIDE_LONGUEUR_MOT_DE_PASSE } from '../../../constants/labels.constants.js';
import { useAuthForms } from '../../../hooks/use-auth-forms.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Button } from '../../ui/button.js';
import { CheckboxField } from '../../ui/checkbox-field.js';
import { RadioGroup } from '../../ui/radio-group.js';
import { SortableList, type SortableListItem } from '../../ui/sortable-list.js';
import { Stepper, type StepperStep } from '../../ui/stepper.js';
import { TextField } from '../../ui/text-field.js';
import styles from './auth-features.module.css';
import { LegalDocuments, type TypeDocumentLegal } from './legal-documents.js';

/** Étapes du parcours d'inscription. */
export type EtapeInscription = 'identifiants' | 'cgu' | 'consentement' | 'sports';

/** Propriétés du composant {@link RegistrationForm}. */
export interface RegistrationFormProps {
  /** Étape affichée à l'ouverture (par défaut `identifiants`). */
  readonly etapeInitiale?: EtapeInscription;
  /** Rappel exécuté après création du compte réussie. */
  readonly onSucces?: () => void;
}

const ETAPES: readonly StepperStep[] = Object.freeze([
  Object.freeze({ id: 'identifiants', label: 'Identifiants' }),
  Object.freeze({ id: 'cgu', label: 'Âge et CGU' }),
  Object.freeze({ id: 'consentement', label: 'Consentement' }),
  Object.freeze({ id: 'sports', label: 'Classement des sports' }),
]);

const SPORTS_INITIAUX: readonly SortableListItem[] = Object.freeze([
  Object.freeze({ id: 'trail', label: 'Trail' }),
  Object.freeze({ id: 'peche', label: 'Pêche' }),
]);

const OPTIONS_CONSENTEMENT = Object.freeze([
  Object.freeze({
    value: 'accorde',
    label: "J'accepte que mes données de forme soient enregistrées",
  }),
  Object.freeze({
    value: 'refuse',
    label: 'Je refuse (utiliser les valeurs par défaut)',
  }),
]);

function indexDepuisEtape(etape: EtapeInscription): number {
  const index = ETAPES.findIndex((item) => item.id === etape);
  return index >= 0 ? index : 0;
}

function verifierEtape(params: {
  readonly etapeIndex: number;
  readonly identifiant: string;
  readonly motDePasse: string;
  readonly attestationAge: boolean;
  readonly acceptationCgu: boolean;
  readonly consentement: boolean | null;
}): string | null {
  if (params.etapeIndex === 0) {
    const check = schemaIdentifiantCompte.safeParse(params.identifiant);
    if (!check.success) {
      return check.error.issues[0]?.message ?? 'Identifiant invalide.';
    }
    return params.motDePasse.length === 0 ? 'Le mot de passe est obligatoire.' : null;
  }
  if (params.etapeIndex === 1) {
    return !params.attestationAge || !params.acceptationCgu
      ? "L'attestation d'âge (15 ans ou plus) et l'acceptation des CGU sont obligatoires."
      : null;
  }
  if (params.etapeIndex === 2 && params.consentement === null) {
    return "Veuillez choisir d'accepter ou de refuser le consentement.";
  }
  return null;
}

/**
 * Formulaire d'inscription guidé en 4 étapes avec consultation des documents
 * légaux sans perte de saisie et confirmation explicite du classement.
 *
 * @complexityExemption Orchestration d'état de formulaire multi-étapes (4 étapes + modale documents légaux)
 * @param props Propriétés du formulaire d'inscription.
 * @returns Élément formulaire d'inscription JSX.
 */
export function RegistrationForm(props: RegistrationFormProps = {}): JSX.Element {
  const passwordId = useId();
  const { isEnCours, erreurGenerale, soumettreInscription } = useAuthForms();

  const [etapeIndex, setEtapeIndex] = useState(() =>
    indexDepuisEtape(props.etapeInitiale ?? 'identifiants'),
  );
  const [documentOuvert, setDocumentOuvert] = useState<TypeDocumentLegal | null>(null);

  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [isMotDePasseVisible, setIsMotDePasseVisible] = useState(false);

  const [attestationAge, setAttestationAge] = useState(false);
  const [acceptationCgu, setAcceptationCgu] = useState(false);
  const [consentement, setConsentement] = useState<boolean | null>(null);

  const [sports, setSports] = useState<readonly SortableListItem[]>(SPORTS_INITIAUX);
  const [isOrdreConfirme, setIsOrdreConfirme] = useState(false);
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);

  function allerEtapeSuivante(): void {
    const erreur = verifierEtape({
      etapeIndex,
      identifiant,
      motDePasse,
      attestationAge,
      acceptationCgu,
      consentement,
    });
    setErreurLocale(erreur);
    if (erreur === null && etapeIndex < 3) {
      setEtapeIndex((prev) => prev + 1);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErreurLocale(null);
    if (!isOrdreConfirme) {
      setErreurLocale('Veuillez confirmer cet ordre pour créer votre compte.');
      return;
    }
    const ordreIds = sports.map((item) => item.id) as Activite[];
    const checkClassement = schemaClassementSports.safeParse(ordreIds);
    if (!checkClassement.success) {
      setErreurLocale(checkClassement.error.issues[0]?.message ?? 'Classement invalide.');
      return;
    }
    const resultat = await soumettreInscription({
      identifiant: identifiant.trim(),
      motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: consentement === true,
      classementSports: checkClassement.data,
    });
    if (resultat?.ok) {
      props.onSucces?.();
    }
  }

  if (documentOuvert !== null) {
    return (
      <LegalDocuments
        documentActif={documentOuvert}
        libelleRetour="Revenir à l'inscription"
        onRetour={() => setDocumentOuvert(null)}
      />
    );
  }

  const erreurAffichee = erreurLocale ?? erreurGenerale;

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      <Stepper steps={ETAPES} currentIndex={etapeIndex} />
      {erreurAffichee ? <AlertBanner tone="danger">{erreurAffichee}</AlertBanner> : null}

      {etapeIndex === 0 ? (
        <fieldset className={styles.stepGroup}>
          <TextField
            label="Identifiant (e-mail)"
            name="identifiant"
            type="email"
            value={identifiant}
            onChange={setIdentifiant}
            autoComplete="username"
            isRequired
          />
          <p className={styles.hint}>
            Elle sert d&apos;identifiant et ne pourra pas être modifiée.
          </p>
          <div className={styles.passwordField}>
            <label className={styles.label} htmlFor={passwordId}>
              Mot de passe
            </label>
            <div className={styles.passwordRow}>
              <input
                id={passwordId}
                name="motDePasse"
                type={isMotDePasseVisible ? 'text' : 'password'}
                className={styles.passwordInput}
                value={motDePasse}
                autoComplete="new-password"
                required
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
          <p className={styles.hint}>{AIDE_LONGUEUR_MOT_DE_PASSE}</p>
          <div className={styles.actions}>
            <Button variant="primary" onClick={allerEtapeSuivante}>
              Continuer
            </Button>
          </div>
        </fieldset>
      ) : null}

      {etapeIndex === 1 ? (
        <fieldset className={styles.stepGroup} data-testid="registration-step-cgu">
          <CheckboxField
            label="J'atteste avoir 15 ans ou plus"
            isChecked={attestationAge}
            onChange={setAttestationAge}
          />
          <CheckboxField
            label="J'accepte les conditions générales d'utilisation (CGU)"
            isChecked={acceptationCgu}
            onChange={setAcceptationCgu}
          />
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => setDocumentOuvert('cgu')}
          >
            Lire les conditions d&apos;utilisation (CGU)
          </button>
          <AlertBanner tone="info">
            Aide à la décision indicative, ne remplace pas les bulletins officiels.
          </AlertBanner>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setEtapeIndex(0)}>
              Précédent
            </Button>
            <Button variant="primary" onClick={allerEtapeSuivante}>
              Continuer
            </Button>
          </div>
        </fieldset>
      ) : null}

      {etapeIndex === 2 ? (
        <fieldset className={styles.stepGroup}>
          <p>
            Âge, poids, taille et VMA servent à personnaliser temps de parcours, eau et nourriture.
            Ils sont facultatifs.
          </p>
          <RadioGroup
            legend="Consentement aux données de forme physique"
            options={OPTIONS_CONSENTEMENT}
            value={consentement === null ? undefined : consentement ? 'accorde' : 'refuse'}
            onChange={(valeur) => setConsentement(valeur === 'accorde')}
          />
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => setDocumentOuvert('politique')}
          >
            Lire la politique de confidentialité
          </button>
          <p className={styles.hint}>Vous pourrez changer d&apos;avis dans votre profil.</p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setEtapeIndex(1)}>
              Précédent
            </Button>
            <Button variant="primary" onClick={allerEtapeSuivante}>
              Continuer
            </Button>
          </div>
        </fieldset>
      ) : null}

      {etapeIndex === 3 ? (
        <fieldset className={styles.stepGroup}>
          <p>
            Classez vos deux sports. Ce classement départage les deux activités quand leurs scores
            sont équivalents.
          </p>
          <div data-testid="registration-sports-ranking">
            <SortableList
              items={sports}
              ariaLabel="Classement des sports favoris"
              onChange={(prochains) => {
                setSports(prochains);
                setIsOrdreConfirme(false);
              }}
            />
          </div>
          <CheckboxField
            label="Je confirme cet ordre"
            isChecked={isOrdreConfirme}
            onChange={setIsOrdreConfirme}
          />
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setEtapeIndex(2)}>
              Précédent
            </Button>
            <Button type="submit" variant="primary" isDisabled={isEnCours}>
              Créer mon compte
            </Button>
          </div>
        </fieldset>
      ) : null}
    </form>
  );
}
