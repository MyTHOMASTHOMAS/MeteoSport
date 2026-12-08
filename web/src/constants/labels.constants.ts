/**
 * [WEB-CST-002] Libellés en français non fournis par l'API
 * (`SPEC-ARCH-06` AC-2, `REQ-109`, `ADR-006`, `SPEC-CALC-06`, `SPEC-METEO-06`).
 *
 * @packageDocumentation
 */
import type {
  ContrainteBloquante,
  EtatSentier,
} from '@meteosport/shared/constants/trail.constants.js';
import type { NiveauVerdict } from '@meteosport/shared/constants/verdict.constants.js';
import type {
  EtatFraicheur,
  NatureDate,
  NiveauVigilance,
} from '@meteosport/shared/constants/weather.constants.js';

/** Titre principal de l'écran hors connexion (`REQ-109`, `CASE-METEO-31`, `CASE-ARCH-21`). */
export const LABEL_HORS_CONNEXION = 'Pas de connexion internet' as const;

/** Message explicatif affiché lorsque l'appareil n'a pas de réseau (`CASE-ARCH-21`). */
export const MESSAGE_HORS_CONNEXION =
  'Les informations ne sont pas disponibles hors connexion.' as const;

/** Libellé d'invitation à se reconnecter (`REQ-109`, `CASE-METEO-31`, `CASE-ARCH-21`). */
export const LABEL_RECONNECTER = 'Reconnectez-vous pour continuer.' as const;

/** Libellé du bouton de nouvelle tentative de connexion (`CASE-METEO-31`). */
export const LABEL_REESSAYER = 'Réessayer' as const;

/** Rappel affiché hors connexion (`ECR-TRANS-05`). */
export const MESSAGE_SUIVRE_GPX =
  'Sur le sentier, suivez le fichier .gpx de votre montre ou de votre GPS.' as const;

/** Titre affiché lorsque le serveur backend est injoignable (`502` / `504` / délai). */
export const LABEL_SERVICE_INDISPONIBLE = 'Service indisponible' as const;

/** Message explicatif lorsque le service backend ne répond pas. */
export const MESSAGE_SERVICE_INDISPONIBLE =
  'Le serveur MeteoSport est momentanément indisponible. Merci de réessayer dans quelques instants.' as const;

/** Message affiché sur l'écran de connexion après expiration ou révocation de session. */
export const LABEL_SESSION_EXPIREE = 'Votre session a expiré. Veuillez vous reconnecter.' as const;

/** Libellés d'affichage des niveaux de verdict (`SPEC-CALC-06`). */
export const LABELS_VERDICT: Readonly<Record<NiveauVerdict, string>> = Object.freeze({
  favorable: 'Favorable',
  defavorable: 'Défavorable',
  a_risque: 'À risque',
});

/** Mention affichée lorsque le verdict est incomplet (`SPEC-CALC-06`). */
export const LABEL_VERDICT_INCOMPLET =
  'Verdict incomplet : certaines données sont absentes ou périmées.' as const;

/** Mention affichée lorsque le verdict est indicatif faute de VMA (`SPEC-CALC-02`). */
export const LABEL_INDICATIF_NON_CALIBRE =
  'Indicatif : profil non calibré (valeurs par défaut appliquées).' as const;

/** Libellés d'affichage des états de sentier (`SPEC-TRAIL-08`). */
export const LABELS_ETAT_SENTIER: Readonly<Record<EtatSentier, string>> = Object.freeze({
  ouvert: 'Ouvert',
  ferme: 'Fermé',
  desactive: 'Désactivé',
  inconnu: 'État inconnu',
});

/** Libellés d'affichage des niveaux de vigilance officielle. */
export const LABELS_VIGILANCE: Readonly<Record<NiveauVigilance, string>> = Object.freeze({
  vert: 'Vigilance verte',
  jaune: 'Vigilance jaune',
  orange: 'Vigilance orange',
  rouge: 'Vigilance rouge',
});

/** Libellés d'affichage des états de fraîcheur (`SPEC-METEO-06`). */
export const LABELS_ETAT_FRAICHEUR: Readonly<Record<EtatFraicheur, string>> = Object.freeze({
  courante: 'Données à jour',
  perimee: 'Données périmées',
  indisponible: 'Données indisponibles',
});

/** Précisions affichées selon l'origine de la date d'une donnée (`REQ-104`). */
export const LABELS_NATURE_DATE: Readonly<Record<NatureDate, string>> = Object.freeze({
  producteur: 'mise à jour source',
  reception: 'reçue par MeteoSport',
});

/** Préfixe de date pour la dernière donnée connue. */
export const LABEL_DERNIERE_DONNEE = 'Dernière donnée connue :' as const;

/** Libellé du bouton d'installation sur l'écran d'accueil (`REQ-101`). */
export const LABEL_INSTALLER_APP = "Installer l'application" as const;

/** Aide sous un champ de nouveau mot de passe (`SPEC-AUTH-04`). */
export const AIDE_LONGUEUR_MOT_DE_PASSE = '8 caractères minimum' as const;

/** Aide d'installation pour Safari iOS (pas d'événement `beforeinstallprompt`). */
export const MESSAGE_AIDE_INSTALLATION_IOS =
  "Sur iPhone ou iPad, touchez le bouton Partager puis « Sur l'écran d'accueil » pour installer MeteoSport." as const;

/** Aide d'installation générique lorsque le navigateur ne propose pas de bouton natif. */
export const MESSAGE_AIDE_INSTALLATION_GENERIQUE =
  "Utilisez le menu de votre navigateur puis « Installer l'application » ou « Ajouter à l'écran d'accueil »." as const;

/** Libellé générique de chargement d'écran. */
export const LABEL_CHARGEMENT = 'Chargement en cours…' as const;

/** Message générique en cas d'erreur inattendue côté interface. */
export const LABEL_ERREUR_INATTENDUE =
  'Une erreur inattendue est survenue. Veuillez réessayer.' as const;

/** Nom de chaque contrainte bloquante d'une recherche trail (`SPEC-TRAIL-03`). */
export const LABELS_CONTRAINTE_BLOQUANTE: Readonly<Record<ContrainteBloquante, string>> =
  Object.freeze({
    depart_hors_referentiel: 'Départ hors référentiel',
    arrivee_hors_referentiel: 'Arrivée hors référentiel',
    points_non_relies: 'Points non reliés',
    denivele_accepte: 'Dénivelé accepté',
    difficulte_maximale: 'Difficulté maximale',
    distance: 'Distance',
    niveau: 'Niveau',
  });

/** Bouton masquant le bandeau d'installation jusqu'au prochain chargement. */
export const LABEL_PLUS_TARD = 'Plus tard' as const;

/** Rappel affiché avec l'invite d'installation (`REQ-109`). */
export const MESSAGE_CONNEXION_REQUISE =
  "L'application installée nécessite toujours une connexion internet." as const;
