/**
 * @pendingAudit Sous-module du dépôt météo (`SRV-LIB-013`) : insertions par lots
 * (`UNNEST`) pour `serie_meteo`, `donnees_marines` et `historique_pluie`, afin
 * d'éviter les boucles de requêtes séquentielles.
 *
 * @packageDocumentation
 */
import {
  NATURE_DATE_PRODUCTEUR,
  type NatureDate,
} from "@meteosport/shared/constants/weather.constants.js";

import type { AccesBdd } from "../../types/database.types.js";
import type {
  CreneauMarinStocke,
  PrevisionHoraireStockee,
  RelevePluieStocke,
} from "../../types/weather-repository.types.js";

function dedupliquerParCle<T>(
  elements: readonly T[],
  cleDe: (element: T) => string,
): T[] {
  const carte = new Map<string, T>();
  for (const element of elements) {
    carte.set(cleDe(element), element);
  }
  return [...carte.values()];
}

function natureOuDefaut(nature: NatureDate | undefined): NatureDate {
  return nature ?? NATURE_DATE_PRODUCTEUR;
}

/**
 * Enregistre un lot de prévisions horaires dans `serie_meteo` en une requête.
 *
 * @param accesBdd - Accès BDD.
 * @param previsions - Prévisions à insérer ou mettre à jour.
 * @returns Promesse résolue une fois le lot persisté.
 */
export async function enregistrerPrevisionsEnLot(
  accesBdd: AccesBdd,
  previsions: readonly PrevisionHoraireStockee[],
): Promise<void> {
  const unics = dedupliquerParCle(
    previsions,
    (p) => `${p.zoneId}|${p.creneau.toISOString()}|${p.typeDonnee}`,
  );
  if (unics.length === 0) {
    return;
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le, nature_date
     )
     SELECT * FROM UNNEST(
       $1::varchar[],
       $2::timestamptz[],
       $3::varchar[],
       $4::numeric[],
       $5::varchar[],
       $6::timestamptz[],
       $7::varchar[]
     )
     ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE SET
       valeur = EXCLUDED.valeur,
       source = EXCLUDED.source,
       maj_le = EXCLUDED.maj_le,
       nature_date = EXCLUDED.nature_date`,
    [
      unics.map((p) => p.zoneId),
      unics.map((p) => p.creneau),
      unics.map((p) => p.typeDonnee),
      unics.map((p) => p.valeur),
      unics.map((p) => p.source),
      unics.map((p) => p.majLe),
      unics.map((p) => natureOuDefaut(p.natureDate)),
    ],
  );
}

/**
 * Enregistre un lot de créneaux marins dans `donnees_marines` en une requête.
 *
 * @param accesBdd - Accès BDD.
 * @param creneaux - Créneaux marins à insérer ou mettre à jour.
 * @returns Promesse résolue une fois le lot persisté.
 */
export async function enregistrerDonneesMarinesEnLot(
  accesBdd: AccesBdd,
  creneaux: readonly CreneauMarinStocke[],
): Promise<void> {
  const unics = dedupliquerParCle(
    creneaux,
    (c) => `${c.spotId}|${c.creneau.toISOString()}`,
  );
  if (unics.length === 0) {
    return;
  }
  await accesBdd.query(
    `INSERT INTO donnees_marines (
       spot_id, creneau, houle, vent, hauteur_maree, source, maj_le, nature_date
     )
     SELECT * FROM UNNEST(
       $1::uuid[],
       $2::timestamptz[],
       $3::numeric[],
       $4::numeric[],
       $5::numeric[],
       $6::varchar[],
       $7::timestamptz[],
       $8::varchar[]
     )
     ON CONFLICT (spot_id, creneau) DO UPDATE SET
       houle = EXCLUDED.houle,
       vent = EXCLUDED.vent,
       hauteur_maree = EXCLUDED.hauteur_maree,
       source = EXCLUDED.source,
       maj_le = EXCLUDED.maj_le,
       nature_date = EXCLUDED.nature_date`,
    [
      unics.map((c) => c.spotId),
      unics.map((c) => c.creneau),
      unics.map((c) => c.houle),
      unics.map((c) => c.vent),
      unics.map((c) => c.hauteurMaree),
      unics.map((c) => c.source),
      unics.map((c) => c.majLe),
      unics.map((c) => natureOuDefaut(c.natureDate)),
    ],
  );
}

/**
 * Enregistre un lot de relevés de pluie dans `historique_pluie` en une requête.
 *
 * @param accesBdd - Accès BDD.
 * @param releves - Relevés horaires à insérer ou mettre à jour.
 * @returns Promesse résolue une fois le lot persisté.
 */
export async function enregistrerRelevesPluieEnLot(
  accesBdd: AccesBdd,
  releves: readonly RelevePluieStocke[],
): Promise<void> {
  const unics = dedupliquerParCle(
    releves,
    (r) => `${r.zoneId}|${r.creneau.toISOString()}`,
  );
  if (unics.length === 0) {
    return;
  }
  await accesBdd.query(
    `INSERT INTO historique_pluie (
       zone_id, creneau, hauteur, source, maj_le, nature_date
     )
     SELECT * FROM UNNEST(
       $1::varchar[],
       $2::timestamptz[],
       $3::numeric[],
       $4::varchar[],
       $5::timestamptz[],
       $6::varchar[]
     )
     ON CONFLICT (zone_id, creneau) DO UPDATE SET
       hauteur = EXCLUDED.hauteur,
       source = EXCLUDED.source,
       maj_le = EXCLUDED.maj_le,
       nature_date = EXCLUDED.nature_date`,
    [
      unics.map((r) => r.zoneId),
      unics.map((r) => r.creneau),
      unics.map((r) => r.hauteur),
      unics.map((r) => r.source),
      unics.map((r) => r.majLe),
      unics.map((r) => natureOuDefaut(r.natureDate)),
    ],
  );
}
