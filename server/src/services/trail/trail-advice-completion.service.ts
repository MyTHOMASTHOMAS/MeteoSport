/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` (à homologuer
 * dans `tdd/docs/signature/`).
 * Ajout du trajet conseillé à côté du trajet affiché par la recherche,
 * l'ajustement ou la suggestion (`SPEC-TRAIL-07` AC-1, `SPEC-TRAIL-03`
 * cas limite 4, `SPEC-TRAIL-04`).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
} from "@meteosport/shared/constants/trail.constants.js";
import type {
  Itineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import {
  creerServiceTrajetConseille,
  type DependancesServiceTrajetConseille,
} from "./advised-route.service.js";

/** Complète un itinéraire de son trajet conseillé (ou du message d'absence). */
export type CompleteurConseil = (
  itineraire: Itineraire,
  criteres: CriteresRecherche,
  options?: { readonly profil?: Readonly<Record<string, unknown>> | null },
) => Promise<Itineraire>;

/**
 * Indique si un trajet emprunte un sentier désactivé (fermé ou désactivé
 * par une règle) : seul ce cas déclenche le trajet conseillé (`R-02`).
 *
 * @param trajet - Trajet affiché.
 * @returns `true` si au moins un sentier est désactivé.
 */
function emprunteSentierDesactive(trajet: Trajet): boolean {
  return trajet.sentiers.some(
    (s) =>
      s.etat.etat === ETAT_SENTIER_FERME ||
      s.etat.etat === ETAT_SENTIER_DESACTIVE,
  );
}

/**
 * Crée la fonction qui ajoute le trajet conseillé à côté du trajet affiché
 * (trajet choisi ou, à défaut, parcours proche) dès qu'un de ses sentiers
 * est désactivé. Sans sentier désactivé, l'itinéraire est rendu tel quel :
 * ni trajet conseillé ni message d'absence.
 *
 * @param deps - Dépendances du service de trajet conseillé.
 * @returns Le compléteur d'itinéraire.
 */
export function creerCompleteurConseil(
  deps: Readonly<DependancesServiceTrajetConseille>,
): CompleteurConseil {
  const serviceConseil = creerServiceTrajetConseille(deps);
  return async (itineraire, criteres, options) => {
    const reference = itineraire.trajetChoisi ?? itineraire.parcoursProche;
    if (!reference || !emprunteSentierDesactive(reference)) {
      return itineraire;
    }
    const res = await serviceConseil.evaluerPourTrajet({
      criteres,
      trajetReference: reference,
      profil: options?.profil,
    });
    return {
      ...itineraire,
      trajetConseille: res.trajetConseille,
      messageTrajetConseille: res.messageTrajetConseille,
    };
  };
}
