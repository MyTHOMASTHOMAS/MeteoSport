/**
 * @pendingAudit Découpe de `freshness.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : rédaction seule des messages
 * d'indisponibilité par secteur (`SPEC-METEO-06` AC-6).
 *
 * @packageDocumentation
 */
import {
  MOTIF_METEO_HORS_ZONE,
  SECTEUR_HORS_ZONE,
  SECTEUR_SENTIER,
  SECTEUR_SPOT,
  SECTEUR_ZONE,
  TYPE_DONNEE_ETAT_SENTIER,
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_MAREE,
  TYPE_DONNEE_VIGILANCE,
  type MotifIndisponibiliteMeteo,
  type TypeDonneeExterne,
  type TypeSecteur,
} from "@meteosport/shared/constants/weather.constants.js";

/** Secteur nommé pour un message d'indisponibilité (`SPEC-METEO-06`). */
export interface SecteurMessage {
  /** Type de secteur (zone, hors_zone, spot, sentier). */
  readonly type: TypeSecteur;
  /** Nom affiché (jamais un identifiant technique seul). */
  readonly nom: string;
  /** Portion concernée (km…), uniquement hors découpage sur un sentier. */
  readonly portion?: string | null;
  /** Éléments dépendants (sentiers d'une zone, etc.). */
  readonly dependants?: readonly string[];
}

/** Entrée de rédaction d'un message d'indisponibilité. */
export interface EntreeMessageIndisponibilite {
  /** Type de donnée externe concerné. */
  readonly typeDonnee: TypeDonneeExterne | "points_eau" | "previsions";
  /** Secteur nommé selon la nomenclature. */
  readonly secteur: Readonly<SecteurMessage>;
  /** Motif d'indisponibilité. */
  readonly motif: MotifIndisponibiliteMeteo;
}

/**
 * Libellé du type de donnée pour le message utilisateur.
 *
 * @param typeDonnee - Type externe ou alias métier.
 * @returns Libellé français.
 */
function libelleTypeDonnee(
  typeDonnee: EntreeMessageIndisponibilite["typeDonnee"],
): string {
  if (typeDonnee === "previsions" || typeDonnee === "pluie") {
    return "prévisions";
  }
  if (typeDonnee === TYPE_DONNEE_VIGILANCE) {
    return "vigilances";
  }
  if (typeDonnee === TYPE_DONNEE_HOULE || typeDonnee === TYPE_DONNEE_MAREE) {
    return "données marines";
  }
  if (typeDonnee === TYPE_DONNEE_ETAT_SENTIER) {
    return "état";
  }
  if (typeDonnee === "points_eau") {
    return "points d'eau";
  }
  return "données";
}

/**
 * Jointure française d'une liste de noms (« A, B et C »).
 *
 * @param noms - Noms non vides.
 * @returns Phrase jointe, ou chaîne vide.
 */
function joindreNoms(noms: readonly string[]): string {
  if (noms.length === 0) {
    return "";
  }
  if (noms.length === 1) {
    return noms[0] ?? "";
  }
  const derniers = noms[noms.length - 1] ?? "";
  const tete = noms.slice(0, -1).join(", ");
  return `${tete} et ${derniers}`;
}

/**
 * Liste ordonnée et dédupliquée : nom du secteur puis dépendants.
 *
 * @param secteur - Secteur nommé.
 * @returns Noms non vides.
 */
function nomsSecteurEtDependants(
  secteur: Readonly<SecteurMessage>,
): readonly string[] {
  const vus = new Set<string>();
  const noms: string[] = [];
  for (const candidat of [secteur.nom, ...(secteur.dependants ?? [])]) {
    const nom = candidat.trim();
    if (nom === "" || vus.has(nom)) {
      continue;
    }
    vus.add(nom);
    noms.push(nom);
  }
  return noms;
}

/**
 * Cause textuelle d'une indisponibilité. Une donnée périmée est présentée
 * comme une donnée non disponible (`SPEC-METEO-06`, scénario « Donnée
 * périmée ») ; seule la date de la dernière mise à jour la distingue.
 *
 * @param _motif - Motif reçu (source indisponible ou donnée périmée).
 * @returns Fragment verbal « ne sont pas disponibles ».
 */
function causeIndisponibilite(_motif: MotifIndisponibiliteMeteo): string {
  return "ne sont pas disponibles";
}

/**
 * Message pour un sentier ou un parcours (points d'eau, état…).
 *
 * @param typeLibelle - Libellé du type de donnée.
 * @param secteur - Secteur nommé (éventuellement multi-sentiers).
 * @returns Message lisible.
 */
function messageSentierOuParcours(
  typeLibelle: string,
  secteur: Readonly<SecteurMessage>,
): string {
  const noms = nomsSecteurEtDependants(secteur);
  if (noms.length > 1) {
    return `Les ${typeLibelle} ne sont pas disponibles pour ${joindreNoms(noms)}.`;
  }
  return `Les ${typeLibelle} ne sont pas disponibles pour le sentier « ${secteur.nom} ».`;
}

/**
 * Message pour une zone météo et ses dépendants nommés.
 *
 * @param typeLibelle - Libellé du type de donnée.
 * @param secteur - Zone et éventuels sentiers / spot dépendants.
 * @param motif - Motif d'indisponibilité.
 * @returns Message lisible.
 */
function messageZone(
  typeLibelle: string,
  secteur: Readonly<SecteurMessage>,
  motif: MotifIndisponibiliteMeteo,
): string {
  const dependants = joindreNoms(secteur.dependants ?? []);
  const suite = dependants !== "" ? ` (${dependants})` : "";
  return `Les ${typeLibelle} ${causeIndisponibilite(motif)} pour la zone « ${secteur.nom} »${suite}.`;
}

/**
 * Rédige un message d'indisponibilité nommant le secteur (`SPEC-METEO-06`
 * AC-6) : jamais « ce secteur » ni « cette zone » seuls.
 *
 * @param entree - Type de donnée, secteur nommé et motif.
 * @returns Message lisible destiné à l'utilisateur.
 */
export function formulerMessageIndisponibilite(
  entree: Readonly<EntreeMessageIndisponibilite>,
): string {
  const typeLibelle = libelleTypeDonnee(entree.typeDonnee);
  const secteur = entree.secteur;
  const portion =
    typeof secteur.portion === "string" && secteur.portion.trim() !== ""
      ? secteur.portion.trim()
      : null;

  if (
    secteur.type === SECTEUR_HORS_ZONE ||
    entree.motif === MOTIF_METEO_HORS_ZONE
  ) {
    const cible =
      portion !== null
        ? `« ${secteur.nom} » et ${portion}`
        : `« ${secteur.nom} »`;
    return `La météo n'est pas disponible pour ${cible}, hors des zones météo couvertes.`;
  }
  if (secteur.type === SECTEUR_SPOT) {
    return `Les ${typeLibelle} ne sont pas disponibles pour le spot « ${secteur.nom} ».`;
  }
  if (secteur.type === SECTEUR_SENTIER) {
    return messageSentierOuParcours(typeLibelle, secteur);
  }
  if (secteur.type === SECTEUR_ZONE) {
    return messageZone(typeLibelle, secteur, entree.motif);
  }
  return `Les ${typeLibelle} ne sont pas disponibles pour « ${secteur.nom} ».`;
}

/**
 * Message d'une source en panne pour un élément nommé (`P-18`, `P-19`,
 * `REQ-103`). Il accompagne la donnée encore à jour (`P-1`) ou le message
 * d'indisponibilité ; il n'est pas émis quand seul le plafond d'appels arrête
 * la collecte (`P-16`).
 *
 * @param typeDonnee - Type de donnée dont la source est en panne.
 * @param secteur - Élément nommé.
 * @returns Message lisible.
 */
export function formulerMessagePanne(
  typeDonnee: EntreeMessageIndisponibilite["typeDonnee"],
  secteur: Readonly<SecteurMessage>,
): string {
  if (typeDonnee === TYPE_DONNEE_ETAT_SENTIER) {
    // L'état reste « disponible par défaut » (R-02) : le message dit que la
    // source qui le confirmerait est indisponible.
    return `L'état de « ${secteur.nom} » n'est pas confirmé : sa source est indisponible (en panne).`;
  }
  const typeLibelle = libelleTypeDonnee(typeDonnee);
  const cible =
    secteur.type === SECTEUR_SPOT
      ? `le spot « ${secteur.nom} »`
      : secteur.type === SECTEUR_ZONE
        ? `la zone « ${secteur.nom} »`
        : `« ${secteur.nom} »`;
  return `La source des ${typeLibelle} est en panne pour ${cible}.`;
}
