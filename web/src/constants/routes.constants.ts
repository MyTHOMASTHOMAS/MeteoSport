/**
 * [WEB-CST-001] Chemins des écrans de l'application et paramètres d'URL associés
 * (`SPEC-ARCH-06`, `ADR-006`).
 *
 * @packageDocumentation
 */

/** Chemin de l'accueil « Aujourd'hui » : le comparateur trail / pêche. */
export const ROUTE_ACCUEIL = '/' as const;

/** Chemin de l'écran de connexion. */
export const ROUTE_CONNEXION = '/connexion' as const;

/** Chemin de l'écran d'inscription. */
export const ROUTE_INSCRIPTION = '/inscription' as const;

/** Chemin de la demande de réinitialisation du mot de passe. */
export const ROUTE_REINITIALISATION_DEMANDE = '/reinitialisation' as const;

/** Chemin de saisie du nouveau mot de passe après lien reçu. */
export const ROUTE_REINITIALISATION = '/reinitialisation/confirmation' as const;

/** Chemin des mentions légales (CGU et politique de confidentialité). */
export const ROUTE_MENTIONS_LEGALES = '/mentions-legales' as const;

/** Chemin de l'accueil Trail (`ECR-TRAIL-01`). */
export const ROUTE_TRAIL = '/trail' as const;

/** Chemin de l'écran de recherche trail. */
export const ROUTE_TRAIL_RECHERCHE = '/trail/recherche' as const;

/** Chemin de l'écran de résultat et de verdict trail. */
export const ROUTE_TRAIL_RESULTAT = '/trail/resultat' as const;

/** Chemin de l'écran du trajet conseillé (`CASE-ARCH-35`). */
export const ROUTE_TRAIL_CONSEILLE = '/trail/trajet-conseille' as const;

/** Chemin paramétré de la fiche d'un sentier. */
export const ROUTE_SENTIER = '/sentiers/:id' as const;

/** Chemin de l'écran de recommandation pêche. */
export const ROUTE_PECHE = '/peche' as const;

/** Chemin paramétré de la fiche d'un spot de pêche. */
export const ROUTE_SPOT = '/spots/:id' as const;

/** Ancien chemin du comparateur, renvoyé vers l'accueil. */
export const ROUTE_COMPARATEUR = '/comparateur' as const;

/** Chemin de l'écran profil et données personnelles. */
export const ROUTE_PROFIL = '/profil' as const;

/** Chemin d'administration de l'état des sentiers. */
export const ROUTE_ADMIN_SENTIERS = '/admin/sentiers' as const;

/** Chemin d'administration des alertes. */
export const ROUTE_ADMIN_ALERTES = '/admin/alertes' as const;

/** Chemin d'administration des paramètres (conditionnel A-01). */
export const ROUTE_ADMIN_PARAMETRES = '/admin/parametres' as const;

/** Nom du paramètre d'URL portant le motif de redirection vers la connexion. */
export const PARAM_MOTIF_REDIRECTION = 'motif' as const;

/** Valeur du paramètre de redirection lorsque la session a expiré. */
export const MOTIF_SESSION_EXPIREE = 'session_expiree' as const;

/** Valeur du paramètre de redirection après réinitialisation du mot de passe. */
export const MOTIF_MOT_DE_PASSE_MODIFIE = 'mot_de_passe_modifie' as const;

/** Nom du paramètre d'URL activant le mode bienvenue après inscription. */
export const PARAM_BIENVENUE = 'bienvenue' as const;

/**
 * Construit le chemin complet vers la fiche d'un sentier.
 *
 * @param id - Identifiant du sentier.
 * @returns Le chemin d'URL encodé vers la fiche sentier.
 */
export function construireRouteSentier(id: string): string {
  return `/sentiers/${encodeURIComponent(id)}`;
}

/**
 * Construit le chemin complet vers la fiche d'un spot de pêche.
 *
 * @param id - Identifiant du spot.
 * @returns Le chemin d'URL encodé vers la fiche spot.
 */
export function construireRouteSpot(id: string): string {
  return `/spots/${encodeURIComponent(id)}`;
}
