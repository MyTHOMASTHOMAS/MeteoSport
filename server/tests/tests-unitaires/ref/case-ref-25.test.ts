/**
 * CASE-REF-25 — Description ordonnée des 3 parcours pilotes et fermeture
 * du panel (REQ-023, CR-001/§5.3) — SPEC-REF-05 AC-1 (cas limite 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008, ADR-012) :
 * contrôleur pur `import-check.engine` (cohérence panel / parcours) via
 * `domain/referential/index.ts` + modèle Zod d'import parcours
 * (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : refus parcours → sentier inexistant (`CASE-REF-21`) ;
 * sélection trajet conseillé (`CASE-TRAIL-26`..`32`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `controlerPanelPilote` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 → SRV-DOM-017 import-check.engine,
 *   signature-server-domain.md ; cohérence panel / parcours)
 * - `schemaImportParcoursPilote` ←
 *   `server/src/config/referential-import.config.js`
 *   (SRV-CFG-004, signature-server-config.md ; modèle parcours pilotes)
 */
import { describe, expect, it } from "vitest";

import { schemaImportParcoursPilote } from "../../../src/config/referential-import.config.js";
import { controlerPanelPilote } from "../../../src/domain/referential/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Identifiants des 3 parcours pilotes uniques — Données CASE. */
const ID_POSSESSION_MAFATE = "possession-mafate";
const ID_ROCHE_ECRITE = "roche-ecrite";
const ID_PITON_DES_NEIGES = "piton-des-neiges";

/** Cas limite 4 — hors panel (4e parcours / variante). */
const ID_GRAND_BENARE = "grand-benare";
const ID_ROCHE_ECRITE_VARIANTE = "roche-ecrite-variante";

/** Ordres stricts de sentiers — Données CASE / Résultat attendu. */
const ORDRE_POSSESSION_MAFATE = Object.freeze(["S1", "S2", "S3"] as const);
const ORDRE_ROCHE_ECRITE = Object.freeze(["S4", "S5"] as const);
const ORDRE_PITON_DES_NEIGES = Object.freeze(["S6", "S7"] as const);

/** Cardinal exact du panel fermé — Résultat attendu CASE. */
const CARDINAL_PANEL = 3;

const PARCOURS_POSSESSION_MAFATE = Object.freeze({
  id: ID_POSSESSION_MAFATE,
  nom: "La Possession → Mafate",
  sentierIds: ORDRE_POSSESSION_MAFATE,
});

const PARCOURS_ROCHE_ECRITE = Object.freeze({
  id: ID_ROCHE_ECRITE,
  nom: "Roche Écrite",
  sentierIds: ORDRE_ROCHE_ECRITE,
});

const PARCOURS_PITON_DES_NEIGES = Object.freeze({
  id: ID_PITON_DES_NEIGES,
  nom: "Piton des Neiges",
  sentierIds: ORDRE_PITON_DES_NEIGES,
});

/** Panel nominal — exactement les 3 parcours autorisés. */
const PANEL_TROIS_PARCOURS = Object.freeze([
  PARCOURS_POSSESSION_MAFATE,
  PARCOURS_ROCHE_ECRITE,
  PARCOURS_PITON_DES_NEIGES,
]);

/** Tentative d'ajout d'un 4e parcours — cas limite 4. */
const PANEL_AVEC_4E = Object.freeze([
  ...PANEL_TROIS_PARCOURS,
  Object.freeze({
    id: ID_GRAND_BENARE,
    nom: "Grand Bénare",
    sentierIds: Object.freeze(["S8"] as const),
  }),
]);

/** Tentative d'ajout d'une variante — cas limite 4. */
const PANEL_AVEC_VARIANTE = Object.freeze([
  ...PANEL_TROIS_PARCOURS,
  Object.freeze({
    id: ID_ROCHE_ECRITE_VARIANTE,
    nom: "Roche Écrite (variante)",
    sentierIds: Object.freeze(["S4", "S5"] as const),
  }),
]);

type ParcoursPiloteLu = {
  readonly id?: string;
  readonly nom?: string;
  readonly sentierIds?: readonly string[];
  readonly sentiers?: readonly string[];
};

type DetailRefus = {
  readonly id?: string;
  readonly identifiant?: string;
  readonly motif?: string;
};

type ResultatControlePanel = {
  readonly admis?: readonly ParcoursPiloteLu[];
  readonly parcoursAdmis?: readonly ParcoursPiloteLu[];
  readonly parcours?: readonly ParcoursPiloteLu[];
  readonly refuses?: readonly DetailRefus[];
  readonly detailsRefus?: readonly DetailRefus[];
  readonly panelFerme?: boolean;
  readonly ok?: boolean;
  readonly valide?: boolean;
  readonly motif?: string;
};

function lireSentierIds(parcours: ParcoursPiloteLu): readonly string[] {
  return Object.freeze([...(parcours.sentierIds ?? parcours.sentiers ?? [])]);
}

function extraireAdmis(
  resultat: ResultatControlePanel,
): readonly ParcoursPiloteLu[] {
  const liste =
    resultat.admis ?? resultat.parcoursAdmis ?? resultat.parcours ?? [];
  return Object.freeze([...liste]);
}

function extraireRefus(
  resultat: ResultatControlePanel,
): readonly DetailRefus[] {
  const liste = resultat.refuses ?? resultat.detailsRefus ?? [];
  return Object.freeze([...liste]);
}

function idDuRefus(detail: DetailRefus): string | undefined {
  return detail.id ?? detail.identifiant;
}

function motifIndiquePanelFerme(detail: DetailRefus): boolean {
  const motif = (detail.motif ?? "").toLowerCase();
  return (
    motif.includes("panel") ||
    motif.includes("fermé") ||
    motif.includes("ferme") ||
    motif.includes("hors panel") ||
    motif.includes("non prévu") ||
    motif.includes("variante") ||
    motif.includes("4e") ||
    motif.includes("quatrième")
  );
}

function controlerOuLever(
  panel: readonly ParcoursPiloteLu[],
): ResultatControlePanel {
  try {
    // Signature attendue (import-check) : panel = liste ordonnée des parcours.
    return controlerPanelPilote(panel);
  } catch (erreur) {
    // Refus par exception (panel fermé) — aucun filtrage métier inventé ici.
    const message =
      erreur instanceof Error ? erreur.message : enTexte(erreur ?? "");
    const horsPanel = panel.find(
      (p) => p.id === ID_GRAND_BENARE || p.id === ID_ROCHE_ECRITE_VARIANTE,
    );
    return Object.freeze({
      ok: false,
      valide: false,
      panelFerme: true,
      admis: Object.freeze([] as const),
      refuses: Object.freeze([
        Object.freeze({
          id: horsPanel?.id,
          motif: message || "panel pilote fermé",
        }),
      ]),
      motif: message || "panel pilote fermé",
    });
  }
}

describe("CASE-REF-25 — trois parcours pilotes ordonnés et panel fermé", () => {
  it("test_CASE_REF_25_trois_parcours_pilotes_ordonnes_et_panel_ferme", () => {
    // Étant donné — modèle d'import (SRV-CFG-004) accepte chaque parcours
    // comme liste ordonnée de sentiers du référentiel.
    for (const parcours of PANEL_TROIS_PARCOURS) {
      const parse = schemaImportParcoursPilote.safeParse(parcours);
      expect(parse.success).toBe(true);
      if (parse.success) {
        const lu = parse.data as ParcoursPiloteLu;
        expect(lireSentierIds(lu)).toEqual([...lireSentierIds(parcours)]);
      }
    }

    // Quand — le contrôleur du référentiel pilote (import-check) valide le panel.
    const resultatNominal = controlerOuLever(PANEL_TROIS_PARCOURS);
    const admis = extraireAdmis(resultatNominal);

    // Alors — cardinal exact = 3 ; ordres stricts conservés.
    expect(admis.length).toBe(CARDINAL_PANEL);

    const possession = admis.find((p) => p.id === ID_POSSESSION_MAFATE);
    const roche = admis.find((p) => p.id === ID_ROCHE_ECRITE);
    const piton = admis.find((p) => p.id === ID_PITON_DES_NEIGES);

    expect(possession).toBeDefined();
    expect(roche).toBeDefined();
    expect(piton).toBeDefined();

    expect(lireSentierIds(possession as ParcoursPiloteLu)).toEqual([
      ...ORDRE_POSSESSION_MAFATE,
    ]);
    expect(lireSentierIds(roche as ParcoursPiloteLu)).toEqual([
      ...ORDRE_ROCHE_ECRITE,
    ]);
    expect(lireSentierIds(piton as ParcoursPiloteLu)).toEqual([
      ...ORDRE_PITON_DES_NEIGES,
    ]);

    // Aucun refus sur le panel nominal fermé à 3.
    expect(extraireRefus(resultatNominal).length).toBe(0);
    if (resultatNominal.ok !== undefined) {
      expect(resultatNominal.ok).toBe(true);
    }
    if (resultatNominal.valide !== undefined) {
      expect(resultatNominal.valide).toBe(true);
    }

    // Et — cas limite 4 : ajout d'un 4e parcours « grand-benare » refusé
    // (panel pilote fermé).
    const resultat4e = controlerOuLever(PANEL_AVEC_4E);
    const admisApres4e = extraireAdmis(resultat4e);
    const refus4e = extraireRefus(resultat4e);

    expect(admisApres4e.every((p) => p.id !== ID_GRAND_BENARE)).toBe(true);
    if (admisApres4e.length > 0) {
      expect(admisApres4e.length).toBe(CARDINAL_PANEL);
    }
    expect(
      refus4e.some((d) => idDuRefus(d) === ID_GRAND_BENARE) ||
        resultat4e.ok === false ||
        resultat4e.valide === false ||
        resultat4e.panelFerme === true,
    ).toBe(true);
    const detailGrandBenare = refus4e.find(
      (d) => idDuRefus(d) === ID_GRAND_BENARE,
    );
    if (detailGrandBenare !== undefined) {
      expect(motifIndiquePanelFerme(detailGrandBenare)).toBe(true);
    }

    // Et — cas limite 4 : variante « roche-ecrite-variante » refusée
    // (panel fermé, sans variante parallèle).
    const resultatVariante = controlerOuLever(PANEL_AVEC_VARIANTE);
    const admisApresVariante = extraireAdmis(resultatVariante);
    const refusVariante = extraireRefus(resultatVariante);

    expect(
      admisApresVariante.every((p) => p.id !== ID_ROCHE_ECRITE_VARIANTE),
    ).toBe(true);
    if (admisApresVariante.length > 0) {
      expect(admisApresVariante.length).toBe(CARDINAL_PANEL);
    }
    expect(
      refusVariante.some((d) => idDuRefus(d) === ID_ROCHE_ECRITE_VARIANTE) ||
        resultatVariante.ok === false ||
        resultatVariante.valide === false ||
        resultatVariante.panelFerme === true,
    ).toBe(true);
    const detailVariante = refusVariante.find(
      (d) => idDuRefus(d) === ID_ROCHE_ECRITE_VARIANTE,
    );
    if (detailVariante !== undefined) {
      expect(motifIndiquePanelFerme(detailVariante)).toBe(true);
    }
  });
});
