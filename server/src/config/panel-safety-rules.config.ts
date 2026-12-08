/**
 * Règles de sécurité du panel pilote et contrôle de leur documentation
 * (`SPEC-TRAIL-05` AC-10, `SPEC-REF-05`, `R-05`, `R-06`, `REQ-023`,
 * `ADR-008` point 9). Le panel est fermé à trois parcours (`CR-001/§5.3`) ;
 * chaque règle proposée par l'équipe est rattachée à un parcours et à une
 * sensibilité du terrain (`R-06`). Ses seuils ne figurent pas ici : ils sont
 * arrêtés à la recette et importés avec les critères de sentier.
 *
 * Le contrôle vérifie que chaque règle du panel est documentée une seule fois,
 * avec une référence publique (titre et adresse ou identifiant) et une date
 * de validation par le client, sans valeur provisoire.
 *
 * @pendingAudit Sous-module extrait de `rule-tables.config.ts` (SRV-CFG-005)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import {
  compterOccurrences,
  construireResultatControle,
  isTexteRenseigne,
  isValeurProvisoire,
  type DetailErreurControle,
  type ResultatControleDocumentaire,
} from "./documentation-check.config.js";

/** Parcours du panel pilote, fermé (`REQ-023`, `CR-001/§5.3`). */
export const PARCOURS_PANEL_PILOTE = [
  "La Possession → Mafate",
  "Roche Écrite",
  "Piton des Neiges",
] as const;

/** Règle de sécurité du panel pilote : identifiant et parcours. */
export interface RegleSecuritePanel {
  /** Identifiant de la règle. */
  readonly id: string;
  /** Parcours pilote concerné. */
  readonly parcours: string;
  /** Identifiant de parcours, si la règle le désigne par identifiant. */
  readonly parcoursId?: string;
  /** Sensibilité du terrain (`R-06`), si connue. */
  readonly sensibilite?: string;
}

/** Référence publique d'une règle (`R-05`). */
export interface ReferencePubliqueRegle {
  /** Titre de la référence. */
  readonly titre: string;
  /** Adresse (URL) ou identifiant (DOI, ISBN…). */
  readonly adresseOuIdentifiant: string;
}

/** Règle telle que documentée pour la recette. */
export interface RegleSecuriteDocumentee {
  /** Identifiant de la règle. */
  readonly id: string;
  /** Parcours pilote concerné. */
  readonly parcours: string;
  /** Référence publique. */
  readonly referencePublique: ReferencePubliqueRegle;
  /** Date de validation par le client (`AAAA-MM-JJ`). */
  readonly dateValidationClient: string;
}

/** Erreur de documentation, nommant la règle en cause. */
export interface ErreurDocumentationRegle extends DetailErreurControle {
  /** Identifiant de la règle en cause. */
  readonly regle: string;
}

/** Résultat du contrôle de documentation des règles. */
export type ResultatControleDocumentationRegles =
  ResultatControleDocumentaire<ErreurDocumentationRegle>;

/**
 * Règles de sécurité proposées par l'équipe pour le panel pilote, une par
 * sensibilité identifiée (`R-06` : radier submersible, boue, ravine). Leur
 * condition et leur seuil sont arrêtés à la recette (`SPEC-REF-05`).
 */
const REGLES_SECURITE_PANEL_PILOTE: readonly RegleSecuritePanel[] = [
  {
    id: "possession-mafate-radier-submersible",
    parcours: PARCOURS_PANEL_PILOTE[0],
    sensibilite: "radier submersible",
  },
  {
    id: "roche-ecrite-boue",
    parcours: PARCOURS_PANEL_PILOTE[1],
    sensibilite: "boue",
  },
  {
    id: "piton-des-neiges-ravine",
    parcours: PARCOURS_PANEL_PILOTE[2],
    sensibilite: "ravine",
  },
];

/**
 * Liste les règles de sécurité du panel pilote.
 *
 * @returns Les règles (identifiant, parcours, sensibilité), figées.
 */
export function listerReglesSecuritePanelPilote(): readonly RegleSecuritePanel[] {
  return Object.freeze(
    REGLES_SECURITE_PANEL_PILOTE.map((regle) => Object.freeze({ ...regle })),
  );
}

/**
 * Construit une erreur de documentation.
 *
 * @param regle - Identifiant de la règle.
 * @param erreur - Code de l'erreur.
 * @param motif - Motif lisible.
 * @param champ - Champ concerné, facultatif.
 * @returns L'erreur.
 */
function erreurRegle(
  regle: string,
  erreur: string,
  motif: string,
  champ?: string,
): ErreurDocumentationRegle {
  return champ === undefined
    ? { regle, id: regle, erreur, motif }
    : { regle, id: regle, erreur, motif, champ };
}

/**
 * Contrôle la référence publique d'une règle documentée.
 *
 * @param regle - Règle documentée.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerReference(
  regle: RegleSecuriteDocumentee,
): ErreurDocumentationRegle | undefined {
  const { titre, adresseOuIdentifiant } = regle.referencePublique;
  if (!isTexteRenseigne(titre) || !isTexteRenseigne(adresseOuIdentifiant)) {
    return erreurRegle(
      regle.id,
      "reference_publique_vide",
      `Règle « ${regle.id} » : la référence publique est vide (titre et adresse ou identifiant attendus).`,
      "referencePublique",
    );
  }
  if (isValeurProvisoire(titre) || isValeurProvisoire(adresseOuIdentifiant)) {
    return erreurRegle(
      regle.id,
      "reference_publique_provisoire",
      `Règle « ${regle.id} » : la référence vaut une valeur provisoire (« à définir »).`,
      "referencePublique",
    );
  }
  return undefined;
}

/**
 * Contrôle la date de validation client d'une règle documentée.
 *
 * @param regle - Règle documentée.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerDateValidation(
  regle: RegleSecuriteDocumentee,
): ErreurDocumentationRegle | undefined {
  const date = regle.dateValidationClient;
  if (!isTexteRenseigne(date)) {
    return erreurRegle(
      regle.id,
      "date_validation_vide",
      `Règle « ${regle.id} » : la date de validation est vide.`,
      "dateValidationClient",
    );
  }
  if (isValeurProvisoire(date)) {
    return erreurRegle(
      regle.id,
      "date_validation_provisoire",
      `Règle « ${regle.id} » : la date de validation vaut une valeur provisoire (« à valider »).`,
      "dateValidationClient",
    );
  }
  const isDateValide =
    /^\d{4}-\d{2}-\d{2}$/u.test(date) &&
    !Number.isNaN(Date.parse(`${date}T00:00:00.000Z`));
  return isDateValide
    ? undefined
    : erreurRegle(
        regle.id,
        "date_validation_invalide",
        `Règle « ${regle.id} » : la date de validation n'est pas au format AAAA-MM-JJ.`,
        "dateValidationClient",
      );
}

/**
 * Contrôle la documentation des règles de sécurité du panel pilote : chaque
 * règle du panel figure une seule fois dans le document, aucune règle du
 * document n'est hors panel, et chaque règle a une référence publique et une
 * date de validation client renseignées et non provisoires. Aucun accès
 * réseau : les références ne sont pas consultées.
 *
 * @param panel - Règles du panel pilote (identifiant et parcours).
 * @param document - Règles documentées.
 * @returns Le résultat, accepté si aucune erreur n'est relevée ; chaque
 * erreur nomme la règle en cause.
 */
export function controlerDocumentationReglesSecurite(
  panel: readonly RegleSecuritePanel[],
  document: readonly RegleSecuriteDocumentee[],
): ResultatControleDocumentationRegles {
  const idsPanel = new Set(panel.map((regle) => regle.id));
  const occurrences = compterOccurrences(document.map((regle) => regle.id));
  const erreurs: (ErreurDocumentationRegle | undefined)[] = [];

  for (const regle of panel) {
    const nombre = occurrences.get(regle.id) ?? 0;
    if (nombre === 0) {
      erreurs.push(
        erreurRegle(
          regle.id,
          "regle_du_panel_absente",
          `Règle « ${regle.id} » : règle du panel absente du document.`,
        ),
      );
    } else if (nombre > 1) {
      erreurs.push(
        erreurRegle(
          regle.id,
          "regle_en_double",
          `Règle « ${regle.id} » : la règle figure ${nombre} fois (deux fois ou plus).`,
        ),
      );
    }
  }
  for (const regle of document) {
    if (!idsPanel.has(regle.id)) {
      erreurs.push(
        erreurRegle(
          regle.id,
          "regle_hors_panel",
          `Règle « ${regle.id} » : règle du document qui n'existe pas dans le panel.`,
        ),
      );
    }
    erreurs.push(controlerReference(regle), controlerDateValidation(regle));
  }
  return construireResultatControle(erreurs);
}
