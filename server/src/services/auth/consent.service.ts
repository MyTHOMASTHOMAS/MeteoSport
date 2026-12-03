/**
 * [SRV-SVC-012] Service de consentement aux données de forme physique
 * (`SPEC-AUTH-05`, `REQ-018`, `REQ-019`, `R-13`, `ADR-004`) : lit l'état
 * et l'historique daté du consentement, enregistre l'octroi explicite depuis
 * le profil (sans doublon si déjà actif), et exécute le retrait qui clôt le
 * consentement en cours et efface les quatre données de forme dans la même
 * transaction tout en conservant le compte, le classement et les preuves.
 *
 * @packageDocumentation
 */
import { schemaDemandeConsentement } from "@meteosport/shared/schemas/profile.schema.js";
import type {
  Consentement,
  EtatConsentement,
  EvenementConsentement,
} from "@meteosport/shared/types/profile.types.js";

import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import type {
  ConsentementStocke,
  DepotComptes,
} from "../../types/account-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import {
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";

/** Dépendances injectées du service de consentement. */
export interface DependancesServiceConsentement {
  /** Dépôt des comptes (lecture, recueil et retrait transactionnel). */
  readonly depotComptes: Pick<
    DepotComptes,
    "lireConsentements" | "recueillirConsentement" | "retirerConsentement"
  >;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'identifiants UUID (défaut : `genererUuidV4`). */
  readonly genererIdentifiant?: () => string;
}

/** API publique du service de consentement. */
export interface ServiceConsentement {
  /**
   * Lit l'état courant et l'historique daté du consentement du compte.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @returns L'état du consentement conforme à `schemaConsentement`.
   */
  readonly lireConsentement: (compteId: string) => Promise<Consentement>;

  /**
   * Accorde explicitement le consentement depuis le profil (`PUT /api/moi/consentement`).
   * Idempotent si un consentement est déjà en cours.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @param demande - Corps brut devant contenir `{ consentement: true }`.
   * @returns L'état mis à jour du consentement.
   * @throws {ErreurRequeteInvalide} Si le choix explicite est absent ou différent de `true` (`400`).
   */
  readonly accorderConsentement: (
    compteId: string,
    demande: unknown,
  ) => Promise<Consentement>;

  /**
   * Retire le consentement en cours (`DELETE /api/moi/consentement`) :
   * enregistre la date de retrait et efface les données de forme dans la
   * même transaction, sans supprimer le compte ni l'historique.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @returns L'état mis à jour du consentement.
   */
  readonly retirerConsentement: (compteId: string) => Promise<Consentement>;
}

/**
 * Construit l'historique chronologique des accords et retraits.
 *
 * @param consentements - Lignes lues en base.
 * @returns Événements triés par date croissante.
 */
function construireHistorique(
  consentements: readonly ConsentementStocke[],
): EvenementConsentement[] {
  const evenements: EvenementConsentement[] = [];
  for (const consentement of consentements) {
    evenements.push({
      type: "accord",
      date: consentement.recueilliLe.toISOString(),
    });
    if (consentement.retireLe !== null) {
      evenements.push({
        type: "retrait",
        date: consentement.retireLe.toISOString(),
      });
    }
  }
  evenements.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  return evenements;
}

/**
 * Détermine l'état courant du consentement à partir de son historique.
 *
 * @param consentements - Lignes lues en base.
 * @returns `"accorde"`, `"non_accorde"` ou `"retire"`.
 */
function determinerEtatConsentement(
  consentements: readonly ConsentementStocke[],
): EtatConsentement {
  if (consentements.some((consentement) => consentement.retireLe === null)) {
    return "accorde";
  }
  if (consentements.length === 0) {
    return "non_accorde";
  }
  return "retire";
}

/**
 * Crée le service de consentement aux données de forme physique.
 *
 * @param dependances - Dépôt, horloge et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceConsentement(
  dependances: DependancesServiceConsentement,
): ServiceConsentement {
  const {
    depotComptes,
    horloge,
    journaliseur,
    genererIdentifiant = genererUuidV4,
  } = dependances;

  const lireConsentement = async (compteId: string): Promise<Consentement> => {
    const consentements = await depotComptes.lireConsentements(compteId);
    const etat = determinerEtatConsentement(consentements);
    const historique = construireHistorique(consentements);
    return Object.freeze({
      accorde: etat === "accorde",
      etat,
      historique,
    });
  };

  const accorderConsentement = async (
    compteId: string,
    demande: unknown,
  ): Promise<Consentement> => {
    const analyse = schemaDemandeConsentement.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const existants = await depotComptes.lireConsentements(compteId);
    const hasActif = existants.some(
      (consentement) => consentement.retireLe === null,
    );
    if (!hasActif) {
      await depotComptes.recueillirConsentement(compteId, {
        id: genererIdentifiant(),
        recueilliLe: horloge.maintenant(),
      });
      journaliseur?.info(
        { compteId },
        "Consentement accordé depuis le profil.",
      );
    }

    return lireConsentement(compteId);
  };

  const retirerConsentement = async (
    compteId: string,
  ): Promise<Consentement> => {
    const isRetire = await depotComptes.retirerConsentement(
      compteId,
      horloge.maintenant(),
    );
    if (isRetire) {
      journaliseur?.info(
        { compteId },
        "Consentement retiré et données de forme effacées.",
      );
    }
    return lireConsentement(compteId);
  };

  return Object.freeze({
    lireConsentement,
    accorderConsentement,
    retirerConsentement,
  });
}
