/**
 * @pendingAudit Vue d'administration des sentiers et des spots
 * (`ECR-ADM-02`, `ECR-ADM-03`, `ECR-ADM-04`, `R-08`) : état reçu, forçage en
 * vigueur et historique des forçages. Lecture seule.
 *
 * @packageDocumentation
 */
import type { ActivitesAdmin, ListeForcages } from '@meteosport/shared/types/admin.types.js';

import type { DepotAdministration } from '../../types/admin-repository.types.js';
import type { Horloge } from '../../types/clock.types.js';
import type { DepotReferentiel } from '../../types/referential-repository.types.js';
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import { selectionnerForcageActif, versForcageAdmin } from './trail-forcing-validation.service.js';

/** Dépendances injectées de la vue d'administration des activités. */
export interface DependancesServiceVueActivites {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<DepotReferentiel, 'listerSentiers' | 'listerSpots'>;
  readonly depotAdministration: Pick<
    DepotAdministration,
    'listerForcagesNonLeves' | 'listerHistoriqueForcages'
  >;
  readonly depotMeteo: Pick<DepotMeteo, 'lireEtatsSentier'>;
}

/** API publique de la vue d'administration des activités. */
export interface ServiceVueActivites {
  /** Sentiers (état reçu, forçage en vigueur) et spots, triés par nom. */
  readonly lireActivites: () => Promise<ActivitesAdmin>;
  /** Tous les forçages d'un sentier, du plus récent au plus ancien. */
  readonly lireHistorique: (sentierId: string) => Promise<ListeForcages>;
}

function parNom(a: Readonly<{ nom: string }>, b: Readonly<{ nom: string }>): number {
  return a.nom.localeCompare(b.nom, 'fr');
}

/**
 * Crée la vue d'administration des activités.
 *
 * @param deps - Dépôts et horloge injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceVueActivites(
  deps: Readonly<DependancesServiceVueActivites>,
): ServiceVueActivites {
  const lireActivites = async (): Promise<ActivitesAdmin> => {
    const [sentiers, spots, forcages] = await Promise.all([
      deps.depotReferentiel.listerSentiers(),
      deps.depotReferentiel.listerSpots(),
      deps.depotAdministration.listerForcagesNonLeves(),
    ]);
    const maintenant = deps.horloge.maintenant();

    const lignes = await Promise.all(
      sentiers.map(async (sentier) => {
        const etats = await deps.depotMeteo.lireEtatsSentier(sentier.id);
        const recu = [...etats].sort((a, b) => b.majLe.getTime() - a.majLe.getTime())[0];
        const actif = selectionnerForcageActif(
          forcages.filter((f) => f.sentierId === sentier.id),
          maintenant,
        );
        return {
          id: sentier.id,
          nom: sentier.nom,
          cotation: sentier.cotationOfficielle,
          panelPilote: sentier.estPanelPilote,
          etatRecu: recu
            ? { etat: recu.etat, source: recu.source, majLe: recu.majLe.toISOString() }
            : null,
          forcage: actif === null ? null : versForcageAdmin(actif),
        };
      }),
    );

    return {
      sentiers: lignes.sort(parNom),
      spots: spots.map(({ id, nom, commune }) => ({ id, nom, commune })).sort(parNom),
    };
  };

  const lireHistorique = async (sentierId: string): Promise<ListeForcages> => {
    const forcages = await deps.depotAdministration.listerHistoriqueForcages(sentierId);
    return { forcages: forcages.map(versForcageAdmin) };
  };

  return Object.freeze({ lireActivites, lireHistorique });
}
