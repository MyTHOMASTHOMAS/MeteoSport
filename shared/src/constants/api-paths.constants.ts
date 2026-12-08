/**
 * [SHD-CST-008] Chemins de l'API partagés entre les appels du frontend et le
 * registre des routes du backend (`SPEC-ARCH-01`, `ADR-004`, `ADR-011`).
 *
 * Les segments variables suivent la syntaxe Express (`:id`) ; le frontend les
 * substitue avant l'appel. Aucune route `/api/moi/…` ne porte d'identifiant de
 * compte : le compte visé est toujours celui de la session (`ADR-004`).
 *
 * @packageDocumentation
 */

/** Préfixe commun à toutes les routes de l'API. */
export const PREFIXE_API = '/api' as const;

/** Nom du paramètre de chemin portant l'identifiant d'une ressource. */
export const PARAM_ID = 'id' as const;

/** `GET` — santé du service (sonde de démarrage et de reprise réseau). */
export const API_SANTE = '/api/sante' as const;

/** `GET` — état de connexion et rôles ; `200` même sans session. */
export const API_SESSION = '/api/session' as const;

/** `POST` — inscription (`SPEC-AUTH-01`). */
export const API_AUTH_INSCRIPTION = '/api/auth/inscription' as const;

/** `POST` — connexion (`SPEC-AUTH-02`, `SPEC-AUTH-04`). */
export const API_AUTH_CONNEXION = '/api/auth/connexion' as const;

/** `POST` — déconnexion (`SPEC-AUTH-02`). */
export const API_AUTH_DECONNEXION = '/api/auth/deconnexion' as const;

/** `POST` — demande de lien de réinitialisation (`SPEC-AUTH-03`). */
export const API_AUTH_REINITIALISATION = '/api/auth/reinitialisation' as const;

/** `POST` — nouveau mot de passe par jeton de réinitialisation (`SPEC-AUTH-03`). */
export const API_AUTH_REINITIALISATION_CONFIRMATION =
  '/api/auth/reinitialisation/confirmation' as const;

/** `GET`, `PUT` — profil facultatif du compte de la session (`SPEC-AUTH-06`). */
export const API_MOI_PROFIL = '/api/moi/profil' as const;

/** `PUT` — classement des sports favoris (`SPEC-AUTH-07`). */
export const API_MOI_CLASSEMENT = '/api/moi/classement' as const;

/** `GET`, `PUT`, `DELETE` — consentement et retrait (`SPEC-AUTH-05`). */
export const API_MOI_CONSENTEMENT = '/api/moi/consentement' as const;

/** `GET` — export JSON des données personnelles (`SPEC-AUTH-09`). */
export const API_MOI_EXPORT = '/api/moi/export' as const;

/** `POST` — suppression du compte avec mot de passe (`SPEC-AUTH-10`). */
export const API_MOI_SUPPRESSION = '/api/moi/suppression' as const;

/** `PUT` — changement du mot de passe (`SPEC-AUTH-11`). */
export const API_MOI_MOT_DE_PASSE = '/api/moi/mot-de-passe' as const;

/** `POST` — recherche d'itinéraire départ → arrivée (`SPEC-TRAIL-01..03`). */
export const API_TRAIL_RECHERCHE = '/api/trail/recherche' as const;

/** `POST` — suggestion par distance ou niveau (`SPEC-TRAIL-04`). */
export const API_TRAIL_SUGGESTION = '/api/trail/suggestion' as const;

/** `POST` — remplacement d'un sentier de l'itinéraire (`SPEC-TRAIL-02`). */
export const API_TRAIL_AJUSTEMENT = '/api/trail/ajustement' as const;

/** `POST` — trajet conseillé (`SPEC-TRAIL-07`). */
export const API_TRAIL_TRAJET_CONSEILLE = '/api/trail/trajet-conseille' as const;

/** `GET` — points de départ connus et parcours pilotes (`ECR-TRAIL-01`). */
export const API_TRAIL_REPERES = '/api/trail/reperes' as const;

/** `GET` — page d'un sentier (`SPEC-TRAIL-08`). */
export const API_SENTIER = '/api/sentiers/:id' as const;

/** `GET` — prévisions 3 jours d'une zone météo (`SPEC-METEO-03`). */
export const API_METEO_ZONE_PREVISIONS = '/api/meteo/zones/:id/previsions' as const;

/** `POST` — recommandation de spots de pêche (`SPEC-PECHE-01`, `SPEC-PECHE-02`). */
export const API_PECHE_RECOMMANDATION = '/api/peche/recommandation' as const;

/** `GET` — page d'un spot de pêche (`SPEC-PECHE-03`). */
export const API_SPOT = '/api/spots/:id' as const;

/** `POST` — comparateur trail / pêche (`SPEC-COMP-01..03`). */
export const API_COMPARATEUR = '/api/comparateur' as const;

/** `POST` — validation du tracé (`SPEC-GPX-01`). */
export const API_GPX_VALIDATION = '/api/gpx/validation' as const;

/** `GET` — téléchargement du fichier `.gpx` du tracé validé (`SPEC-GPX-02`). */
export const API_GPX_TELECHARGEMENT = '/api/gpx/telechargement' as const;

/** `PUT`, `DELETE` — forçage et levée de forçage de l'état d'un sentier (`SPEC-ADMIN-02`). */
export const API_ADMIN_SENTIER_FORCAGE = '/api/admin/sentiers/:id/forcage' as const;

/** `GET`, `POST` — liste et création d'alertes (`SPEC-ADMIN-03`). */
export const API_ADMIN_ALERTES = '/api/admin/alertes' as const;

/** `PUT`, `DELETE` — modification et retrait d'une alerte (`SPEC-ADMIN-03`). */
export const API_ADMIN_ALERTE = '/api/admin/alertes/:id' as const;

/** `GET`, `PUT` — paramètres (conditionnel, point ouvert A-01). */
export const API_ADMIN_PARAMETRES = '/api/admin/parametres' as const;

/** `GET` — réglages publics d'affichage : fonds de carte et mentions (`ADR-006`). */
export const API_REGLAGES_AFFICHAGE = '/api/reglages-affichage' as const;

/** `GET` — sentiers et spots pour l'administration (`ECR-ADM-02`, `ECR-ADM-04`). */
export const API_ADMIN_ACTIVITES = '/api/admin/activites' as const;
