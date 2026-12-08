/**
 * [SRV-CLI-002] Commande CLI d'amorçage des paramètres métier initiaux à
 * partir du fichier JSON versionné (`SPEC-ARCH-05`, `ADR-003` point 2,
 * `CASE-ARCH-16`). Valide le jeu complet avant insertion idempotente et
 * vérifie la complétude résultante en base. Aucun effet de bord à l'import.
 *
 * Usage :
 *   tsx src/cli/seed-parameters.cli.ts [--file <chemin-json>]
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { urlRequise } from "../config/env-fields.config.js";
import { DOMAINES_PARAMETRE, schemaJeuParametres } from "../config/index.js";
import { creerHorlogeSysteme } from "../libs/clock/system-clock.lib.js";
import { creerParameterRepository } from "../libs/db/parameter.repository.js";
import { creerAccesBdd } from "../libs/db/pg-pool.lib.js";
import {
  lireEnvironnementBrut,
  lireRepertoireCourant,
} from "../libs/env/env-reader.lib.js";
import { creerLecteurFichiersDonnees } from "../libs/fs/data-file-reader.lib.js";
import { creerServiceParametres } from "../services/config/parameters.service.js";
import type { ParametreStocke } from "../types/admin-repository.types.js";
import type { AccesBdd } from "../types/database.types.js";

/** Schéma Zod d'un fichier de graine de paramètres (`parametres-initiaux.json`). */
const schemaFichierGraineParametres = z.object({
  parametres: z
    .array(
      z.object({
        cle: z.string().trim().min(1),
        domaine: z.enum(DOMAINES_PARAMETRE),
        valeur: z.unknown(),
        unite: z.string().nullable(),
        borneMin: z.number().finite().nullable(),
        borneMax: z.number().finite().nullable(),
        libelle: z.string().trim().min(1),
      }),
    )
    .min(1),
});

/** Options d'amorçage des paramètres. */
export interface OptionsCliAmorcageParametres {
  /** Chemin du fichier JSON (défaut : `server/data/parametres-initiaux.json`). */
  readonly cheminFichier?: string;
  /** Accès BDD optionnel (sinon créé depuis `DATABASE_URL` puis fermé). */
  readonly accesBdd?: AccesBdd;
}

/** Résultat de l'amorçage des paramètres. */
export interface ResultatAmorcageParametres {
  /** Nombre total de paramètres validés dans le fichier. */
  readonly totalFichier: number;
  /** Nombre de paramètres effectivement insérés (hors conflits existants). */
  readonly inseres: number;
}

/**
 * Résout le chemin du fichier de graines depuis le répertoire courant.
 *
 * @param cheminExplicite - Chemin optionnel passé en argument.
 * @returns Chemin du fichier JSON.
 */
function resoudreCheminFichier(cheminExplicite?: string): string {
  if (cheminExplicite !== undefined && cheminExplicite.trim().length > 0) {
    return cheminExplicite.trim();
  }
  const cwd = lireRepertoireCourant().replaceAll("\\", "/");
  return cwd.endsWith("/server")
    ? `${cwd}/data/parametres-initiaux.json`
    : `${cwd}/server/data/parametres-initiaux.json`;
}

/**
 * Résout l'URL PostgreSQL depuis l'environnement brut.
 *
 * @returns L'URL validée.
 * @throws {Error} Si `DATABASE_URL` est absente ou invalide.
 */
function resoudreUrlBdd(): string {
  const env = lireEnvironnementBrut();
  const analyse = urlRequise("DATABASE_URL").safeParse(env.DATABASE_URL);
  if (!analyse.success) {
    throw new Error(
      analyse.error.issues[0]?.message ??
        "Variable d'environnement DATABASE_URL invalide.",
    );
  }
  return analyse.data;
}

/**
 * Valide la structure du fichier JSON et la cohérence complète du jeu.
 *
 * @param brut - Données JSON brutes lues depuis le fichier.
 * @returns Les paramètres prêts à persister.
 * @throws {Error} Si la structure ou la cohérence du jeu est invalide.
 */
function validerGraineParametres(brut: unknown): readonly ParametreStocke[] {
  const fichier = schemaFichierGraineParametres.safeParse(brut);
  if (!fichier.success) {
    throw new Error(
      fichier.error.issues[0]?.message ??
        "Structure du fichier de paramètres invalide.",
    );
  }

  const objetJeu: Record<string, unknown> = {};
  for (const entree of fichier.data.parametres) {
    objetJeu[entree.cle] = entree.valeur;
  }
  const jeu = schemaJeuParametres.safeParse(objetJeu);
  if (!jeu.success) {
    throw new Error(
      jeu.error.issues[0]?.message ??
        "Jeu de paramètres initial incomplet ou incohérent.",
    );
  }

  return Object.freeze(
    fichier.data.parametres.map((p) =>
      Object.freeze({ ...p, valeur: p.valeur }),
    ),
  );
}

/**
 * Analyse les arguments de la ligne de commande.
 *
 * @param args - Arguments après le nom du script.
 * @returns Options d'amorçage.
 * @throws {Error} Si un argument est inconnu ou incomplet.
 */
export function analyserArgumentsSeedParametres(
  args: readonly string[],
): OptionsCliAmorcageParametres {
  let cheminFichier: string | undefined;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--file") {
      const brut = args[i + 1];
      if (brut === undefined || brut.trim().length === 0) {
        throw new Error("Option --file : chemin du fichier attendu.");
      }
      cheminFichier = brut;
      i += 1;
      continue;
    }
    throw new Error(`Argument inconnu : ${arg ?? ""}`);
  }
  return Object.freeze({ cheminFichier });
}

/**
 * Amorce les paramètres métier en base de façon idempotente et vérifie la
 * complétude du jeu résultant.
 *
 * @param options - Chemin du fichier et accès BDD optionnel.
 * @returns Nombre de paramètres du fichier et nombre insérés.
 * @throws {Error} Si la lecture, la validation ou l'écriture échoue.
 */
export async function amorcerParametresInitiaux(
  options: OptionsCliAmorcageParametres = {},
): Promise<ResultatAmorcageParametres> {
  const chemin = resoudreCheminFichier(options.cheminFichier);
  const lecteur = creerLecteurFichiersDonnees();
  const brut = await lecteur.lireFichierJson(chemin);
  const parametres = validerGraineParametres(brut);

  const accesExterne = options.accesBdd;
  const accesBdd =
    accesExterne ?? creerAccesBdd({ urlConnexion: resoudreUrlBdd() });

  try {
    const depot = creerParameterRepository({ accesBdd });
    const inseres = await depot.amorcerParametres(parametres);
    const service = creerServiceParametres({
      depotParametres: depot,
      horloge: creerHorlogeSysteme(),
    });
    await service.controlerCompletudeAuDemarrage();
    return Object.freeze({ totalFichier: parametres.length, inseres });
  } finally {
    if (accesExterne === undefined) {
      await accesBdd.fermer();
    }
  }
}

/**
 * Point d'entrée CLI invoqué uniquement en exécution directe.
 */
async function main(): Promise<void> {
  const options = analyserArgumentsSeedParametres(process.argv.slice(2));
  const resultat = await amorcerParametresInitiaux(options);
  console.log(
    `Amorçage des paramètres terminé : ${resultat.inseres} inséré(s) sur ${resultat.totalFichier} défini(s).`,
  );
}

const scriptCourant = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (
  scriptCourant.endsWith("cli/seed-parameters.cli.ts") ||
  scriptCourant.endsWith("cli/seed-parameters.cli.js")
) {
  main().catch((erreur: unknown) => {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    console.error(`Échec de l'amorçage des paramètres : ${message}`);
    process.exitCode = 1;
  });
}
