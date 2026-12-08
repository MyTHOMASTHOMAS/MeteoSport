/**
 * [SRV-CLI-005] Commande CLI d'amorçage des comptes de démonstration : les
 * trois personas du cahier des charges (Julien, Sarah, Patrice) et un compte
 * administrateur. Chaque compte passe par le service d'inscription (mêmes
 * règles qu'une inscription réelle : Argon2id, consentement, rôle, classement)
 * ; le rôle administrateur est ajouté par `admin-role.service.ts`.
 * Idempotente : un compte déjà présent est laissé tel quel. Aucun effet de
 * bord à l'import.
 *
 * Usage :
 *   tsx src/cli/seed-demo-accounts.cli.ts
 *
 * @pendingAudit Commande ajoutée le 05/12/2026 pour la base de démonstration, à inscrire dans l'inventaire signature-*.md à la prochaine révision.
 * @packageDocumentation
 */
import { PARAMETRES_ARGON2ID, TAILLE_JETON_OCTETS } from "../config/index.js";
import { urlRequise } from "../config/env-fields.config.js";
import { creerHorlogeSysteme } from "../libs/clock/system-clock.lib.js";
import { creerHacheurMotDePasse } from "../libs/crypto/argon2-hasher.lib.js";
import { creerAccountRepository } from "../libs/db/account.repository.js";
import { creerAccesBdd } from "../libs/db/pg-pool.lib.js";
import { lireEnvironnementBrut } from "../libs/env/env-reader.lib.js";
import { creerServiceRoleAdmin } from "../services/auth/admin-role.service.js";
import { creerServiceInscription } from "../services/auth/registration.service.js";
import type { AccesBdd } from "../types/database.types.js";
import { ErreurConflit } from "../utils/app-error.utils.js";

/** Compte de démonstration à créer. */
export interface CompteDemonstration {
  readonly identifiant: string;
  readonly motDePasse: string;
  readonly classementSports:
    readonly ["trail", "peche"] | readonly ["peche", "trail"];
  readonly administrateur: boolean;
}

/**
 * Comptes de démonstration. Données fictives (domaine réservé `exemple.re`),
 * mots de passe de démonstration uniquement : ne jamais les réutiliser
 * ailleurs. Julien et Sarah reprennent les données du jeu d'essai.
 */
export const COMPTES_DEMONSTRATION: readonly CompteDemonstration[] =
  Object.freeze([
    Object.freeze({
      identifiant: "julien@exemple.re",
      motDePasse: "Sentier-2026",
      classementSports: Object.freeze(["trail", "peche"] as const),
      administrateur: false,
    }),
    Object.freeze({
      identifiant: "sarah@exemple.re",
      motDePasse: "Mafate-2025",
      classementSports: Object.freeze(["trail", "peche"] as const),
      administrateur: false,
    }),
    Object.freeze({
      identifiant: "patrice@exemple.re",
      motDePasse: "Saint-Paul-2026",
      classementSports: Object.freeze(["peche", "trail"] as const),
      administrateur: false,
    }),
    Object.freeze({
      identifiant: "admin@exemple.re",
      motDePasse: "Admin-Meteo-2026",
      classementSports: Object.freeze(["trail", "peche"] as const),
      administrateur: true,
    }),
  ]);

/** Résultat de l'amorçage pour un compte. */
export interface ResultatAmorcageCompte {
  readonly identifiant: string;
  readonly isCree: boolean;
  readonly roles: readonly string[];
}

/** Dépendances optionnelles injectables (tests d'intégration). */
export interface DependancesCliAmorcageDemo {
  /** Accès BDD existant (ne sera pas fermé par la commande). */
  readonly accesBdd?: AccesBdd;
}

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

async function amorcerUnCompte(
  compte: (typeof COMPTES_DEMONSTRATION)[number],
  inscription: ReturnType<typeof creerServiceInscription>,
  roles: ReturnType<typeof creerServiceRoleAdmin>,
): Promise<ResultatAmorcageCompte> {
  let isCree = true;
  try {
    await inscription.inscrire({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: compte.classementSports,
    });
  } catch (erreur: unknown) {
    if (!(erreur instanceof ErreurConflit)) {
      throw erreur;
    }
    isCree = false;
  }
  const etat = compte.administrateur
    ? await roles.ajouterRoleAdministrateur(compte.identifiant)
    : undefined;
  return Object.freeze({
    identifiant: compte.identifiant,
    isCree,
    roles: etat?.roles ?? [],
  });
}

/**
 * Crée les comptes de démonstration absents et donne le rôle administrateur
 * au compte prévu.
 *
 * @param dependances - Accès BDD optionnel (tests).
 * @returns Un résultat par compte, dans l'ordre de `COMPTES_DEMONSTRATION`.
 * @throws {Error} Si la base est inaccessible ou une donnée refusée.
 */
export async function amorcerComptesDemonstration(
  dependances: DependancesCliAmorcageDemo = {},
): Promise<readonly ResultatAmorcageCompte[]> {
  const accesExterne = dependances.accesBdd;
  const accesBdd =
    accesExterne ?? creerAccesBdd({ urlConnexion: resoudreUrlBdd() });

  try {
    const depotComptes = creerAccountRepository({ accesBdd });
    const inscription = creerServiceInscription({
      depotComptes,
      hacheur: creerHacheurMotDePasse({
        parametresArgon2: PARAMETRES_ARGON2ID,
        tailleJetonOctets: TAILLE_JETON_OCTETS,
      }),
      horloge: creerHorlogeSysteme(),
    });
    const roles = creerServiceRoleAdmin({ depotComptes });

    const resultats: ResultatAmorcageCompte[] = [];
    for (const compte of COMPTES_DEMONSTRATION) {
      resultats.push(await amorcerUnCompte(compte, inscription, roles));
    }
    return Object.freeze(resultats);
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
  const resultats = await amorcerComptesDemonstration();
  for (const resultat of resultats) {
    const roles =
      resultat.roles.length > 0 ? `, rôles=[${resultat.roles.join(", ")}]` : "";
    console.log(
      `${resultat.identifiant} : ${resultat.isCree ? "créé" : "déjà présent"}${roles}`,
    );
  }
}

const scriptCourant = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (
  scriptCourant.endsWith("cli/seed-demo-accounts.cli.ts") ||
  scriptCourant.endsWith("cli/seed-demo-accounts.cli.js")
) {
  main().catch((erreur: unknown) => {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    console.error(
      `Échec de l'amorçage des comptes de démonstration : ${message}`,
    );
    process.exitCode = 1;
  });
}
