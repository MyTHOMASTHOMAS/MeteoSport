/**
 * CASE-CALC-18 — Points d'eau dans le rayon max, sentier fermé,
 * déduplication jonction/aller-retour et date source externe
 * (SPEC-CALC-05 AC-1, REQ-014, REQ-104 ext., REQ-115 ext.,
 * ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : mention R-09 → CASE-CALC-19 ;
 * absence totale / source indisponible → CASE-CALC-20, CASE-CALC-38 ;
 * non-réduction quantité d'eau → CASE-CALC-13.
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

/** Données — distance maximale paramétrée (SPEC-ARCH-05 / rayonMaxM). */
const RAYON_MAX_M = 500;

/**
 * Candidats d'entrée : P1 répété (jonction Sentier A/B + aller/retour)
 * pour exercer la déduplication (cas limite 5) ; P2 sur sentier fermé ;
 * P3 hors rayon ; P4 sur branche retour uniquement.
 */
const CANDIDATS_POINTS_EAU = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    nom: "Source Bébour",
    distanceAuTraceM: 120,
    sentier: "Sentier A",
    sens: "aller" as const,
    statutSentier: "ouvert" as const,
    source: Object.freeze({
      type: "externe" as const,
      dateMiseAJour: "2026-05-20",
    }),
  }),
  Object.freeze({
    identifiant: "P1",
    nom: "Source Bébour",
    distanceAuTraceM: 120,
    sentier: "Sentier B",
    sens: "aller" as const,
    statutSentier: "ouvert" as const,
    source: Object.freeze({
      type: "externe" as const,
      dateMiseAJour: "2026-05-20",
    }),
  }),
  Object.freeze({
    identifiant: "P1",
    nom: "Source Bébour",
    distanceAuTraceM: 120,
    sentier: "Sentier A",
    sens: "retour" as const,
    statutSentier: "ouvert" as const,
    source: Object.freeze({
      type: "externe" as const,
      dateMiseAJour: "2026-05-20",
    }),
  }),
  Object.freeze({
    identifiant: "P2",
    nom: "Fontaine Takamaka",
    distanceAuTraceM: 450,
    sentier: "Sentier B",
    sens: "aller" as const,
    /** Fermé / désactivé R-02 — ne doit pas exclure le point (cas limite 2). */
    statutSentier: "ferme" as const,
    source: Object.freeze({ type: "interne" as const }),
  }),
  Object.freeze({
    identifiant: "P3",
    nom: "Borne Hors Zone",
    distanceAuTraceM: 800,
    sentier: "Sentier A",
    sens: "aller" as const,
    statutSentier: "ouvert" as const,
    source: Object.freeze({ type: "interne" as const }),
  }),
  Object.freeze({
    identifiant: "P4",
    nom: "Robinet Retour",
    distanceAuTraceM: 300,
    sentier: "Branche retour",
    sens: "retour" as const,
    statutSentier: "ouvert" as const,
    source: Object.freeze({ type: "interne" as const }),
  }),
]);

/** Identifiants attendus (cardinal 3, zéro doublon P1, P3 absent). */
const IDS_ATTENDUS = Object.freeze(["P1", "P2", "P4"]);

const DATE_SOURCE_P1 = "2026-05-20";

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

function contextePointsEau(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      mode: "aller-retour",
      sentiers: Object.freeze(["Sentier A", "Sentier B"]),
      passages: Object.freeze([
        Object.freeze({
          sens: "aller" as const,
          sentiers: Object.freeze(["Sentier A", "Sentier B"]),
        }),
        Object.freeze({
          sens: "retour" as const,
          sentiers: Object.freeze(["Sentier A", "Branche retour"]),
        }),
      ]),
    },
    pointsEau: CANDIDATS_POINTS_EAU,
    sourcePointsEau: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
    }),
    parametres: {
      /**
       * Distance max point d'eau–tracé (`SPEC-ARCH-05` /
       * `distanceMaxPointEauMetres`, alias CASE `rayonMaxM`).
       */
      distanceMaxPointEauMetres: RAYON_MAX_M,
      rayonMaxM: RAYON_MAX_M,
    },
  }) as unknown as ContexteCalcul;
}

type PointLu = {
  identifiant: string;
  dateMiseAJourSource: string | null;
};

function pointsDuResultat(resultat: ResultatPointsEau): PointLu[] {
  const brut =
    resultat.pointsEau ??
    resultat.points ??
    resultat.liste ??
    resultat.trace?.pointsEau;
  expect(brut, "liste de points d'eau absente du résultat").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);

  return (brut as unknown as readonly Record<string, unknown>[]).map((item) => {
    const identifiant = enTexte(item.identifiant ?? item.id ?? item.code ?? "");
    expect(identifiant.length, "point d'eau sans identifiant").toBeGreaterThan(
      0,
    );

    const source = item.source as Record<string, unknown> | undefined;
    const dateBrute =
      item.dateMiseAJourSource ??
      item.dateMiseAJour ??
      source?.dateMiseAJour ??
      source?.dateMiseAJourSource ??
      null;

    return {
      identifiant,
      dateMiseAJourSource:
        dateBrute === null || dateBrute === undefined
          ? null
          : enTexte(dateBrute),
    };
  });
}

describe("CASE-CALC-18 — points d'eau rayon, sentier fermé, dédup et date", () => {
  it("test_CASE_CALC_18_points_eau_rayon_sentier_ferme_deduplication_et_date", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const resultat = calculerPointsEau(contextePointsEau());
    const points = pointsDuResultat(resultat);
    const ids = points.map((p) => p.identifiant);

    // Alors : P1, P2 et P4 retournés ; P3 exclu (> rayonMaxM = 500 m)
    // Résultat attendu : ["P1", "P2", "P4"] (cardinal 3, zéro doublon P1)
    expect(ids, "identifiants retournés").toEqual([...IDS_ATTENDUS]);
    expect(ids, "P3 hors rayon doit être exclu").not.toContain("P3");

    // Et : P1 une seule fois malgré jonction + aller-retour (cas limite 5)
    expect(
      ids.filter((id) => id === "P1"),
      "P1 doit être dédupliqué (cardinal 1)",
    ).toHaveLength(1);

    // Et : P2 affiché malgré sentier fermé / désactivé R-02 (cas limite 2)
    expect(ids, "P2 sur sentier fermé doit rester inclus").toContain("P2");

    // Et : P1 expose dateMiseAJourSource de sa source externe
    const p1 = points.find((p) => p.identifiant === "P1");
    expect(p1, "P1 absent du résultat").toBeDefined();
    expect(
      (p1 as PointLu).dateMiseAJourSource,
      "dateMiseAJourSource de P1 (source externe)",
    ).toBe(DATE_SOURCE_P1);
  });
});
