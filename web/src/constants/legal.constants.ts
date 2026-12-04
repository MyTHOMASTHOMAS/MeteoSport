/**
 * [WEB-CST-004] Textes des Conditions Générales d'Utilisation (CGU) et de la
 * politique de confidentialité (`SPEC-AUTH-01` AC-9, AC-11, `ADR-004`).
 *
 * @packageDocumentation
 */
import {
  VERSION_CGU_EN_VIGUEUR,
  VERSION_POLITIQUE_EN_VIGUEUR,
} from "@meteosport/shared/constants/role.constants.js";

/** Section structurée d'un document légal affiché dans l'interface. */
export interface SectionLegale {
  /** Titre de la section. */
  readonly titre: string;
  /** Paragraphes composant la section. */
  readonly paragraphes: readonly string[];
}

/** Document légal versionné (CGU ou politique de confidentialité). */
export interface DocumentLegal {
  /** Version en vigueur partagée avec le backend. */
  readonly version: string;
  /** Titre principal du document. */
  readonly titre: string;
  /** Sections ordonnées du document. */
  readonly sections: readonly SectionLegale[];
}

/** Conditions Générales d'Utilisation de MeteoSport. */
export const CGU_DOCUMENT: DocumentLegal = Object.freeze({
  version: VERSION_CGU_EN_VIGUEUR,
  titre: "Conditions Générales d'Utilisation (CGU)",
  sections: Object.freeze([
    Object.freeze({
      titre: "1. Objet du service",
      paragraphes: Object.freeze([
        "MeteoSport aide à préparer des sorties de trail, de randonnée et de pêche à La Réunion en croisant l'état des sentiers, les prévisions météorologiques, les données marines et des repères pratiques.",
      ]),
    }),
    Object.freeze({
      titre: "2. Avertissement de sécurité et responsabilité",
      paragraphes: Object.freeze([
        "MeteoSport constitue une aide à la décision indicative : elle ne remplace pas les bulletins officiels de Météo-France, les arrêtés préfectoraux ni les consignes des secours.",
        "Les verdicts, quantités, équipements proposés et explications constituent une aide à la préparation et ne se substituent jamais au discernement du pratiquant.",
        "L'éditeur décline toute responsabilité en cas d'accident, de blessure ou de dommage survenant lors de la pratique d'une activité préparée à partir des informations du service. L'utilisateur reste seul responsable de l'évaluation des conditions réelles sur le terrain et du respect des fermetures de sentiers.",
      ]),
    }),
    Object.freeze({
      titre: "3. Conditions d'accès",
      paragraphes: Object.freeze([
        "L'accès aux fonctionnalités personnalisées requiert un compte créé par une personne âgée d'au moins 15 ans ayant accepté les présentes CGU.",
      ]),
    }),
  ]),
});

/** Politique de confidentialité et protection des données personnelles de MeteoSport. */
export const POLITIQUE_CONFIDENTIALITE_DOCUMENT: DocumentLegal = Object.freeze({
  version: VERSION_POLITIQUE_EN_VIGUEUR,
  titre: "Politique de confidentialité",
  sections: Object.freeze([
    Object.freeze({
      titre: "1. Données collectées",
      paragraphes: Object.freeze([
        "MeteoSport collecte l'identifiant, l'adresse électronique, le mot de passe chiffré ainsi que, selon votre choix explicite, vos paramètres facultatifs de profil (poids, VMA, niveau, classement des sports favoris).",
      ]),
    }),
    Object.freeze({
      titre: "2. Consentement et finalités",
      paragraphes: Object.freeze([
        "Les données facultatives du profil ne sont utilisées pour personnaliser les estimations de temps, d'eau, d'énergie et de comparateur que lorsque votre consentement explicite est actif.",
        "En l'absence de consentement, des valeurs par défaut sont appliquées sans personnalisation.",
      ]),
    }),
    Object.freeze({
      titre: "3. Vos droits et stockage local",
      paragraphes: Object.freeze([
        "Aucune donnée personnelle n'est conservée dans le stockage persistant du navigateur : la session repose sur un cookie technique HttpOnly et les données affichées sont purgées à la déconnexion.",
        "Vous pouvez à tout moment retirer votre consentement, exporter vos données au format JSON ou supprimer définitivement votre compte depuis votre espace Profil.",
      ]),
    }),
  ]),
});
