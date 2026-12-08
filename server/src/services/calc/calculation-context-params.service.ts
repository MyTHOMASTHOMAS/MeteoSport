/**
 * @pendingAudit Sous-module extrait de `calculation-context-weather.service.ts`
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`, `CASE-ARCH-23`) :
 * normalisation des paramètres métier et des paliers VMA pour le calcul.
 *
 * @packageDocumentation
 */
import type {
  PalierVmaCalcul,
  ParametresCalcul,
} from "../../domain/calc/index.js";

/**
 * Lit un nombre fini dans le jeu de paramètres selon une liste de clés.
 *
 * @param brut - Dictionnaire brut des paramètres.
 * @param cles - Clés candidates par ordre de priorité.
 * @returns Nombre fini ou `undefined`.
 */
function lireNombreParam(
  brut: Readonly<Record<string, unknown>>,
  cles: readonly string[],
): number | undefined {
  for (const cle of cles) {
    const val = brut[cle];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
  }
  return undefined;
}

/**
 * Normalise la liste brute des paliers VMA issue des paramètres.
 *
 * @param brut - Valeur brute du paramètre `paliers.vma`.
 * @returns Liste figée de paliers typés, ou `undefined`.
 */
function normaliserPaliers(
  brut: unknown,
): readonly PalierVmaCalcul[] | undefined {
  if (!Array.isArray(brut)) return undefined;
  return brut
    .filter((p): p is Readonly<Record<string, unknown>> =>
      Boolean(p && typeof p === "object"),
    )
    .map((p) => {
      const id =
        typeof p.identifiant === "string" && p.identifiant.length > 0
          ? p.identifiant
          : typeof p.niveau === "string" && p.niveau.length > 0
            ? p.niveau
            : "";
      return {
        ...p,
        identifiant: id,
        vminInclusive:
          typeof p.vminInclusive === "number"
            ? p.vminInclusive
            : typeof p.min === "number"
              ? p.min
              : (p.vmaMinKmh as number | undefined),
        vmaxExclusive:
          typeof p.vmaxExclusive === "number"
            ? p.vmaxExclusive
            : typeof p.max === "number"
              ? p.max
              : (p.vmaMaxKmh as number | undefined),
      };
    });
}

/**
 * Convertit le jeu de paramètres catalogue en `ParametresCalcul`.
 *
 * @param brut - Dictionnaire brut lu depuis `ServiceParametres`.
 * @returns Paramètres typés et figés.
 */
export function normaliserParametresCalcul(
  brut: Readonly<Record<string, unknown>>,
): Readonly<ParametresCalcul> {
  const paliers =
    brut["paliers.vma"] ?? brut["TRAIL.paliers_vma"] ?? brut.paliersVma;
  const facteurVma = lireNombreParam(brut, ["vitesse.facteur_vma"]);
  const allureRandoDirecte = lireNombreParam(brut, [
    "CALC.pourcentage_vma_allure_randonnee",
    "pourcentageAllureRandonnee",
  ]);
  const pourcentageAllureRandonnee =
    facteurVma !== undefined
      ? facteurVma <= 1
        ? facteurVma * 100
        : facteurVma
      : allureRandoDirecte;
  return Object.freeze({
    ...brut,
    vmaDefaut: lireNombreParam(brut, [
      "vma.defaut_kmh",
      "CALC.vma_defaut_kmh",
      "vmaDefaut",
    ]),
    ageDefaut: lireNombreParam(brut, ["CALC.age_defaut_ans", "ageDefaut"]),
    poidsDefaut: lireNombreParam(brut, ["CALC.poids_defaut_kg", "poidsDefaut"]),
    tailleDefaut: lireNombreParam(brut, [
      "CALC.taille_defaut_cm",
      "tailleDefaut",
    ]),
    pourcentageAllureRandonnee,
    pourcentageAllureTrail: lireNombreParam(brut, [
      "CALC.pourcentage_vma_allure_trail",
      "pourcentageAllureTrail",
    ]),
    paliersVma: normaliserPaliers(paliers),
  });
}
