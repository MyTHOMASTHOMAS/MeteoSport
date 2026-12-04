/**
 * [SRV-DOM-031] Profil effectif : chaque champ saisi est conservé, chaque
 * champ absent est remplacé par la valeur par défaut paramétrée, avec la
 * liste des défauts appliqués (`SPEC-CALC-01` AC-3, `SPEC-CALC-02` AC-2,
 * `SPEC-AUTH-06`, `R-13`, `R-17`, `ADR-008`).
 *
 * Moteur pur : aucun I/O, aucune horloge. Les valeurs par défaut sont
 * injectées via `parametres` (jamais codées en dur).
 *
 * @packageDocumentation
 */
import type {
  EntreeDefautsProfil,
  ParametresCalcul,
  ProfilEffectif,
  ProfilSaisi,
} from "./calculation-context.types.js";

/** Descripteur d'un champ de forme pouvant recevoir un défaut. */
interface ChampProfilDefaut {
  readonly id: "age" | "poids" | "taille" | "vma";
  readonly lireSaisi: (profil: Readonly<ProfilSaisi>) => number | null;
  readonly lireDefaut: (
    parametres: Readonly<ParametresCalcul>,
  ) => number | null;
}

const CHAMPS: readonly ChampProfilDefaut[] = Object.freeze<
  readonly ChampProfilDefaut[]
>([
  Object.freeze<ChampProfilDefaut>({
    id: "age" as const,
    lireSaisi: (p) => nombreOuNull(p.age),
    lireDefaut: (parametres) => nombreOuNull(parametres.ageDefaut),
  }),
  Object.freeze<ChampProfilDefaut>({
    id: "poids" as const,
    lireSaisi: (p) => premierNombre(p.poids, p.poidsKg),
    lireDefaut: (parametres) => nombreOuNull(parametres.poidsDefaut),
  }),
  Object.freeze<ChampProfilDefaut>({
    id: "taille" as const,
    lireSaisi: (p) => premierNombre(p.taille, p.tailleCm),
    lireDefaut: (parametres) => nombreOuNull(parametres.tailleDefaut),
  }),
  Object.freeze<ChampProfilDefaut>({
    id: "vma" as const,
    lireSaisi: (p) => nombreOuNull(p.vma),
    lireDefaut: (parametres) => nombreOuNull(parametres.vmaDefaut),
  }),
]);

/**
 * Indique si une valeur est une absence de saisie (`null` / `undefined`).
 *
 * @param valeur - Valeur candidate.
 * @returns `true` si le champ doit être remplacé par un défaut.
 */
function estAbsent(valeur: number | null | undefined): boolean {
  return valeur === null || valeur === undefined;
}

/**
 * Convertit une valeur inconnue en nombre fini, sinon `null`.
 *
 * @param valeur - Valeur candidate.
 * @returns Nombre fini ou `null`.
 */
function nombreOuNull(valeur: unknown): number | null {
  if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
    return null;
  }
  return valeur;
}

/**
 * Retourne le premier nombre fini parmi les candidats.
 *
 * @param a - Première valeur.
 * @param b - Seconde valeur.
 * @returns Premier nombre fini, ou `null`.
 */
function premierNombre(a: unknown, b: unknown): number | null {
  const premier = nombreOuNull(a);
  if (premier !== null) {
    return premier;
  }
  return nombreOuNull(b);
}

/**
 * Construit le message d'avertissement pour un champ remplacé (`R-17`).
 *
 * @param champ - Identifiant du champ (`vma`, `age`, …).
 * @returns Message nommant le champ ; pour la VMA, précise le caractère
 *   non personnalisé du temps / du niveau.
 */
function messageDefaut(champ: string): string {
  if (champ === "vma") {
    return "VMA absente : valeur par défaut appliquée ; calcul non personnalisé";
  }
  return `${champ} absent : valeur par défaut appliquée`;
}

/**
 * Applique les valeurs par défaut paramétrées aux champs absents du profil.
 *
 * @param entree - Profil saisi et paramètres (dont `vmaDefaut`, `ageDefaut`…).
 * @returns Profil effectif avec `defautsAppliques` et avertissements.
 * @throws {RangeError} Si `entree`, `profil` ou `parametres` est invalide.
 */
export function appliquerDefautsProfil(
  entree: Readonly<EntreeDefautsProfil>,
): ProfilEffectif {
  if (entree === null || typeof entree !== "object") {
    throw new RangeError("entree : objet attendu");
  }
  if (entree.profil === null || typeof entree.profil !== "object") {
    throw new RangeError("profil : objet attendu");
  }
  if (entree.parametres === null || typeof entree.parametres !== "object") {
    throw new RangeError("parametres : objet attendu");
  }

  const defautsAppliques: string[] = [];
  const avertissements: string[] = [];
  const effectifs: Record<"age" | "poids" | "taille" | "vma", number | null> = {
    age: null,
    poids: null,
    taille: null,
    vma: null,
  };

  for (const champ of CHAMPS) {
    const saisi = champ.lireSaisi(entree.profil);
    if (!estAbsent(saisi)) {
      effectifs[champ.id] = saisi;
      continue;
    }
    const defaut = champ.lireDefaut(entree.parametres);
    effectifs[champ.id] = defaut;
    if (defaut === null) {
      continue;
    }
    defautsAppliques.push(champ.id);
    avertissements.push(messageDefaut(champ.id));
  }

  return Object.freeze({
    age: effectifs.age,
    poids: effectifs.poids,
    poidsKg: effectifs.poids,
    taille: effectifs.taille,
    tailleCm: effectifs.taille,
    vma: effectifs.vma,
    estDefautVma: defautsAppliques.includes("vma"),
    defautsAppliques: Object.freeze([...defautsAppliques]),
    avertissements: Object.freeze([...avertissements]),
  });
}
