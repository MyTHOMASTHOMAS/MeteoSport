/**
 * [SHD-CST-003] Rôles de compte, niveaux d'accès des routes et versions en vigueur
 * des documents légaux (`SPEC-AUTH-01`, `SPEC-AUTH-08`, `SPEC-ADMIN-01`, `ADR-004`, `ADR-011`).
 *
 * Les codes de rôle reprennent exactement ceux de la table de référence `role`
 * du MPD (`'pratiquant'`, `'administrateur'`). Le rôle désigné « utilisateur »
 * dans les spécifications et `ADR-004` est persisté sous le code `'pratiquant'` :
 * la constante `ROLE_UTILISATEUR` porte donc ce code, pour qu'aucune conversion
 * ne soit nécessaire entre l'API, la session et la base.
 *
 * Les niveaux d'accès sont des métadonnées du registre des routes ; ils ne sont
 * jamais persistés.
 *
 * @packageDocumentation
 */

/** Rôle attribué à tout compte créé par l'inscription (code MPD `'pratiquant'`). */
export const ROLE_UTILISATEUR = "pratiquant" as const;

/** Rôle d'administration (code MPD `'administrateur'`). */
export const ROLE_ADMINISTRATEUR = "administrateur" as const;

/** Ensemble fermé des rôles de compte, réutilisé par `z.enum(...)`. */
export const ROLES_COMPTE = Object.freeze([
  ROLE_UTILISATEUR,
  ROLE_ADMINISTRATEUR,
] as const);

/** Rôle de compte admis. */
export type RoleCompte = (typeof ROLES_COMPTE)[number];

/** Route accessible sans session (authentification, état de session). */
export const NIVEAU_ACCES_PUBLIC = "public" as const;

/** Route réservée à un compte connecté portant le rôle utilisateur (`R-16`). */
export const NIVEAU_ACCES_UTILISATEUR = "utilisateur" as const;

/** Route réservée à un compte connecté portant le rôle administrateur. */
export const NIVEAU_ACCES_ADMINISTRATEUR = "administrateur" as const;

/** Ensemble fermé des niveaux d'accès d'une route, réutilisé par `z.enum(...)`. */
export const NIVEAUX_ACCES = Object.freeze([
  NIVEAU_ACCES_PUBLIC,
  NIVEAU_ACCES_UTILISATEUR,
  NIVEAU_ACCES_ADMINISTRATEUR,
] as const);

/** Niveau d'accès d'une route admis. */
export type NiveauAcces = (typeof NIVEAUX_ACCES)[number];

/**
 * Rôle de compte exigé par chaque niveau d'accès ; `null` pour une route publique.
 */
export const ROLE_REQUIS_PAR_NIVEAU: Readonly<
  Record<NiveauAcces, RoleCompte | null>
> = Object.freeze({
  [NIVEAU_ACCES_PUBLIC]: null,
  [NIVEAU_ACCES_UTILISATEUR]: ROLE_UTILISATEUR,
  [NIVEAU_ACCES_ADMINISTRATEUR]: ROLE_ADMINISTRATEUR,
});

/**
 * Version en vigueur des conditions générales d'utilisation, enregistrée avec
 * l'acceptation lors de l'inscription (colonne MPD `compte.cgu_version`, 20 caractères au plus).
 */
export const VERSION_CGU_EN_VIGUEUR = "1.0" as const;

/** Version en vigueur de la politique de confidentialité affichée au visiteur. */
export const VERSION_POLITIQUE_EN_VIGUEUR = "1.0" as const;
