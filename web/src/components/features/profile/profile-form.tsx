/**
 * [WEB-FT-007] Formulaire du profil facultatif (âge, poids, taille, VMA) avec
 * affichage de l'origine de chaque valeur (`saisie` vs `par défaut`), saisie
 * décimale virgule ou point et identifiant en lecture seule (`SPEC-AUTH-06`,
 * `CASE-AUTH-36/71/73/75/80`).
 *
 * @packageDocumentation
 */
import type { ChampForme, Profil, ValeursForme } from '@meteosport/shared/types/profile.types.js';
import { type FormEvent, type JSX, useEffect, useState } from 'react';

import { useProfile } from '../../../hooks/use-profile.hook.js';
import { useSession } from '../../../hooks/use-session.hook.js';
import { AlertBanner } from '../../ui/alert-banner.js';
import { Badge } from '../../ui/badge.js';
import { Button } from '../../ui/button.js';
import { TextField } from '../../ui/text-field.js';
import styles from './profile-features.module.css';

/** Propriétés du composant {@link ProfileForm}. */
export interface ProfileFormProps {
  /** Profil chargé (optionnel si piloté par `useProfile`). */
  readonly profil?: Profil | null;
  /** Identifiant du compte en lecture seule. */
  readonly identifiant?: string | null;
  /** Indique si le consentement est actif. */
  readonly consentementActif?: boolean;
  /** Indique si une sauvegarde est en cours. */
  readonly isEnCours?: boolean;
  /** Indique si l'écran est en mode « bienvenue » post-inscription. */
  readonly modeBienvenue?: boolean;
  /** Action d'enregistrement du profil. */
  readonly onEnregistrer?: (corps: Partial<ValeursForme>) => Promise<void> | void;
  /** Action « Plus tard » en mode bienvenue. */
  readonly onPlusTard?: () => void;
}

interface SaisiesForme {
  readonly age: string;
  readonly poids: string;
  readonly taille: string;
  readonly vma: string;
}

const CHAMPS_META: readonly {
  readonly cle: ChampForme;
  readonly label: string;
  readonly unite: string;
  readonly isEntier: boolean;
}[] = Object.freeze([
  Object.freeze({
    cle: 'age',
    label: 'Âge (ans)',
    unite: 'ans',
    isEntier: true,
  }),
  Object.freeze({
    cle: 'poids',
    label: 'Poids (kg)',
    unite: 'kg',
    isEntier: false,
  }),
  Object.freeze({
    cle: 'taille',
    label: 'Taille (cm)',
    unite: 'cm',
    isEntier: false,
  }),
  Object.freeze({
    cle: 'vma',
    label: 'VMA (km/h)',
    unite: 'km/h',
    isEntier: false,
  }),
]);

function formaterValeur(valeur: number | null | undefined): string {
  return valeur === null || valeur === undefined ? '' : String(valeur);
}

function parserNombreSaisi(
  texte: string,
  isEntier: boolean,
): { readonly ok: true; readonly valeur: number | null } | { readonly ok: false } {
  const nettoye = texte.trim().replace(',', '.');
  if (nettoye.length === 0) {
    return { ok: true, valeur: null };
  }
  const nombre = Number(nettoye);
  if (!Number.isFinite(nombre) || nombre <= 0) {
    return { ok: false };
  }
  if (isEntier && !Number.isInteger(nombre)) {
    return { ok: false };
  }
  return { ok: true, valeur: nombre };
}

/** Plage acceptée du champ, et rappel que la VMA peut rester vide. */
function aideChamp(profil: Profil | null, meta: (typeof CHAMPS_META)[number]): string | undefined {
  const plage = profil?.plages?.[meta.cle];
  const bornes = plage ? `De ${plage.basse} à ${plage.haute} ${meta.unite}` : null;
  const vma =
    meta.cle === 'vma'
      ? 'Vous ne connaissez pas votre VMA ? Laissez vide : les temps seront indicatifs.'
      : null;
  return [bornes, vma].filter(Boolean).join('. ') || undefined;
}

/** Valeur enregistrée d'une donnée de forme, au format français. */
function ValeurEnregistree(props: { readonly valeur: number | null }): JSX.Element | null {
  if (props.valeur === null) return null;
  return (
    <span className={styles.readonlyValue}>
      Valeur enregistrée : {new Intl.NumberFormat('fr-FR').format(props.valeur)}
    </span>
  );
}

/** Palier appliqué aux calculs, avec la mention de la valeur par défaut. */
function NiveauDeduit(props: { readonly niveau: Profil['niveauDeduit'] }): JSX.Element | null {
  if (!props.niveau) return null;
  const { libelle, vmaParDefaut } = props.niveau;
  return (
    <p className={styles.readonlyValue}>
      Niveau déduit : palier « {libelle} »{vmaParDefaut ? ' (VMA par défaut)' : ''}
    </p>
  );
}

function lireOrigineChamp(profil: Profil | null, champ: ChampForme): 'saisie' | 'par défaut' {
  if (!profil) {
    return 'par défaut';
  }
  return profil.defautsAppliques.includes(champ) ? 'par défaut' : 'saisie';
}

/**
 * Formulaire du profil facultatif affichant l'identifiant en lecture seule,
 * les 4 données de forme (si consentement actif) et leur origine.
 *
 * @param props Propriétés du formulaire de profil.
 * @returns Élément formulaire de profil JSX.
 */
export function ProfileForm(props: ProfileFormProps = {}): JSX.Element {
  const { session } = useSession();
  const hookProfil = useProfile();

  const profil = props.profil !== undefined ? props.profil : hookProfil.profil;
  const identifiant = props.identifiant !== undefined ? props.identifiant : session.identifiant;
  const consentementActif = props.consentementActif ?? profil?.consentementActif ?? false;
  const isEnCours = props.isEnCours ?? hookProfil.isEnregistrement;

  const [saisies, setSaisies] = useState<SaisiesForme>({
    age: formaterValeur(profil?.age),
    poids: formaterValeur(profil?.poids),
    taille: formaterValeur(profil?.taille),
    vma: formaterValeur(profil?.vma),
  });
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);

  useEffect(() => {
    setSaisies({
      age: formaterValeur(profil?.age),
      poids: formaterValeur(profil?.poids),
      taille: formaterValeur(profil?.taille),
      vma: formaterValeur(profil?.vma),
    });
  }, [profil?.age, profil?.poids, profil?.taille, profil?.vma]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErreurLocale(null);

    const corps: Partial<Record<ChampForme, number | null>> = {};
    for (const meta of CHAMPS_META) {
      const resultat = parserNombreSaisi(saisies[meta.cle], meta.isEntier);
      if (!resultat.ok) {
        setErreurLocale(`Format invalide pour « ${meta.label} » : saisissez un nombre positif.`);
        return;
      }
      corps[meta.cle] = resultat.valeur;
    }

    if (props.onEnregistrer) {
      await props.onEnregistrer(corps);
      return;
    }
    await hookProfil.enregistrerProfil(corps);
  }

  return (
    <form
      className={styles.section}
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {identifiant ? (
        <div className={styles.readonlyRow}>
          <span className={styles.readonlyLabel}>Identifiant (lecture seule)</span>
          <span className={styles.readonlyValue}>{identifiant}</span>
        </div>
      ) : null}

      {erreurLocale ? <AlertBanner tone="danger">{erreurLocale}</AlertBanner> : null}

      {consentementActif
        ? CHAMPS_META.map((meta) => {
            const origine = lireOrigineChamp(profil, meta.cle);
            return (
              <div key={meta.cle} className={styles.fieldBlock} data-champ={meta.cle}>
                <div className={styles.fieldHeader}>
                  <Badge tone={origine === 'saisie' ? 'success' : 'neutral'}>{origine}</Badge>
                  <ValeurEnregistree valeur={profil?.[meta.cle] ?? null} />
                </div>
                <TextField
                  label={meta.label}
                  name={meta.cle}
                  type="text"
                  inputMode={meta.isEntier ? 'numeric' : 'decimal'}
                  hint={aideChamp(profil, meta)}
                  value={saisies[meta.cle]}
                  isDisabled={isEnCours}
                  onChange={(valeur) => setSaisies((prev) => ({ ...prev, [meta.cle]: valeur }))}
                />
              </div>
            );
          })
        : null}

      <NiveauDeduit niveau={profil?.niveauDeduit} />

      <div className={styles.actions}>
        {consentementActif ? (
          <Button type="submit" variant="primary" isDisabled={isEnCours}>
            Enregistrer mes données de forme
          </Button>
        ) : null}
        {props.modeBienvenue && props.onPlusTard ? (
          <Button variant="secondary" onClick={props.onPlusTard}>
            Plus tard
          </Button>
        ) : null}
      </div>
    </form>
  );
}
