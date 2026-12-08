/**
 * @pendingAudit Validations et reprise des critères du formulaire de recherche
 * trail, extraites pour le plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  type TypeSortie,
} from '@meteosport/shared/constants/trail.constants.js';
import {
  heureReunion,
  jourReunion,
  versFuseauReunion,
} from '@meteosport/shared/utils/datetime.utils.js';

import type { PositionChoisie } from '../../../utils/current-position.utils.js';

/** Lieu saisi : un nom, ou des coordonnées accompagnées de leur libellé. */
export interface SaisiePoint {
  readonly nom: string;
  readonly position: PositionChoisie | null;
}

/** Libellé d'un lieu repris sans nom (saisi par coordonnées). */
export const LIBELLE_POINT_CHOISI = 'Point choisi';

/** Forme d'un lieu dans les critères envoyés au serveur. */
export interface PointCriteres {
  readonly nom?: string;
  readonly latitude?: number;
  readonly longitude?: number;
}

function saisieDepuis(point: PointCriteres | undefined): SaisiePoint {
  if (point?.latitude !== undefined && point.longitude !== undefined) {
    return {
      nom: LIBELLE_POINT_CHOISI,
      position: { latitude: point.latitude, longitude: point.longitude },
    };
  }
  return { nom: point?.nom ?? '', position: null };
}

function cleLieu(point: SaisiePoint): string {
  return point.position
    ? `${point.position.latitude},${point.position.longitude}`
    : point.nom.trim().toLowerCase();
}

/**
 * Forme envoyée au serveur. Sans libellé pour des coordonnées : le fichier GPX
 * est alors nommé d'après les sentiers.
 *
 * @param point Lieu saisi.
 * @returns Nom, ou coordonnées.
 */
export function pointEnvoye(point: SaisiePoint) {
  return point.position ? { ...point.position, libelle: null } : { nom: point.nom.trim() };
}

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;

/**
 * Jour affiché à La Réunion.
 *
 * @param instant Instant à formater.
 * @returns « JJ/MM/AAAA ».
 */
export function formaterJourAffiche(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const j = String(c.jour).padStart(2, '0');
  const m = String(c.mois).padStart(2, '0');
  return `${j}/${m}/${c.annee}`;
}

/**
 * Lit une heure saisie.
 *
 * @param brute Saisie de l'utilisateur.
 * @returns « HH:MM », ou `null` si la saisie n'est pas une heure.
 */
export function normaliserHeureSaisie(brute: string): string | null {
  const texte = brute.trim().replace('h', ':');
  const match = MOTIF_HEURE.exec(texte);
  if (!match) {
    return null;
  }
  return `${match[1]}:${match[2]}`;
}

/**
 * Compose l'instant du jour même à La Réunion.
 *
 * @param instant Instant courant.
 * @param hhmm Heure « HH:MM ».
 * @returns Instant ISO.
 */
export function construireIsoReunion(instant: Readonly<Date>, hhmm: string): string {
  const jour = jourReunion(instant);
  return `${jour}T${hhmm}:00+04:00`;
}

/**
 * Contrôle l'arrivée par rapport au départ.
 *
 * @param depart Départ saisi.
 * @param arrivee Arrivée saisie.
 * @param typeSortie Aller simple ou aller-retour.
 * @returns Message de refus, ou `undefined`.
 */
export function validerArrivee(
  depart: SaisiePoint,
  arrivee: SaisiePoint,
  typeSortie: TypeSortie,
): string | undefined {
  if (arrivee.nom.trim().length === 0) {
    return "Le point d'arrivée est obligatoire.";
  }
  if (cleLieu(depart) !== cleLieu(arrivee)) {
    return undefined;
  }
  if (typeSortie === TYPE_SORTIE_ALLER_RETOUR) {
    return "L'arrivée doit être différente du départ ; pour une boucle, utilisez la suggestion de trace.";
  }
  return "Départ identique à l'arrivée : choisissez l'aller-retour ou un autre point d'arrivée.";
}

/**
 * Contrôle l'heure de départ.
 *
 * @param heure Heure saisie.
 * @param isHeureModifiee `true` si l'utilisateur l'a changée.
 * @param maintenant Instant courant.
 * @returns Message de refus, ou `undefined`.
 */
export function validerHeure(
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

/**
 * Contrôle le dénivelé accepté.
 *
 * @param brute Saisie de l'utilisateur.
 * @returns Message de refus, ou `undefined`.
 */
export function validerDenivele(brute: string): string | undefined {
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

/**
 * Critères de la dernière recherche, repris au retour par « Modifier ».
 *
 * @param criteres Critères mémorisés, s'il y en a.
 * @returns Valeurs initiales du formulaire.
 */
export function saisiesInitiales(criteres: unknown): {
  readonly depart: SaisiePoint;
  readonly arrivee: SaisiePoint;
  readonly typeSortie: TypeSortie;
  readonly denivele: string;
  readonly difficulteMaximale: string;
} {
  const c = (criteres ?? {}) as {
    readonly depart?: PointCriteres;
    readonly arrivee?: PointCriteres;
    readonly typeSortie?: TypeSortie;
    readonly deniveleAccepte?: number;
    readonly difficulteMaximale?: string | null;
  };
  return {
    depart: saisieDepuis(c.depart),
    arrivee: saisieDepuis(c.arrivee),
    typeSortie: c.typeSortie ?? TYPE_SORTIE_ALLER_SIMPLE,
    denivele: c.deniveleAccepte === undefined ? '' : String(c.deniveleAccepte),
    difficulteMaximale: c.difficulteMaximale ?? '',
  };
}
