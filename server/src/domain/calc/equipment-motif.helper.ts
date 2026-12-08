/**
 * @pendingAudit Découpe de `equipment.engine.ts` (`SPEC-ARCH-07`) :
 * lecture des passages, comparaison aux seuils et agrégation des motifs
 * (`SPEC-CALC-04`, `R-07`).
 *
 * @packageDocumentation
 */
import type { MotifEquipement } from "./calculation-engines.types.js";

/** Ligne de la grille d'équipement. */
export interface LigneEquipement {
  readonly donnee?: string;
  readonly operateur?: string;
  readonly seuil?: number;
  readonly unite?: string;
  readonly libelleCondition?: string;
  readonly article?: string;
}

/** Passage météo pour l'équipement. */
export interface PassageEquipement {
  readonly identifiant?: string;
  readonly zone?: string;
  readonly sens?: string;
  readonly heurePassage?: string | null;
  readonly temperatureC?: number | null;
  readonly ventRafalesKmh?: number | null;
  readonly pluieMmh?: number | null;
  readonly indiceUv?: number | null;
  readonly etatFraicheur?: string;
  readonly dateCollecte?: string | null;
  readonly altitudes?: readonly (number | null)[] | null;
  readonly [cle: string]: unknown;
}

/** Grille équipement injectée. */
export interface GrilleEquipement {
  readonly listeBase?: readonly string[];
  readonly lignes?: readonly LigneEquipement[];
}

/**
 * Mappe le nom de donnée de la grille vers la valeur du passage.
 *
 * @param donnee - Identifiant technique.
 * @param passage - Observations du passage.
 * @returns Valeur numérique, ou `null` si absente.
 */
export function lireValeurDonnee(
  donnee: string,
  passage: Readonly<PassageEquipement>,
): number | null {
  const cle = donnee.toLowerCase();
  if (cle === "pluie" || cle === "pluiemm" || cle === "pluiemmh") {
    return nombreOuNull(passage.pluieMmh);
  }
  if (cle === "indiceuv" || cle === "uv") {
    return nombreOuNull(passage.indiceUv);
  }
  if (cle === "temperature" || cle === "temperaturec") {
    return nombreOuNull(passage.temperatureC);
  }
  if (cle === "ventrafales" || cle === "vent") {
    return nombreOuNull(passage.ventRafalesKmh);
  }
  return null;
}

/**
 * Compare une valeur à un seuil selon l'opérateur.
 *
 * @param valeur - Observation.
 * @param operateur - Opérateur.
 * @param seuil - Seuil.
 * @returns `true` si la condition est remplie.
 */
export function comparerSeuil(
  valeur: number,
  operateur: string,
  seuil: number,
): boolean {
  if (operateur === ">=") return valeur >= seuil;
  if (operateur === ">") return valeur > seuil;
  if (operateur === "<=") return valeur <= seuil;
  if (operateur === "<") return valeur < seuil;
  if (operateur === "==") return valeur === seuil;
  return false;
}

/**
 * Indique si la prévision du passage est exploitable.
 *
 * @param passage - Passage.
 * @returns `false` si absente / périmée / heure non estimable.
 */
export function isPrevisionPassageUtilisable(
  passage: Readonly<PassageEquipement>,
): boolean {
  if (passage.heurePassage === null || passage.heurePassage === undefined) {
    return false;
  }
  if (
    passage.altitudes === null ||
    (Array.isArray(passage.altitudes) && passage.altitudes.length === 0)
  ) {
    return false;
  }
  const etat = String(passage.etatFraicheur ?? "courante").toLowerCase();
  if (etat === "indisponible" || etat === "perimee" || etat === "périmée") {
    return false;
  }
  return true;
}

/**
 * Construit un motif d'équipement pour un déclenchement.
 *
 * @param ligne - Ligne de grille.
 * @param passage - Passage déclencheur.
 * @param valeur - Valeur observée.
 * @returns Motif structuré.
 */
export function creerMotif(
  ligne: Readonly<LigneEquipement>,
  passage: Readonly<PassageEquipement>,
  valeur: number,
): MotifEquipement {
  const sens = String(passage.sens ?? "");
  return {
    libelleCondition: ligne.libelleCondition,
    condition: ligne.libelleCondition,
    zone: passage.zone !== undefined ? String(passage.zone) : undefined,
    sens,
    passage: sens,
    heure:
      passage.heurePassage !== null ? String(passage.heurePassage) : undefined,
    heurePassage:
      passage.heurePassage !== null ? String(passage.heurePassage) : undefined,
    valeurObservee: valeur,
    valeur,
  };
}

/**
 * Convertit une valeur candidate en nombre fini ou `null`.
 *
 * @param valeur - Candidat.
 * @returns Nombre, ou `null`.
 */
function nombreOuNull(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  return null;
}
