/**
 * CASE-REF-09 — Spot sans secteur de pluie ou à secteur supprimé :
 * acceptation référentiel (R-10, R-07) — SPEC-REF-02 AC-4
 * (cas limites 3 et 6).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture dépôt SRV-LIB-011 ; contrôle des références
 * via `zone-reference.engine` (SRV-DOM-018 → referential/index SRV-DOM-019).
 * Hors portée : clarté « indisponible » (`CASE-PECHE-02`) ;
 * refus import hors La Réunion (`CASE-REF-16`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` ← SRV-TYP-005 (signature-server-fondations.md)
 * - `listerReferencesZonesAbsentes` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 → SRV-DOM-018 zone-reference.engine,
 *   signature-server-domain.md)
 * - `Horloge` ← SRV-TYP-001
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { listerReferencesZonesAbsentes } from "../../../src/domain/referential/index.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

function uuidTest(cle: string): string {
  let h0 = 0x811c9dc5;
  let h1 = 0x9e3779b1;
  let h2 = 0x85ebca6b;
  let h3 = 0xc2b2ae35;
  for (let i = 0; i < cle.length; i += 1) {
    const c = cle.charCodeAt(i);
    h0 = Math.imul(h0 ^ c, 0x01000193) >>> 0;
    h1 = Math.imul(h1 ^ (c + 131), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 263), 0x01000193) >>> 0;
    h3 = Math.imul(h3 ^ (c + 397), 0x01000193) >>> 0;
  }
  const hex =
    h0.toString(16).padStart(8, "0") +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0");
  const variant = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(
    16,
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Spots — Données CASE. */
const ID_SP_SANS_SECTEUR = uuidTest("SP_SANS_SECTEUR");
const ID_SP_SECTEUR_SUPPRIME = uuidTest("SP_SECTEUR_SUPPRIME");
const SECTEUR_DISPARU = "PL_DISPARU";

const POS_SANS_SECTEUR = Object.freeze({ lat: -21.03, lon: 55.22 });
const POS_SECTEUR_SUPPRIME = Object.freeze({ lat: -21.15, lon: 55.28 });

/** Découpage météo actif — Données CASE (ne contient pas PL_DISPARU). */
const ZONES_ACTIVES = Object.freeze(["Z_OUEST", "Z_SUD"] as const);

const EMPRISE_Z_OUEST = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.2, -21.06],
        [55.26, -21.06],
        [55.26, -21.0],
        [55.2, -21.0],
        [55.2, -21.06],
      ],
    ],
  ],
});

const EMPRISE_Z_SUD = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.26, -21.2],
        [55.34, -21.2],
        [55.34, -21.1],
        [55.26, -21.1],
        [55.26, -21.2],
      ],
    ],
  ],
});

/** Signalement attendu — Résultat attendu CASE. */
const SIGNALEMENT_ATTENDU = `${ID_SP_SECTEUR_SUPPRIME} -> ${SECTEUR_DISPARU}`;

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type SpotLu = {
  readonly id: string;
  readonly nom?: string;
  readonly secteurPluieZoneId?: string | null;
  readonly secteur_pluie_zone_id?: string | null;
  readonly secteurPluieId?: string | null;
  readonly secteur_pluie_id?: string | null;
  readonly zoneId?: string | null;
  readonly zone_id?: string | null;
  readonly cumulPluie?: unknown;
  readonly cumulPluie48hMm?: unknown;
  readonly cumul_pluie?: unknown;
};

function lireSecteurPluieId(spot: SpotLu): string | null | undefined {
  if ("secteurPluieZoneId" in spot) {
    return spot.secteurPluieZoneId ?? null;
  }
  if ("secteur_pluie_zone_id" in spot) {
    return spot.secteur_pluie_zone_id ?? null;
  }
  if ("secteurPluieId" in spot) {
    return spot.secteurPluieId ?? null;
  }
  if ("secteur_pluie_id" in spot) {
    return spot.secteur_pluie_id ?? null;
  }
  if ("zoneId" in spot) {
    return spot.zoneId ?? null;
  }
  if ("zone_id" in spot) {
    return spot.zone_id ?? null;
  }
  return undefined;
}

function normaliserSignalements(valeur: unknown): readonly string[] {
  if (!Array.isArray(valeur)) {
    return Object.freeze([]);
  }
  return Object.freeze(
    valeur.map((item) => {
      if (typeof item === "string") {
        return item;
      }
      if (item !== null && typeof item === "object") {
        const enr = item as Record<string, unknown>;
        const spotId = String(
          enr.spotId ?? enr.elementId ?? enr.id ?? enr.spot ?? "",
        );
        const zoneId = String(
          enr.zoneId ??
            enr.secteurPluieZoneId ??
            enr.secteurPluieId ??
            enr.zoneAbsente ??
            enr.zone ??
            "",
        );
        if (spotId.length > 0 && zoneId.length > 0) {
          return `${spotId} -> ${zoneId}`;
        }
        return JSON.stringify(item);
      }
      return String(item);
    }),
  );
}

async function chargerSpotsEtDecoupage(accesBdd: AccesBdd): Promise<void> {
  // Découpage actif Z_OUEST / Z_SUD (Données) — PL_DISPARU volontairement absent.
  await accesBdd.query(
    `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise)
     VALUES
       ($1, 'Ouest', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326)),
       ($2, 'Sud', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326))
     ON CONFLICT (zone_id) DO NOTHING`,
    [ZONES_ACTIVES[0], ZONES_ACTIVES[1], EMPRISE_Z_OUEST, EMPRISE_Z_SUD],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'spot_peche', 'Spot sans secteur', $3::timestamptz),
       ($2, 'spot_peche', 'Spot secteur disparu', $3::timestamptz)`,
    [ID_SP_SANS_SECTEUR, ID_SP_SECTEUR_SUPPRIME, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 0), 4326), NULL, $7)`,
    [
      ID_SP_SANS_SECTEUR,
      POS_SANS_SECTEUR.lon,
      POS_SANS_SECTEUR.lat,
      ID_SP_SECTEUR_SUPPRIME,
      POS_SECTEUR_SUPPRIME.lon,
      POS_SECTEUR_SUPPRIME.lat,
      SECTEUR_DISPARU,
    ],
  );
}

describe("CASE-REF-09 — spot sans secteur pluie ou secteur invalide accepté", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    depotReferentiel = creerReferentialRepository({ accesBdd });
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    await chargerSpotsEtDecoupage(accesBdd);
  });

  it("test_CASE_REF_09_spot_sans_secteur_pluie_ou_secteur_invalide_accepte", async () => {
    // Quand — chargement du référentiel des spots.
    const sansSecteur = (await depotReferentiel.lireSpot(
      ID_SP_SANS_SECTEUR,
    )) as SpotLu | null;
    const secteurSupprime = (await depotReferentiel.lireSpot(
      ID_SP_SECTEUR_SUPPRIME,
    )) as SpotLu | null;

    // Alors — les deux spots sont présents et acceptés (cas limites 3 et 6).
    expect(sansSecteur).not.toBeNull();
    expect(secteurSupprime).not.toBeNull();
    expect((sansSecteur as SpotLu).id).toBe(ID_SP_SANS_SECTEUR);
    expect((secteurSupprime as SpotLu).id).toBe(ID_SP_SECTEUR_SUPPRIME);

    // Et — SP_SANS_SECTEUR : secteurPluieId = null, zéro invention (pluie/secteur).
    const secteurNull = lireSecteurPluieId(sansSecteur as SpotLu);
    expect(secteurNull).toBeNull();
    expect(
      (sansSecteur as SpotLu).cumulPluie ??
        (sansSecteur as SpotLu).cumulPluie48hMm ??
        (sansSecteur as SpotLu).cumul_pluie ??
        null,
    ).toBeNull();

    // Et — SP_SECTEUR_SUPPRIME conserve « PL_DISPARU » sans substitution.
    const secteurConserve = lireSecteurPluieId(secteurSupprime as SpotLu);
    expect(secteurConserve).toBe(SECTEUR_DISPARU);
    expect(ZONES_ACTIVES).not.toContain(secteurConserve);

    // Quand — contrôle des références de zones (zone-reference.engine).
    const spotsLus = Object.freeze([
      sansSecteur as SpotLu,
      secteurSupprime as SpotLu,
    ]);
    const signalementsBruts = listerReferencesZonesAbsentes(
      Object.freeze({
        spots: spotsLus,
        criteresPilotes: Object.freeze([] as const),
        zonesActives: ZONES_ACTIVES,
      }),
    );

    const signalements = normaliserSignalements(signalementsBruts);

    // Alors — aucune référence invalide pour SP_SANS_SECTEUR (null légitime).
    const signalementsSansSecteur = signalements.filter((s) =>
      s.includes(ID_SP_SANS_SECTEUR),
    );
    expect(signalementsSansSecteur).toEqual([]);

    // Et — « SP_SECTEUR_SUPPRIME -> PL_DISPARU » signalé à l'équipe.
    expect(signalements).toContain(SIGNALEMENT_ATTENDU);
  });
});
