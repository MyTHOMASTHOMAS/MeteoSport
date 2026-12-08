/**
 * [SRV-SVC-019] Service de gestion des alertes génériques rattachées à des
 * sentiers ou des spots de pêche (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`, `REQ-022`,
 * `REQ-026`, `REQ-027`, `R-11`, `ADR-002`, `ADR-004`).
 *
 * Garantit qu'une alerte possède toujours au moins une activité valide du
 * référentiel interne dès la création et après toute modification, applique
 * la règle d'activité RG-10 (`estAlerteEnCours`, `alertesActives`) via
 * `domain/admin/`, et expose l'invitation réglementaire du littoral (`REQ-027`).
 *
 * @packageDocumentation
 */
import type { AlerteAffichee } from "@meteosport/shared/types/referential.types.js";

import {
  alertesActives,
  invitationReglementationLocale,
  type TexteInvitationLittoral,
} from "../../domain/admin/index.js";
import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import type {
  AlerteStockee,
  DepotAdministration,
} from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import {
  ErreurIntrouvable,
  ErreurRequeteInvalide,
} from "../../utils/app-error.utils.js";
import {
  type AlerteAdminAvecEtat,
  resoudreBornesAlerte,
  validerDemandeAlerte,
  validerUuidAlerte,
  verifierActivitesExistent,
  versAlerteAdmin,
} from "./alert-validation.service.js";

export type { AlerteAdminAvecEtat } from "./alert-validation.service.js";

/** Alertes en cours d'une activité et invitation littoral éventuelle (`REQ-027`). */
export interface ResultatAlertesActivite {
  /** Alertes en cours triées par début puis identifiant. */
  readonly alertes: readonly AlerteAffichee[];
  /** Texte d'invitation réglementaire du littoral si applicable, sinon `null`. */
  readonly invitationReglementationLocale: TexteInvitationLittoral | null;
}

/** Dépendances injectées du service d'alertes administrateur. */
export interface DependancesServiceAlertes {
  /** Dépôt d'administration (opérations sur `alerte` et `alerte_activite`). */
  readonly depotAdministration: Pick<
    DepotAdministration,
    | "creerAlerte"
    | "modifierAlerte"
    | "retirerAlerte"
    | "lireAlerte"
    | "listerAlertes"
    | "listerAlertesActivite"
  >;
  /** Dépôt des référentiels (vérification de l'existence des activités). */
  readonly depotReferentiel: Pick<DepotReferentiel, "lireSentier" | "lireSpot">;
  /** Horloge injectée, seule source de l'instant courant. */
  readonly horloge: Horloge;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'UUID v4 injectable pour les tests. */
  readonly genererIdentifiant?: () => string;
}

/** API publique du service de gestion des alertes. */
export interface ServiceAlertes {
  /**
   * Crée une alerte rattachée à au moins une activité du référentiel interne.
   * @param demande - Corps brut de la demande (validé par `schemaDemandeAlerte`).
   * @returns L'alerte créée avec son état courant.
   * @throws {ErreurRequeteInvalide} Si la demande ou les bornes sont invalides (`400`).
   * @throws {ErreurIntrouvable} Si une activité rattachée est hors référentiel (`404`).
   */
  readonly creerAlerte: (demande: unknown) => Promise<AlerteAdminAvecEtat>;
  /**
   * Modifie une alerte existante non retirée et ses rattachements.
   * @param alerteId - Identifiant de l'alerte cible.
   * @param demande - Corps brut de la demande (validé par `schemaDemandeAlerte`).
   * @returns L'alerte mise à jour avec son état courant.
   * @throws {ErreurRequeteInvalide} Si l'UUID, la demande ou l'état sont invalides (`400`).
   * @throws {ErreurIntrouvable} Si l'alerte ou une activité est introuvable (`404`).
   */
  readonly modifierAlerte: (
    alerteId: string,
    demande: unknown,
  ) => Promise<AlerteAdminAvecEtat>;
  /**
   * Retire explicitement une alerte (`retire_le = maintenant`).
   * @param alerteId - Identifiant de l'alerte à retirer.
   * @throws {ErreurRequeteInvalide} Si l'identifiant est invalide (`400`).
   * @throws {ErreurIntrouvable} Si l'alerte n'existe pas (`404`).
   */
  readonly retirerAlerte: (alerteId: string) => Promise<void>;
  /**
   * Liste toutes les alertes pour l'espace d'administration, annotées de `enCours`.
   * @returns Liste figée des alertes d'administration.
   */
  readonly listerAlertes: () => Promise<readonly AlerteAdminAvecEtat[]>;
  /**
   * Lit les alertes en cours d'une activité pour les vues utilisateur (`SPEC-ADMIN-04`).
   * @param activiteId - Identifiant du sentier ou du spot de pêche.
   * @returns Alertes affichables en cours et invitation littoral éventuelle.
   */
  readonly listerAlertesEnCoursActivite: (
    activiteId: string,
  ) => Promise<ResultatAlertesActivite>;
  /**
   * Lit les alertes en cours pour un ensemble d'activités (`SPEC-ADMIN-04`).
   * @param activiteIds - Identifiants de sentiers ou spots.
   * @returns Table `activiteId -> ResultatAlertesActivite`.
   */
  readonly listerAlertesEnCoursActivites: (
    activiteIds: readonly string[],
  ) => Promise<ReadonlyMap<string, ResultatAlertesActivite>>;
}

/**
 * Crée le service de gestion des alertes génériques (`SRV-SVC-019`).
 *
 * @param dependances - Dépôts, horloge et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceAlertes(
  dependances: DependancesServiceAlertes,
): ServiceAlertes {
  const {
    depotAdministration,
    depotReferentiel,
    horloge,
    journaliseur,
    genererIdentifiant = genererUuidV4,
  } = dependances;

  const creerAlerte = async (
    demande: unknown,
  ): Promise<AlerteAdminAvecEtat> => {
    const donnees = validerDemandeAlerte(demande);
    await verifierActivitesExistent(depotReferentiel, donnees.activiteIds);

    const maintenant = horloge.maintenant();
    const debutInitial =
      donnees.debut === undefined ? maintenant : new Date(donnees.debut);
    const { debut, expireLe } = resoudreBornesAlerte(
      debutInitial,
      donnees.expireLe,
    );

    const alerte: AlerteStockee = Object.freeze({
      id: genererIdentifiant(),
      debut,
      expireLe,
      retireLe: null,
      contenu: donnees.contenu,
      activiteIds: Object.freeze([...donnees.activiteIds].sort()),
    });
    await depotAdministration.creerAlerte(alerte);
    journaliseur?.info(
      { alerteId: alerte.id, nombreActivites: alerte.activiteIds.length },
      "Alerte créée.",
    );
    return versAlerteAdmin(alerte, maintenant);
  };

  const modifierAlerte = async (
    alerteIdBrut: string,
    demande: unknown,
  ): Promise<AlerteAdminAvecEtat> => {
    const alerteId = validerUuidAlerte(
      alerteIdBrut,
      "L'identifiant de l'alerte est invalide.",
    );
    const donnees = validerDemandeAlerte(demande);

    const existante = await depotAdministration.lireAlerte(alerteId);
    if (existante === null) {
      throw new ErreurIntrouvable("L'alerte demandée est introuvable.");
    }
    if (existante.retireLe !== null) {
      throw new ErreurRequeteInvalide(
        "Une alerte retirée ne peut plus être modifiée.",
      );
    }

    await verifierActivitesExistent(depotReferentiel, donnees.activiteIds);

    const debutCible =
      donnees.debut === undefined ? existante.debut : new Date(donnees.debut);
    const { debut, expireLe } = resoudreBornesAlerte(
      debutCible,
      donnees.expireLe,
    );

    const miseAJour: AlerteStockee = Object.freeze({
      id: alerteId,
      debut,
      expireLe,
      retireLe: null,
      contenu: donnees.contenu,
      activiteIds: Object.freeze([...donnees.activiteIds].sort()),
    });
    const modifiee = await depotAdministration.modifierAlerte(miseAJour);
    if (!modifiee) {
      throw new ErreurIntrouvable("L'alerte demandée est introuvable.");
    }
    journaliseur?.info(
      { alerteId, nombreActivites: miseAJour.activiteIds.length },
      "Alerte modifiée.",
    );
    return versAlerteAdmin(miseAJour, horloge.maintenant());
  };

  const retirerAlerte = async (alerteIdBrut: string): Promise<void> => {
    const alerteId = validerUuidAlerte(
      alerteIdBrut,
      "L'identifiant de l'alerte est invalide.",
    );
    const existante = await depotAdministration.lireAlerte(alerteId);
    if (existante === null) {
      throw new ErreurIntrouvable("L'alerte demandée est introuvable.");
    }
    if (existante.retireLe !== null) {
      return;
    }
    await depotAdministration.retirerAlerte(alerteId, horloge.maintenant());
    journaliseur?.info({ alerteId }, "Alerte retirée.");
  };

  const listerAlertes = async (): Promise<readonly AlerteAdminAvecEtat[]> => {
    const alertes = await depotAdministration.listerAlertes();
    const maintenant = horloge.maintenant();
    return Object.freeze(alertes.map((a) => versAlerteAdmin(a, maintenant)));
  };

  const listerAlertesEnCoursActivite = async (
    activiteId: string,
  ): Promise<ResultatAlertesActivite> => {
    const candidates =
      await depotAdministration.listerAlertesActivite(activiteId);
    const actives = alertesActives({
      alertes: candidates,
      instant: horloge.maintenant(),
      activiteId,
    });
    return Object.freeze({
      alertes: actives,
      invitationReglementationLocale: invitationReglementationLocale(actives),
    });
  };

  const listerAlertesEnCoursActivites = async (
    activiteIds: readonly string[],
  ): Promise<ReadonlyMap<string, ResultatAlertesActivite>> => {
    const toutes = await depotAdministration.listerAlertes();
    const maintenant = horloge.maintenant();
    const parActivite = new Map<string, ResultatAlertesActivite>();
    for (const activiteId of activiteIds) {
      const actives = alertesActives({
        alertes: toutes,
        instant: maintenant,
        activiteId,
      });
      parActivite.set(
        activiteId,
        Object.freeze({
          alertes: actives,
          invitationReglementationLocale:
            invitationReglementationLocale(actives),
        }),
      );
    }
    return parActivite;
  };

  return Object.freeze({
    creerAlerte,
    modifierAlerte,
    retirerAlerte,
    listerAlertes,
    listerAlertesEnCoursActivite,
    listerAlertesEnCoursActivites,
  });
}
