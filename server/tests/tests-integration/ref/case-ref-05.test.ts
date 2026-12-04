/**
 * CASE-REF-05 — État initial d'un sentier à son entrée dans le référentiel :
 * disponibilité R-02 et signalement R-07 / REQ-103 — SPEC-REF-01 AC-5
 * (cas limite 2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge.maintenant()` / TZ=UTC ; dépôt SRV-LIB-011 + évaluation
 * `evaluerEtatSentier` (SRV-DOM-046 via trail/index) ; service graphe
 * SRV-SVC-017.
 * Hors portée : « inconnu — source indisponible » (`CASE-REF-34`),
 * forçage R-08 (`CASE-REF-36`, `CASE-ADMIN-02`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `creerServiceGrapheSentiers` ← `server/src/services/referential/trail-graph.service.js`
 *   (SRV-SVC-017, signature-server-services.md)
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine, signature-server-domain.md)
 * - `DepotReferentiel` ← SRV-TYP-005 ; `Horloge` ← SRV-TYP-001
 * - États sentier ← SHD-CST-004 trail.constants (signature-shared.md)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import { creerReferentialRepository,
  type DepotReferentielLecture } from "../../../src/libs/db/referential.repository.js";
import { creerServiceGrapheSentiers } from "../../../src/services/referential/trail-graph.service.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Vue d'inspection permissive de `ResultatEtatSentier` : variantes de noms de champs tolérées par le CASE. */
type ResultatEtatSentierInspecte = ResultatEtatSentier & {
  readonly dateEtat?: unknown;
  readonly etatConfirme?: unknown;
  readonly indicateurEtat?: unknown;
  readonly libelle?: unknown;
  readonly messageEtat?: unknown;
};

/** Vue d'inspection permissive de `DepotReferentiel` : variantes de noms de champs tolérées par le CASE. */
type DepotReferentielInspecte = DepotReferentielLecture & {
  readonly lireForcageActif?: (id: string) => Promise<unknown>;
  readonly lireInformationsEtatSentier?: (id: string) => Promise<unknown>;
  readonly listerEtatsSourcesSentier?: (id: string) => Promise<unknown>;
};

/**
 * Horloge CASE — Données : 2026-06-15T08:00:00+04:00 (TZ=UTC, Indian/Reunion).
 */
const INSTANT_EVALUATION_ISO = "2026-06-15T08:00:00.000+04:00";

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

/** Date d'import du sentier — Données CASE (ne doit pas devenir dateInfoEtat). */
const DATE_IMPORT_ISO = "2026-06-15T07:00:00.000+04:00";

const ID_S_NOUVEAU = uuidTest("S_NOUVEAU");
const NOM_S_NOUVEAU = "Sentier Nouveau Sans Etat";

const ID_J_DEP = uuidTest("ref05-jonction-s-nouveau-dep");
const ID_J_ARR = uuidTest("ref05-jonction-s-nouveau-arr");

const GEO_S_NOUVEAU = Object.freeze([
  Object.freeze([55.4, -21.05, 800] as const),
  Object.freeze([55.41, -21.06, 900] as const),
] as const);

/**
 * Libellé exact — Résultat attendu / SPEC-REF-01 / R-07.
 * Jamais « ouvert » confirmé inventé.
 */
const LIBELLE_ABSENCE_INFO_ETAT =
  "aucune information d'état — disponible par défaut";


function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

/**
 * Insert S_NOUVEAU sans ligne d'état externe, sans forçage R-08,
 * sans critère pilote (Données CASE : 0 / 0 / 0).
 */
async function chargerSentierNouveauSansEtat(accesBdd: AccesBdd): Promise<void> {
  const [depart, arrivee] = GEO_S_NOUVEAU;
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [ID_S_NOUVEAU, NOM_S_NOUVEAU, DATE_IMPORT_ISO],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       1500, 100, 0
     )`,
    [ID_S_NOUVEAU, geoJsonLineStringZ(GEO_S_NOUVEAU)],
  );
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [
      ID_J_DEP,
      depart[0],
      depart[1],
      depart[2],
      ID_J_ARR,
      arrivee[0],
      arrivee[1],
      arrivee[2],
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_J_DEP, ID_J_ARR, ID_S_NOUVEAU],
  );
  // Explicitement : aucune ligne etat_sentier_recu, aucun forcage_etat.
}

function lireLibelleEtat(resultat: ResultatEtatSentierInspecte): string {
  const libelle =
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat;
  return typeof libelle === "string" ? libelle : "";
}

describe("CASE-REF-05 — état initial disponible par défaut et signalement sans date", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentielInspecte;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_EVALUATION_ISO),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    depotReferentiel = creerReferentialRepository({ accesBdd });
    creerServiceGrapheSentiers({
      depotReferentiel,
      horloge,
    });
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    await chargerSentierNouveauSansEtat(accesBdd);
  });

  it("test_CASE_REF_05_etat_initial_sentier_disponible_par_defaut_et_signalement_sans_date", async () => {
    // Étant donné — sentier présent, 0 info état, 0 forçage.
    const sentier = await depotReferentiel.lireSentier(ID_S_NOUVEAU);
    expect(sentier).not.toBeNull();

    const infosEtat =
      (await depotReferentiel.lireInformationsEtatSentier?.(ID_S_NOUVEAU)) ??
      (await depotReferentiel.listerEtatsSourcesSentier?.(ID_S_NOUVEAU)) ??
      [];
    const forcage =
      (await depotReferentiel.lireForcageActif?.(ID_S_NOUVEAU)) ?? null;

    expect(Array.isArray(infosEtat) ? infosEtat.length : 0).toBe(0);
    expect(forcage).toBeNull();

    // Quand — évaluation à Horloge.maintenant() = 2026-06-15T08:00+04:00.
    const instant = horloge.maintenant();
    expect(instant.toISOString()).toBe(
      new Date(INSTANT_EVALUATION_ISO).toISOString(),
    );

    const etat = evaluerEtatSentier(
      (Object.freeze({
        sentierId: ID_S_NOUVEAU,
        sentier,
        informationsEtat: Object.freeze(
          Array.isArray(infosEtat) ? infosEtat : [],
        ),
        forcage,
        criteresDeclenches: Object.freeze([] as const),
        instant,
      })) as unknown as Parameters<typeof evaluerEtatSentier>[0],
    ) as ResultatEtatSentierInspecte;

    // Alors — disponible par défaut (R-02).
    expect(etat.estDesactive).toBe(false);

    // Et — aucune date d'état (pas la date d'import recyclée).
    expect(etat.dateInfoEtat ?? etat.dateEtat ?? null).toBeNull();
    expect(etat.dateInfoEtat).not.toBe(DATE_IMPORT_ISO);
    expect(etat.dateInfoEtat).not.toBe(
      new Date(DATE_IMPORT_ISO).toISOString(),
    );

    // Et — libellé d'absence d'information (R-07 / REQ-103), jamais « ouvert ».
    const libelle = lireLibelleEtat(etat);
    expect(libelle).toBe(LIBELLE_ABSENCE_INFO_ETAT);
    expect(libelle).not.toBe(ETAT_SENTIER_OUVERT);
    expect(libelle.toLowerCase()).not.toBe("ouvert");
    if (etat.etatConfirme !== undefined) {
      expect(etat.etatConfirme).not.toBe(ETAT_SENTIER_OUVERT);
      expect(etat.etatConfirme).toBeNull();
    }
  });
});
