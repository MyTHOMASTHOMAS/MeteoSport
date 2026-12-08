/**
 * [SRV-LIB-001] Connecteur d'environnement : **seul** module du backend
 * autorisé à lire `process.env` et `process.cwd()` (`SPEC-ARCH-03` AC-2,
 * `CASE-ARCH-10`, `ADR-003`, `ADR-012`). Il renvoie des valeurs brutes, non
 * validées : la validation est faite par les schémas Zod de `config/`,
 * appliqués par le service de configuration (`SPEC-ARCH-05`).
 *
 * Aucun accès n'a lieu au chargement du module : tout passe par un appel
 * explicite depuis la racine de composition.
 *
 * @packageDocumentation
 */
import type {
  EnvironnementBrut,
  LecteurDonneesDemarrage,
} from "../../types/file-store.types.js";

/** Partie « environnement » du port `LecteurDonneesDemarrage`. */
export type LecteurEnvironnement = Pick<
  LecteurDonneesDemarrage,
  "lireEnvironnementBrut"
> & {
  /** Renvoie le dossier de lancement du processus (base des chemins relatifs). */
  readonly lireRepertoireCourant: () => string;
};

/**
 * Indique si une valeur brute de l'environnement est une chaîne.
 *
 * @param valeur - Valeur lue, de type inconnu avant contrôle.
 * @returns `true` si la valeur est une chaîne.
 */
function isChaine(valeur: unknown): valeur is string {
  return typeof valeur === "string";
}

/**
 * Renvoie une copie figée des variables d'environnement du processus. Seules
 * les valeurs de type chaîne sont recopiées ; la copie est détachée de
 * `process.env` (une modification ultérieure n'a pas d'effet sur elle).
 *
 * @returns Les variables d'environnement brutes, non validées.
 */
export function lireEnvironnementBrut(): EnvironnementBrut {
  const source: Readonly<Record<string, unknown>> = process.env;
  const copie: Record<string, string> = {};
  for (const [nom, valeur] of Object.entries(source)) {
    if (isChaine(valeur)) {
      copie[nom] = valeur;
    }
  }
  return Object.freeze(copie);
}

/**
 * Renvoie le dossier de lancement du processus, utilisé pour résoudre les
 * chemins relatifs des fichiers de données.
 *
 * @returns Le chemin absolu du dossier courant.
 */
export function lireRepertoireCourant(): string {
  return process.cwd();
}

/**
 * Crée le lecteur d'environnement injecté dans le service de configuration.
 *
 * @returns Le lecteur d'environnement (objet figé).
 */
export function creerLecteurEnvironnement(): LecteurEnvironnement {
  return Object.freeze({ lireEnvironnementBrut, lireRepertoireCourant });
}
