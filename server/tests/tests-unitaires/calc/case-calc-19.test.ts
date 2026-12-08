/**
 * CASE-CALC-19 — Mention obligatoire R-09 toujours présente
 * (même si déjà consultée — cas limite 3)
 * (SPEC-CALC-05 AC-2, REQ-014, R-09, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : absence de points d'eau → CASE-CALC-20 ;
 * source indisponible / périmée → CASE-CALC-38.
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

/** Données — 2 points d'eau dans le rayon (`P1`, `P4`). */
const POINTS_DANS_RAYON = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    nom: "Source Bébour",
    distanceAuTraceM: 120,
    sentier: "Sentier A",
    sens: "aller" as const,
    source: Object.freeze({ type: "interne" as const }),
  }),
  Object.freeze({
    identifiant: "P4",
    nom: "Robinet Retour",
    distanceAuTraceM: 300,
    sentier: "Branche retour",
    sens: "retour" as const,
    source: Object.freeze({ type: "interne" as const }),
  }),
]);

/** Résultat attendu — identifiants. */
const IDS_ATTENDUS = Object.freeze(["P1", "P4"]);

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

/**
 * Contexte avec historique « déjà vu » (cas limite 3 / Données).
 */
function contexteAvecHistoriqueVu(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      mode: "aller-retour",
    },
    pointsEau: POINTS_DANS_RAYON,
    sourcePointsEau: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
    }),
    /** Cas limite 3 — consultation préalable / requête répétée. */
    avertissementDejaVu: true,
    session: Object.freeze({
      avertissementDejaVu: true,
    }),
    parametres: {
      distanceMaxPointEauMetres: 500,
      rayonMaxM: 500,
    },
  }) as unknown as ContexteCalcul;
}

function idsDuResultat(resultat: ResultatPointsEau): string[] {
  const brut =
    resultat.pointsEau ??
    resultat.points ??
    resultat.liste ??
    resultat.trace?.pointsEau;
  expect(brut, "liste de points d'eau absente du résultat").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);

  return (brut as unknown as readonly Record<string, unknown>[]).map((item) => {
    const id = enTexte(item.identifiant ?? item.id ?? item.code ?? "");
    expect(id.length, "point d'eau sans identifiant").toBeGreaterThan(0);
    return id;
  });
}

type AvertissementR09Lu = {
  texte: string;
  masquable: boolean;
  present: boolean;
};

/**
 * Lit `avertissementObligatoireR09` (Résultat attendu).
 * Forme objet privilégiée : `{ texte, masquable }` ; chaîne non vide acceptée
 * avec `masquable` forcé à `false` (non masquable par construction).
 */
function lireAvertissementR09(resultat: ResultatPointsEau): AvertissementR09Lu {
  const brut: unknown =
    resultat.avertissementObligatoireR09 ??
    resultat.avertissementR09 ??
    resultat.trace?.avertissementObligatoireR09;

  expect(brut, "avertissementObligatoireR09 absent du résultat").toBeDefined();
  expect(
    brut,
    "avertissementObligatoireR09 ne doit pas être null",
  ).not.toBeNull();

  if (typeof brut === "string") {
    return {
      texte: brut,
      masquable: false,
      present: brut.trim().length > 0,
    };
  }

  const obj = brut as Record<string, unknown>;
  const texte = enTexte(
    obj.texte ?? obj.message ?? obj.libelle ?? obj.contenu ?? obj.valeur ?? "",
  );
  const masquableBrut =
    obj.masquable ?? obj.estMasquable ?? obj.masquableParUtilisateur;
  expect(
    masquableBrut,
    "avertissementObligatoireR09.masquable doit être exposé",
  ).toBeDefined();

  const present = Boolean(
    obj.present ?? obj.actif ?? obj.obligatoire ?? texte.trim().length > 0,
  );

  return {
    texte,
    masquable: Boolean(masquableBrut),
    present,
  };
}

function assertAvertissementR09Obligatoire(
  resultat: ResultatPointsEau,
  etiquetteAppel: string,
): void {
  const avis = lireAvertissementR09(resultat);

  // Alors : R-09 non vide, présent/actif, masquable = false
  expect(
    avis.present,
    `[${etiquetteAppel}] avertissementObligatoireR09 doit être présent/actif`,
  ).toBe(true);
  expect(
    avis.texte.trim().length,
    `[${etiquetteAppel}] avertissementObligatoireR09 ne doit pas être vide`,
  ).toBeGreaterThan(0);
  expect(
    avis.masquable,
    `[${etiquetteAppel}] avertissementObligatoireR09.masquable`,
  ).toBe(false);

  const texteBas = avis.texte.toLowerCase();
  expect(
    texteBas,
    `[${etiquetteAppel}] doit évoquer la disponibilité variable`,
  ).toMatch(/disponibilit[eé]\s+variable|peut\s+varier|variable/);
  expect(
    texteBas,
    `[${etiquetteAppel}] doit rappeler d'emporter toute sa réserve d'eau`,
  ).toMatch(/emporter|r[eé]serve/);
}

describe("CASE-CALC-19 — mention obligatoire R-09 toujours présente", () => {
  it("test_CASE_CALC_19_mention_obligatoire_r09_toujours_presente", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const contexte = contexteAvecHistoriqueVu();

    // Premier appel avec avertissementDejaVu = true (cas limite 3)
    const resultat1 = calculerPointsEau(contexte);
    expect(idsDuResultat(resultat1), "points d'eau 1er appel").toEqual([
      ...IDS_ATTENDUS,
    ]);
    assertAvertissementR09Obligatoire(resultat1, "appel-1");

    // Requête répétée : R-09 reste présent et non masquable
    const resultat2 = calculerPointsEau(contexte);
    expect(idsDuResultat(resultat2), "points d'eau 2e appel").toEqual([
      ...IDS_ATTENDUS,
    ]);
    assertAvertissementR09Obligatoire(resultat2, "appel-2");
  });
});
