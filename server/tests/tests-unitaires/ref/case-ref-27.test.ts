/**
 * CASE-REF-27 — Absence stricte de critères propres sur un sentier hors
 * panel pilote (R-19) — SPEC-REF-05 AC-3 (cas limite 5).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008) :
 * contrôleur pur `import-check.engine` via `domain/referential/index.ts`
 * (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : persistance CLI/import `db-test` (`CASE-REF-23`) ;
 * grille générale hors panel (`CASE-CALC-24`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `controlerImport` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 → SRV-DOM-017 import-check.engine,
 *   signature-server-domain.md ; cohérence panel / critères)
 */
import { describe, expect, it } from "vitest";

import { controlerImport } from "../../../src/domain/referential/index.js";

/** Sentier hors panel — Données CASE. */
const ID_S_HORS_PANEL = "S_HORS_PANEL";
const ID_C1 = "C1";

/** Motif exact — Résultat attendu CASE / cas limite 5. */
const MOTIF_CRITERES_RESERVES = "critères réservés au panel pilote";

/** Nominal hors panel : aucun critère propre. */
const SENTIER_HORS_SANS_CRITERE = Object.freeze({
  id: ID_S_HORS_PANEL,
  estPanelPilote: false,
  criteres: Object.freeze([] as const),
});

/**
 * Cas limite 5 — critère attaché hors panel (sensibilité seule exigée
 * par les Données CASE ; autres champs non imposés ici).
 */
const SENTIER_HORS_AVEC_C1 = Object.freeze({
  id: ID_S_HORS_PANEL,
  estPanelPilote: false,
  criteres: Object.freeze([
    Object.freeze({
      id: ID_C1,
      sensibilite: "boue",
    }),
  ]),
});

type DetailRefus = {
  readonly id?: string;
  readonly identifiant?: string;
  readonly motif?: string;
};

type SentierControle = {
  readonly id?: string;
  readonly criteres?: readonly unknown[];
  readonly criteresSecurite?: readonly unknown[];
};

type ResultatControleImport = {
  readonly ok?: boolean;
  readonly valide?: boolean;
  readonly admis?: readonly SentierControle[];
  readonly sentiersAdmis?: readonly SentierControle[];
  readonly refuses?: readonly DetailRefus[];
  readonly detailsRefus?: readonly DetailRefus[];
};

function extraireAdmis(
  resultat: ResultatControleImport,
): readonly SentierControle[] {
  return Object.freeze([
    ...(resultat.admis ?? resultat.sentiersAdmis ?? []),
  ]);
}

function extraireRefus(
  resultat: ResultatControleImport,
): readonly DetailRefus[] {
  return Object.freeze([...(resultat.refuses ?? resultat.detailsRefus ?? [])]);
}

function idDuRefus(detail: DetailRefus): string | undefined {
  return detail.id ?? detail.identifiant;
}

function criteresDuSentier(sentier: SentierControle): readonly unknown[] {
  return Object.freeze([
    ...(sentier.criteres ?? sentier.criteresSecurite ?? []),
  ]);
}

function motifExactCriteresReserves(motif: string | undefined): boolean {
  return (
    (motif ?? "").trim().toLowerCase() === MOTIF_CRITERES_RESERVES.toLowerCase()
  );
}

describe("CASE-REF-27 — sentier hors panel sans critères propres", () => {
  it("test_CASE_REF_27_sentier_hors_panel_sans_criteres_propres", () => {
    // Quand — contrôle import-check du sentier hors panel sans critère.
    const resultatNominal = controlerImport(
      Object.freeze({
        sentiers: Object.freeze([SENTIER_HORS_SANS_CRITERE]),
      }),
    ) as ResultatControleImport;

    // Alors — valide, criteres = [] (0 critère associé).
    expect(
      resultatNominal.ok === true ||
        resultatNominal.valide === true ||
        extraireRefus(resultatNominal).length === 0,
    ).toBe(true);
    expect(extraireRefus(resultatNominal).length).toBe(0);

    const admisNominal = extraireAdmis(resultatNominal);
    const sentierNominal =
      admisNominal.find((s) => s.id === ID_S_HORS_PANEL) ??
      (admisNominal[0] as SentierControle | undefined);
    expect(sentierNominal).toBeDefined();
    expect(criteresDuSentier(sentierNominal as SentierControle).length).toBe(0);

    // Quand — même sentier hors panel avec C1 attaché (cas limite 5).
    const resultatInvalide = controlerImport(
      Object.freeze({
        sentiers: Object.freeze([SENTIER_HORS_AVEC_C1]),
      }),
    ) as ResultatControleImport;

    // Et — refusé avec motif exact « critères réservés au panel pilote » ;
    // 0 critère associé (critère rejeté).
    const refus = extraireRefus(resultatInvalide);
    expect(refus.length).toBeGreaterThan(0);

    const detail = refus.find(
      (d) =>
        idDuRefus(d) === ID_S_HORS_PANEL ||
        idDuRefus(d) === ID_C1 ||
        motifExactCriteresReserves(d.motif),
    );
    expect(detail).toBeDefined();
    expect(motifExactCriteresReserves(detail?.motif)).toBe(true);

    expect(
      resultatInvalide.ok === false ||
        resultatInvalide.valide === false ||
        refus.length > 0,
    ).toBe(true);

    const admisInvalide = extraireAdmis(resultatInvalide);
    const sentierApresRefus = admisInvalide.find(
      (s) => s.id === ID_S_HORS_PANEL,
    );
    if (sentierApresRefus !== undefined) {
      expect(criteresDuSentier(sentierApresRefus).length).toBe(0);
    } else {
      // Sentier entièrement refusé : aucun critère associé non plus.
      expect(admisInvalide.every((s) => s.id !== ID_S_HORS_PANEL)).toBe(true);
    }
  });
});
