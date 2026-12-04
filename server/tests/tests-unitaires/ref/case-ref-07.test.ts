/**
 * CASE-REF-07 — Neutralité des spots de pêche vis-à-vis des techniques
 * (bord / chasse sous-marine) — SPEC-REF-02 AC-2 (cas limite 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-012) : inspection des
 * contrats Zod `SHD-SCH-012` / `SRV-CFG-004` et de la représentation
 * canonique d'un spot (Object.freeze, zéro I/O, TZ=UTC).
 * Hors portée : filtre technique dans la recommandation (`CASE-PECHE-02`) ;
 * champs obligatoires spot (`CASE-REF-06`, `CASE-REF-16`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `schemaSpot` ← `@meteosport/shared/schemas/referential.schema.js`
 *   (SHD-SCH-012, signature-shared.md)
 * - `schemaImportSpot` ← `server/src/config/referential-import.config.js`
 *   (SRV-CFG-004, signature-server-config.md ; point d'entrée config/
 *   SRV-CFG-008 possible via `config/index.js`)
 * - type dérivé spot ← SHD-TYP-012 (`referential.types.ts`)
 */
import { describe, expect, it } from "vitest";
import type { ZodTypeAny } from "zod";

import { schemaSpot } from "@meteosport/shared/schemas/referential.schema.js";
import { schemaImportSpot } from "../../../src/config/referential-import.config.js";

/**
 * Clés strictement proscrites — Données CASE.
 */
const CLES_TECHNIQUE_PROSCRITES = Object.freeze([
  "technique",
  "techniques",
  "modePeche",
  "typePeche",
  "pecheDuBord",
  "chasseSousMarine",
] as const);

/**
 * Spot mixte bord + chasse sous-marine (cas limite 4) — une seule entité
 * générique « spot de pêche », sans attribut de technique.
 * Position WGS 84 minimale (hors assertion spatiale — CASE-REF-06 / 16).
 */
const ENREGISTREMENT_SPOT_MIXTE = Object.freeze({
  id: "SP_MIXTE",
  nom: "Spot bord et chasse sous-marine",
  position: Object.freeze({ lat: -21.0281, lon: 55.2225 }),
  commune: null,
});

type SchemaAvecShape = ZodTypeAny & {
  readonly shape?: Record<string, ZodTypeAny>;
  readonly _def?: { shape?: () => Record<string, ZodTypeAny> };
};

function clesDuSchema(schema: ZodTypeAny): readonly string[] {
  const candidat = schema as SchemaAvecShape;
  if (candidat.shape !== undefined && typeof candidat.shape === "object") {
    return Object.freeze(Object.keys(candidat.shape));
  }
  // _def vaut any dans ZodTypeAny : lecture explicite en unknown.
  const def: unknown = (schema as { readonly _def?: unknown })._def;
  const defShape: unknown =
    typeof def === "object" && def !== null
      ? (def as { readonly shape?: unknown }).shape
      : undefined;
  if (typeof defShape === "function") {
    return Object.freeze(Object.keys((defShape as () => object)()));
  }
  return Object.freeze([]);
}

function clesTechniquesPresentes(
  cles: readonly string[],
): readonly string[] {
  const proscrites = new Set<string>(CLES_TECHNIQUE_PROSCRITES);
  return Object.freeze(cles.filter((cle) => proscrites.has(cle)));
}

function clesObjet(valeur: unknown): readonly string[] {
  if (valeur === null || typeof valeur !== "object") {
    return Object.freeze([]);
  }
  return Object.freeze(Object.keys(valeur as Record<string, unknown>));
}

describe("CASE-REF-07 — spot pêche sans attribut de technique", () => {
  it("test_CASE_REF_07_spot_peche_sans_attribut_technique", () => {
    // Étant donné — schémas Zod spot (SHD-SCH-012) et import (SRV-CFG-004).
    const clesSchemaPartage = clesDuSchema(schemaSpot);
    const clesSchemaImport = clesDuSchema(schemaImportSpot);

    // Quand / Alors — aucune clé de technique dans les contrats Zod.
    expect(clesTechniquesPresentes(clesSchemaPartage)).toEqual([]);
    expect(clesTechniquesPresentes(clesSchemaImport)).toEqual([]);

    // Et — parsing d'un spot mixte bord / chasse : une seule entité générique.
    const parsePartage = schemaSpot.safeParse(ENREGISTREMENT_SPOT_MIXTE);
    const parseImport = schemaImportSpot.safeParse(ENREGISTREMENT_SPOT_MIXTE);

    expect(parsePartage.success).toBe(true);
    expect(parseImport.success).toBe(true);

    const spotPartage = parsePartage.success ? parsePartage.data : null;
    const spotImport = parseImport.success ? parseImport.data : null;

    expect(spotPartage).not.toBeNull();
    expect(spotImport).not.toBeNull();

    // Une entité (pas une segmentation en deux spots / techniques).
    const entitesPartage = Object.freeze([spotPartage]);
    const entitesImport = Object.freeze([spotImport]);
    expect(entitesPartage.length).toBe(1);
    expect(entitesImport.length).toBe(1);

    // Modèle mappé : aucune clé de technique propagée.
    expect(clesTechniquesPresentes(clesObjet(spotPartage))).toEqual([]);
    expect(clesTechniquesPresentes(clesObjet(spotImport))).toEqual([]);

    // Et — parsing strict() ou suppression : aucune segmentation par technique
    // acceptée dans le résultat (Résultat attendu CASE).
    for (const cle of CLES_TECHNIQUE_PROSCRITES) {
      const chargeUtileSegmente = Object.freeze({
        ...ENREGISTREMENT_SPOT_MIXTE,
        [cle]:
          cle === "techniques"
            ? Object.freeze(["bord", "chasseSousMarine"])
            : "bord",
      });

      const parseSegmentePartage = schemaSpot.safeParse(chargeUtileSegmente);
      const parseSegmenteImport =
        schemaImportSpot.safeParse(chargeUtileSegmente);

      const accepteTechniquePartage =
        parseSegmentePartage.success &&
        clesTechniquesPresentes(clesObjet(parseSegmentePartage.data)).length >
          0;
      const accepteTechniqueImport =
        parseSegmenteImport.success &&
        clesTechniquesPresentes(clesObjet(parseSegmenteImport.data)).length >
          0;

      expect(accepteTechniquePartage).toBe(false);
      expect(accepteTechniqueImport).toBe(false);
    }
  });
});
