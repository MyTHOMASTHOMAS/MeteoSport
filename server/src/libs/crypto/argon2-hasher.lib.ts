/**
 * [SRV-LIB-022] Hachage et vérification Argon2id hors du fil principal, avec
 * vérification sur un haché factice pour un identifiant inconnu
 * (`SPEC-ARCH-03`, `SPEC-AUTH-04` AC-7, `REQ-114`, `ADR-004`). Les paramètres
 * Argon2id et la taille des jetons sont reçus par injection (pas d'import de
 * `config/`).
 *
 * @packageDocumentation
 */
import {
  argon2id,
  hash as hasherArgon2,
  verify as verifierArgon2,
} from "argon2";

import type { HacheurMotDePasse } from "../../types/password-hasher.types.js";

import { creerGenerateurJeton } from "./random-token.lib.js";

/** Paramètres Argon2id injectés (ex. OWASP : 19 456 Kio, 2 itérations, p=1). */
export interface ParametresArgon2id {
  /** Mémoire utilisée, en kibioctets. */
  readonly memoryCost: number;
  /** Nombre d'itérations. */
  readonly timeCost: number;
  /** Degré de parallélisme. */
  readonly parallelism: number;
}

/** Options de la fabrique du hacheur complet (mot de passe + jetons). */
export interface OptionsHacheurMotDePasse {
  /** Paramètres Argon2id. */
  readonly parametresArgon2: ParametresArgon2id;
  /** Taille des jetons aléatoires, en octets (≥ 16). */
  readonly tailleJetonOctets: number;
}

/** Hacheur Argon2id avec parade anti-énumération par le temps. */
export interface HacheurArgon2 {
  /** Hache un mot de passe en clair (Argon2id, sel aléatoire). */
  readonly hacher: (motDePasse: string) => Promise<string>;
  /** Vérifie un mot de passe en clair contre un haché. */
  readonly verifier: (
    empreinte: string,
    motDePasse: string,
  ) => Promise<boolean>;
  /**
   * Exécute une vérification Argon2id contre un haché factice interne
   * (identifiant inconnu) pour égaliser le temps de réponse, puis renvoie
   * toujours `false` (`SPEC-AUTH-04` AC-7).
   */
  readonly verifierFactice: (motDePasse: string) => Promise<boolean>;
}

/** Mot de passe source du haché factice (jamais un mot de passe utilisateur). */
const SOURCE_HACHE_FACTICE = "\0meteosport-identifiant-inconnu\0";

/**
 * Valide les paramètres Argon2id.
 *
 * @param parametres - Paramètres à contrôler.
 * @throws {RangeError} Si un paramètre n'est pas un entier strictement positif.
 */
function assertParametresArgon2(parametres: ParametresArgon2id): void {
  const { memoryCost, timeCost, parallelism } = parametres;
  if (
    !Number.isInteger(memoryCost) ||
    memoryCost <= 0 ||
    !Number.isInteger(timeCost) ||
    timeCost <= 0 ||
    !Number.isInteger(parallelism) ||
    parallelism <= 0
  ) {
    throw new RangeError(
      "Paramètres Argon2id invalides : memoryCost, timeCost et parallelism doivent être des entiers strictement positifs.",
    );
  }
}

/**
 * Crée le hacheur Argon2id (sans génération de jetons).
 *
 * @param parametres - Paramètres Argon2id injectés.
 * @returns Le hacheur figé, avec `verifierFactice`.
 * @throws {RangeError} Si les paramètres sont invalides.
 */
export function creerHacheurArgon2(
  parametres: ParametresArgon2id,
): HacheurArgon2 {
  assertParametresArgon2(parametres);
  const optionsHash = {
    type: argon2id,
    memoryCost: parametres.memoryCost,
    timeCost: parametres.timeCost,
    parallelism: parametres.parallelism,
  } as const;

  let empreinteFactice: string | undefined;

  async function obtenirEmpreinteFactice(): Promise<string> {
    if (empreinteFactice === undefined) {
      empreinteFactice = await hasherArgon2(SOURCE_HACHE_FACTICE, optionsHash);
    }
    return empreinteFactice;
  }

  return Object.freeze({
    hacher: (motDePasse: string): Promise<string> =>
      hasherArgon2(motDePasse, optionsHash),
    verifier: (empreinte: string, motDePasse: string): Promise<boolean> =>
      verifierArgon2(empreinte, motDePasse),
    verifierFactice: async (motDePasse: string): Promise<boolean> => {
      const factice = await obtenirEmpreinteFactice();
      // Parade temporelle uniquement : un identifiant inconnu ne s'authentifie jamais.
      await verifierArgon2(factice, motDePasse);
      return false;
    },
  });
}

/** Port `HacheurMotDePasse` enrichi de la parade anti-énumération. */
export type HacheurMotDePasseComplet = HacheurMotDePasse &
  Pick<HacheurArgon2, "verifierFactice">;

/**
 * Crée le port complet `HacheurMotDePasse` (Argon2id + jetons SHA-256),
 * avec `verifierFactice` pour les identifiants inconnus.
 *
 * @param options - Paramètres Argon2id et taille des jetons.
 * @returns Le hacheur de mots de passe figé.
 * @throws {RangeError} Si les paramètres ou la taille de jeton sont invalides.
 */
export function creerHacheurMotDePasse(
  options: OptionsHacheurMotDePasse,
): HacheurMotDePasseComplet {
  const hacheur = creerHacheurArgon2(options.parametresArgon2);
  const jetons = creerGenerateurJeton(options.tailleJetonOctets);
  return Object.freeze({
    hacher: hacheur.hacher,
    verifier: hacheur.verifier,
    verifierFactice: hacheur.verifierFactice,
    genererJeton: jetons.genererJeton,
    empreinteJeton: jetons.empreinteJeton,
  });
}
