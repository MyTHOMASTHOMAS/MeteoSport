/**
 * Types du rattachement de données externes au référentiel
 * (`SPEC-REF-06`, `REQ-104`).
 *
 * @pendingAudit Sous-module extrait de `external-attach.helper.ts` pour
 * respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */

/** Élément référentiel minimal (sentier ou spot). */
export interface ElementReferentielRattache {
  /** Identifiant interne. */
  readonly id: string;
  /** Nom affiché (ignoré pour la résolution). */
  readonly nom?: string;
  /** Alias de sources. */
  readonly aliases?: readonly string[];
  /** Position (spots). */
  readonly position?: Readonly<{
    readonly lat?: number;
    readonly lon?: number;
    readonly latitude?: number;
    readonly longitude?: number;
  }>;
}

/** Information d'état externe. */
export interface InformationEtatExterne {
  /** Sentiers ciblés explicitement. */
  readonly sentierIds?: readonly string[];
  /** Référence externe (alias ou id). */
  readonly externalRef?: string;
  /** Libellé source (jamais utilisé pour la résolution). */
  readonly libelleSource?: string;
  /** État transmis. */
  readonly etat?: string;
  /** Date source. */
  readonly date?: string;
}

/** Donnée marine externe. */
export interface DonneeMarineExterne {
  /** Clé de rattachement. */
  readonly cleRattachement?: string;
  /** Spot ciblé. */
  readonly spotId?: string;
  /** Position précise. */
  readonly position?: ElementReferentielRattache["position"];
  /** Houle reçue (m). */
  readonly houleM?: number | null;
  /** Date de mise à jour. */
  readonly dateMiseAJour?: string | null;
}

/** Entrée du rattachement. */
export interface EntreeRattachementExterne {
  /** Éléments du référentiel. */
  readonly elements?: readonly ElementReferentielRattache[];
  /** Alias sentiers. */
  readonly sentiers?: readonly ElementReferentielRattache[];
  /** Alias spots. */
  readonly spots?: readonly ElementReferentielRattache[];
  /** Lot d'informations générique. */
  readonly lotInformations?: readonly (
    InformationEtatExterne | DonneeMarineExterne
  )[];
  /** Informations d'état. */
  readonly informationsEtat?: readonly InformationEtatExterne[];
  /** Données marines. */
  readonly donneesMarines?: readonly DonneeMarineExterne[];
  /** Type de donnée (`marine` pour forcer le mode marine). */
  readonly typeDonnee?: string;
  /** Instant injecté (fraîcheur). */
  readonly instant?: Readonly<Date>;
  /** Âge maximal (h) pour la fraîcheur marine. */
  readonly ageMaxHeures?: number;
}

/** Rattachement d'état sur un sentier. */
export interface RattachementEtatSentier {
  /** Identifiant résolu. */
  readonly sentierId: string;
  /** Alias. */
  readonly id: string;
  /** Alias. */
  readonly elementResolu: string;
  /** État rattaché, `null` si aucune info. */
  readonly etat: string | null;
  /** Alias. */
  readonly etatRattache: string | null;
  /** Alias. */
  readonly etatExterne: string | null;
  /** Date source exacte, `null` sinon. */
  readonly dateInfoEtat: string | null;
  /** Alias. */
  readonly date: string | null;
}

/** Rattachement marine sur un spot. */
export interface RattachementMarineSpot {
  /** Identifiant du spot. */
  readonly spotId: string;
  /** Alias. */
  readonly id: string;
  /** Houle exploitable, `null` si périmée / absente. */
  readonly houleM: number | null;
  /** Alias. */
  readonly houle: number | null;
  /** Alias. */
  readonly valeurMarine: number | null;
  /** Dernière date connue, `null` si aucune. */
  readonly dateMiseAJour: string | null;
  /** État de fraîcheur. */
  readonly etatFraicheur: string;
  /** Alias. */
  readonly statutFraicheur: string;
  /** Alias. */
  readonly etat: string;
}

/** Résultat polymorphique du rattachement. */
export interface ResultatRattachementExterne {
  /** Liste plate. */
  readonly rattachements: readonly (
    RattachementEtatSentier | RattachementMarineSpot
  )[];
  /** Alias. */
  readonly resultats: readonly (
    RattachementEtatSentier | RattachementMarineSpot
  )[];
  /** Alias sentiers. */
  readonly elements: readonly RattachementEtatSentier[];
  /** Alias spots. */
  readonly spots: readonly RattachementMarineSpot[];
  /** Index par sentier. */
  readonly parSentierId: Readonly<Record<string, RattachementEtatSentier>>;
  /** Index par spot. */
  readonly parSpotId: Readonly<Record<string, RattachementMarineSpot>>;
}
