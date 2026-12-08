/**
 * [SRV-SVC-011] Service du profil facultatif et du classement des sports
 * favoris (`SPEC-AUTH-06`, `SPEC-AUTH-07`, `SPEC-AUTH-05` AC-2 / R-13,
 * `ADR-004`) : lit et met à jour les quatre données de forme (âge, poids,
 * taille, VMA) dans les plages plausibles paramétrées uniquement lorsque le
 * consentement est actif, signale les données absentes remplacées par défaut
 * sans jamais stocker de valeur par défaut, et gère le classement ordinal
 * des sports favoris.
 *
 * @packageDocumentation
 */
import { ACTIVITES } from '@meteosport/shared/constants/sport.constants.js';
import {
  creerSchemaMiseAJourProfil,
  schemaDemandeClassement,
} from '@meteosport/shared/schemas/profile.schema.js';
import type {
  ClassementSports,
  Plage,
  PlagesPlausibles,
  Profil,
} from '@meteosport/shared/types/profile.types.js';

import { trouverEntreeCatalogue } from '../../config/parameter-catalog.config.js';
import { CLE_PALIERS_VMA, CLE_VMA_DEFAUT } from '../../config/parameter-catalog-entries.config.js';
import type { PalierVma } from '../../config/parameter-catalog.config.js';
import { calculerNiveauUtilisateur } from '../../domain/calc/index.js';
import type {
  ConsentementStocke,
  DepotComptes,
  ProfilFormeStocke,
} from '../../types/account-repository.types.js';
import type { Horloge } from '../../types/clock.types.js';
import type { Journaliseur } from '../../types/logger.types.js';
import {
  ErreurInterdit,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from '../../utils/app-error.utils.js';
import type { ServiceParametres } from '../config/parameters.service.js';

/**
 * Message de refus d'une saisie de forme sans consentement actif
 * (`SPEC-AUTH-05` AC-2, cas limite 2, `R-13`, `CASE-AUTH-28`).
 */
export const MESSAGE_CONSENTEMENT_REQUIS =
  'Vous devez donner votre consentement aux données de forme physique avant de les enregistrer.';

/** Dépendances injectées du service de profil. */
export interface DependancesServiceProfil {
  /** Dépôt des comptes (profil, classement et consentements). */
  readonly depotComptes: Pick<
    DepotComptes,
    | 'lireProfilForme'
    | 'enregistrerProfilForme'
    | 'lireClassementSports'
    | 'enregistrerClassementSports'
    | 'lireConsentements'
  >;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Plages plausibles des quatre données de forme (défaut : catalogue). */
  readonly plagesPlausibles?: PlagesPlausibles;
  /** Paliers de VMA et VMA par défaut ; sans lui, aucun niveau n'est déduit. */
  readonly serviceParametres?: Pick<ServiceParametres, 'lireJeuCourant'>;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service de profil et de classement des sports. */
export interface ServiceProfil {
  /**
   * Lit le profil du compte de la session : valeurs saisies (sans valeur par
   * défaut substituée), état du consentement, liste des données couvertes par
   * les défauts et classement des sports favoris.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @returns Le profil complet conforme à `schemaProfil`.
   */
  readonly lireProfil: (compteId: string) => Promise<Profil>;

  /**
   * Met à jour tout ou partie des quatre données de forme du compte de la
   * session (`null` efface le champ sans retirer le consentement).
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @param demande - Corps brut de la demande de mise à jour.
   * @returns Le profil mis à jour.
   * @throws {ErreurRequeteInvalide} Si une valeur est hors plage ou invalide (`400`).
   * @throws {ErreurInterdit} Si le consentement n'est pas actif (`403`).
   */
  readonly modifierProfil: (compteId: string, demande: unknown) => Promise<Profil>;

  /**
   * Remplace le classement ordinal des sports favoris du compte de la session.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @param demande - Corps brut contenant `classementSports`.
   * @returns Le nouveau classement des sports.
   * @throws {ErreurRequeteInvalide} Si le classement est incomplet ou en double (`400`).
   */
  readonly modifierClassementSports: (
    compteId: string,
    demande: unknown,
  ) => Promise<ClassementSports>;
}

/**
 * Extrait la plage plausible d'une entrée numérique du catalogue.
 *
 * @param cle - Clé du paramètre de défaut dans le catalogue.
 * @returns Plage bornes incluses `[borneMin ; borneMax]`.
 * @throws {Error} Si la clé est absente ou non bornée dans le catalogue.
 */
function extrairePlageCatalogue(cle: string): Plage {
  const entree = trouverEntreeCatalogue(cle);
  if (entree === undefined || entree.borneMin === null || entree.borneMax === null) {
    throw new Error(`Plage plausible absente du catalogue pour « ${cle} ».`);
  }
  return Object.freeze({ basse: entree.borneMin, haute: entree.borneMax });
}

/**
 * Construit les plages plausibles par défaut à partir du catalogue.
 *
 * @returns Plages plausibles des quatre données de forme.
 */
function plagesPlausiblesParDefaut(): PlagesPlausibles {
  return Object.freeze({
    age: extrairePlageCatalogue('CALC.age_defaut_ans'),
    poids: extrairePlageCatalogue('CALC.poids_defaut_kg'),
    taille: extrairePlageCatalogue('CALC.taille_defaut_cm'),
    vma: extrairePlageCatalogue('CALC.vma_defaut_kmh'),
  });
}

/**
 * Indique si un consentement est actuellement actif (`retireLe === null`).
 *
 * @param consentements - Historique des consentements du compte.
 * @returns `true` si un consentement en cours existe.
 */
function hasConsentementActif(consentements: readonly ConsentementStocke[]): boolean {
  return consentements.some((consentement) => consentement.retireLe === null);
}

/** Noms des quatre données de forme physique. */
type CleChampForme = 'age' | 'poids' | 'taille' | 'vma';

const CHAMPS_FORME: readonly CleChampForme[] = Object.freeze(['age', 'poids', 'taille', 'vma']);

/**
 * Construit l'objet `Profil` à partir des données stockées.
 *
 * @param profilForme - Valeurs stockées ou `null`.
 * @param isConsentementActif - État courant du consentement.
 * @param classementSports - Classement stocké.
 * @returns Le profil conforme à `schemaProfil`, sans les plages acceptées.
 */
function assemblerProfil(
  profilForme: ProfilFormeStocke | null,
  isConsentementActif: boolean,
  classementSports: readonly (typeof ACTIVITES)[number][],
): Profil {
  const valeurs = {
    age: isConsentementActif ? (profilForme?.age ?? null) : null,
    poids: isConsentementActif ? (profilForme?.poids ?? null) : null,
    taille: isConsentementActif ? (profilForme?.taille ?? null) : null,
    vma: isConsentementActif ? (profilForme?.vma ?? null) : null,
  };
  const defautsAppliques: CleChampForme[] = CHAMPS_FORME.filter((champ) => valeurs[champ] === null);
  const classementEffectif =
    classementSports.length === ACTIVITES.length ? [...classementSports] : [...ACTIVITES];

  return Object.freeze({
    ...valeurs,
    consentementActif: isConsentementActif,
    defautsAppliques,
    classementSports: classementEffectif,
  });
}

/**
 * Déduit le palier appliqué aux calculs de la VMA saisie, sinon de la VMA par
 * défaut (`SPEC-CALC-02`, `R-17`).
 *
 * @param vma - VMA saisie, ou `null`.
 * @param jeu - Jeu courant des paramètres.
 * @returns Le libellé du palier, ou `undefined` sans paliers paramétrés.
 */
function deduireNiveau(
  vma: number | null,
  jeu: Readonly<Record<string, unknown>>,
): Profil['niveauDeduit'] {
  const paliers = jeu[CLE_PALIERS_VMA] as readonly PalierVma[] | undefined;
  const vmaDefaut = jeu[CLE_VMA_DEFAUT] as number | undefined;
  if (!paliers?.length || (vma === null && vmaDefaut === undefined)) {
    return undefined;
  }
  const resultat = calculerNiveauUtilisateur({
    profil: { vma },
    parametres: { paliersVma: paliers, vmaDefaut },
  });
  const palier = paliers.find((p) => p.identifiant === resultat.niveau);
  return {
    libelle: palier?.libelle ?? resultat.niveau,
    vmaParDefaut: resultat.estDefautVma,
  };
}

/**
 * Crée le service du profil facultatif et du classement des sports.
 *
 * @param dependances - Dépôt, horloge, plages et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceProfil(dependances: DependancesServiceProfil): ServiceProfil {
  const { depotComptes, horloge, plagesPlausibles, serviceParametres, journaliseur } = dependances;
  const plages = plagesPlausibles ?? plagesPlausiblesParDefaut();
  const schemaMiseAJour = creerSchemaMiseAJourProfil(plages);

  const lireProfil = async (compteId: string): Promise<Profil> => {
    const [profilForme, classementSports, consentements] = await Promise.all([
      depotComptes.lireProfilForme(compteId),
      depotComptes.lireClassementSports(compteId),
      depotComptes.lireConsentements(compteId),
    ]);
    const consentementActif = hasConsentementActif(consentements);
    const profil = assemblerProfil(profilForme, consentementActif, classementSports);
    const niveauDeduit = serviceParametres
      ? deduireNiveau(profil.vma, await serviceParametres.lireJeuCourant())
      : undefined;
    return Object.freeze({ ...profil, plages, ...(niveauDeduit && { niveauDeduit }) });
  };

  const modifierProfil = async (compteId: string, demande: unknown): Promise<Profil> => {
    const analyse = schemaMiseAJour.safeParse(demande);
    if (!analyse.success) {
      const motif = analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const consentements = await depotComptes.lireConsentements(compteId);
    if (!hasConsentementActif(consentements)) {
      journaliseur?.info({ compteId }, 'Saisie du profil refusée : aucun consentement actif.');
      throw new ErreurInterdit(MESSAGE_CONSENTEMENT_REQUIS);
    }

    const courant = await depotComptes.lireProfilForme(compteId);
    const saisie = analyse.data;
    const nouveauProfil: ProfilFormeStocke = Object.freeze({
      age: saisie.age !== undefined ? saisie.age : (courant?.age ?? null),
      poids: saisie.poids !== undefined ? saisie.poids : (courant?.poids ?? null),
      taille: saisie.taille !== undefined ? saisie.taille : (courant?.taille ?? null),
      vma: saisie.vma !== undefined ? saisie.vma : (courant?.vma ?? null),
      modifieLe: horloge.maintenant(),
    });

    await depotComptes.enregistrerProfilForme(compteId, nouveauProfil);
    journaliseur?.info({ compteId }, 'Profil de forme mis à jour.');
    return lireProfil(compteId);
  };

  const modifierClassementSports = async (
    compteId: string,
    demande: unknown,
  ): Promise<ClassementSports> => {
    const analyse = schemaDemandeClassement.safeParse(demande);
    if (!analyse.success) {
      const motif = analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    await depotComptes.enregistrerClassementSports(compteId, analyse.data.classementSports);
    journaliseur?.info({ compteId }, 'Classement des sports mis à jour.');
    return [...analyse.data.classementSports];
  };

  return Object.freeze({
    lireProfil,
    modifierProfil,
    modifierClassementSports,
  });
}
