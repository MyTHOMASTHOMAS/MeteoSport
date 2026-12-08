/**
 * [SRV-TYP-015] Définition d'une route du registre unique (méthode, chemin,
 * niveau d'accès, gestionnaires), contexte de requête authentifiée (compte,
 * rôles) et forme du contenu de session : identifiant du compte et
 * description du tracé validé (type, arêtes et sens, positions projetées,
 * aller-retour, empreinte des critères) (`SPEC-AUTH-08`, `SPEC-GPX-01`,
 * `SPEC-GPX-02`, `REQ-106`, `ADR-004`, `ADR-010`). Seul fichier de `types/`
 * autorisé à référencer les types d'Express.
 *
 * @packageDocumentation
 */
import type { RequestHandler } from "express";

import type {
  NiveauAcces,
  RoleCompte,
} from "@meteosport/shared/constants/role.constants.js";
import type {
  TypeSortie,
  TypeTrajet,
} from "@meteosport/shared/constants/trail.constants.js";
import type { DateHeureIso } from "@meteosport/shared/types/common.types.js";

/** Méthodes HTTP exposées par l'API. */
export type MethodeHttp = "GET" | "POST" | "PUT" | "DELETE";

/**
 * Route du registre unique. Le niveau d'accès est obligatoire ; les routes
 * `/api/moi/…` ne déclarent aucun paramètre d'identifiant de compte
 * (`ADR-004`, `ADR-011` point 19).
 */
export interface DefinitionRoute {
  /** Méthode HTTP. */
  readonly methode: MethodeHttp;
  /** Chemin Express, issu de `api-paths.constants.ts`. */
  readonly chemin: string;
  /** Niveau d'accès exigé, appliqué par le middleware de contrôle d'accès. */
  readonly niveauAcces: NiveauAcces;
  /** Description courte de la fonction exposée. */
  readonly description: string;
  /** Réponse contenant des données personnelles (`Cache-Control: no-store`). */
  readonly hasDonneesPersonnelles: boolean;
  /** Gestionnaires après contrôle d'accès : validation puis contrôleur. */
  readonly gestionnaires: readonly RequestHandler[];
}

/** Compte relu à chaque requête, avec ses rôles courants (`ADR-004`). */
export interface CompteAuthentifie {
  /** Identifiant du compte. */
  readonly id: string;
  /** Rôles courants. */
  readonly roles: readonly RoleCompte[];
}

/** Contexte d'une requête après relecture de la session. */
export interface ContexteRequete {
  /** Compte connecté, `null` pour une requête anonyme. */
  readonly compte: CompteAuthentifie | null;
}

/** Sens de parcours d'une arête par rapport à son tracé de référence. */
export type SensArete = "direct" | "inverse";

/** Arête du tracé validé : sentier emprunté et sens de parcours. */
export interface AreteTraceValide {
  /** Sentier emprunté. */
  readonly sentierId: string;
  /** Sens de parcours. */
  readonly sens: SensArete;
}

/** Position projetée sur un sentier, en abscisse curviligne. */
export interface PositionProjetee {
  /** Sentier portant la projection. */
  readonly sentierId: string;
  /** Distance depuis le début du tracé du sentier, en mètres. */
  readonly distanceDepuisDebutM: number;
}

/**
 * Description du tracé validé rangée en session : aucune géométrie n'est
 * copiée (`ADR-010` point 1) ; un seul tracé à la fois.
 */
export interface TraceValideSession {
  /** Type de trajet. */
  readonly typeTrajet: TypeTrajet;
  /** Arêtes dans l'ordre du trajet aller. */
  readonly aretes: readonly AreteTraceValide[];
  /** Départ projeté. */
  readonly depart: PositionProjetee;
  /** Arrivée projetée. */
  readonly arrivee: PositionProjetee;
  /** Aller simple ou aller-retour. */
  readonly typeSortie: TypeSortie;
  /** Forme canonique triée des critères au moment de la validation. */
  readonly empreinteCriteres: string;
  /** Instant de validation. */
  readonly valideLe: DateHeureIso;
}

/** Contenu applicatif de la session serveur (sérialisé en JSON). */
export interface ContenuSession {
  /** Compte connecté ; absent pour une session anonyme. */
  readonly compteId?: string;
  /** Tracé validé ; absent si aucun tracé n'est validé. */
  readonly traceValide?: TraceValideSession;
}
