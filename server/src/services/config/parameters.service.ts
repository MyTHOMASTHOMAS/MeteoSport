/**
 * [SRV-SVC-003] Jeu de paramètres métier (`SPEC-ARCH-05`, `REQ-115`, `ADR-003`) :
 * complétude au démarrage, snapshot figé par calcul, modification admin (A-01).
 *
 * @packageDocumentation
 */
import {
  CATALOGUE_PARAMETRES,
  resoudreAliasParametre,
  schemaJeuParametres,
  validerValeurParametre,
  type JeuParametres,
} from "../../config/index.js";
import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import {
  creerParameterRepository,
  type DepotParametres,
} from "../../libs/db/parameter.repository.js";
import { exigerConservationPluies } from "./parameters-rain-conservation.service.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import type {
  ModificationParametreStockee,
  ParametreStocke,
} from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { Journaliseur } from "../../types/logger.types.js";

/** Métadonnées d'une modification administrateur. */
export interface MetaModificationParametre {
  /** Motif obligatoire (ADR-003 point 4). */
  readonly motif: string;
  /** Identifiant UUID du compte auteur, si connu. */
  readonly auteurId?: string | null;
  /** Alias libre (email) accepté par les tests ; non persisté si non UUID. */
  readonly auteur?: string | null;
}

/** Entrée d'historique exposée à l'administration. */
export interface EntreeHistoriqueParametre {
  /** Clé du paramètre. */
  readonly cle: string;
  /** Auteur (identifiant compte), éventuellement null. */
  readonly auteur: string | null;
  /** Instant de modification (ISO ou Date). */
  readonly date: Date;
  /** Valeur avant. */
  readonly ancienneValeur: unknown;
  /** Valeur après. */
  readonly nouvelleValeur: unknown;
  /** Motif saisi. */
  readonly motif: string;
}

/** Catalogue admin + historique consolidé. */
export interface CatalogueParametresAdmin {
  /** Paramètres courants. */
  readonly parametres: readonly ParametreStocke[];
  /** Historique consolidé (toutes clés). */
  readonly historique: readonly EntreeHistoriqueParametre[];
}

/** API du service de paramètres. */
export interface ServiceParametres {
  /**
   * Contrôle de complétude / cohérence au démarrage (refus bloquant).
   *
   * @returns Le jeu validé et figé.
   * @throws {Error} Si une clé catalogue manque ou est incohérente.
   */
  readonly controlerCompletudeAuDemarrage: () => Promise<JeuParametres>;
  /**
   * Lit le jeu courant et le fige (snapshot pour un calcul, ADR-003 point 5).
   *
   * @returns Le jeu figé.
   * @throws {Error} Si le jeu en base est incomplet ou invalide.
   */
  readonly lireJeuCourant: () => Promise<JeuParametres>;
  /**
   * Liste les paramètres et l'historique pour l'écran admin.
   *
   * @returns Catalogue + historique.
   */
  readonly lister: () => Promise<CatalogueParametresAdmin>;
  /**
   * Modifie un paramètre après validation Zod (effet immédiat).
   *
   * @param cle - Clé catalogue.
   * @param valeur - Nouvelle valeur.
   * @param meta - Motif et auteur.
   * @returns Le paramètre mis à jour.
   * @throws {ErreurRequeteInvalide} Si la valeur est refusée.
   */
  readonly modifier: (
    cle: string,
    valeur: unknown,
    meta: MetaModificationParametre,
  ) => Promise<ParametreStocke>;
  /** Alias de `modifier` (repli tests d'intégration). */
  readonly mettreAJour: (
    cle: string,
    valeur: unknown,
    meta: MetaModificationParametre,
  ) => Promise<ParametreStocke>;
}

/** Dépendances injectées. */
export interface DependancesServiceParametres {
  /** Accès BDD (si le dépôt n'est pas fourni). */
  readonly accesBdd?: AccesBdd;
  /** Dépôt paramètres déjà construit. */
  readonly depotParametres?: DepotParametres;
  /** Horloge injectée. */
  readonly horloge: Horloge;
  /** Journaliseur optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'identifiants (défaut : UUID v4). */
  readonly genererIdentifiant?: () => string;
}

/** Motif UUID v4 strict pour `auteur_id`. */
const MOTIF_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Convertit la liste stockée en objet clé → valeur pour Zod.
 *
 * @param parametres - Lignes en base.
 * @returns L'objet brut.
 */
function versObjetJeu(
  parametres: readonly ParametreStocke[],
): Readonly<Record<string, unknown>> {
  const brut: Record<string, unknown> = {};
  for (const parametre of parametres) {
    brut[parametre.cle] = parametre.valeur;
  }
  return Object.freeze(brut);
}

/**
 * Valide le jeu lu en base contre le catalogue.
 *
 * @param parametres - Lignes en base.
 * @returns Le jeu figé.
 * @throws {Error} Motif nommant la clé en cause.
 */
function validerJeuOuRefuser(
  parametres: readonly ParametreStocke[],
): JeuParametres {
  const brut = versObjetJeu(parametres);
  const analyse = schemaJeuParametres.safeParse(brut);
  if (!analyse.success) {
    const premier = analyse.error.issues[0];
    const message =
      premier?.message ??
      "Jeu de paramètres incomplet ou incohérent au démarrage.";
    throw new Error(message);
  }
  return Object.freeze({ ...brut, ...analyse.data });
}

/**
 * Résout l'identifiant auteur persistable (UUID ou null).
 *
 * @param meta - Métadonnées de modification.
 * @returns UUID ou null.
 */
function resoudreAuteurId(meta: MetaModificationParametre): string | null {
  const candidat = meta.auteurId ?? meta.auteur ?? null;
  if (candidat === null || candidat === undefined) {
    return null;
  }
  return MOTIF_UUID.test(candidat) ? candidat : null;
}

/**
 * Crée le service de paramètres métier.
 *
 * @param dependances - Dépôt ou accès BDD, horloge, journaliseur.
 * @returns Le service figé.
 * @throws {Error} Si ni dépôt ni accès BDD n'est fourni.
 */
export function creerServiceParametres(
  dependances: DependancesServiceParametres,
): ServiceParametres {
  const depot =
    dependances.depotParametres ??
    (dependances.accesBdd !== undefined
      ? creerParameterRepository({ accesBdd: dependances.accesBdd })
      : undefined);
  if (depot === undefined) {
    throw new Error(
      "Service paramètres : dépôt ou accès BDD requis à l'injection.",
    );
  }
  const genererId = dependances.genererIdentifiant ?? genererUuidV4;
  const { horloge, journaliseur } = dependances;

  const lireJeuCourant = async (): Promise<JeuParametres> => {
    const parametres = await depot.listerParametres();
    return validerJeuOuRefuser(parametres);
  };

  const controlerCompletudeAuDemarrage = async (): Promise<JeuParametres> => {
    const jeu = await lireJeuCourant();
    await exigerConservationPluies(depot, jeu, (m) => new Error(m));
    journaliseur?.info(
      { nombreParametres: CATALOGUE_PARAMETRES.length },
      "Jeu de paramètres métier complet et cohérent",
    );
    return jeu;
  };

  const lister = async (): Promise<CatalogueParametresAdmin> => {
    const parametres = await depot.listerParametres();
    const historique: EntreeHistoriqueParametre[] = [];
    for (const parametre of parametres) {
      const lignes = await depot.lireHistoriqueParametre(parametre.cle);
      for (const ligne of lignes) {
        historique.push(versEntreeHistorique(ligne));
      }
    }
    historique.sort((a, b) => a.date.getTime() - b.date.getTime());
    return Object.freeze({
      parametres,
      historique: Object.freeze(historique),
    });
  };

  const modifier = async (
    cle: string,
    valeur: unknown,
    meta: MetaModificationParametre,
  ): Promise<ParametreStocke> => {
    if (typeof meta.motif !== "string" || meta.motif.trim().length === 0) {
      throw new ErreurRequeteInvalide(
        "Le motif de modification du paramètre est obligatoire.",
      );
    }
    const motifPropre = meta.motif.trim();
    const { cleCanonique } = resoudreAliasParametre(cle, valeur);
    const validation = validerValeurParametre(cle, valeur);
    if (!validation.ok) {
      throw new ErreurRequeteInvalide(validation.motif);
    }
    const existants = await depot.listerParametres();
    const courant = existants.find((p) => p.cle === cleCanonique);
    if (courant === undefined) {
      throw new ErreurRequeteInvalide(`Paramètre ${cle} inconnu du catalogue.`);
    }
    // Refus avant écriture : les anciens réglages restent en place.
    const nouveauJeu = {
      ...versObjetJeu(existants),
      [cleCanonique]: validation.valeur,
    };
    await exigerConservationPluies(depot, nouveauJeu);
    const modification: ModificationParametreStockee = Object.freeze({
      id: genererId(),
      cle: cleCanonique,
      ancienneValeur: courant.valeur,
      nouvelleValeur: validation.valeur,
      motif: motifPropre,
      modifieLe: horloge.maintenant(),
      auteurId: resoudreAuteurId(meta),
    });
    const ok = await depot.modifierParametre(modification);
    if (!ok) {
      throw new ErreurRequeteInvalide(
        `Paramètre ${cle} introuvable pour modification.`,
      );
    }
    journaliseur?.info(
      { cle: cleCanonique, motif: motifPropre },
      "Paramètre métier modifié",
    );
    return Object.freeze({
      ...courant,
      valeur: validation.valeur,
    });
  };

  return Object.freeze({
    controlerCompletudeAuDemarrage,
    lireJeuCourant,
    lister,
    modifier,
    mettreAJour: modifier,
  });
}

/**
 * Adapte une ligne d'historique dépôt vers la forme admin / tests.
 *
 * @param ligne - Ligne stockée.
 * @returns L'entrée exposée.
 */
function versEntreeHistorique(
  ligne: ModificationParametreStockee,
): EntreeHistoriqueParametre {
  return Object.freeze({
    cle: ligne.cle,
    auteur: ligne.auteurId,
    date: ligne.modifieLe,
    ancienneValeur: ligne.ancienneValeur,
    nouvelleValeur: ligne.nouvelleValeur,
    motif: ligne.motif,
  });
}
