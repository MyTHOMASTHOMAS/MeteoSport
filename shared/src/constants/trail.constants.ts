/**
 * [SHD-CST-004] Énumérations figées du domaine trail : états d'un sentier, types de
 * trajet, type de sortie, sens de passage, modes de recherche et contraintes
 * bloquantes (`SPEC-TRAIL-01..07`, `ADR-007`).
 *
 * Les états `ouvert` / `ferme` reprennent les valeurs des contraintes `CHECK`
 * du MPD (`forcage_etat`, `etat_sentier_recu`).
 *
 * @packageDocumentation
 */

/** Sentier ouvert (valeur MPD `'ouvert'`). */
export const ETAT_SENTIER_OUVERT = "ouvert" as const;

/** Sentier fermé (valeur MPD `'ferme'`). */
export const ETAT_SENTIER_FERME = "ferme" as const;

/** Sentier désactivé : retiré du calcul d'itinéraire (`sentier.desactive_le` renseigné). */
export const ETAT_SENTIER_DESACTIVE = "desactive" as const;

/** État inconnu : aucune information d'état exploitable (absente ou périmée). */
export const ETAT_SENTIER_INCONNU = "inconnu" as const;

/** États qu'un forçage administrateur ou une source externe peut poser (contraintes MPD). */
export const ETATS_SENTIER_SIGNALABLES = Object.freeze([
  ETAT_SENTIER_OUVERT,
  ETAT_SENTIER_FERME,
] as const);

/** État posable par forçage ou reçu d'une source. */
export type EtatSentierSignalable = (typeof ETATS_SENTIER_SIGNALABLES)[number];

/** Ensemble fermé des états d'un sentier exposés par l'API, réutilisé par `z.enum(...)`. */
export const ETATS_SENTIER = Object.freeze([
  ETAT_SENTIER_OUVERT,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_INCONNU,
] as const);

/** État d'un sentier admis. */
export type EtatSentier = (typeof ETATS_SENTIER)[number];

/** Trajet saisi par l'utilisateur (départ → arrivée). */
export const TYPE_TRAJET_CHOISI = "trajet_choisi" as const;

/** Trajet conseillé par l'application (`SPEC-TRAIL-07`). */
export const TYPE_TRAJET_CONSEILLE = "trajet_conseille" as const;

/** Parcours proche proposé par suggestion (`SPEC-TRAIL-04`). */
export const TYPE_PARCOURS_PROCHE = "parcours_proche" as const;

/** Ensemble fermé des types de trajet, réutilisé par `z.enum(...)`. */
export const TYPES_TRAJET = Object.freeze([
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
  TYPE_PARCOURS_PROCHE,
] as const);

/** Type de trajet admis. */
export type TypeTrajet = (typeof TYPES_TRAJET)[number];

/** Sortie en aller simple. */
export const TYPE_SORTIE_ALLER_SIMPLE = "aller_simple" as const;

/** Sortie en aller-retour (deux passages distincts, `REQ-002`). */
export const TYPE_SORTIE_ALLER_RETOUR = "aller_retour" as const;

/** Ensemble fermé des types de sortie, réutilisé par `z.enum(...)`. */
export const TYPES_SORTIE = Object.freeze([
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_SORTIE_ALLER_RETOUR,
] as const);

/** Type de sortie admis. */
export type TypeSortie = (typeof TYPES_SORTIE)[number];

/** Passage à l'aller. */
export const SENS_PASSAGE_ALLER = "aller" as const;

/** Passage au retour (aller-retour uniquement). */
export const SENS_PASSAGE_RETOUR = "retour" as const;

/** Ensemble fermé des sens de passage, réutilisé par `z.enum(...)`. */
export const SENS_PASSAGE = Object.freeze([
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
] as const);

/** Sens de passage admis. */
export type SensPassage = (typeof SENS_PASSAGE)[number];

/** Suggestion d'un parcours par distance visée. */
export const MODE_RECHERCHE_DISTANCE = "distance" as const;

/** Suggestion d'un parcours par niveau du pratiquant. */
export const MODE_RECHERCHE_NIVEAU = "niveau" as const;

/** Ensemble fermé des modes de suggestion, réutilisé par `z.enum(...)`. */
export const MODES_RECHERCHE = Object.freeze([
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
] as const);

/** Mode de suggestion admis. */
export type ModeRecherche = (typeof MODES_RECHERCHE)[number];

/** Le point de départ n'est rattachable à aucun sentier du référentiel. */
export const CONTRAINTE_DEPART_HORS_REFERENTIEL =
  "depart_hors_referentiel" as const;

/** Le point d'arrivée n'est rattachable à aucun sentier du référentiel. */
export const CONTRAINTE_ARRIVEE_HORS_REFERENTIEL =
  "arrivee_hors_referentiel" as const;

/** Aucun chemin praticable ne relie le départ et l'arrivée. */
export const CONTRAINTE_POINTS_NON_RELIES = "points_non_relies" as const;

/** Le dénivelé accepté par l'utilisateur ne peut être respecté. */
export const CONTRAINTE_DENIVELE_ACCEPTE = "denivele_accepte" as const;

/** La difficulté maximale demandée ne peut être respectée. */
export const CONTRAINTE_DIFFICULTE_MAXIMALE = "difficulte_maximale" as const;

/** Aucun parcours ne correspond à la distance visée. */
export const CONTRAINTE_DISTANCE = "distance" as const;

/** Aucun parcours ne correspond au niveau du pratiquant. */
export const CONTRAINTE_NIVEAU = "niveau" as const;

/** Ensemble fermé des contraintes bloquantes d'une recherche, réutilisé par `z.enum(...)`. */
export const CONTRAINTES_BLOQUANTES = Object.freeze([
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_POINTS_NON_RELIES,
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_DISTANCE,
  CONTRAINTE_NIVEAU,
] as const);

/** Contrainte bloquante admise. */
export type ContrainteBloquante = (typeof CONTRAINTES_BLOQUANTES)[number];

/** Allure de randonnée (`SPEC-CALC-01` AC-5). */
export const ALLURE_RANDONNEE = "randonnee" as const;

/** Allure de trail (`SPEC-CALC-01` AC-5). */
export const ALLURE_TRAIL = "trail" as const;

/** Ensemble fermé des allures de la règle de temps, réutilisé par `z.enum(...)`. */
export const ALLURES = Object.freeze([ALLURE_RANDONNEE, ALLURE_TRAIL] as const);

/** Allure admise. */
export type Allure = (typeof ALLURES)[number];

/** Tracé validé : téléchargement possible (`SPEC-GPX-01`). */
export const ISSUE_VALIDATION_VALIDE = "valide" as const;

/** Validation suspendue à une confirmation après rappel des alertes et du verdict. */
export const ISSUE_VALIDATION_CONFIRMATION_REQUISE =
  "confirmation_requise" as const;

/** Validation refusée (trajet conseillé désormais indisponible) avec recalcul. */
export const ISSUE_VALIDATION_REFUSE = "refuse" as const;

/** Ensemble fermé des issues d'une validation de tracé, réutilisé par `z.enum(...)`. */
export const ISSUES_VALIDATION_TRACE = Object.freeze([
  ISSUE_VALIDATION_VALIDE,
  ISSUE_VALIDATION_CONFIRMATION_REQUISE,
  ISSUE_VALIDATION_REFUSE,
] as const);

/** Issue de validation admise. */
export type IssueValidationTrace = (typeof ISSUES_VALIDATION_TRACE)[number];
