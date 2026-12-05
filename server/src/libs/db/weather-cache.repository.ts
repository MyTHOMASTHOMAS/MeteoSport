/** @fileExemption SRV-LIB-013 : cache météo multi-tables (zones, séries, pluies, vigilances, marines, états) */
/**
 * [SRV-LIB-013] Cache daté des données externes et historique des pluies
 * (`SPEC-METEO-01`, `SPEC-METEO-05`, `ADR-002`, `ADR-005`). Aucune règle de
 * fraîcheur : lecture / écriture seule. Instant passé en paramètre (pas de
 * `now()` SQL métier).
 *
 * @packageDocumentation
 */
import type { EtatSentierSignalable } from "@meteosport/shared/constants/trail.constants.js";
import {
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
  type NatureDate,
  type TypeDonneeMeteo,
} from "@meteosport/shared/constants/weather.constants.js";

import type { AccesBdd } from "../../types/database.types.js";
import type {
  CreneauMarinStocke,
  DepotMeteo,
  EtatSentierRecuStocke,
  InfoSansCorrespondance,
  PeriodeLecture,
  PointEauRecu,
  PrevisionHoraireStockee,
  RelevePluieStocke,
  VigilanceStockee,
  ZoneMeteoStockee,
} from "../../types/weather-repository.types.js";

import {
  creerSourceOutageRepository,
  type DepotPannesSources,
} from "./source-outage.repository.js";

/** Dépendances injectées du dépôt cache météo. */
export interface DependancesDepotCacheMeteo {
  /** Accès à la base PostgreSQL / PostGIS. */
  readonly accesBdd: AccesBdd;
}

/** Partie cache du port `DepotMeteo` (hors compteurs de quota). */
export type DepotCacheMeteo = Omit<
  DepotMeteo,
  "lireCompteurAppels" | "incrementerCompteurAppels"
> &
  DepotPannesSources;

/**
 * Nature à enregistrer avec `maj_le` : producteur quand elle n'est pas donnée.
 *
 * @param nature - Nature éventuelle.
 * @returns Nature enregistrée.
 */
function natureOuDefaut(nature: NatureDate | undefined): NatureDate {
  return nature ?? NATURE_DATE_PRODUCTEUR;
}

/**
 * Relit la nature enregistrée avec `maj_le`.
 *
 * @param brute - Valeur de la colonne `nature_date`.
 * @returns Nature typée.
 */
function natureLue(brute: string): NatureDate {
  return brute === NATURE_DATE_RECEPTION
    ? NATURE_DATE_RECEPTION
    : NATURE_DATE_PRODUCTEUR;
}

/**
 * Construit les clauses optionnelles de période `[depuis ; jusqua[`.
 *
 * @param periode - Bornes optionnelles.
 * @param indexDebut - Index SQL du premier paramètre libre.
 * @returns Fragment SQL, valeurs et prochain index.
 */
function clausesPeriode(
  periode: PeriodeLecture | undefined,
  indexDebut: number,
): {
  readonly sql: string;
  readonly valeurs: unknown[];
  readonly suivant: number;
} {
  const valeurs: unknown[] = [];
  const parts: string[] = [];
  let index = indexDebut;
  if (periode?.depuis !== undefined) {
    parts.push(`creneau >= $${index}`);
    valeurs.push(periode.depuis);
    index += 1;
  }
  if (periode?.jusqua !== undefined) {
    parts.push(`creneau < $${index}`);
    valeurs.push(periode.jusqua);
    index += 1;
  }
  return {
    sql: parts.length === 0 ? "" : ` AND ${parts.join(" AND ")}`,
    valeurs,
    suivant: index,
  };
}

/**
 * Crée le dépôt du cache météo et de l'historique des pluies.
 *
 * @functionExemption SRV-LIB-013 : usine regroupant les requêtes lecture/écriture du cache météo multi-tables
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé (hors quotas).
 */
export function creerDepotCacheMeteo(
  dependances: DependancesDepotCacheMeteo,
): DepotCacheMeteo {
  const { accesBdd } = dependances;

  const remplacerZonesMeteo = async (
    zones: readonly ZoneMeteoStockee[],
  ): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      await tx.query(`DELETE FROM zone_meteo`);
      for (const zone of zones) {
        await tx.query(
          `INSERT INTO zone_meteo (
             zone_id, nom, type_zone, emprise, altitude_min, altitude_max
           ) VALUES (
             $1, $2, $3,
             ST_SetSRID(ST_GeomFromGeoJSON($4), 4326),
             $5, $6
           )`,
          [
            zone.zoneId,
            zone.nom,
            zone.typeZone,
            JSON.stringify(zone.emprise),
            zone.altitudeMin,
            zone.altitudeMax,
          ],
        );
      }
    });
  };

  const enregistrerPrevisions = async (
    previsions: readonly PrevisionHoraireStockee[],
  ): Promise<void> => {
    for (const p of previsions) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (
           zone_id, creneau, type_donnee, valeur, source, maj_le, nature_date
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE SET
           valeur = EXCLUDED.valeur,
           source = EXCLUDED.source,
           maj_le = EXCLUDED.maj_le,
           nature_date = EXCLUDED.nature_date`,
        [
          p.zoneId,
          p.creneau,
          p.typeDonnee,
          p.valeur,
          p.source,
          p.majLe,
          natureOuDefaut(p.natureDate),
        ],
      );
    }
  };

  const lirePrevisions = async (
    zoneId: string,
    periode?: PeriodeLecture,
  ): Promise<readonly PrevisionHoraireStockee[]> => {
    const bornes = clausesPeriode(periode, 2);
    const r = await accesBdd.query<{
      zone_id: string;
      creneau: Date;
      type_donnee: string;
      valeur: string | number;
      source: string;
      maj_le: Date;
      nature_date: string;
    }>(
      `SELECT zone_id, creneau, type_donnee, valeur, source, maj_le, nature_date
       FROM serie_meteo
       WHERE zone_id = $1${bornes.sql}
       ORDER BY creneau ASC, type_donnee ASC`,
      [zoneId, ...bornes.valeurs],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          zoneId: l.zone_id,
          creneau: l.creneau,
          typeDonnee: l.type_donnee as TypeDonneeMeteo,
          valeur: Number(l.valeur),
          source: l.source,
          majLe: l.maj_le,
          natureDate: natureLue(l.nature_date),
        }),
      ),
    );
  };

  const remplacerVigilances = async (
    zoneId: string,
    source: string,
    vigilances: readonly VigilanceStockee[],
  ): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      await tx.query(
        `DELETE FROM vigilance WHERE zone_id = $1 AND source = $2`,
        [zoneId, source],
      );
      for (const v of vigilances) {
        await tx.query(
          `INSERT INTO vigilance (
             id, zone_id, niveau, debut, fin, source, maj_le, nature_date
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            v.id,
            v.zoneId,
            v.niveau,
            v.debut,
            v.fin,
            v.source,
            v.majLe,
            natureOuDefaut(v.natureDate),
          ],
        );
      }
    });
  };

  const lireVigilances = async (
    zoneId: string,
  ): Promise<readonly VigilanceStockee[]> => {
    const r = await accesBdd.query<{
      id: string;
      zone_id: string;
      niveau: string;
      debut: Date;
      fin: Date | null;
      source: string;
      maj_le: Date;
      nature_date: string;
    }>(
      `SELECT id, zone_id, niveau, debut, fin, source, maj_le, nature_date
       FROM vigilance WHERE zone_id = $1 ORDER BY debut ASC`,
      [zoneId],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          id: l.id,
          zoneId: l.zone_id,
          niveau: l.niveau,
          debut: l.debut,
          fin: l.fin,
          source: l.source,
          majLe: l.maj_le,
          natureDate: natureLue(l.nature_date),
        }),
      ),
    );
  };

  const enregistrerDonneesMarines = async (
    creneaux: readonly CreneauMarinStocke[],
  ): Promise<void> => {
    for (const c of creneaux) {
      await accesBdd.query(
        `INSERT INTO donnees_marines (
           spot_id, creneau, houle, vent, hauteur_maree, source, maj_le,
           nature_date
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (spot_id, creneau) DO UPDATE SET
           houle = EXCLUDED.houle,
           vent = EXCLUDED.vent,
           hauteur_maree = EXCLUDED.hauteur_maree,
           source = EXCLUDED.source,
           maj_le = EXCLUDED.maj_le,
           nature_date = EXCLUDED.nature_date`,
        [
          c.spotId,
          c.creneau,
          c.houle,
          c.vent,
          c.hauteurMaree,
          c.source,
          c.majLe,
          natureOuDefaut(c.natureDate),
        ],
      );
    }
  };

  const lireDonneesMarines = async (
    spotId: string,
    periode?: PeriodeLecture,
  ): Promise<readonly CreneauMarinStocke[]> => {
    const bornes = clausesPeriode(periode, 2);
    const r = await accesBdd.query<{
      spot_id: string;
      creneau: Date;
      houle: string | number | null;
      vent: string | number | null;
      hauteur_maree: string | number | null;
      source: string;
      maj_le: Date;
      nature_date: string;
    }>(
      `SELECT spot_id, creneau, houle, vent, hauteur_maree, source, maj_le,
              nature_date
       FROM donnees_marines
       WHERE spot_id = $1${bornes.sql}
       ORDER BY creneau ASC`,
      [spotId, ...bornes.valeurs],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          spotId: l.spot_id,
          creneau: l.creneau,
          houle: l.houle === null ? null : Number(l.houle),
          vent: l.vent === null ? null : Number(l.vent),
          hauteurMaree:
            l.hauteur_maree === null ? null : Number(l.hauteur_maree),
          source: l.source,
          majLe: l.maj_le,
          natureDate: natureLue(l.nature_date),
        }),
      ),
    );
  };

  const enregistrerEtatSentier = async (
    etat: EtatSentierRecuStocke,
  ): Promise<void> => {
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le, nature_date)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (sentier_id, source) DO UPDATE SET
         etat = EXCLUDED.etat,
         maj_le = EXCLUDED.maj_le,
         nature_date = EXCLUDED.nature_date`,
      [
        etat.sentierId,
        etat.source,
        etat.etat,
        etat.majLe,
        natureOuDefaut(etat.natureDate),
      ],
    );
  };

  const lireEtatsSentier = async (
    sentierId: string,
  ): Promise<readonly EtatSentierRecuStocke[]> => {
    const r = await accesBdd.query<{
      sentier_id: string;
      source: string;
      etat: string;
      maj_le: Date;
      nature_date: string;
    }>(
      `SELECT sentier_id, source, etat, maj_le, nature_date
       FROM etat_sentier_recu WHERE sentier_id = $1 ORDER BY source ASC`,
      [sentierId],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          sentierId: l.sentier_id,
          source: l.source,
          etat: l.etat as EtatSentierSignalable,
          majLe: l.maj_le,
          natureDate: natureLue(l.nature_date),
        }),
      ),
    );
  };

  const enregistrerRelevesPluie = async (
    releves: readonly RelevePluieStocke[],
  ): Promise<void> => {
    for (const rel of releves) {
      await accesBdd.query(
        `INSERT INTO historique_pluie (
           zone_id, creneau, hauteur, source, maj_le, nature_date
         ) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (zone_id, creneau) DO UPDATE SET
           hauteur = EXCLUDED.hauteur,
           source = EXCLUDED.source,
           maj_le = EXCLUDED.maj_le,
           nature_date = EXCLUDED.nature_date`,
        [
          rel.zoneId,
          rel.creneau,
          rel.hauteur,
          rel.source,
          rel.majLe,
          natureOuDefaut(rel.natureDate),
        ],
      );
    }
  };

  const lireHistoriquePluies = async (
    zoneId: string,
    periode?: PeriodeLecture,
  ): Promise<readonly RelevePluieStocke[]> => {
    const bornes = clausesPeriode(periode, 2);
    const r = await accesBdd.query<{
      zone_id: string;
      creneau: Date;
      hauteur: string | number;
      source: string;
      maj_le: Date;
      nature_date: string;
    }>(
      `SELECT zone_id, creneau, hauteur, source, maj_le, nature_date
       FROM historique_pluie
       WHERE zone_id = $1${bornes.sql}
       ORDER BY creneau ASC`,
      [zoneId, ...bornes.valeurs],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          zoneId: l.zone_id,
          creneau: l.creneau,
          hauteur: Number(l.hauteur),
          source: l.source,
          majLe: l.maj_le,
          natureDate: natureLue(l.nature_date),
        }),
      ),
    );
  };

  const purgerHistoriquePluies = async (avant: Date): Promise<number> => {
    const r = await accesBdd.query(
      `DELETE FROM historique_pluie WHERE creneau < $1`,
      [avant],
    );
    return r.rowCount ?? 0;
  };

  const enregistrerPointsEauSource = async (
    sentierId: string,
    points: readonly PointEauRecu[],
    sourceMajLe: Date,
  ): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      for (const p of points) {
        // Altitude absente : celle du tracé au point le plus proche.
        await tx.query(
          `WITH t AS (SELECT trace FROM sentier WHERE id = $6),
                p AS (SELECT ST_SetSRID(ST_MakePoint($3, $4), 4326) AS g)
           INSERT INTO point_eau (id, position, nom, source_maj_le)
           SELECT $1,
                  ST_SetSRID(ST_MakePoint($3, $4, COALESCE($5::float8,
                    ST_Z(ST_LineInterpolatePoint(t.trace,
                      ST_LineLocatePoint(t.trace, p.g))), 0)), 4326),
                  $2, $7
           FROM t, p
           ON CONFLICT (id) DO UPDATE SET
             position = EXCLUDED.position,
             nom = EXCLUDED.nom,
             source_maj_le = EXCLUDED.source_maj_le`,
          [
            p.id,
            p.nom,
            p.longitude,
            p.latitude,
            p.altitude,
            sentierId,
            sourceMajLe,
          ],
        );
        await tx.query(
          `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [p.id, sentierId],
        );
      }
    });
  };

  const consignerInfoSansCorrespondance = async (
    info: InfoSansCorrespondance,
  ): Promise<void> => {
    await accesBdd.query(
      `INSERT INTO info_sans_correspondance (
         id, source, alias, contenu, recue_le
       ) VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [
        info.id,
        info.source,
        info.alias,
        JSON.stringify(info.contenu),
        info.recueLe,
      ],
    );
  };

  return Object.freeze({
    ...creerSourceOutageRepository({ accesBdd }),
    remplacerZonesMeteo,
    enregistrerPrevisions,
    lirePrevisions,
    remplacerVigilances,
    lireVigilances,
    enregistrerDonneesMarines,
    lireDonneesMarines,
    enregistrerEtatSentier,
    lireEtatsSentier,
    enregistrerRelevesPluie,
    lireHistoriquePluies,
    purgerHistoriquePluies,
    consignerInfoSansCorrespondance,
    enregistrerPointsEauSource,
  });
}
