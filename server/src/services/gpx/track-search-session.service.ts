/**
 * @pendingAudit Sous-module GPX (`SRV-SVC-034`, `ADR-010`) : conservation en
 * session du trajet choisi lorsque le trajet conseillé de la même recherche
 * est demandé à part (`SPEC-GPX-01` AC-1, `CASE-GPX-01`).
 *
 * @packageDocumentation
 */
import { calculerEmpreinteCriteres } from "../../domain/gpx/index.js";
import type { DerniereRechercheSession } from "../../types/gpx-session.types.js";

/**
 * Fusionne la recherche mémorisée et la réponse « trajet conseillé » : pour
 * les mêmes critères, le trajet conseillé s'affiche à côté du trajet choisi,
 * qui reste validable (`SPEC-GPX-01` AC-1) ; un trajet conseillé déjà
 * affiché par la recherche est gardé si la demande n'en renvoie pas. Des
 * critères différents forment une nouvelle recherche : rien n'est repris.
 *
 * @param precedente - Recherche déjà en session, s'il y en a une.
 * @param conseil - Recherche construite à partir du trajet conseillé.
 * @returns La recherche à mémoriser.
 */
export function fusionnerRechercheTrajetConseille(
  precedente: DerniereRechercheSession | null | undefined,
  conseil: DerniereRechercheSession,
): DerniereRechercheSession {
  if (
    precedente === null ||
    precedente === undefined ||
    conseil.trajetChoisi !== null ||
    calculerEmpreinteCriteres(precedente.criteres) !==
      calculerEmpreinteCriteres(conseil.criteres)
  ) {
    return conseil;
  }
  return Object.freeze({
    ...conseil,
    trajetChoisi: precedente.trajetChoisi,
    trajetConseille: conseil.trajetConseille ?? precedente.trajetConseille,
    parcoursProche: conseil.parcoursProche ?? precedente.parcoursProche,
  });
}
