/**
 * CASE-REF-11 — Statut strictement indicatif porté par tout point d'eau
 * du référentiel (R-09) — SPEC-REF-03 AC-2.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-012) : schéma Zod et
 * constructeur/mapper `SHD-SCH-012` (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : rendu avertissement R-09 / impact calcul eau
 * (`CASE-CALC-13`, `CASE-CALC-19`) ; trace GPX (`CASE-GPX-*`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `schemaPointEau`, `mapperPointEau` ←
 *   `@meteosport/shared/schemas/referential.schema.js`
 *   (SHD-SCH-012, signature-shared.md)
 * - type dérivé point d'eau ← SHD-TYP-012 (`referential.types.ts`)
 */
import { describe, expect, it } from "vitest";

import {
  mapperPointEau,
  schemaPointEau,
} from "@meteosport/shared/schemas/referential.schema.js";

/**
 * Données brutes d'un point d'eau — Données CASE
 * (sans `estIndicatif` / `statut` : le marquage doit être imposé).
 */
const DONNEES_BRUTES_PE1 = Object.freeze({
  id: "PE1",
  nom: "Source Bébour",
  position: Object.freeze({ lat: -21.11, lon: 55.56 }),
  sentierIds: Object.freeze(["S1"] as const),
});

/** Tentatives de statut non indicatif — Résultat attendu CASE. */
const TENTATIVES_NON_INDICATIF = Object.freeze([
  Object.freeze({ estIndicatif: false }),
  Object.freeze({ statut: "garanti" }),
  Object.freeze({ statut: "permanent" }),
  Object.freeze({ estIndicatif: false, statut: "garanti" }),
] as const);

type PointEauLu = {
  readonly id?: string;
  readonly estIndicatif?: boolean;
  readonly statut?: string;
};

function estMarqueIndicatif(point: PointEauLu): boolean {
  if (point.estIndicatif === true) {
    return true;
  }
  if (point.statut === "indicatif") {
    return true;
  }
  return false;
}

function estAccepteCommeNonIndicatif(point: PointEauLu | null): boolean {
  if (point === null) {
    return false;
  }
  if (point.estIndicatif === false) {
    return true;
  }
  if (
    typeof point.statut === "string" &&
    point.statut !== "indicatif" &&
    point.statut.length > 0
  ) {
    return true;
  }
  return false;
}

describe("CASE-REF-11 — point d'eau toujours marqué indicatif", () => {
  it("test_CASE_REF_11_point_eau_toujours_marque_indicatif", () => {
    // Étant donné — schéma partagé + constructeur/mapper (SHD-SCH-012).
    // Quand — instanciation / mapping depuis les données brutes du référentiel.
    const parseBrut = schemaPointEau.safeParse(DONNEES_BRUTES_PE1);
    expect(parseBrut.success).toBe(true);

    const viaSchema = (parseBrut.success ? parseBrut.data : null) as PointEauLu | null;
    const viaMapper = mapperPointEau(DONNEES_BRUTES_PE1) as PointEauLu;

    expect(viaSchema).not.toBeNull();
    expect(viaMapper).not.toBeNull();

    // Alors — statut indicatif obligatoire (estIndicatif = true / "indicatif").
    expect(estMarqueIndicatif(viaSchema as PointEauLu)).toBe(true);
    expect(estMarqueIndicatif(viaMapper)).toBe(true);

    // Et — tentative de forcer un statut garanti / permanent :
    // rejet Zod ou normalisation/verrouillage à indicatif.
    for (const surcharge of TENTATIVES_NON_INDICATIF) {
      const chargeForcee = Object.freeze({
        ...DONNEES_BRUTES_PE1,
        ...surcharge,
      });

      const parseForce = schemaPointEau.safeParse(chargeForcee);
      const mappeForce = (() => {
        try {
          return mapperPointEau(chargeForcee) as PointEauLu;
        } catch {
          return null;
        }
      })();

      const accepteNonIndicatifSchema =
        parseForce.success &&
        estAccepteCommeNonIndicatif(parseForce.data as PointEauLu);

      const accepteNonIndicatifMapper = estAccepteCommeNonIndicatif(mappeForce);

      expect(accepteNonIndicatifSchema).toBe(false);
      expect(accepteNonIndicatifMapper).toBe(false);

      // Si accepté, le résultat reste verrouillé à indicatif.
      if (parseForce.success) {
        expect(estMarqueIndicatif(parseForce.data as PointEauLu)).toBe(true);
      }
      if (mappeForce !== null) {
        expect(estMarqueIndicatif(mappeForce)).toBe(true);
      }
    }
  });
});
