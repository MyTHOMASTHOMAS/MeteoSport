/**
 * CASE-REF-28 — Jeu unique de critères partagé pour un sentier commun à
 * deux parcours pilotes — SPEC-REF-05 AC-4 (cas limite 2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008) :
 * modèle / consultation pure des critères rattachés au sentier
 * (`domain/referential` + forme critère SRV-DOM-005) — `Object.freeze`,
 * zéro I/O, TZ=UTC.
 * Hors portée : évaluation météo / état (`CASE-REF-26`, `CASE-CALC-23`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `consulterCriteresSentier` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 → modèle panel / critères cohérent avec
 *   SRV-DOM-017 import-check ; signature-server-domain.md)
 * - forme critère (id, sensibilité, …) ← SRV-DOM-005 rule-table.types
 *   via `domain/rules/index.js` (SRV-DOM-007)
 */
import { describe, expect, it } from "vitest";

import { consulterCriteresSentier } from "../../../src/domain/referential/index.js";

/** Sentier commun — Données CASE (cas limite 2). */
const ID_S_COMMUN = "S_COMMUN";

/** Parcours pilotes — Données CASE. */
const ID_POSSESSION_MAFATE = "possession-mafate";
const ID_ROCHE_ECRITE = "roche-ecrite";

/** Jeu unique rattaché à S_COMMUN — Données CASE. */
const ID_C_RADIER = "C_RADIER";
const ID_C_RAVINE = "C_RAVINE";

const JEU_CRITERES_S_COMMUN = Object.freeze([
  Object.freeze({ id: ID_C_RADIER, sensibilite: "radier" }),
  Object.freeze({ id: ID_C_RAVINE, sensibilite: "ravine" }),
]);

/** Cardinal attendu du jeu — Résultat attendu CASE. */
const CARDINAL_JEU = 2;

/**
 * Panel : S_COMMUN présent dans les deux listes ordonnées.
 * Critères indexés uniquement par sentierId (pas par parcours).
 */
const REFERENTIEL_PANEL = Object.freeze({
  parcoursPilotes: Object.freeze([
    Object.freeze({
      id: ID_POSSESSION_MAFATE,
      nom: "La Possession -> Mafate",
      sentierIds: Object.freeze([ID_S_COMMUN]),
    }),
    Object.freeze({
      id: ID_ROCHE_ECRITE,
      nom: "Roche Écrite",
      sentierIds: Object.freeze([ID_S_COMMUN]),
    }),
  ]),
  criteresParSentierId: Object.freeze({
    [ID_S_COMMUN]: JEU_CRITERES_S_COMMUN,
  }),
});

type CritereLu = {
  readonly id?: string;
  readonly sensibilite?: string;
  readonly seuil?: number;
};

function idsDesCriteres(jeu: readonly CritereLu[]): readonly string[] {
  return Object.freeze(
    jeu.map((c) => c.id).filter((id): id is string => typeof id === "string"),
  );
}

describe("CASE-REF-28 — sentier commun, jeu de critères unique", () => {
  it("test_CASE_REF_28_sentier_commun_deux_parcours_pilotes_jeu_criteres_unique", () => {
    // Étant donné — S_COMMUN dans possession-mafate et roche-ecrite,
    // jeu unique [C_RADIER, C_RAVINE] rattaché au sentier.
    expect(
      REFERENTIEL_PANEL.parcoursPilotes.every((p) =>
        p.sentierIds.includes(ID_S_COMMUN),
      ),
    ).toBe(true);

    // Quand — consultation via « La Possession -> Mafate ».
    const viaPossession = consulterCriteresSentier(
      Object.freeze({
        sentierId: ID_S_COMMUN,
        parcoursId: ID_POSSESSION_MAFATE,
        referentiel: REFERENTIEL_PANEL,
      }),
    ) as readonly CritereLu[];

    // Quand — consultation via « Roche Écrite ».
    const viaRocheEcrite = consulterCriteresSentier(
      Object.freeze({
        sentierId: ID_S_COMMUN,
        parcoursId: ID_ROCHE_ECRITE,
        referentiel: REFERENTIEL_PANEL,
      }),
    ) as readonly CritereLu[];

    // Alors — même jeu unique, cardinal 2, sans duplication ni divergence.
    expect(viaPossession).toHaveLength(CARDINAL_JEU);
    expect(viaRocheEcrite).toHaveLength(CARDINAL_JEU);

    expect(idsDesCriteres(viaPossession)).toEqual([ID_C_RADIER, ID_C_RAVINE]);
    expect(idsDesCriteres(viaRocheEcrite)).toEqual([ID_C_RADIER, ID_C_RAVINE]);

    expect(viaPossession).toEqual(viaRocheEcrite);
    expect(viaRocheEcrite).toEqual([...JEU_CRITERES_S_COMMUN]);

    // Pas de duplication d'identifiants dans chaque consultation.
    expect(new Set(idsDesCriteres(viaPossession)).size).toBe(CARDINAL_JEU);
    expect(new Set(idsDesCriteres(viaRocheEcrite)).size).toBe(CARDINAL_JEU);
  });
});
