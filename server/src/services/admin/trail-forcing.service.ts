/**
 * [SRV-SVC-018] Service de forçage temporaire ou permanent de l'état d'un
 * sentier (`SPEC-ADMIN-02`, `R-08`, `ADR-002`, `ADR-004`).
 *
 * Enregistre auteur, date (`horloge.maintenant()`) et motif ; lève tout
 * forçage antérieur non levé sur le même sentier lors d'une pose ou d'une
 * correction ; et n'expose jamais ni `auteurId` ni `motif` aux vues
 * utilisateur (`lireEtatForceEnVigueur`, `listerEtatsForcesEnVigueur`).
 *
 * @packageDocumentation
 */
import type { EtatSentierSignalable } from "@meteosport/shared/constants/trail.constants.js";
import type { Forcage } from "@meteosport/shared/types/admin.types.js";

import { forcageEnVigueur } from "../../domain/admin/index.js";
import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import type {
  DepotAdministration,
  ForcageStocke,
} from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import {
  selectionnerForcageActif,
  validerDemandeForcage,
  validerUuidForcage,
  verifierSentierExiste,
  versForcageAdmin,
} from "./trail-forcing-validation.service.js";

/** Dépendances injectées du service de forçage de l'état d'un sentier. */
export interface DependancesServiceForcageSentier {
  /** Dépôt d'administration (opérations sur `forcage_etat`). */
  readonly depotAdministration: Pick<
    DepotAdministration,
    | "poserForcage"
    | "leverForcagesSentier"
    | "listerForcagesSentier"
    | "listerForcagesNonLeves"
  >;
  /** Dépôt des référentiels (vérification de l'existence du sentier). */
  readonly depotReferentiel: Pick<DepotReferentiel, "lireSentier">;
  /** Horloge injectée, seule source de l'instant courant. */
  readonly horloge: Horloge;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'UUID v4 injectable pour les tests. */
  readonly genererIdentifiant?: () => string;
}

/** Entrée de pose ou de correction d'un forçage sur un sentier. */
export interface EntreeForcageSentier {
  /** Identifiant du sentier cible. */
  readonly sentierId: string;
  /** Identifiant du compte administrateur auteur. */
  readonly auteurId: string;
  /** Corps brut de la demande (validé par `schemaDemandeForcage`). */
  readonly demande: unknown;
}

/** Résultat d'une levée de forçage sur un sentier. */
export interface ResultatRetraitForcage {
  /** Identifiant du sentier ciblé. */
  readonly sentierId: string;
  /** `true` si au moins un forçage non levé a été retiré. */
  readonly retire: boolean;
  /** Nombre de forçages levés. */
  readonly nombreLeves: number;
}

/** API publique du service de forçage de l'état des sentiers. */
export interface ServiceForcageSentier {
  /**
   * Pose ou corrige le forçage de l'état d'un sentier (`R-08`).
   * @param entree - Sentier, auteur administrateur et demande brute.
   * @returns Le forçage enregistré au format d'administration.
   * @throws {ErreurRequeteInvalide} Si l'entrée ou l'échéance est invalide (`400`).
   * @throws {ErreurIntrouvable} Si le sentier est absent du référentiel (`404`).
   */
  readonly forcerEtatSentier: (
    entree: Readonly<EntreeForcageSentier>,
  ) => Promise<Forcage>;
  /**
   * Lève le forçage en cours sur un sentier (`retire_le = maintenant`).
   * @param sentierId - Identifiant du sentier cible.
   * @returns Bilan de la levée de forçage.
   * @throws {ErreurRequeteInvalide} Si l'identifiant du sentier est invalide (`400`).
   * @throws {ErreurIntrouvable} Si le sentier est absent du référentiel (`404`).
   */
  readonly retirerForcageSentier: (
    sentierId: string,
  ) => Promise<ResultatRetraitForcage>;
  /**
   * Lit le forçage en vigueur sur un sentier (vue administration), ou `null`.
   * @param sentierId - Identifiant du sentier cible.
   * @returns Le forçage en vigueur ou `null`.
   * @throws {ErreurRequeteInvalide} Si l'identifiant du sentier est invalide (`400`).
   */
  readonly lireForcageEnVigueur: (sentierId: string) => Promise<Forcage | null>;
  /**
   * Lit l'état forcé en vigueur pour les vues utilisateur (`AC-5`, sans auteur ni motif).
   * @param sentierId - Identifiant du sentier cible.
   * @returns L'état forcé en vigueur ou `null`.
   */
  readonly lireEtatForceEnVigueur: (
    sentierId: string,
  ) => Promise<EtatSentierSignalable | null>;
  /**
   * Liste les états forcés en vigueur par sentier pour les vues utilisateur (`AC-5`).
   * @returns Table `sentierId -> EtatSentierSignalable`.
   */
  readonly listerEtatsForcesEnVigueur: () => Promise<
    ReadonlyMap<string, EtatSentierSignalable>
  >;
}

/**
 * Crée le service de forçage de l'état des sentiers (`SRV-SVC-018`).
 *
 * @param dependances - Dépôts, horloge et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceForcageSentier(
  dependances: DependancesServiceForcageSentier,
): ServiceForcageSentier {
  const {
    depotAdministration,
    depotReferentiel,
    horloge,
    journaliseur,
    genererIdentifiant = genererUuidV4,
  } = dependances;

  const forcerEtatSentier = async (
    entree: Readonly<EntreeForcageSentier>,
  ): Promise<Forcage> => {
    const sentierId = validerUuidForcage(
      entree.sentierId,
      "L'identifiant du sentier est invalide.",
    );
    const auteurId = validerUuidForcage(
      entree.auteurId,
      "L'identifiant de l'auteur est invalide.",
    );
    const donnees = validerDemandeForcage(entree.demande);
    await verifierSentierExiste(depotReferentiel, sentierId);

    const maintenant = horloge.maintenant();
    const expireLe =
      donnees.expireLe === null ? null : new Date(donnees.expireLe);
    if (expireLe !== null && expireLe.getTime() <= maintenant.getTime()) {
      throw new ErreurRequeteInvalide(
        "L'échéance du forçage doit être postérieure à l'instant courant.",
      );
    }

    await depotAdministration.leverForcagesSentier(sentierId, maintenant);
    const forcage: ForcageStocke = Object.freeze({
      id: genererIdentifiant(),
      sentierId,
      etatForce: donnees.etat,
      poseLe: maintenant,
      expireLe,
      retireLe: null,
      motif: donnees.motif,
      auteurId,
    });
    await depotAdministration.poserForcage(forcage);
    journaliseur?.info(
      {
        sentierId,
        forcageId: forcage.id,
        etatForce: forcage.etatForce,
        auteurId,
      },
      "Forçage d'état posé sur un sentier.",
    );
    return versForcageAdmin(forcage);
  };

  const retirerForcageSentier = async (
    sentierIdBrut: string,
  ): Promise<ResultatRetraitForcage> => {
    const sentierId = validerUuidForcage(
      sentierIdBrut,
      "L'identifiant du sentier est invalide.",
    );
    await verifierSentierExiste(depotReferentiel, sentierId);
    const nombreLeves = await depotAdministration.leverForcagesSentier(
      sentierId,
      horloge.maintenant(),
    );
    journaliseur?.info(
      { sentierId, nombreLeves },
      "Forçage d'état retiré d'un sentier.",
    );
    return Object.freeze({ sentierId, retire: nombreLeves > 0, nombreLeves });
  };

  const lireForcageEnVigueur = async (
    sentierIdBrut: string,
  ): Promise<Forcage | null> => {
    const sentierId = validerUuidForcage(
      sentierIdBrut,
      "L'identifiant du sentier est invalide.",
    );
    const forcages = await depotAdministration.listerForcagesSentier(sentierId);
    const actif = selectionnerForcageActif(forcages, horloge.maintenant());
    return actif === null ? null : versForcageAdmin(actif);
  };

  const lireEtatForceEnVigueur = async (
    sentierId: string,
  ): Promise<EtatSentierSignalable | null> => {
    const forcages = await depotAdministration.listerForcagesSentier(sentierId);
    const actif = selectionnerForcageActif(forcages, horloge.maintenant());
    return actif === null ? null : actif.etatForce;
  };

  const listerEtatsForcesEnVigueur = async (): Promise<
    ReadonlyMap<string, EtatSentierSignalable>
  > => {
    const forcages = await depotAdministration.listerForcagesNonLeves();
    const maintenant = horloge.maintenant();
    const etats = new Map<string, EtatSentierSignalable>();
    for (const forcage of forcages) {
      const actif = forcageEnVigueur({ forcage, instant: maintenant });
      if (actif !== null) {
        etats.set(actif.sentierId, actif.etatForce);
      }
    }
    return etats;
  };

  return Object.freeze({
    forcerEtatSentier,
    retirerForcageSentier,
    lireForcageEnVigueur,
    lireEtatForceEnVigueur,
    listerEtatsForcesEnVigueur,
  });
}
