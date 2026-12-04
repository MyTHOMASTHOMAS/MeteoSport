/**
 * [SRV-CLI-003] Commande CLI d'import et de retrait des référentiels
 * (`SPEC-REF-04`, `ADR-007` point 3, `CASE-REF-14..24`) : orchestre
 * `referential-import.service.ts` avec lecture fichier, validation du découpage
 * météo, écriture transactionnelle et compte rendu affiché et écrit. Aucun
 * effet de bord à l'import.
 *
 * Usage :
 *   tsx src/cli/import-referentials.cli.ts <fichier-json> [--rapport <chemin>] [--zones <geojson>]
 *
 * @packageDocumentation
 */
import { urlRequise } from "../config/env-fields.config.js";
import {
  CHEMINS_DONNEES_DEFAUT,
  schemaDecoupageMeteo,
} from "../config/index.js";
import { creerHorlogeSysteme } from "../libs/clock/system-clock.lib.js";
import { creerAccesBdd } from "../libs/db/pg-pool.lib.js";
import { creerLecteurEnvironnement } from "../libs/env/env-reader.lib.js";
import { creerLecteurFichiersDonnees } from "../libs/fs/data-file-reader.lib.js";
import { creerEcrivainRapports } from "../libs/fs/report-writer.lib.js";
import { creerJournaliseurStructure } from "../libs/logging/structured-logger.lib.js";
import {
  creerServiceImportReferentiels,
  type CompteRenduImport,
} from "../services/referential/referential-import.service.js";
import type { AccesBdd } from "../types/database.types.js";
import type { LecteurDonneesDemarrage } from "../types/file-store.types.js";

/** Options d'exécution de l'import des référentiels. */
export interface OptionsCliImportReferentiels {
  /** Chemin du fichier JSON d'import. */
  readonly cheminFichier: string;
  /** Chemin du compte rendu écrit (optionnel). */
  readonly cheminRapport?: string;
  /** Chemin du GeoJSON des zones météo (optionnel). */
  readonly cheminZonesGeojson?: string;
  /** Accès BDD optionnel (tests) ; créé depuis `DATABASE_URL` sinon. */
  readonly accesBdd?: AccesBdd;
}

/** Résout un chemin relatif au répertoire courant si nécessaire. */
function resoudreChemin(cheminRelatifOuAbsolu: string, cwd: string): string {
  if (
    cheminRelatifOuAbsolu.startsWith("/") ||
    /^[A-Za-z]:[/\\]/.test(cheminRelatifOuAbsolu)
  ) {
    return cheminRelatifOuAbsolu;
  }
  if (cwd.endsWith("/server") && cheminRelatifOuAbsolu.startsWith("server/")) {
    return `${cwd}/${cheminRelatifOuAbsolu.slice("server/".length)}`;
  }
  return `${cwd}/${cheminRelatifOuAbsolu}`;
}

/** Construit le lecteur complet `LecteurDonneesDemarrage` depuis `libs/`. */
function creerLecteurComplet(): LecteurDonneesDemarrage {
  const lecteurEnv = creerLecteurEnvironnement();
  const lecteurFichiers = creerLecteurFichiersDonnees();
  const ecrivain = creerEcrivainRapports();
  return Object.freeze({
    lireEnvironnementBrut: lecteurEnv.lireEnvironnementBrut,
    lireFichierTexte: lecteurFichiers.lireFichierTexte,
    lireFichierJson: lecteurFichiers.lireFichierJson,
    ecrireRapport: ecrivain.ecrireRapport,
  });
}

/** Charge les identifiants des zones météo actives depuis le GeoJSON configuré. */
async function chargerZonesMeteo(
  lecteur: LecteurDonneesDemarrage,
  cheminZones: string,
): Promise<readonly string[]> {
  const brut = await lecteur.lireFichierJson(cheminZones);
  const analyse = schemaDecoupageMeteo.safeParse(brut);
  if (!analyse.success) {
    throw new Error(
      analyse.error.issues[0]?.message ??
        "Fichier GeoJSON des zones météo invalide.",
    );
  }
  return Object.freeze(
    analyse.data.features.map((f) => f.properties.identifiant),
  );
}

/** Valide la valeur d'une option de chemin en ligne de commande. */
function lireCheminOption(
  valeur: string | undefined,
  messageErreur: string,
): string {
  if (valeur === undefined || valeur.trim().length === 0) {
    throw new Error(messageErreur);
  }
  return valeur;
}

/** Indique si un argument correspond au chemin positionnel du fichier source. */
function isArgumentPositionnel(
  arg: string | undefined,
  cheminFichier: string | undefined,
): arg is string {
  return (
    arg !== undefined && !arg.startsWith("--") && cheminFichier === undefined
  );
}

/**
 * Analyse les arguments de la ligne de commande.
 *
 * @param args - Arguments après le nom du script.
 * @returns Options d'import validées.
 * @throws {Error} Si le fichier source manque ou si une option est invalide.
 */
export function analyserArgumentsImportReferentiels(
  args: readonly string[],
): OptionsCliImportReferentiels {
  let cheminFichier: string | undefined;
  let cheminRapport: string | undefined;
  let cheminZonesGeojson: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--rapport") {
      cheminRapport = lireCheminOption(
        args[i + 1],
        "Option --rapport : chemin de sortie attendu.",
      );
      i += 1;
      continue;
    }
    if (arg === "--zones") {
      cheminZonesGeojson = lireCheminOption(
        args[i + 1],
        "Option --zones : chemin GeoJSON attendu.",
      );
      i += 1;
      continue;
    }
    if (isArgumentPositionnel(arg, cheminFichier)) {
      cheminFichier = arg;
      continue;
    }
    throw new Error(`Argument invalide : ${arg ?? ""}`);
  }

  return Object.freeze({
    cheminFichier: lireCheminOption(
      cheminFichier,
      "Chemin du fichier JSON d'import obligatoire.",
    ),
    cheminRapport,
    cheminZonesGeojson,
  });
}

/** Résout l'accès BDD existant ou en crée un depuis `DATABASE_URL`. */
function obtenirAccesBdd(
  accesExterne: AccesBdd | undefined,
  env: Readonly<Record<string, string | undefined>>,
): AccesBdd {
  if (accesExterne !== undefined) {
    return accesExterne;
  }
  const url = urlRequise("DATABASE_URL").safeParse(env.DATABASE_URL);
  if (!url.success) {
    throw new Error(
      url.error.issues[0]?.message ??
        "Variable d'environnement DATABASE_URL invalide.",
    );
  }
  return creerAccesBdd({ urlConnexion: url.data });
}

/** Résout le chemin effectif du GeoJSON des zones météo. */
function resoudreCheminZones(
  options: OptionsCliImportReferentiels,
  env: Readonly<Record<string, string | undefined>>,
  cwd: string,
): string {
  const brut =
    options.cheminZonesGeojson ??
    env.WEATHER_ZONES_GEOJSON_PATH ??
    env.CHEMIN_DECOUPAGE_METEO ??
    CHEMINS_DONNEES_DEFAUT.decoupageMeteo;
  return resoudreChemin(brut, cwd);
}

/**
 * Exécute l'import des référentiels à partir des options fournies.
 *
 * @param options - Chemin source, rapport, zones et accès BDD optionnel.
 * @returns Le compte rendu détaillé de l'import.
 * @throws {Error} Si la configuration ou la lecture échoue.
 */
export async function executerCliImportReferentiels(
  options: OptionsCliImportReferentiels,
): Promise<CompteRenduImport> {
  const lecteurEnv = creerLecteurEnvironnement();
  const env = lecteurEnv.lireEnvironnementBrut();
  const cwd = lecteurEnv.lireRepertoireCourant().replaceAll("\\", "/");
  const lecteurDonnees = creerLecteurComplet();

  const zonesMeteo = await chargerZonesMeteo(
    lecteurDonnees,
    resoudreCheminZones(options, env, cwd),
  );

  const accesExterne = options.accesBdd;
  const accesBdd = obtenirAccesBdd(accesExterne, env);
  const horloge = creerHorlogeSysteme();
  const journaliseur = creerJournaliseurStructure({ niveau: "info" });
  const rapportsDir = env.REPORTS_DIR ?? CHEMINS_DONNEES_DEFAUT.rapports;
  const cheminRapport = resoudreChemin(
    options.cheminRapport ?? `${rapportsDir}/import-referentials.json`,
    cwd,
  );

  try {
    const service = creerServiceImportReferentiels({
      horloge,
      accesBdd,
      lecteurDonnees,
      journaliseur,
      zonesMeteo,
      cheminRapport,
    });
    return await service.importer(resoudreChemin(options.cheminFichier, cwd));
  } finally {
    if (accesExterne === undefined) {
      await accesBdd.fermer();
    }
  }
}

/**
 * Affiche le compte rendu d'import sur la sortie standard.
 *
 * @param compteRendu - Compte rendu retourné par le service.
 */
function afficherCompteRendu(compteRendu: CompteRenduImport): void {
  console.log(
    `Import référentiels (${compteRendu.ok ? "SUCCÈS" : "PARTIEL/REFUS"}) : ` +
      `ajoutés=${compteRendu.ajoutes}, misAJour=${compteRendu.misAJour}, refusés=${compteRendu.refuses}`,
  );
  if (compteRendu.motif !== undefined) {
    console.error(`Motif : ${compteRendu.motif}`);
  }
  for (const refus of compteRendu.detailsRefus) {
    console.error(` - Refus [${refus.id}] : ${refus.motif}`);
  }
}

/**
 * Point d'entrée CLI invoqué uniquement en exécution directe.
 */
async function main(): Promise<void> {
  const options = analyserArgumentsImportReferentiels(process.argv.slice(2));
  const compteRendu = await executerCliImportReferentiels(options);
  afficherCompteRendu(compteRendu);
  if (!compteRendu.ok) {
    process.exitCode = 1;
  }
}

const scriptCourant = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (
  scriptCourant.endsWith("cli/import-referentials.cli.ts") ||
  scriptCourant.endsWith("cli/import-referentials.cli.js")
) {
  main().catch((erreur: unknown) => {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    console.error(`Échec de l'import référentiels : ${message}`);
    process.exitCode = 1;
  });
}
