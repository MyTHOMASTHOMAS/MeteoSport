/**
 * [SRV-SVC-013] Service d'export JSON des données personnelles
 * (`SPEC-AUTH-09`, `REQ-019`, `REQ-105`, `R-13`, `ADR-004`) : rassemble
 * champ par champ les données du compte de la session (identifiant, dates
 * d'inscription et CGU, attestation d'âge, état et historique daté du
 * consentement, quatre données de forme et classement des sports) et passe
 * l'ensemble au schéma `schemaExportCompte` (`SHD-SCH-004`). Aucun haché
 * de mot de passe, jeton, compteur d'échecs ni valeur par défaut n'est
 * jamais inclus.
 *
 * @packageDocumentation
 */
import {
  VERSION_FORMAT_EXPORT,
  schemaExportCompte,
} from "@meteosport/shared/schemas/account-export.schema.js";
import type { ExportCompte } from "@meteosport/shared/types/account-export.types.js";
import type {
  EtatConsentement,
  EvenementConsentement,
  ValeursForme,
} from "@meteosport/shared/types/profile.types.js";

import type {
  ConsentementStocke,
  DepotComptes,
  ProfilFormeStocke,
} from "../../types/account-repository.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import { ErreurNonAuthentifie } from "../../utils/app-error.utils.js";

/** Dépendances injectées du service d'export des données personnelles. */
export interface DependancesServiceExportCompte {
  /** Dépôt des comptes (compte, profil de forme, classement et consentements). */
  readonly depotComptes: Pick<
    DepotComptes,
    | "lireCompteParId"
    | "lireProfilForme"
    | "lireClassementSports"
    | "lireConsentements"
  >;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service d'export des données personnelles. */
export interface ServiceExportCompte {
  /**
   * Construit l'export JSON complet et validé des données personnelles du
   * compte de la session. Une donnée de forme non renseignée vaut `null`,
   * jamais une valeur par défaut ; sans consentement actif, toutes les
   * données de forme valent `null`.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @returns L'export conforme à `schemaExportCompte`.
   * @throws {ErreurNonAuthentifie} Si le compte n'existe plus (`401`).
   */
  readonly exporterCompte: (compteId: string) => Promise<ExportCompte>;
}

/** Valeurs de forme vides lorsque le consentement n'est pas actif ou le profil absent. */
const DONNEES_FORME_NULL: ValeursForme = Object.freeze({
  age: null,
  poids: null,
  taille: null,
  vma: null,
});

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
 * Construit l'historique chronologique des accords et retraits du consentement.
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
 * Résout les quatre données de forme à exporter sans jamais substituer de défaut.
 *
 * @param etat - État courant du consentement.
 * @param profil - Profil stocké en base ou `null`.
 * @returns Valeurs stockées si consentement actif et profil présent, sinon toutes à `null`.
 */
function resoudreDonneesFormeExport(
  etat: EtatConsentement,
  profil: ProfilFormeStocke | null,
): ValeursForme {
  if (etat !== "accorde" || profil === null) {
    return DONNEES_FORME_NULL;
  }
  return Object.freeze({
    age: profil.age,
    poids: profil.poids,
    taille: profil.taille,
    vma: profil.vma,
  });
}

/**
 * Crée le service d'export des données personnelles.
 *
 * @param dependances - Dépôt des comptes et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceExportCompte(
  dependances: DependancesServiceExportCompte,
): ServiceExportCompte {
  const { depotComptes, journaliseur } = dependances;

  const exporterCompte = async (compteId: string): Promise<ExportCompte> => {
    const compte = await depotComptes.lireCompteParId(compteId);
    if (compte === null) {
      throw new ErreurNonAuthentifie();
    }

    const [consentements, profil, classement] = await Promise.all([
      depotComptes.lireConsentements(compteId),
      depotComptes.lireProfilForme(compteId),
      depotComptes.lireClassementSports(compteId),
    ]);

    const etatConsentement = determinerEtatConsentement(consentements);
    const historiqueConsentement = construireHistorique(consentements);
    const donneesForme = resoudreDonneesFormeExport(etatConsentement, profil);

    const exportValide = schemaExportCompte.parse({
      versionFormat: VERSION_FORMAT_EXPORT,
      identifiant: compte.email,
      dateInscription: compte.inscritLe.toISOString(),
      attestationAge: true,
      versionCgu: compte.cguVersion,
      dateAcceptationCgu: compte.cguAccepteesLe.toISOString(),
      consentement: {
        etat: etatConsentement,
        historique: historiqueConsentement,
      },
      donneesForme,
      classementSports: [...classement],
    });

    journaliseur?.info({ compteId }, "Export des données personnelles généré.");
    return Object.freeze(exportValide);
  };

  return Object.freeze({ exporterCompte });
}
