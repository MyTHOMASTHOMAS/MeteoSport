/**
 * @pendingAudit Sous-module extrait de `trail-status-resolver.service.ts`
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes) : zones météo traversées
 * par les sentiers d'un trajet (`R-03`, `SPEC-METEO-02`, `SPEC-METEO-03`).
 *
 * @packageDocumentation
 */
import { SENS_PASSAGE_RETOUR } from '@meteosport/shared/constants/trail.constants.js';

import {
  decouperAreteParZones,
  zonePrincipale,
  type TronconParZone,
  type ZoneMeteo,
} from '../../domain/meteo/index.js';
import type { PassageTrajet } from '../../domain/trail/index.js';
import type { SentierStocke } from '../../types/referential-repository.types.js';
import type { DepotMeteo, ZoneMeteoStockee } from '../../types/weather-repository.types.js';
import type { GrapheSentiersEnMemoire } from '../referential/trail-graph.service.js';

/** Partie d'un sentier dans une zone (découpage du tracé). */
type PartieZone = {
  readonly zoneId: string | null;
  readonly partLongueurPct: number;
};

/** Zones d'un trajet : principale par sentier, et toutes celles traversées. */
export interface ZonesDuTrajet {
  /** Zone principale de chaque sentier (état, critères, tronçons). */
  readonly zoneParSentier: ReadonlyMap<string, string>;
  /** Zones traversées par chaque sentier, dans l'ordre du tracé, sans doublon. */
  readonly zonesTraverseesParSentier: ReadonlyMap<string, readonly string[]>;
  /** Nom de chaque zone. */
  readonly nomsZone: ReadonlyMap<string, string>;
  /** Parties détaillées de chaque sentier dans le découpage courant. */
  readonly partiesParSentier?: ReadonlyMap<string, readonly TronconParZone[]>;
}

/**
 * Convertit une zone météo stockée en `ZoneMeteo` du domaine.
 *
 * @param zone - Zone stockée en base.
 * @returns Zone prête pour le découpage géométrique.
 */
function versZoneDomaine(zone: Readonly<ZoneMeteoStockee>): ZoneMeteo {
  return {
    identifiant: zone.zoneId,
    nom: zone.nom,
    type: zone.typeZone,
    emprise: zone.emprise,
    altitudeMin: zone.altitudeMin,
    altitudeMax: zone.altitudeMax,
  };
}

/**
 * Résout les zones météo effectives : préfère le découpage configuré quand il
 * chevauche celui de la base, sinon utilise les zones stockées dans `zone_meteo`
 * (ex. tests d'intégration qui chargent un découpage dédié).
 *
 * @param zonesConfig - Zones lues au démarrage.
 * @param depotMeteo - Dépôt météo optionnel.
 * @returns Liste effective des zones météo.
 */
export async function resoudreZonesEffectives(
  zonesConfig: readonly ZoneMeteo[] | undefined,
  depotMeteo: Partial<Pick<DepotMeteo, 'lireZonesMeteo'>> | undefined,
): Promise<readonly ZoneMeteo[]> {
  const base = zonesConfig ?? [];
  if (!depotMeteo?.lireZonesMeteo) {
    return base;
  }
  const stockees = await depotMeteo.lireZonesMeteo();
  if (stockees.length === 0) {
    return base;
  }
  if (base.length === 0) {
    return stockees.map(versZoneDomaine);
  }
  const idsBase = new Set(base.map((z) => z.identifiant));
  const chevauche = stockees.some((z) => idsBase.has(z.zoneId));
  return chevauche ? base : stockees.map(versZoneDomaine);
}

/**
 * Zones distinctes d'un découpage, dans l'ordre du tracé.
 *
 * @param parties - Parties du tracé par zone.
 * @returns Identifiants de zone sans doublon.
 */
function zonesDistinctes(parties: readonly PartieZone[]): readonly string[] {
  const ids: string[] = [];
  for (const partie of parties) {
    if (partie.zoneId !== null && !ids.includes(partie.zoneId)) {
      ids.push(partie.zoneId);
    }
  }
  return Object.freeze(ids);
}

/**
 * Résout, pour chaque sentier traversé, sa zone principale et toutes les
 * zones que son tracé traverse, ainsi que le nom des zones.
 *
 * @param passages - Passages du trajet.
 * @param sentiersParId - Sentiers par id.
 * @param zonesMeteo - Zones du découpage courant.
 * @param obtenirGrapheEnMemoire - Graphe en mémoire (découpage déjà fait).
 * @returns Zones du trajet.
 */
export function resoudreZonesParSentier(
  passages: readonly PassageTrajet[],
  sentiersParId: ReadonlyMap<string, SentierStocke>,
  zonesMeteo: readonly ZoneMeteo[] = [],
  obtenirGrapheEnMemoire?: () => GrapheSentiersEnMemoire | null,
): ZonesDuTrajet {
  const nomsZone = new Map(zonesMeteo.map((z) => [z.identifiant, z.nom]));
  const zoneParSentier = new Map<string, string>();
  const zonesTraverseesParSentier = new Map<string, readonly string[]>();
  const partiesParSentier = new Map<string, readonly TronconParZone[]>();
  const retenir = (sentierId: string, parties: readonly PartieZone[]): void => {
    const z = zonePrincipale(parties);
    if (z) {
      zoneParSentier.set(sentierId, z);
      zonesTraverseesParSentier.set(sentierId, zonesDistinctes(parties));
    }
  };

  for (const p of passages) {
    if (partiesParSentier.has(p.sentierId) || zonesMeteo.length === 0) {
      continue;
    }
    const coords = (sentiersParId.get(p.sentierId)?.trace.coordinates ?? []) as readonly (readonly [
      number,
      number,
      number,
    ])[];
    const points = coords.map(([lon, lat, alt]) => ({
      longitude: lon,
      latitude: lat,
      altitude: alt,
    }));
    if (points.length >= 2) {
      const parties = decouperAreteParZones({
        points,
        zones: zonesMeteo,
      }).parties;
      partiesParSentier.set(p.sentierId, parties);
      retenir(p.sentierId, parties);
    }
  }

  for (const arete of obtenirGrapheEnMemoire?.()?.aretes ?? []) {
    if (!partiesParSentier.has(arete.sentierId)) {
      retenir(arete.sentierId, arete.tronconsParZone);
    }
  }

  return {
    zoneParSentier,
    zonesTraverseesParSentier,
    nomsZone,
    partiesParSentier,
  };
}

/**
 * Zones traversées par un trajet, dans l'ordre des passages, sans doublon.
 *
 * @param passages - Passages du trajet.
 * @param zones - Zones du trajet.
 * @returns Identifiants de zone.
 */
export function zonesTraverseesTrajet(
  passages: readonly PassageTrajet[],
  zones: Readonly<ZonesDuTrajet>,
): readonly string[] {
  const ids: string[] = [];
  for (const p of passages) {
    const duSentier = zones.zonesTraverseesParSentier.get(p.sentierId) ?? [];
    const ordre = p.sens === SENS_PASSAGE_RETOUR ? [...duSentier].reverse() : duSentier;
    for (const z of ordre) {
      if (!ids.includes(z)) {
        ids.push(z);
      }
    }
  }
  return Object.freeze(ids);
}
