/**
 * @pendingAudit Sous-module du service de paramètres (`SRV-SVC-003`), séparé
 * pour respecter `SPEC-ARCH-07` : la durée de conservation des pluies doit
 * couvrir chaque période de cumul qui l'utilise (`SPEC-METEO-05` AC-6, `P-21`),
 * à la modification d'un paramètre comme au démarrage.
 *
 * @packageDocumentation
 */
import {
  CLE_CONSERVATION_PLUIES_H,
  CLE_FENETRE_PLUIES_RECENTES_H,
  controlerConservationPluies,
  periodeMaxCriteres,
} from "../../domain/meteo/index.js";
import { ErreurRequeteInvalide } from "../../utils/app-error.utils.js";
import type { DepotParametres } from "../../libs/db/parameter.repository.js";

/**
 * Vérifie la conservation des pluies d'un jeu de paramètres face à la fenêtre
 * des pluies récentes et aux critères des sentiers enregistrés.
 *
 * @param depot - Dépôt des paramètres (lecture des critères enregistrés).
 * @param valeurs - Jeu de paramètres, clé → valeur.
 * @returns Motif du refus, ou `null` si les réglages sont cohérents.
 */
export async function motifConservationPluies(
  depot: Pick<DepotParametres, "listerConditionsCriteres">,
  valeurs: Readonly<Record<string, unknown>>,
): Promise<string | null> {
  const conservation = valeurs[CLE_CONSERVATION_PLUIES_H];
  if (typeof conservation !== "number") {
    return null;
  }
  const fenetre = valeurs[CLE_FENETRE_PLUIES_RECENTES_H];
  const conditions = (await depot.listerConditionsCriteres?.()) ?? [];
  return controlerConservationPluies({
    conservationHeures: conservation,
    fenetreHeures: typeof fenetre === "number" ? fenetre : null,
    periodeMaxCriteresHeures: periodeMaxCriteres(conditions),
  });
}

/**
 * Lève une erreur si la conservation des pluies ne couvre pas une période de
 * cumul.
 *
 * @param depot - Dépôt des paramètres.
 * @param valeurs - Jeu de paramètres, clé → valeur.
 * @param creerErreur - Fabrique de l'erreur levée avec le motif (requête
 * invalide par défaut, pour une modification refusée).
 * @returns Promesse résolue si les réglages sont cohérents.
 * @throws {Error} Erreur portant le motif du refus.
 */
export async function exigerConservationPluies(
  depot: Pick<DepotParametres, "listerConditionsCriteres">,
  valeurs: Readonly<Record<string, unknown>>,
  creerErreur: (motif: string) => Error = (m) => new ErreurRequeteInvalide(m),
): Promise<void> {
  const motif = await motifConservationPluies(depot, valeurs);
  if (motif === null) {
    return;
  }
  throw creerErreur(motif);
}
