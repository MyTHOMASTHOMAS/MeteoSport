/**
 * CASE-CALC-20 — Aucun point d'eau connu : message explicite + rappel R-09
 * (SPEC-CALC-05 AC-3, REQ-014, R-09, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : source indisponible / périmée → CASE-CALC-38 ;
 * présence dans le rayon → CASE-CALC-18.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerPointsEau` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-036 water-points.engine,
 *   signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatPointsEau` ← SRV-DOM-030
 *   calculation-context.types (via index calc/)
 */
import { describe, expect, it } from "vitest";

import {
  calculerPointsEau,
  type ContexteCalcul,
  type ResultatPointsEau,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données — source disponible et fraîche. */
const DATE_MAJ_SOURCE = "2026-06-14";
const SEUIL_FRAICHEUR_JOURS = 30;
const RAYON_MAX_M = 500;

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function contexteSansPointDansRayon(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      mode: "aller-retour",
    },
    /** Aucun point d'eau dans le rayon 500 m (Données : 0). */
    pointsEau: Object.freeze([]),
    sourcePointsEau: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_SOURCE,
    }),
    parametres: {
      distanceMaxPointEauMetres: RAYON_MAX_M,
      rayonMaxM: RAYON_MAX_M,
      ageMaxPointsEauJours: SEUIL_FRAICHEUR_JOURS,
    },
  }) as unknown as ContexteCalcul;
}

function pointsDuResultat(resultat: ResultatPointsEau): unknown[] {
  const brut =
    resultat.pointsEau ??
    resultat.points ??
    resultat.liste ??
    resultat.trace?.pointsEau;
  expect(brut, "liste de points d'eau absente du résultat").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);
  return brut as unknown[];
}

function sourceIndisponibleDuResultat(resultat: ResultatPointsEau): boolean {
  const brut =
    resultat.sourceIndisponible ??
    resultat.trace?.sourceIndisponible ??
    (resultat as { sourcePointsEauIndisponible?: boolean })
      .sourcePointsEauIndisponible;
  expect(brut, "sourceIndisponible absent du résultat").toBeDefined();
  return Boolean(brut);
}

function texteMessageAbsence(resultat: ResultatPointsEau): string {
  const brut =
    resultat.message ??
    resultat.messageAbsence ??
    resultat.messages?.[0] ??
    resultat.trace?.messages?.[0];
  expect(
    brut,
    "message d'absence de point d'eau connu absent du résultat",
  ).toBeDefined();
  return String(brut);
}

function texteAvertissementR09(resultat: ResultatPointsEau): string {
  const avis =
    resultat.avertissementObligatoireR09 ??
    resultat.avertissementR09 ??
    resultat.trace?.avertissementObligatoireR09;

  expect(avis, "avertissementObligatoireR09 absent du résultat").toBeDefined();
  expect(
    avis,
    "avertissementObligatoireR09 ne doit pas être null",
  ).not.toBeNull();

  if (typeof avis === "string") {
    return avis;
  }

  const o = avis as unknown as Record<string, unknown>;
  return enTexte(
    o.texte ?? o.message ?? o.libelle ?? o.contenu ?? o.valeur ?? "",
  );
}

describe("CASE-CALC-20 — aucun point d'eau connu, message et rappel R-09", () => {
  it("test_CASE_CALC_20_aucun_point_eau_connu_message_et_rappel_r09", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const resultat = calculerPointsEau(contexteSansPointDansRayon());

    // Alors : liste vide
    expect(pointsDuResultat(resultat), "pointsEau").toEqual([]);

    // Distinct d'une indisponibilité de source (R-07 → CASE-CALC-38)
    expect(
      sourceIndisponibleDuResultat(resultat),
      "sourceIndisponible doit être false (source fraîche disponible)",
    ).toBe(false);

    // Et : message « aucun point d'eau connu »
    const message = texteMessageAbsence(resultat);
    expect(
      message.trim().length,
      "message ne doit pas être vide",
    ).toBeGreaterThan(0);
    expect(
      message.toLowerCase(),
      "message doit indiquer qu'aucun point d'eau n'est connu",
    ).toMatch(
      /aucun\s+point\s+d['']?eau|pas\s+de\s+point\s+d['']?eau|aucun.*connu/,
    );

    // Et : rappel R-09 d'emporter toute sa réserve d'eau
    const r09 = texteAvertissementR09(resultat);
    expect(
      r09.trim().length,
      "avertissementObligatoireR09 ne doit pas être vide",
    ).toBeGreaterThan(0);
    expect(
      r09.toLowerCase(),
      "rappel R-09 d'emporter toute sa réserve d'eau",
    ).toMatch(/emporter|r[eé]serve/);
  });
});
