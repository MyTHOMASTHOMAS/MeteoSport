/**
 * @pendingAudit Sous-module extrait de `weather-collection.service.ts`
 * (SRV-SVC-021) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * début et fin des pannes de source par élément (`P-18`, `P-19`).
 *
 * @packageDocumentation
 */
import type { AppConfig } from "../../types/app-config.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { SecteurCollecte } from "../../types/weather-source.types.js";

import {
  listerSecteurs,
  listerSourcesPartagees,
} from "./weather-collection-quota.service.js";
import type {
  EntreeRegistreSource,
  ServiceRegistreSources,
} from "./source-registry.service.js";

/** Contexte d'un échec de collecte. */
export interface ContexteEchecCollecte {
  readonly accesBdd: AccesBdd;
  readonly depot: DepotMeteo;
  readonly registre: ServiceRegistreSources;
  readonly configValidee: Partial<AppConfig> | undefined;
  readonly entree: EntreeRegistreSource;
  readonly secteur: SecteurCollecte;
  readonly maintenant: Readonly<Date>;
  readonly isQuotaRefuse: boolean;
}

/**
 * Met en panne l'élément essayé ; après un refus de quota, met aussi en
 * panne tous les éléments des sources qui partagent ce quota, même ceux qui
 * n'ont pas été essayés (`P-19`).
 *
 * @param contexte - Source, élément, instant et nature de l'échec.
 * @returns Promesse résolue après écriture.
 */
export async function signalerPanneCollecte(
  contexte: Readonly<ContexteEchecCollecte>,
): Promise<void> {
  const { depot, entree, secteur, maintenant } = contexte;
  if (depot.signalerPanne === undefined) {
    return;
  }
  await depot.signalerPanne({
    source: entree.id,
    typeDonnee: entree.typeDonnee,
    secteurId: secteur.id,
    depuis: new Date(maintenant.getTime()),
  });
  if (!contexte.isQuotaRefuse) {
    return;
  }
  for (const idSource of listerSourcesPartagees(entree)) {
    const partagee = contexte.registre.trouver(idSource);
    if (partagee === undefined) {
      continue;
    }
    const secteurs = await listerSecteurs(
      contexte.accesBdd,
      partagee.typeDonnee,
      contexte.configValidee,
    );
    for (const s of secteurs) {
      await depot.signalerPanne({
        source: partagee.id,
        typeDonnee: partagee.typeDonnee,
        secteurId: s.id,
        depuis: new Date(maintenant.getTime()),
      });
    }
  }
}

/**
 * Termine la panne d'une source pour un élément : premier essai réussi.
 *
 * @param depot - Dépôt météo.
 * @param sourceId - Code de la source.
 * @param secteurId - Élément collecté.
 * @returns Promesse résolue après écriture.
 */
export async function finirPanneCollecte(
  depot: DepotMeteo,
  sourceId: string,
  secteurId: string,
): Promise<void> {
  await depot.finirPanne?.(sourceId, secteurId);
}
