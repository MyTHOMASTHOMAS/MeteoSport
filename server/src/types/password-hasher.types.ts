/**
 * [SRV-TYP-010] Port de hachage : hachage et vérification du mot de passe
 * (Argon2id), génération d'un jeton aléatoire et de son empreinte SHA-256
 * (`SPEC-AUTH-04`, `REQ-114`, `ADR-004`). Aucun type d'`argon2` ici.
 *
 * @packageDocumentation
 */

/** Jeton de réinitialisation : valeur transmise une seule fois et empreinte stockée. */
export interface JetonGenere {
  /** Valeur du jeton (URL-safe), envoyée par courriel, jamais stockée. */
  readonly jeton: string;
  /** Empreinte SHA-256 hexadécimale (64 caractères), seule valeur stockée. */
  readonly empreinte: string;
}

/** Hacheur de mots de passe et générateur de jetons. */
export interface HacheurMotDePasse {
  /** Hache un mot de passe en clair (Argon2id, sel aléatoire). */
  readonly hacher: (motDePasse: string) => Promise<string>;
  /** Vérifie un mot de passe en clair contre un haché ; `false` si différent. */
  readonly verifier: (
    empreinte: string,
    motDePasse: string,
  ) => Promise<boolean>;
  /** Génère un jeton aléatoire et son empreinte. */
  readonly genererJeton: () => Promise<JetonGenere>;
  /** Calcule l'empreinte d'un jeton reçu, pour la comparer à l'empreinte stockée. */
  readonly empreinteJeton: (jeton: string) => string;
}
