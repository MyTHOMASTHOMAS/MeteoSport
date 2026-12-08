/**
 * [WEB-UTL-002] Fonctions pures de présentation de la fraîcheur et de
 * l'indisponibilité par secteur (`SPEC-METEO-06`, `REQ-104`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { EtatFraicheur } from "@meteosport/shared/constants/weather.constants.js";
import type {
  DateDonnee,
  Fraicheur,
} from "@meteosport/shared/types/common.types.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import {
  LABELS_ETAT_FRAICHEUR,
  LABELS_NATURE_DATE,
} from "../constants/labels.constants.js";

/** Présentation formatée d'un état de fraîcheur. */
export interface PresentationFraicheur {
  /** État de fraîcheur d'origine. */
  readonly etat: EtatFraicheur;
  /** Libellé en français de l'état de fraîcheur. */
  readonly libelleEtat: string;
  /** Date formatée à l'heure de La Réunion avec précision d'origine, ou `null`. */
  readonly dateFormatee: string | null;
}

/** Présentation formatée d'une indisponibilité par secteur. */
export interface PresentationIndisponibilite {
  /** Nom complet du secteur (incluant la portion si présente). */
  readonly nomSecteur: string;
  /** Message d'indisponibilité fourni par l'API. */
  readonly message: string;
  /** Date de la dernière donnée connue formatée, ou `null`. */
  readonly derniereDonneeFormatee: string | null;
}

/**
 * Complète un entier sur deux chiffres.
 *
 * @param valeur - Entier à formater.
 * @returns Chaîne sur au moins 2 caractères.
 */
function deuxChiffres(valeur: number): string {
  return String(valeur).padStart(2, "0");
}

/**
 * Formate une date de donnée externe au fuseau de La Réunion avec sa nature
 * (`mise à jour source` ou `reçue par MeteoSport`, `REQ-104`).
 *
 * @param dateDonnee - Date de donnée externe, ou `null`.
 * @returns Chaîne formatée lisible, ou `null` si absente ou invalide.
 */
export function formaterDateDonnee(
  dateDonnee: DateDonnee | null,
): string | null {
  if (dateDonnee === null) {
    return null;
  }
  const instant = new Date(dateDonnee.date);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  const c = versFuseauReunion(instant);
  const dateTexte = `${deuxChiffres(c.jour)}/${deuxChiffres(c.mois)}/${c.annee} à ${deuxChiffres(c.heure)}:${deuxChiffres(c.minute)}`;
  const nature = LABELS_NATURE_DATE[dateDonnee.nature];
  return `${dateTexte} (${nature})`;
}

/**
 * Prépare la présentation d'un état de fraîcheur renvoyé par l'API.
 *
 * @param fraicheur - État de fraîcheur à présenter.
 * @returns Objet figé contenant état, libellé et date formatée.
 */
export function presenterFraicheur(
  fraicheur: Fraicheur,
): PresentationFraicheur {
  return Object.freeze({
    etat: fraicheur.etat,
    libelleEtat: LABELS_ETAT_FRAICHEUR[fraicheur.etat],
    dateFormatee: formaterDateDonnee(fraicheur.dateDonnee),
  });
}

/**
 * Prépare la présentation d'une indisponibilité par secteur.
 *
 * @param indispo - Indisponibilité reçue de l'API.
 * @returns Objet figé prêt pour l'affichage.
 */
export function presenterIndisponibilite(
  indispo: IndisponibiliteSecteur,
): PresentationIndisponibilite {
  const nomSecteur =
    indispo.secteur.portion !== null
      ? `${indispo.secteur.nom} (${indispo.secteur.portion})`
      : indispo.secteur.nom;
  return Object.freeze({
    nomSecteur,
    message: indispo.message,
    derniereDonneeFormatee: formaterDateDonnee(indispo.derniereDonnee),
  });
}
