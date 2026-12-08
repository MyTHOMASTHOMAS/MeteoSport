/**
 * [SRV-CFG-002] Catalogue et schéma des paramètres métier : réexporte les
 * entrées du catalogue (`parameter-catalog-entries.config.ts`) et porte le
 * schéma du jeu complet et les contrôles associés
 * (`SPEC-ARCH-05` AC-2 et cas limites 2 et 3, `REQ-115`, `ADR-003` point 3) :
 * - contrôle de complétude : toute clé du catalogue est présente ;
 * - contrôle de chaque valeur : nature et bornes du catalogue ;
 * - contrôles de cohérence : paliers de VMA continus, strictement croissants
 *   et sans trou, plages de durée cible non vides, VMA par défaut dans un
 *   palier.
 * Chaque motif de refus nomme la clé du paramètre en cause.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { ALLURES } from "@meteosport/shared/constants/trail.constants.js";

import { echec, succes, type Resultat } from "../utils/result.utils.js";
import { resoudreAliasParametre } from "./parameter-alias.config.js";
import {
  CATALOGUE_PARAMETRES,
  CLE_PALIERS_VMA,
  CLE_VMA_DEFAUT,
  trouverEntreeCatalogue,
  type CleParametreNumerique,
  type EntreeCatalogueParametre,
} from "./parameter-catalog-entries.config.js";

export * from "./parameter-catalog-entries.config.js";

/** Longueur maximale de l'identifiant d'un palier de VMA. */
const LONGUEUR_MAX_IDENTIFIANT_PALIER = 50;

/** Longueur maximale du libellé d'un palier de VMA. */
const LONGUEUR_MAX_LIBELLE_PALIER = 100;

/**
 * Palier de VMA : borne basse incluse, borne haute exclue (km/h), allure et
 * plage de durée cible associée en heures (`SPEC-CALC-01`, `SPEC-TRAIL-04`).
 */
export const schemaPalierVma = z
  .object({
    identifiant: z.string().trim().min(1).max(LONGUEUR_MAX_IDENTIFIANT_PALIER),
    libelle: z.string().trim().min(1).max(LONGUEUR_MAX_LIBELLE_PALIER),
    min: z.number().finite().nonnegative(),
    max: z.number().finite().positive(),
    allure: z.enum(ALLURES),
    dureeCibleMinH: z.number().finite().positive(),
    dureeCibleMaxH: z.number().finite().positive(),
  })
  .refine((palier) => palier.min < palier.max, {
    message: "borne basse supérieure ou égale à la borne haute",
    path: ["min"],
  })
  .refine((palier) => palier.dureeCibleMinH < palier.dureeCibleMaxH, {
    message: "plage de durée cible vide ou inversée",
    path: ["dureeCibleMinH"],
  });

/** Palier de VMA validé. */
export type PalierVma = z.infer<typeof schemaPalierVma>;

/**
 * Contrôle la continuité d'une suite de paliers : chaque palier commence là
 * où finit le précédent (ni trou ni recouvrement), les identifiants sont
 * uniques et les plages de durée cible ne reculent pas.
 *
 * @param paliers - Paliers validés un à un.
 * @returns Le motif du premier défaut, ou `undefined` si la suite est cohérente.
 */
function defautContinuitePaliers(
  paliers: readonly PalierVma[],
): string | undefined {
  const identifiants = new Set(paliers.map((palier) => palier.identifiant));
  if (identifiants.size !== paliers.length) {
    return "identifiants de paliers en double";
  }
  for (let index = 1; index < paliers.length; index += 1) {
    const precedent = paliers[index - 1];
    const courant = paliers[index];
    if (precedent === undefined || courant === undefined) {
      continue;
    }
    if (courant.min !== precedent.max) {
      return `paliers discontinus entre « ${precedent.identifiant} » (fin ${precedent.max}) et « ${courant.identifiant} » (début ${courant.min}) : trou ou recouvrement`;
    }
    if (courant.dureeCibleMinH < precedent.dureeCibleMinH) {
      return `plages de durée cible non croissantes entre « ${precedent.identifiant} » et « ${courant.identifiant} »`;
    }
  }
  return undefined;
}

/** Paliers de VMA : au moins un palier, suite continue et croissante (`R-20`). */
export const schemaPaliersVma = z
  .array(schemaPalierVma)
  .min(1, { message: "au moins un palier attendu" })
  .superRefine((paliers, contexte) => {
    const defaut = defautContinuitePaliers(paliers);
    if (defaut !== undefined) {
      contexte.addIssue({ code: z.ZodIssueCode.custom, message: defaut });
    }
  });

/**
 * Construit le schéma de la valeur d'un paramètre selon son entrée de catalogue.
 *
 * @param entree - Entrée du catalogue.
 * @returns Le schéma de la valeur (nombre borné, entier borné ou paliers).
 */
export function schemaValeurParametre(
  entree: EntreeCatalogueParametre,
): z.ZodTypeAny {
  if (entree.nature === "paliers_vma") {
    return schemaPaliersVma;
  }
  const message = `valeur ${entree.nature === "entier" ? "entière " : ""}entre ${String(entree.borneMin)} et ${String(entree.borneMax)} ${entree.unite} attendue`;
  const base = z
    .number({ invalid_type_error: message, required_error: message })
    .finite({ message });
  const entiere = entree.nature === "entier" ? base.int({ message }) : base;
  const minoree =
    entree.borneMin === null
      ? entiere
      : entiere.min(entree.borneMin, { message });
  return entree.borneMax === null
    ? minoree
    : minoree.max(entree.borneMax, { message });
}

/**
 * Met en forme le motif d'une erreur Zod en préfixant la clé du paramètre.
 *
 * @param cle - Clé du paramètre.
 * @param erreur - Erreur Zod.
 * @returns Le motif lisible.
 */
function motifParametre(cle: string, erreur: z.ZodError): string {
  const details = erreur.issues.map((probleme) => probleme.message).join(" ; ");
  return `Paramètre ${cle} invalide : ${details}.`;
}

/**
 * Valide la valeur proposée pour un paramètre du catalogue (modification par
 * l'administrateur, `ADR-003` point 3).
 *
 * @param cle - Clé du paramètre.
 * @param valeur - Valeur proposée, non typée.
 * @returns La valeur validée, ou le motif du refus nommant la clé.
 */
export function validerValeurParametre(
  cle: string,
  valeur: unknown,
): Resultat<unknown, string> {
  const { cleCanonique, valeurConvertie } = resoudreAliasParametre(cle, valeur);
  const entree = trouverEntreeCatalogue(cleCanonique);
  if (entree === undefined) {
    return echec(`Paramètre ${cle} inconnu du catalogue.`);
  }
  const analyse = schemaValeurParametre(entree).safeParse(valeurConvertie);
  return analyse.success
    ? succes<unknown>(analyse.data)
    : echec(motifParametre(cle, analyse.error));
}

/** Jeu complet et validé des paramètres métier, figé en entrée de calcul. */
export type JeuParametres = Readonly<Record<CleParametreNumerique, number>> & {
  /** Paliers de VMA. */
  readonly [CLE_PALIERS_VMA]: readonly PalierVma[];
};

/**
 * Indique si une VMA appartient à un palier (borne haute exclue ; au-delà du
 * dernier palier, la VMA est rattachée au dernier, `SPEC-CALC-02`).
 *
 * @param vma - VMA en km/h.
 * @param paliers - Paliers validés.
 * @returns `true` si un palier contient la VMA.
 */
function isVmaDansUnPalier(
  vma: number,
  paliers: readonly PalierVma[],
): boolean {
  const dernier = paliers[paliers.length - 1];
  if (dernier !== undefined && vma >= dernier.min) {
    return true;
  }
  return paliers.some((palier) => vma >= palier.min && vma < palier.max);
}

/**
 * Schéma du jeu complet des paramètres métier lu en base ou dans le seed :
 * objet `clé → valeur`. Refuse toute clé du catalogue absente, toute valeur
 * hors nature ou bornes et une VMA par défaut hors des paliers ; les clés
 * hors catalogue sont ignorées.
 */
export const schemaJeuParametres = z
  .record(z.unknown(), {
    invalid_type_error:
      "Jeu de paramètres illisible : objet clé → valeur attendu.",
  })
  .transform((brut, contexte): JeuParametres => {
    const valeurs: Record<string, unknown> = {};
    let nombreErreurs = 0;
    for (const entree of CATALOGUE_PARAMETRES) {
      if (!Object.hasOwn(brut, entree.cle)) {
        nombreErreurs += 1;
        contexte.addIssue({
          code: z.ZodIssueCode.custom,
          path: [entree.cle],
          message: `Paramètre ${entree.cle} absent du jeu de paramètres.`,
        });
        continue;
      }
      const analyse = schemaValeurParametre(entree).safeParse(brut[entree.cle]);
      if (!analyse.success) {
        nombreErreurs += 1;
        contexte.addIssue({
          code: z.ZodIssueCode.custom,
          path: [entree.cle],
          message: motifParametre(entree.cle, analyse.error),
        });
        continue;
      }
      valeurs[entree.cle] = analyse.data;
    }
    if (nombreErreurs > 0) {
      return z.NEVER;
    }
    const jeu = Object.freeze(valeurs) as JeuParametres;
    if (!isVmaDansUnPalier(jeu[CLE_VMA_DEFAUT], jeu[CLE_PALIERS_VMA])) {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        path: [CLE_VMA_DEFAUT],
        message: `Paramètre ${CLE_VMA_DEFAUT} invalide : la VMA par défaut n'appartient à aucun palier de ${CLE_PALIERS_VMA}.`,
      });
      return z.NEVER;
    }
    return jeu;
  });
