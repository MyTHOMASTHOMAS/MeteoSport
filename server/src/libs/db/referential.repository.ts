/** @fileExemption SRV-LIB-011 : lectures référentielles multi-entités + géométries PostGIS GeoJSON */
/**
 * [SRV-LIB-011] Lecture des référentiels : sentiers, jonctions, points d'eau,
 * spots, parcours pilotes, critères et alias (`SPEC-REF-01..03`, `SPEC-REF-05`,
 * `ADR-002`, `ADR-007`). Géométries renvoyées en GeoJSON. Aucune règle métier.
 *
 * @packageDocumentation
 */
import type { LigneZ, PointZ } from "@meteosport/shared/types/common.types.js";

import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import { lireInformationsEtatSentierBdd } from "./referential-trail-status.repository.js";
import type {
  ActiviteDesignee,
  AliasSource,
  CritereSecuriteStocke,
  DepotReferentiel,
  EmpriseRecherche,
  JonctionStockee,
  ParcoursPiloteStocke,
  PointEauStocke,
  SentierStocke,
  SpotStocke,
} from "../../types/referential-repository.types.js";

/** Dépendances injectées du dépôt de lecture des référentiels. */
export interface DependancesReferentialRepository {
  /** Accès à la base PostgreSQL / PostGIS. */
  readonly accesBdd: AccesBdd;
  /**
   * Échelle de cotation officielle (injectée pour compatibilité service ;
   * non utilisée ici — validation hors dépôt).
   */
  readonly echelleCotationOfficielle?: readonly string[];
  /**
   * Horloge injectée par certains appelants (`CASE-REF-13`) ; non utilisée
   * ici — la fraîcheur / péremption est décidée hors dépôt.
   */
  readonly horloge?: Horloge;
}

/** Partie lecture du port `DepotReferentiel`. */
export type DepotReferentielLecture = Omit<DepotReferentiel, "ecrireImport">;

/** Forme canonique d'un UUID (clés du MPD). */
const MOTIF_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Indique si un identifiant peut désigner une ligne du référentiel : une
 * référence externe non UUID (`CASE-REF-32`) n'a aucune correspondance.
 *
 * @param id - Identifiant reçu.
 * @returns `true` si l'identifiant a la forme d'un UUID.
 */
function estIdentifiantBase(id: string): boolean {
  return MOTIF_UUID.test(id);
}

/**
 * Analyse un GeoJSON Point renvoyé par PostGIS.
 *
 * @param brut - Texte ou objet GeoJSON.
 * @returns Le point à altitude.
 * @throws {Error} Si la géométrie est illisible.
 */
function parserPointZ(brut: unknown): PointZ {
  const objet = typeof brut === "string" ? (JSON.parse(brut) as unknown) : brut;
  if (
    objet === null ||
    typeof objet !== "object" ||
    (objet as { type?: unknown }).type !== "Point" ||
    !Array.isArray((objet as { coordinates?: unknown }).coordinates)
  ) {
    throw new Error("Géométrie PointZ illisible.");
  }
  const coords = (objet as { coordinates: unknown[] }).coordinates;
  const lon = coords[0];
  const lat = coords[1];
  const alt = coords[2];
  if (
    typeof lon !== "number" ||
    typeof lat !== "number" ||
    typeof alt !== "number"
  ) {
    throw new Error("Coordonnées PointZ invalides.");
  }
  // Gel à l'exécution ; le type partagé (Zod) reste mutable.
  return Object.freeze({
    type: "Point" as const,
    coordinates: Object.freeze([lon, lat, alt]),
  }) as PointZ;
}

function parserSommetZ(c: unknown): [number, number, number] {
  if (!Array.isArray(c) || c.length < 3) {
    throw new Error("Sommet de tracé invalide.");
  }
  const [lon, lat, alt] = c as readonly unknown[];
  if (
    typeof lon !== "number" ||
    typeof lat !== "number" ||
    typeof alt !== "number"
  ) {
    throw new Error("Coordonnées de tracé invalides.");
  }
  return [lon, lat, alt];
}

/**
 * Analyse un GeoJSON LineString renvoyé par PostGIS.
 *
 * @param brut - Texte ou objet GeoJSON.
 * @returns La ligne à altitude.
 * @throws {Error} Si la géométrie est illisible.
 */
function parserLigneZ(brut: unknown): LigneZ {
  const objet = typeof brut === "string" ? (JSON.parse(brut) as unknown) : brut;
  if (
    objet === null ||
    typeof objet !== "object" ||
    (objet as { type?: unknown }).type !== "LineString" ||
    !Array.isArray((objet as { coordinates?: unknown }).coordinates)
  ) {
    throw new Error("Géométrie LineStringZ illisible.");
  }
  const coords = (objet as { coordinates: unknown[] }).coordinates;
  const points = coords.map((c) => parserSommetZ(c));
  // Gel à l'exécution ; le type partagé (Zod) reste mutable.
  return Object.freeze({
    type: "LineString" as const,
    coordinates: Object.freeze(points.map((p) => Object.freeze(p))),
  }) as LigneZ;
}

/**
 * Crée le dépôt de lecture des référentiels.
 *
 * @functionExemption SRV-LIB-011 : usine regroupant les requêtes de lecture référentielle (sentiers, spots, points d'eau, jonctions)
 * @param dependances - Accès BDD et échelle optionnelle.
 * @returns Le dépôt figé (lectures seules).
 */
export function creerReferentialRepository(
  dependances: DependancesReferentialRepository,
): DepotReferentielLecture {
  const { accesBdd } = dependances;

  const lireAliasActivite = async (
    activiteId: string,
  ): Promise<readonly AliasSource[]> => {
    const r = await accesBdd.query<{ source: string; alias: string }>(
      `SELECT source, alias FROM alias_source
       WHERE activite_id = $1 ORDER BY source ASC, alias ASC`,
      [activiteId],
    );
    return Object.freeze(
      r.rows.map((l) => Object.freeze({ source: l.source, alias: l.alias })),
    );
  };

  const lireCriteresSentier = async (
    sentierId: string,
  ): Promise<readonly CritereSecuriteStocke[]> => {
    const r = await accesBdd.query<{
      id: string;
      sensibilite: string;
      condition: unknown;
      zone_id: string | null;
      valide_recette: boolean;
    }>(
      `SELECT id, sensibilite, condition, zone_id, valide_recette
       FROM critere_securite WHERE sentier_id = $1 ORDER BY id ASC`,
      [sentierId],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          id: l.id,
          sensibilite: l.sensibilite,
          condition: l.condition,
          zoneId: l.zone_id,
          isValideRecette: l.valide_recette,
        }),
      ),
    );
  };

  const lireJonctionIdsSentier = async (
    sentierId: string,
  ): Promise<readonly string[]> => {
    const r = await accesBdd.query<{ jonction_id: string }>(
      `SELECT jonction_id FROM jonction_sentier
       WHERE sentier_id = $1 ORDER BY jonction_id ASC`,
      [sentierId],
    );
    return Object.freeze(r.rows.map((l) => l.jonction_id));
  };

  const assemblerSentier = async (ligne: {
    id: string;
    nom: string;
    cotation: string;
    trace_geojson: unknown;
    longueur: string | number;
    denivele_positif: string | number;
    denivele_negatif: string | number;
    maj_le: Date;
    est_panel_pilote: boolean;
  }): Promise<SentierStocke> => {
    const [jonctionIds, criteresSecurite, alias] = await Promise.all([
      lireJonctionIdsSentier(ligne.id),
      lireCriteresSentier(ligne.id),
      lireAliasActivite(ligne.id),
    ]);
    return Object.freeze({
      id: ligne.id,
      nom: ligne.nom,
      cotationOfficielle: ligne.cotation,
      trace: parserLigneZ(ligne.trace_geojson),
      longueurMetres: Number(ligne.longueur),
      denivelePositifM: Number(ligne.denivele_positif),
      deniveleNegatifM: Number(ligne.denivele_negatif),
      majLe: ligne.maj_le,
      estPanelPilote: ligne.est_panel_pilote,
      jonctionIds,
      criteresSecurite,
      alias,
    });
  };

  const sqlSentierBase = `
    SELECT a.id, a.nom, a.maj_le, s.cotation,
           ST_AsGeoJSON(s.trace)::json AS trace_geojson,
           s.longueur, s.denivele_positif, s.denivele_negatif,
           EXISTS (
             SELECT 1 FROM parcours_sentier ps WHERE ps.sentier_id = s.id
           ) AS est_panel_pilote
    FROM sentier s
    INNER JOIN activite a ON a.id = s.id`;

  const lireSentier = async (id: string): Promise<SentierStocke | null> => {
    if (!estIdentifiantBase(id)) {
      return null;
    }
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      cotation: string;
      trace_geojson: unknown;
      longueur: string | number;
      denivele_positif: string | number;
      denivele_negatif: string | number;
      maj_le: Date;
      est_panel_pilote: boolean;
    }>(`${sqlSentierBase} WHERE s.id = $1`, [id]);
    const ligne = r.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return assemblerSentier(ligne);
  };

  const listerSentiers = async (): Promise<readonly SentierStocke[]> => {
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      cotation: string;
      trace_geojson: unknown;
      longueur: string | number;
      denivele_positif: string | number;
      denivele_negatif: string | number;
      maj_le: Date;
      est_panel_pilote: boolean;
    }>(`${sqlSentierBase} ORDER BY a.id ASC`);
    const sentiers: SentierStocke[] = [];
    for (const ligne of r.rows) {
      sentiers.push(await assemblerSentier(ligne));
    }
    return Object.freeze(sentiers);
  };

  const rechercherSentiersParSecteur = async (
    emprise: EmpriseRecherche,
  ): Promise<readonly SentierStocke[]> => {
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      cotation: string;
      trace_geojson: unknown;
      longueur: string | number;
      denivele_positif: string | number;
      denivele_negatif: string | number;
      maj_le: Date;
      est_panel_pilote: boolean;
    }>(
      `${sqlSentierBase}
       WHERE ST_Intersects(
         s.trace,
         ST_MakeEnvelope($1, $2, $3, $4, 4326)
       )
       ORDER BY a.id ASC`,
      [
        emprise.minLongitude,
        emprise.minLatitude,
        emprise.maxLongitude,
        emprise.maxLatitude,
      ],
    );
    const sentiers: SentierStocke[] = [];
    for (const ligne of r.rows) {
      sentiers.push(await assemblerSentier(ligne));
    }
    return Object.freeze(sentiers);
  };

  const listerJonctions = async (): Promise<readonly JonctionStockee[]> => {
    const r = await accesBdd.query<{
      id: string;
      position_geojson: unknown;
    }>(
      `SELECT id, ST_AsGeoJSON(position)::json AS position_geojson
       FROM point_jonction ORDER BY id ASC`,
    );
    const jonctions: JonctionStockee[] = [];
    for (const ligne of r.rows) {
      const liens = await accesBdd.query<{ sentier_id: string }>(
        `SELECT sentier_id FROM jonction_sentier
         WHERE jonction_id = $1 ORDER BY sentier_id ASC`,
        [ligne.id],
      );
      jonctions.push(
        Object.freeze({
          id: ligne.id,
          position: parserPointZ(ligne.position_geojson),
          sentierIds: Object.freeze(liens.rows.map((l) => l.sentier_id)),
        }),
      );
    }
    return Object.freeze(jonctions);
  };

  const listerPointsEau = async (
    sentierId?: string,
  ): Promise<readonly PointEauStocke[]> => {
    const r =
      sentierId === undefined
        ? await accesBdd.query<{
            id: string;
            nom: string | null;
            position_geojson: unknown;
            source_maj_le: Date | null;
          }>(
            `SELECT id, nom, ST_AsGeoJSON(position)::json AS position_geojson,
                    source_maj_le
             FROM point_eau ORDER BY id ASC`,
          )
        : await accesBdd.query<{
            id: string;
            nom: string | null;
            position_geojson: unknown;
            source_maj_le: Date | null;
          }>(
            `SELECT pe.id, pe.nom,
                    ST_AsGeoJSON(pe.position)::json AS position_geojson,
                    pe.source_maj_le
             FROM point_eau pe
             INNER JOIN point_eau_sentier pes ON pes.point_eau_id = pe.id
             WHERE pes.sentier_id = $1
             ORDER BY pe.id ASC`,
            [sentierId],
          );
    const points: PointEauStocke[] = [];
    for (const ligne of r.rows) {
      const liens = await accesBdd.query<{ sentier_id: string }>(
        `SELECT sentier_id FROM point_eau_sentier
         WHERE point_eau_id = $1 ORDER BY sentier_id ASC`,
        [ligne.id],
      );
      points.push(
        Object.freeze({
          id: ligne.id,
          nom: ligne.nom,
          position: parserPointZ(ligne.position_geojson),
          sourceMajLe: ligne.source_maj_le?.toISOString() ?? null,
          sentierIds: Object.freeze(liens.rows.map((l) => l.sentier_id)),
        }),
      );
    }
    return Object.freeze(points);
  };

  const assemblerSpot = async (ligne: {
    id: string;
    nom: string;
    position_geojson: unknown;
    commune: string | null;
    secteur_pluie_zone_id: string | null;
    maj_le: Date;
  }): Promise<SpotStocke> => {
    const alias = await lireAliasActivite(ligne.id);
    return Object.freeze({
      id: ligne.id,
      nom: ligne.nom,
      position: parserPointZ(ligne.position_geojson),
      commune: ligne.commune,
      secteurPluieZoneId: ligne.secteur_pluie_zone_id,
      majLe: ligne.maj_le,
      alias,
    });
  };

  const sqlSpot = `
    SELECT a.id, a.nom, a.maj_le, sp.commune, sp.secteur_pluie_zone_id,
           ST_AsGeoJSON(sp.position)::json AS position_geojson
    FROM spot_peche sp
    INNER JOIN activite a ON a.id = sp.id`;

  const lireSpot = async (id: string): Promise<SpotStocke | null> => {
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      position_geojson: unknown;
      commune: string | null;
      secteur_pluie_zone_id: string | null;
      maj_le: Date;
    }>(`${sqlSpot} WHERE sp.id = $1`, [id]);
    const ligne = r.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return assemblerSpot(ligne);
  };

  const listerSpots = async (): Promise<readonly SpotStocke[]> => {
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      position_geojson: unknown;
      commune: string | null;
      secteur_pluie_zone_id: string | null;
      maj_le: Date;
    }>(`${sqlSpot} ORDER BY a.id ASC`);
    const spots: SpotStocke[] = [];
    for (const ligne of r.rows) {
      spots.push(await assemblerSpot(ligne));
    }
    return Object.freeze(spots);
  };

  const lireParcoursPilote = async (
    id: string,
  ): Promise<ParcoursPiloteStocke | null> => {
    const r = await accesBdd.query<{ id: string; nom: string }>(
      `SELECT id, nom FROM parcours_pilote WHERE id = $1`,
      [id],
    );
    const ligne = r.rows[0];
    if (ligne === undefined) {
      return null;
    }
    const liens = await accesBdd.query<{ sentier_id: string }>(
      `SELECT sentier_id FROM parcours_sentier
       WHERE parcours_id = $1 ORDER BY ordre ASC`,
      [id],
    );
    return Object.freeze({
      id: ligne.id,
      nom: ligne.nom,
      sentierIds: Object.freeze(liens.rows.map((l) => l.sentier_id)),
    });
  };

  const listerParcoursPilotes = async (): Promise<
    readonly ParcoursPiloteStocke[]
  > => {
    const r = await accesBdd.query<{ id: string; nom: string }>(
      `SELECT id, nom FROM parcours_pilote ORDER BY id ASC`,
    );
    const parcours: ParcoursPiloteStocke[] = [];
    for (const ligne of r.rows) {
      const lu = await lireParcoursPilote(ligne.id);
      if (lu !== null) {
        parcours.push(lu);
      }
    }
    return Object.freeze(parcours);
  };

  const resoudreAlias = async (
    alias: AliasSource,
  ): Promise<ActiviteDesignee | null> => {
    const r = await accesBdd.query<{
      activite_id: string;
      type_activite: string;
    }>(
      `SELECT als.activite_id, a.type_activite
       FROM alias_source als
       INNER JOIN activite a ON a.id = als.activite_id
       WHERE als.source = $1 AND als.alias = $2`,
      [alias.source, alias.alias],
    );
    const ligne = r.rows[0];
    if (ligne === undefined) {
      return null;
    }
    if (
      ligne.type_activite !== "sentier" &&
      ligne.type_activite !== "spot_peche"
    ) {
      return null;
    }
    return Object.freeze({
      activiteId: ligne.activite_id,
      typeActivite: ligne.type_activite,
    });
  };

  const lireInformationsEtatSentier = (sentierId: string) =>
    lireInformationsEtatSentierBdd(accesBdd, sentierId);

  return Object.freeze({
    lireSentier,
    listerSentiers,
    rechercherSentiersParSecteur,
    listerJonctions,
    listerPointsEau,
    lireSpot,
    listerSpots,
    lireParcoursPilote,
    listerParcoursPilotes,
    resoudreAlias,
    lireInformationsEtatSentier,
  });
}
