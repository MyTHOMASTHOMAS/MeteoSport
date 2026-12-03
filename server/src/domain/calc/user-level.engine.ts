/**
 * [SRV-DOM-032] Niveau de l'utilisateur déduit de la VMA par les paliers
 * paramétrés (`SPEC-CALC-02`, `R-20`, `R-17`, `ADR-008`).
 *
 * Convention `[borneBasse ; borneHaute[` ; hors bornes extrêmes :
 * rattachement au premier ou au dernier palier. La cotation d'un sentier
 * n'a aucun effet. Paliers et VMA par défaut sont injectés (jamais figés).
 *
 * @packageDocumentation
 */
import type {
  ContexteCalcul,
  PalierVmaCalcul,
  ProfilEffectif,
  ProfilSaisi,
  ResultatNiveauUtilisateur,
} from "./calculation-context.types.js";

/** Palier normalisé pour le rattachement. */
interface PalierNormalise {
  readonly identifiant: string;
  readonly vminInclusive: number;
  readonly vmaxExclusive: number;
}

/**
 * Lit une borne numérique d'un palier.
 * `±Infinity` est accepté pour les paliers ouverts (`CASE-CALC-05`,
 * `CASE-CALC-07` : `vmaxExclusive = Number.POSITIVE_INFINITY`).
 *
 * @param valeur - Valeur candidate.
 * @param nom - Nom pour le message d'erreur.
 * @returns Nombre (fini ou infini).
 * @throws {RangeError} Si la borne est absente ou NaN.
 */
function borne(valeur: unknown, nom: string): number {
  if (typeof valeur !== "number" || Number.isNaN(valeur)) {
    throw new RangeError(`${nom} : nombre attendu`);
  }
  return valeur;
}

/**
 * Normalise un palier (clés seed ou clés de cas de test).
 *
 * @param palier - Palier injecté.
 * @returns Palier aux bornes explicites.
 * @throws {RangeError} Si les bornes ou l'identifiant manquent.
 */
function normaliserPalier(palier: Readonly<PalierVmaCalcul>): PalierNormalise {
  if (palier === null || typeof palier !== "object") {
    throw new RangeError("palier : objet attendu");
  }
  if (typeof palier.identifiant !== "string" || palier.identifiant === "") {
    throw new RangeError("palier.identifiant : chaîne non vide attendue");
  }
  const vmin =
    palier.vminInclusive !== undefined ? palier.vminInclusive : palier.min;
  const vmax =
    palier.vmaxExclusive !== undefined ? palier.vmaxExclusive : palier.max;
  return Object.freeze({
    identifiant: palier.identifiant,
    vminInclusive: borne(vmin, "borne basse"),
    vmaxExclusive: borne(vmax, "borne haute"),
  });
}

/**
 * Trie les paliers par borne basse croissante (déterminisme `ADR-008`).
 *
 * @param paliers - Paliers bruts.
 * @returns Paliers normalisés triés.
 * @throws {RangeError} Si la liste est vide ou un palier est invalide.
 */
function trierPaliers(
  paliers: readonly PalierVmaCalcul[],
): readonly PalierNormalise[] {
  if (!Array.isArray(paliers) || paliers.length === 0) {
    throw new RangeError("paliersVma : au moins un palier attendu");
  }
  const normalises = paliers.map(normaliserPalier);
  return Object.freeze(
    [...normalises].sort((a, b) => {
      if (a.vminInclusive !== b.vminInclusive) {
        return a.vminInclusive - b.vminInclusive;
      }
      return a.identifiant.localeCompare(b.identifiant);
    }),
  );
}

/**
 * Rattache une VMA à un palier (`[min ; max[`, extrêmes inclus par prudence).
 *
 * @param vma - VMA en km/h.
 * @param paliers - Paliers triés.
 * @returns Identifiant du palier.
 */
function rattacherPalier(
  vma: number,
  paliers: readonly PalierNormalise[],
): string {
  const premier = paliers[0];
  const dernier = paliers[paliers.length - 1];
  if (premier === undefined || dernier === undefined) {
    throw new RangeError("paliersVma : au moins un palier attendu");
  }
  if (vma < premier.vminInclusive) {
    return premier.identifiant;
  }
  if (vma >= dernier.vmaxExclusive) {
    return dernier.identifiant;
  }
  for (const palier of paliers) {
    if (vma >= palier.vminInclusive && vma < palier.vmaxExclusive) {
      return palier.identifiant;
    }
  }
  return dernier.identifiant;
}

/**
 * Extrait la VMA effective du profil du contexte.
 *
 * @param profil - Profil saisi ou effectif.
 * @param vmaDefaut - Repli paramétré.
 * @returns VMA et drapeau de défaut.
 */
function resoudreVma(
  profil: Readonly<ProfilSaisi> | Readonly<ProfilEffectif> | undefined,
  vmaDefaut: number | undefined,
): { readonly vma: number; readonly estDefautVma: boolean } {
  const vmaProfil =
    profil !== undefined &&
    typeof profil.vma === "number" &&
    Number.isFinite(profil.vma)
      ? profil.vma
      : null;
  if (vmaProfil !== null) {
    const estDefaut =
      profil !== undefined &&
      "estDefautVma" in profil &&
      profil.estDefautVma === true;
    return { vma: vmaProfil, estDefautVma: estDefaut };
  }
  if (typeof vmaDefaut === "number" && Number.isFinite(vmaDefaut)) {
    return { vma: vmaDefaut, estDefautVma: true };
  }
  throw new RangeError("vma : valeur ou vmaDefaut attendue");
}

/**
 * Calcule le niveau (palier) de l'utilisateur à partir de sa VMA et des
 * paliers injectés. Ignore toute cotation de sentier.
 *
 * @param contexte - Contexte portant `profil`, `parametres.paliersVma`
 *   (ou `tablesRegles.paliersVma`) et éventuellement `vmaDefaut`.
 * @returns Niveau, VMA utilisée et avertissement si défaut (`R-17`).
 * @throws {RangeError} Si le contexte ou les paliers sont invalides.
 */
export function calculerNiveauUtilisateur(
  contexte: Readonly<ContexteCalcul>,
): ResultatNiveauUtilisateur {
  if (contexte === null || typeof contexte !== "object") {
    throw new RangeError("contexte : objet attendu");
  }
  const parametres = contexte.parametres ?? {};
  const paliersBruts =
    parametres.paliersVma ??
    (contexte.tablesRegles?.paliersVma as
      readonly PalierVmaCalcul[] | undefined);
  if (paliersBruts === undefined) {
    throw new RangeError("parametres.paliersVma : liste attendue");
  }
  const paliers = trierPaliers(paliersBruts);
  const { vma, estDefautVma } = resoudreVma(
    contexte.profil,
    typeof parametres.vmaDefaut === "number" ? parametres.vmaDefaut : undefined,
  );
  const niveau = rattacherPalier(vma, paliers);
  const avertissements = estDefautVma
    ? Object.freeze([
        "VMA absente : niveau déduit de la VMA par défaut",
      ] as const)
    : Object.freeze([] as const);
  const defautsAppliques = estDefautVma
    ? Object.freeze(["vma"] as const)
    : Object.freeze([] as const);

  return Object.freeze({
    niveau,
    identifiantPalier: niveau,
    vmaUtilisee: vma,
    estDefautVma,
    avertissements,
    defautsAppliques,
    trace: Object.freeze({
      niveau,
      identifiantPalier: niveau,
      estDefautVma,
      avertissements,
      defautsAppliques,
    }),
  });
}
