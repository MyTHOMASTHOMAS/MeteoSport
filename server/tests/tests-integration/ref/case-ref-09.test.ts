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

/** Spots — Données CASE. */
const ID_SP_SANS_SECTEUR = "SP_SANS_SECTEUR";
const ID_SP_SECTEUR_SUPPRIME = "SP_SECTEUR_SUPPRIME";
const SECTEUR_DISPARU = "PL_DISPARU";

const POS_SANS_SECTEUR = Object.freeze({ lat: -21.03, lon: 55.22 });
const POS_SECTEUR_SUPPRIME = Object.freeze({ lat: -21.15, lon: 55.28 });

/** Découpage météo actif — Données CASE (ne contient pas PL_DISPARU). */
const ZONES_ACTIVES = Object.freeze(["Z_OUEST", "Z_SUD"] as const);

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
  readonly secteurPluieId?: string | null;
  readonly secteur_pluie_id?: string | null;
  readonly zoneId?: string | null;
  readonly zone_id?: string | null;
  readonly cumulPluie?: unknown;
  readonly cumulPluie48hMm?: unknown;
  readonly cumul_pluie?: unknown;
};

function lireSecteurPluieId(spot: SpotLu): string | null | undefined {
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
          enr.zoneId ?? enr.secteurPluieId ?? enr.zoneAbsente ?? enr.zone ?? "",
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
    `INSERT INTO zones_meteo (id, nom)
     VALUES ($1, 'Ouest'), ($2, 'Sud')
     ON CONFLICT (id) DO NOTHING`,
    [...ZONES_ACTIVES],
  );

  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, secteur_pluie_id)
     VALUES
       ($1, 'Spot sans secteur', $2, $3, NULL),
       ($4, 'Spot secteur disparu', $5, $6, $7)`,
    [
      ID_SP_SANS_SECTEUR,
      POS_SANS_SECTEUR.lat,
      POS_SANS_SECTEUR.lon,
      ID_SP_SECTEUR_SUPPRIME,
      POS_SECTEUR_SUPPRIME.lat,
      POS_SECTEUR_SUPPRIME.lon,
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
