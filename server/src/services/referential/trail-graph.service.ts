/**
 * [SRV-SVC-017] Service de graphe des sentiers et découpage par zone météo en
 * mémoire (`SPEC-REF-01`, `SPEC-REF-06`, `SPEC-METEO-02`, `ADR-002`, `ADR-007`) :
 * construction au démarrage à partir du dépôt référentiel, conservation en
 * mémoire jusqu'au redémarrage, et rattachement des informations d'état
 * externes avec journalisation des références sans correspondance.
 *
 * @packageDocumentation
 */
import type { PointAltitude } from "../../domain/geo/index.js";
import {
  decouperAreteParZones,
  type Point3D,
  type TronconParZone,
  type ZoneMeteo,
} from "../../domain/meteo/index.js";
import {
  rattacherDonneesExternes,
  type ElementReferentielRattache,
  type InformationEtatExterne,
  type ResultatRattachementExterne,
} from "../../domain/referential/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type {
  DepotReferentiel,
  JonctionStockee,
  ParcoursPiloteStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";

/** Dépendances injectées du service de graphe des sentiers. */
export interface DependancesServiceGrapheSentiers {
  /** Dépôt de lecture des référentiels. */
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    | "listerSentiers"
    | "listerJonctions"
    | "listerSpots"
    | "listerParcoursPilotes"
  >;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Découpage météo actif pour précalculer les tronçons par zone. */
  readonly zonesMeteo?: readonly ZoneMeteo[];
}

/** Arête orientée du graphe (sentier entre deux nœuds avec tronçons météo). */
export interface AreteGraphe {
  /** Identifiant unique de l'arête. */
  readonly id: string;
  /** Identifiant du sentier porteur. */
  readonly sentierId: string;
  /** Nœud de départ. */
  readonly noeudDepartId: string;
  /** Nœud d'arrivée. */
  readonly noeudArriveeId: string;
  /** Cotation officielle du sentier. */
  readonly cotationOfficielle: string;
  /** Longueur de l'arête (m). */
  readonly longueurMetres: number;
  /** Dénivelé positif (m). */
  readonly denivelePositifM: number;
  /** Dénivelé négatif (m). */
  readonly deniveleNegatifM: number;
  /** Tronçons découpés par zone météo (`ADR-007` point 12). */
  readonly tronconsParZone: readonly TronconParZone[];
}

/** Graphe des sentiers conservé en mémoire jusqu'au prochain démarrage. */
export interface GrapheSentiersEnMemoire {
  /** Instant de construction. */
  readonly construitLe: Date;
  /** Nœuds indexés par identifiant (jonctions + extrémités). */
  readonly noeuds: ReadonlyMap<string, PointAltitude>;
  /** Arêtes du graphe. */
  readonly aretes: readonly AreteGraphe[];
  /** Liste d'adjacence par identifiant de nœud. */
  readonly adjacence: ReadonlyMap<string, readonly AreteGraphe[]>;
  /** Sentiers du référentiel chargés. */
  readonly sentiers: readonly SentierStocke[];
  /** Parcours pilotes chargés. */
  readonly parcoursPilotes: readonly ParcoursPiloteStocke[];
}

/** Entrée de rattachement des informations d'état externes (`SPEC-REF-06`). */
export interface EntreeTraitementEtatExterne {
  /** Code de la source externe. */
  readonly sourceId?: string;
  /** Informations d'état reçues de la source. */
  readonly informations?: readonly InformationEtatExterne[];
  /** Synonyme de `informations`. */
  readonly lotInformations?: readonly InformationEtatExterne[];
  /** Instant explicite éventuel (sinon lu depuis `horloge`). */
  readonly instant?: Date;
}

/** API publique du service de graphe des sentiers (`SRV-SVC-017`). */
export interface ServiceGrapheSentiers {
  /** Construit (ou reconstruit) le graphe et le découpage zonal en mémoire. */
  readonly construire: () => Promise<GrapheSentiersEnMemoire>;
  /** Renvoie le graphe actuellement en mémoire, ou `null` avant construction. */
  readonly obtenirGraphe: () => GrapheSentiersEnMemoire | null;
  /** Rattache les informations d'état externes et journalise les orphelines. */
  readonly traiterInformationsEtatExternes: (
    entree: Readonly<EntreeTraitementEtatExterne>,
  ) => Promise<ResultatRattachementExterne>;
  /** Alias de `traiterInformationsEtatExternes`. */
  readonly rattacherInformationsEtat: (
    entree: Readonly<EntreeTraitementEtatExterne>,
  ) => Promise<ResultatRattachementExterne>;
}

/** Convertit un sentier stocké en point d'entrée de découpage zonal. */
function sentierVersPoints3D(sentier: SentierStocke): readonly Point3D[] {
  const coords = sentier.trace.coordinates as readonly (readonly [
    number,
    number,
    number,
  ])[];
  return coords.map(([longitude, latitude, altitude]) => ({
    longitude,
    latitude,
    altitude,
  }));
}

/** Construit la liste des nœuds à partir des jonctions et extrémités de sentiers. */
function construireNoeuds(
  jonctions: readonly JonctionStockee[],
  sentiers: readonly SentierStocke[],
): ReadonlyMap<string, PointAltitude> {
  const noeuds = new Map<string, PointAltitude>();
  for (const j of jonctions) {
    const [lon, lat, alt] = j.position.coordinates;
    noeuds.set(j.id, Object.freeze({ lon, lat, altitude: alt }));
  }
  for (const s of sentiers) {
    const premier = s.trace.coordinates[0];
    const dernier = s.trace.coordinates[s.trace.coordinates.length - 1];
    if (s.jonctionIds[0] === undefined && premier !== undefined) {
      noeuds.set(
        `${s.id}:depart`,
        Object.freeze({
          lon: premier[0],
          lat: premier[1],
          altitude: premier[2],
        }),
      );
    }
    if (s.jonctionIds[1] === undefined && dernier !== undefined) {
      noeuds.set(
        `${s.id}:arrivee`,
        Object.freeze({
          lon: dernier[0],
          lat: dernier[1],
          altitude: dernier[2],
        }),
      );
    }
  }
  return noeuds;
}

/** Construit les arêtes avec découpage zonal en mémoire. */
function construireAretes(
  sentiers: readonly SentierStocke[],
  zonesMeteo: readonly ZoneMeteo[],
): {
  readonly aretes: readonly AreteGraphe[];
  readonly adjacence: ReadonlyMap<string, readonly AreteGraphe[]>;
} {
  const aretes: AreteGraphe[] = [];
  const adj = new Map<string, AreteGraphe[]>();
  for (const s of sentiers) {
    const noeudDepartId = s.jonctionIds[0] ?? `${s.id}:depart`;
    const noeudArriveeId =
      s.jonctionIds.length >= 2
        ? (s.jonctionIds[s.jonctionIds.length - 1] ?? `${s.id}:arrivee`)
        : `${s.id}:arrivee`;
    const points = sentierVersPoints3D(s);
    const troncons =
      points.length >= 2 && zonesMeteo.length > 0
        ? decouperAreteParZones({ points, zones: zonesMeteo }).parties
        : [];
    const arete: AreteGraphe = Object.freeze({
      id: s.id,
      sentierId: s.id,
      noeudDepartId,
      noeudArriveeId,
      cotationOfficielle: s.cotationOfficielle,
      longueurMetres: s.longueurMetres,
      denivelePositifM: s.denivelePositifM,
      deniveleNegatifM: s.deniveleNegatifM,
      tronconsParZone: Object.freeze([...troncons]),
    });
    aretes.push(arete);
    const liste = adj.get(noeudDepartId) ?? [];
    liste.push(arete);
    adj.set(noeudDepartId, liste);
  }
  const adjacenceFigee = new Map<string, readonly AreteGraphe[]>();
  for (const [k, v] of adj) adjacenceFigee.set(k, Object.freeze(v));
  return { aretes: Object.freeze(aretes), adjacence: adjacenceFigee };
}

/** Détecte si une information d'état externe correspond à au moins un sentier. */
function infoCorrespondASentier(
  info: InformationEtatExterne,
  elements: readonly ElementReferentielRattache[],
): boolean {
  const ids = new Set(elements.map((e) => e.id));
  for (const sid of info.sentierIds ?? []) {
    if (ids.has(sid)) {
      return true;
    }
  }
  if (typeof info.externalRef === "string") {
    const ref = info.externalRef;
    return elements.some(
      (e) => e.id === ref || (e.aliases ?? []).includes(ref),
    );
  }
  return false;
}

/**
 * Fabrique le service de graphe des sentiers et découpage zonal en mémoire (`SRV-SVC-017`).
 *
 * @param dependances - Dépôt référentiel, horloge, journaliseur et zones météo.
 * @returns Instance du service de graphe.
 */
export function creerServiceGrapheSentiers(
  dependances: DependancesServiceGrapheSentiers,
): ServiceGrapheSentiers {
  let grapheEnMemoire: GrapheSentiersEnMemoire | null = null;
  const zonesMeteo = dependances.zonesMeteo ?? [];

  const traiterInformationsEtatExternes = async (
    entree: Readonly<EntreeTraitementEtatExterne>,
  ): Promise<ResultatRattachementExterne> => {
    const instant = entree.instant ?? dependances.horloge.maintenant();
    const sentiers = await dependances.depotReferentiel.listerSentiers();
    const elements = sentiers.map((s) =>
      Object.freeze({
        id: s.id,
        nom: s.nom,
        aliases: Object.freeze(s.alias.map((a) => a.alias)),
      }),
    );
    const infos = entree.informations ?? entree.lotInformations ?? [];
    const resultat = rattacherDonneesExternes({
      sentiers: elements,
      informationsEtat: infos,
      instant,
    });
    const sourceId = entree.sourceId ?? "source-externe";
    for (const info of infos) {
      if (!infoCorrespondASentier(info, elements)) {
        const ref =
          info.externalRef ??
          info.sentierIds?.join(",") ??
          "reference-inconnue";
        dependances.journaliseur?.warn(
          { sourceId, reference: ref },
          `Information externe sans correspondance : ${sourceId} (${ref}).`,
        );
      }
    }
    return resultat;
  };

  return {
    construire: async (): Promise<GrapheSentiersEnMemoire> => {
      const construitLe = dependances.horloge.maintenant();
      const [sentiers, jonctions, parcoursPilotes] = await Promise.all([
        dependances.depotReferentiel.listerSentiers(),
        dependances.depotReferentiel.listerJonctions(),
        dependances.depotReferentiel.listerParcoursPilotes(),
      ]);
      const noeuds = construireNoeuds(jonctions, sentiers);
      const { aretes, adjacence } = construireAretes(sentiers, zonesMeteo);
      grapheEnMemoire = Object.freeze({
        construitLe,
        noeuds,
        aretes,
        adjacence,
        sentiers,
        parcoursPilotes,
      });
      return grapheEnMemoire;
    },
    obtenirGraphe: (): GrapheSentiersEnMemoire | null => grapheEnMemoire,
    traiterInformationsEtatExternes,
    rattacherInformationsEtat: traiterInformationsEtatExternes,
  };
}
