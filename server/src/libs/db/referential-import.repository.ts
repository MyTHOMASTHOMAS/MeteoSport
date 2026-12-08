/** @fileExemption SRV-LIB-012 : écriture transactionnelle multi-entités référentielles (upsert + retraits) */
/**
 * [SRV-LIB-012] Écriture transactionnelle d'un import de référentiels :
 * ajouts, mises à jour in-place (conservation forçages / alertes), retraits
 * (`SPEC-REF-04`, `ADR-002`, `ADR-007`). Aucune règle de cohérence métier.
 *
 * @packageDocumentation
 */
import type { LigneZ, PointZ } from "@meteosport/shared/types/common.types.js";

import { genererUuidStable } from "../crypto/uuid.lib.js";
import type {
  AccesBdd,
  ExecuteurRequetes,
} from "../../types/database.types.js";
import type {
  AliasSource,
  BilanEcritureImport,
  CritereSecuriteStocke,
  DepotReferentiel,
  JonctionStockee,
  LotImportReferentiel,
  ParcoursPiloteStocke,
  PointEauStocke,
  SentierAEcrire,
  SpotStocke,
} from "../../types/referential-repository.types.js";

/** Dépendances injectées du dépôt d'import. */
export interface DependancesReferentialImportRepository {
  /** Accès à la base PostgreSQL / PostGIS. */
  readonly accesBdd: AccesBdd;
}

/** Partie écriture du port `DepotReferentiel`. */
export type DepotReferentielImport = Pick<DepotReferentiel, "ecrireImport">;

/**
 * Sérialise une géométrie GeoJSON pour `ST_SetSRID(ST_GeomFromGeoJSON(…), 4326)`.
 * Le SRID doit être posé explicitement : `ST_GeomFromGeoJSON` renvoie SRID 0,
 * incompatible avec les colonnes typées `geometry(…, 4326)` du MPD.
 *
 * @param geometrie - Point ou ligne à altitude.
 * @returns Texte JSON.
 */
function geoJsonTexte(geometrie: PointZ | LigneZ): string {
  return JSON.stringify(geometrie);
}

/** Expression SQL : géométrie WGS 84 depuis un paramètre GeoJSON. */
const GEOM_4326 = "ST_SetSRID(ST_GeomFromGeoJSON($PARAM), 4326)";

/**
 * Remplace le marqueur `$PARAM` d'une expression géométrique par `$n`.
 *
 * @param index - Index du paramètre SQL (1-based).
 * @returns Fragment SQL prêt à injecter.
 */
function geomDepuisParam(index: number): string {
  return GEOM_4326.replace("$PARAM", `$${String(index)}`);
}

/**
 * Indique si une activité existe déjà.
 *
 * @param tx - Exécuteur transactionnel.
 * @param id - Identifiant.
 * @returns `true` si présente.
 */
async function activiteExiste(
  tx: ExecuteurRequetes,
  id: string,
): Promise<boolean> {
  const r = await tx.query<{ id: string }>(
    `SELECT id FROM activite WHERE id = $1`,
    [id],
  );
  return r.rows[0] !== undefined;
}

/**
 * Remplace les alias d'une activité.
 *
 * @param tx - Exécuteur.
 * @param activiteId - Activité cible.
 * @param alias - Nouveaux alias.
 */
async function ecrireAlias(
  tx: ExecuteurRequetes,
  activiteId: string,
  alias: readonly AliasSource[],
): Promise<void> {
  await tx.query(`DELETE FROM alias_source WHERE activite_id = $1`, [
    activiteId,
  ]);
  for (const a of alias) {
    await tx.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES ($1, $2, $3, $4, NULL, $5, $6)
       ON CONFLICT (code_source) DO NOTHING`,
      [
        a.source,
        "Source externe importée",
        "Alias référentiel",
        "À l'import",
        "Non précisée",
        "Déclarée lors de l'import référentiel",
      ],
    );
    await tx.query(
      `INSERT INTO alias_source (source, alias, activite_id)
       VALUES ($1, $2, $3)`,
      [a.source, a.alias, activiteId],
    );
  }
}

/**
 * Remplace les critères de sécurité d'un sentier.
 *
 * @param tx - Exécuteur.
 * @param sentierId - Sentier cible.
 * @param criteres - Nouveaux critères.
 */
async function ecrireCriteres(
  tx: ExecuteurRequetes,
  sentierId: string,
  criteres: readonly CritereSecuriteStocke[],
): Promise<void> {
  await tx.query(`DELETE FROM critere_securite WHERE sentier_id = $1`, [
    sentierId,
  ]);
  for (const c of criteres) {
    await tx.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, $6)`,
      [
        c.id,
        sentierId,
        c.sensibilite,
        JSON.stringify(c.condition),
        c.zoneId,
        c.isValideRecette,
      ],
    );
  }
}

/**
 * Upsert d'un sentier (activité + géométrie + liens + critères + alias).
 *
 * @param tx - Exécuteur.
 * @param sentier - Sentier à écrire.
 * @returns `"ajout"` ou `"maj"`.
 */
async function upsertSentier(
  tx: ExecuteurRequetes,
  sentier: SentierAEcrire,
): Promise<"ajout" | "maj"> {
  const existe = await activiteExiste(tx, sentier.id);
  if (!existe) {
    await tx.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', $2, $3)`,
      [sentier.id, sentier.nom, sentier.majLe],
    );
    await tx.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur,
         denivele_positif, denivele_negatif
       ) VALUES (
         $1, 'sentier', $2, ${geomDepuisParam(3)}, $4, $5, $6
       )`,
      [
        sentier.id,
        sentier.cotationOfficielle,
        geoJsonTexte(sentier.trace),
        sentier.longueurMetres,
        sentier.denivelePositifM,
        sentier.deniveleNegatifM,
      ],
    );
  } else {
    await tx.query(`UPDATE activite SET nom = $2, maj_le = $3 WHERE id = $1`, [
      sentier.id,
      sentier.nom,
      sentier.majLe,
    ]);
    await tx.query(
      `UPDATE sentier SET
         cotation = $2,
         trace = ${geomDepuisParam(3)},
         longueur = $4,
         denivele_positif = $5,
         denivele_negatif = $6
       WHERE id = $1`,
      [
        sentier.id,
        sentier.cotationOfficielle,
        geoJsonTexte(sentier.trace),
        sentier.longueurMetres,
        sentier.denivelePositifM,
        sentier.deniveleNegatifM,
      ],
    );
  }
  await ecrireCriteres(tx, sentier.id, sentier.criteresSecurite);
  await ecrireAlias(tx, sentier.id, sentier.alias);
  return existe ? "maj" : "ajout";
}

/**
 * Synchronise les liens jonction ↔ sentier à partir du sentier (après
 * création des deux côtés pour respecter les FK).
 *
 * @param tx - Exécuteur.
 * @param sentier - Sentier dont les jonctions sont à lier.
 */
async function lierJonctionsSentier(
  tx: ExecuteurRequetes,
  sentier: SentierAEcrire,
): Promise<void> {
  await tx.query(`DELETE FROM jonction_sentier WHERE sentier_id = $1`, [
    sentier.id,
  ]);
  for (const jonctionId of sentier.jonctionIds) {
    await tx.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [jonctionId, sentier.id],
    );
  }
}

/**
 * Upsert d'une jonction et de ses liens sentiers.
 *
 * @param tx - Exécuteur.
 * @param jonction - Jonction à écrire.
 * @returns `"ajout"` ou `"maj"`.
 */
async function upsertJonction(
  tx: ExecuteurRequetes,
  jonction: JonctionStockee,
): Promise<"ajout" | "maj"> {
  const r = await tx.query<{ id: string }>(
    `SELECT id FROM point_jonction WHERE id = $1`,
    [jonction.id],
  );
  const existe = r.rows[0] !== undefined;
  if (!existe) {
    await tx.query(
      `INSERT INTO point_jonction (id, position)
       VALUES ($1, ${geomDepuisParam(2)})`,
      [jonction.id, geoJsonTexte(jonction.position)],
    );
  } else {
    await tx.query(
      `UPDATE point_jonction SET position = ${geomDepuisParam(2)}
       WHERE id = $1`,
      [jonction.id, geoJsonTexte(jonction.position)],
    );
  }
  return existe ? "maj" : "ajout";
}

/**
 * Synchronise les liens jonction ↔ sentier à partir de la jonction
 * (remplacement intégral pour éviter les liens obsolètes).
 *
 * @param tx - Exécuteur.
 * @param jonction - Jonction dont les sentiers sont à lier.
 */
async function lierSentiersJonction(
  tx: ExecuteurRequetes,
  jonction: JonctionStockee,
): Promise<void> {
  await tx.query(`DELETE FROM jonction_sentier WHERE jonction_id = $1`, [
    jonction.id,
  ]);
  for (const sentierId of jonction.sentierIds) {
    await tx.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [jonction.id, sentierId],
    );
  }
}

/**
 * Upsert d'un point d'eau et de ses liens sentiers.
 *
 * @param tx - Exécuteur.
 * @param point - Point d'eau à écrire.
 * @returns `"ajout"` ou `"maj"`.
 */
async function upsertPointEau(
  tx: ExecuteurRequetes,
  point: PointEauStocke,
): Promise<"ajout" | "maj"> {
  const r = await tx.query<{ id: string }>(
    `SELECT id FROM point_eau WHERE id = $1`,
    [point.id],
  );
  const existe = r.rows[0] !== undefined;
  if (!existe) {
    await tx.query(
      `INSERT INTO point_eau (id, position, nom, source_maj_le)
       VALUES ($1, ${geomDepuisParam(2)}, $3, $4::timestamptz)`,
      [point.id, geoJsonTexte(point.position), point.nom, point.sourceMajLe],
    );
  } else {
    await tx.query(
      `UPDATE point_eau SET
         position = ${geomDepuisParam(2)},
         nom = $3,
         source_maj_le = $4::timestamptz
       WHERE id = $1`,
      [point.id, geoJsonTexte(point.position), point.nom, point.sourceMajLe],
    );
  }
  await tx.query(`DELETE FROM point_eau_sentier WHERE point_eau_id = $1`, [
    point.id,
  ]);
  for (const sentierId of point.sentierIds) {
    await tx.query(
      `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
       VALUES ($1, $2)`,
      [point.id, sentierId],
    );
  }
  return existe ? "maj" : "ajout";
}

/**
 * Upsert d'un spot (activité + position + alias).
 *
 * @param tx - Exécuteur.
 * @param spot - Spot à écrire.
 * @returns `"ajout"` ou `"maj"`.
 */
async function upsertSpot(
  tx: ExecuteurRequetes,
  spot: SpotStocke,
): Promise<"ajout" | "maj"> {
  const existe = await activiteExiste(tx, spot.id);
  if (!existe) {
    await tx.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'spot_peche', $2, $3)`,
      [spot.id, spot.nom, spot.majLe],
    );
    await tx.query(
      `INSERT INTO spot_peche (
         id, type_activite, position, commune, secteur_pluie_zone_id
       ) VALUES ($1, 'spot_peche', ${geomDepuisParam(2)}, $3, $4)`,
      [
        spot.id,
        geoJsonTexte(spot.position),
        spot.commune,
        spot.secteurPluieZoneId,
      ],
    );
  } else {
    await tx.query(`UPDATE activite SET nom = $2, maj_le = $3 WHERE id = $1`, [
      spot.id,
      spot.nom,
      spot.majLe,
    ]);
    await tx.query(
      `UPDATE spot_peche SET
         position = ${geomDepuisParam(2)},
         commune = $3,
         secteur_pluie_zone_id = $4
       WHERE id = $1`,
      [
        spot.id,
        geoJsonTexte(spot.position),
        spot.commune,
        spot.secteurPluieZoneId,
      ],
    );
  }
  await ecrireAlias(tx, spot.id, spot.alias);
  return existe ? "maj" : "ajout";
}

/**
 * Upsert d'un parcours pilote et de sa composition ordonnée.
 *
 * @param tx - Exécuteur.
 * @param parcours - Parcours à écrire.
 * @returns `"ajout"` ou `"maj"`.
 */
async function upsertParcours(
  tx: ExecuteurRequetes,
  parcours: ParcoursPiloteStocke,
): Promise<"ajout" | "maj"> {
  const r = await tx.query<{ id: string }>(
    `SELECT id FROM parcours_pilote WHERE id = $1`,
    [parcours.id],
  );
  const existe = r.rows[0] !== undefined;
  if (!existe) {
    await tx.query(`INSERT INTO parcours_pilote (id, nom) VALUES ($1, $2)`, [
      parcours.id,
      parcours.nom,
    ]);
  } else {
    await tx.query(`UPDATE parcours_pilote SET nom = $2 WHERE id = $1`, [
      parcours.id,
      parcours.nom,
    ]);
  }
  await tx.query(`DELETE FROM parcours_sentier WHERE parcours_id = $1`, [
    parcours.id,
  ]);
  for (let i = 0; i < parcours.sentierIds.length; i += 1) {
    const sentierId = parcours.sentierIds[i];
    if (sentierId === undefined) {
      continue;
    }
    await tx.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES ($1, $2, $3)`,
      [parcours.id, i + 1, sentierId],
    );
  }
  return existe ? "maj" : "ajout";
}

/**
 * Applique un retrait d'élément (forçages / alertes non touchés tant que
 * l'activité sentier/spot n'est pas effacée — suppression des liens seuls
 * pour sentier/spot afin de conserver les rattachements `ADR-002`).
 *
 * @param tx - Exécuteur.
 * @param type - Nature de l'élément.
 * @param id - Identifiant.
 */
async function appliquerRetrait(
  tx: ExecuteurRequetes,
  type: LotImportReferentiel["retraits"][number]["type"],
  id: string,
): Promise<void> {
  if (type === "jonction") {
    await tx.query(`DELETE FROM point_jonction WHERE id = $1`, [id]);
    return;
  }
  if (type === "point_eau") {
    await tx.query(`DELETE FROM point_eau WHERE id = $1`, [id]);
    return;
  }
  if (type === "parcours") {
    await tx.query(`DELETE FROM parcours_pilote WHERE id = $1`, [id]);
    return;
  }
  if (type === "sentier") {
    await tx.query(`DELETE FROM critere_securite WHERE sentier_id = $1`, [id]);
    await tx.query(`DELETE FROM alias_source WHERE activite_id = $1`, [id]);
    await tx.query(`DELETE FROM jonction_sentier WHERE sentier_id = $1`, [id]);
    await tx.query(`DELETE FROM point_eau_sentier WHERE sentier_id = $1`, [id]);
    await tx.query(`DELETE FROM parcours_sentier WHERE sentier_id = $1`, [id]);
    await tx.query(`DELETE FROM etat_sentier_recu WHERE sentier_id = $1`, [id]);
    // Forçages et alertes conservés : on ne supprime ni sentier ni activité.
    return;
  }
  // Spot : conservation des alertes rattachées → pas de DELETE activite/spot.
  if (type === "spot") {
    await tx.query(`DELETE FROM alias_source WHERE activite_id = $1`, [id]);
  }
}

async function appliquerUpserts<T extends { readonly id: string }>(
  tx: ExecuteurRequetes,
  params: {
    readonly elements: readonly T[];
    readonly fn: (tx: ExecuteurRequetes, item: T) => Promise<"ajout" | "maj">;
    readonly ajouts: string[];
    readonly misesAJour: string[];
  },
): Promise<void> {
  for (const element of params.elements) {
    const issue = await params.fn(tx, element);
    (issue === "ajout" ? params.ajouts : params.misesAJour).push(element.id);
  }
}

async function executerLotTransaction(
  tx: ExecuteurRequetes,
  lot: LotImportReferentiel,
): Promise<BilanEcritureImport> {
  const ajouts: string[] = [];
  const misesAJour: string[] = [];
  const retraits: string[] = [];

  await appliquerUpserts(tx, {
    elements: lot.sentiers,
    fn: upsertSentier,
    ajouts,
    misesAJour,
  });
  await appliquerUpserts(tx, {
    elements: lot.jonctions,
    fn: upsertJonction,
    ajouts,
    misesAJour,
  });
  for (const jonction of lot.jonctions) {
    await lierSentiersJonction(tx, jonction);
  }
  for (const sentier of lot.sentiers) {
    await lierJonctionsSentier(tx, sentier);
  }
  await appliquerUpserts(tx, {
    elements: lot.pointsEau,
    fn: upsertPointEau,
    ajouts,
    misesAJour,
  });
  await appliquerUpserts(tx, {
    elements: lot.spots,
    fn: upsertSpot,
    ajouts,
    misesAJour,
  });
  await appliquerUpserts(tx, {
    elements: lot.parcours,
    fn: upsertParcours,
    ajouts,
    misesAJour,
  });
  for (const retrait of lot.retraits) {
    await appliquerRetrait(tx, retrait.type, retrait.id);
    retraits.push(retrait.id);
  }

  return Object.freeze({
    ajouts: Object.freeze(ajouts),
    misesAJour: Object.freeze(misesAJour),
    retraits: Object.freeze(retraits),
  });
}

/** Forme canonique d'un UUID (identifiants déjà conformes au MPD). */
const MOTIF_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Convertit les identifiants lisibles du fichier d'import (`possession-mafate`,
 * `j-01`…) en UUID stables, type des clés du MPD. Un même identifiant donne
 * toujours le même UUID : un nouvel import met à jour au lieu de dupliquer.
 * Un identifiant déjà UUID est conservé.
 */
function creerConvertisseurIds(): {
  readonly versBase: (id: string) => string;
  readonly versFichier: (id: string) => string;
} {
  const correspondances = new Map<string, string>();
  const versBase = (id: string): string => {
    const uuid = MOTIF_UUID.test(id)
      ? id
      : genererUuidStable(`referentiel:${id}`);
    correspondances.set(uuid, id);
    return uuid;
  };
  const versFichier = (id: string): string => correspondances.get(id) ?? id;
  return Object.freeze({ versBase, versFichier });
}

function convertirLot(
  lot: LotImportReferentiel,
  versBase: (id: string) => string,
): LotImportReferentiel {
  const ids = (liste: readonly string[]): readonly string[] =>
    Object.freeze(liste.map(versBase));
  return Object.freeze({
    sentiers: lot.sentiers.map((s) => ({
      ...s,
      id: versBase(s.id),
      jonctionIds: ids(s.jonctionIds),
      criteresSecurite: s.criteresSecurite.map((c) => ({
        ...c,
        id: versBase(c.id),
      })),
    })),
    jonctions: lot.jonctions.map((j) => ({
      ...j,
      id: versBase(j.id),
      sentierIds: ids(j.sentierIds),
    })),
    pointsEau: lot.pointsEau.map((p) => ({
      ...p,
      id: versBase(p.id),
      sentierIds: ids(p.sentierIds),
    })),
    spots: lot.spots.map((s) => ({ ...s, id: versBase(s.id) })),
    parcours: lot.parcours.map((p) => ({
      ...p,
      id: versBase(p.id),
      sentierIds: ids(p.sentierIds),
    })),
    retraits: lot.retraits.map((r) => ({ ...r, id: versBase(r.id) })),
  });
}

/**
 * Crée le dépôt d'écriture d'import référentiel.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé (`ecrireImport`).
 */
export function creerReferentialImportRepository(
  dependances: DependancesReferentialImportRepository,
): DepotReferentielImport {
  const { accesBdd } = dependances;

  const ecrireImport = async (
    lot: LotImportReferentiel,
  ): Promise<BilanEcritureImport> => {
    const { versBase, versFichier } = creerConvertisseurIds();
    const lotBase = convertirLot(lot, versBase);
    const bilan = await accesBdd.transaction((tx) =>
      executerLotTransaction(tx, lotBase),
    );
    return Object.freeze({
      ajouts: Object.freeze(bilan.ajouts.map(versFichier)),
      misesAJour: Object.freeze(bilan.misesAJour.map(versFichier)),
      retraits: Object.freeze(bilan.retraits.map(versFichier)),
    });
  };

  return Object.freeze({ ecrireImport });
}
