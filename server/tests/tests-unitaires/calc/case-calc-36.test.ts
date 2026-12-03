/**
 * CASE-CALC-36 — Conformité documentaire de `tdd/docs/regles-calcul.md` :
 * références publiques R-05 et validation client datée (SPEC-CALC-08 AC-4,
 * R-05, R-20, REQ-012, ADR-008 pt 9, ADR-011 pt 15).
 * Phase rouge TDD : le document de règles n'est pas encore fourni à la recette.
 *
 * Frontière : exécution numérique des formules / jeux JSON → CASE-CALC-34 ;
 * règles de sécurité sentiers panel → CASE-TRAIL-55.
 *
 * Couches ciblées (signatures, hors import runtime — test documentaire) :
 * - SRV-CFG-005 rule-tables.config (`signature-server-config.md`) — schéma
 *   référence publique + date validation client
 * - SRV-DOM-005 rule-table.types / SRV-SVC-002 rule-tables.service
 *   (`signature-server-domain.md`, `signature-server-services.md`)
 * - ADR-008 pt 9 : `tdd/docs/regles-calcul.md` source de vérité documentaire
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — fichier contrôlé. */
const CHEMIN_REGLES = path.join(RACINE_PROJET, "tdd/docs/regles-calcul.md");

/**
 * Sections obligatoires (Données CASE).
 * Libellés acceptés : titre exact ou variante proche (accents / R-20 / REQ-012).
 */
const SECTIONS_OBLIGATOIRES = Object.freeze([
  Object.freeze({
    id: "temps",
    libelle: "Temps de parcours",
    motifsTitre: Object.freeze([
      /^#+\s*temps\s+de\s+parcours\b/i,
      /^#+\s*temps\b/i,
    ]),
    exigeReferencePubliqueR05: true,
    exigeValidationClient: true,
  }),
  Object.freeze({
    id: "niveau",
    libelle: "Niveau VMA (R-20)",
    motifsTitre: Object.freeze([
      /^#+\s*niveau\s+vma\b/i,
      /^#+\s*niveau\s+utilisateur\b/i,
      /^#+\s*paliers?\s+vma\b/i,
    ]),
    exigeReferencePubliqueR05: false,
    exigeValidationClient: true,
  }),
  Object.freeze({
    id: "ravitaillement",
    libelle: "Ravitaillement",
    motifsTitre: Object.freeze([
      /^#+\s*ravitaillement\b/i,
      /^#+\s*quantit[eé]s?\b/i,
      /^#+\s*eau\s+et\s+nourriture\b/i,
    ]),
    exigeReferencePubliqueR05: true,
    exigeValidationClient: true,
  }),
  Object.freeze({
    id: "equipement",
    libelle: "Équipement (REQ-012)",
    motifsTitre: Object.freeze([
      /^#+\s*[eé]quipement\b/i,
      /^#+\s*grille\s+d['']?[eé]quipement\b/i,
    ]),
    exigeReferencePubliqueR05: false,
    exigeValidationClient: true,
  }),
  Object.freeze({
    id: "verdict",
    libelle: "Verdict",
    motifsTitre: Object.freeze([/^#+\s*verdict\b/i]),
    exigeReferencePubliqueR05: true,
    exigeValidationClient: true,
  }),
] as const);

/** Date de validation client explicite YYYY-MM-DD (Données CASE). */
const MOTIF_DATE_ISO = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/;

const MOTIFS_VALIDATION_CLIENT = Object.freeze([
  /validation\s+client/i,
  /valid[eé]e?\s+par\s+le\s+client/i,
  /date\s+de\s+validation/i,
  /valid[eé]e?\s+[aà]\s+la\s+recette/i,
]);

const MOTIFS_PROVISOIRE_INTERDIT = Object.freeze([
  /\b[aà]\s+valider\b/i,
  /\bprovisoire\b/i,
  /\b[aà]\s+d[eé]finir\b/i,
  /\bTODO\b/,
  /\bTBD\b/i,
]);

const MOTIFS_REFERENCE_PUBLIQUE = Object.freeze([
  /\bR-05\b/,
  /r[eé]f[eé]rence\s+publique/i,
  /source\s+publique/i,
  /https?:\/\/\S+/i,
  /\bdoi:\S+/i,
  /\bISBN[:\s]/d/i,
]);

type BlocSection = {
  readonly id: string;
  readonly libelle: string;
  readonly titre: string;
  readonly corps: string;
};

function lireDocumentRegles(): string {
  expect(
    fs.existsSync(CHEMIN_REGLES),
    `fichier manquant : tdd/docs/regles-calcul.md (ADR-008 pt 9 / Données CASE)`,
  ).toBe(true);
  const contenu = fs.readFileSync(CHEMIN_REGLES, "utf8");
  expect(
    contenu.trim().length,
    "tdd/docs/regles-calcul.md doit être lisible et non vide",
  ).toBeGreaterThan(0);
  return contenu;
}

function decouperSections(markdown: string): readonly BlocSection[] {
  const lignes = markdown.split(/\r?\n/);
  const indicesTitres: { ligne: number; texte: string }[] = [];
  for (let i = 0; i < lignes.length; i += 1) {
    if (/^#+\s+\S/.test(lignes[i] ?? "")) {
      indicesTitres.push({ ligne: i, texte: (lignes[i] ?? "").trim() });
    }
  }

  const blocs: BlocSection[] = [];
  for (const section of SECTIONS_OBLIGATOIRES) {
    const titreTrouve = indicesTitres.find((t) =>
      section.motifsTitre.some((motif) => motif.test(t.texte)),
    );
    expect(
      titreTrouve,
      `section obligatoire absente : « ${section.libelle} »`,
    ).toBeDefined();

    const debut = titreTrouve!.ligne;
    const indexCourant = indicesTitres.findIndex((t) => t.ligne === debut);
    const fin =
      indexCourant >= 0 && indexCourant + 1 < indicesTitres.length
        ? indicesTitres[indexCourant + 1]!.ligne
        : lignes.length;
    const corps = lignes.slice(debut, fin).join("\n");
    blocs.push({
      id: section.id,
      libelle: section.libelle,
      titre: titreTrouve!.texte,
      corps,
    });
  }
  return Object.freeze(blocs);
}

function aReferencePublique(corps: string): boolean {
  return MOTIFS_REFERENCE_PUBLIQUE.some((motif) => motif.test(corps));
}

function aValidationClientDatee(corps: string): boolean {
  const mentionValidation = MOTIFS_VALIDATION_CLIENT.some((motif) =>
    motif.test(corps),
  );
  const dateIso = MOTIF_DATE_ISO.test(corps);
  return mentionValidation && dateIso;
}

function aStatutProvisoireInterdit(corps: string): boolean {
  // Une date ISO présente n'autorise pas pour autant « à valider » / « provisoire »
  // comme seule mention de validation.
  if (!aValidationClientDatee(corps)) {
    return MOTIFS_PROVISOIRE_INTERDIT.some((motif) => motif.test(corps));
  }
  // Si validation datée OK, on refuse seulement les marqueurs exclusifs de non-validation
  // sur la ligne de validation elle-même.
  const lignesValidation = corps
    .split(/\r?\n/)
    .filter((l) => MOTIFS_VALIDATION_CLIENT.some((m) => m.test(l)));
  return lignesValidation.some((ligne) =>
    MOTIFS_PROVISOIRE_INTERDIT.some((motif) => motif.test(ligne)),
  );
}

describe("CASE-CALC-36 — conformité documentaire regles-calcul.md", () => {
  it("test_CASE_CALC_36_conformite_documentation_regles_calcul_r05_validation", () => {
    const markdown = lireDocumentRegles();
    const sections = decouperSections(markdown);

    expect(sections.length).toBe(SECTIONS_OBLIGATOIRES.length);

    for (const meta of SECTIONS_OBLIGATOIRES) {
      const bloc = sections.find((s) => s.id === meta.id);
      expect(bloc, `bloc « ${meta.libelle} » non extrait`).toBeDefined();
      const corps = bloc!.corps;

      // --- Référence publique R-05 : temps, quantités, verdict ---
      if (meta.exigeReferencePubliqueR05) {
        expect(
          aReferencePublique(corps),
          `« ${meta.libelle} » doit citer une référence publique (R-05)`,
        ).toBe(true);
        expect(
          /\bR-05\b/.test(corps) || aReferencePublique(corps),
          `« ${meta.libelle} » : R-05 / source publique absente`,
        ).toBe(true);
      }

      // --- Validation client datée YYYY-MM-DD (R-05, R-20, REQ-012) ---
      if (meta.exigeValidationClient) {
        expect(
          aValidationClientDatee(corps),
          `« ${meta.libelle} » doit porter une validation client datée (YYYY-MM-DD)`,
        ).toBe(true);
        expect(
          aStatutProvisoireInterdit(corps),
          `« ${meta.libelle} » ne doit pas rester au statut provisoire / à valider`,
        ).toBe(false);
      }
    }

    // Contrôles croisés Gherkin : R-05 sur temps + ravitaillement + verdict.
    const idsR05 = ["temps", "ravitaillement", "verdict"] as const;
    for (const id of idsR05) {
      const bloc = sections.find((s) => s.id === id)!;
      expect(
        aReferencePublique(bloc.corps),
        `référence publique manquante pour ${id}`,
      ).toBe(true);
    }

    // Toutes les règles actives (5 sections) ont une date de validation client.
    for (const bloc of sections) {
      expect(
        MOTIF_DATE_ISO.test(bloc.corps),
        `date YYYY-MM-DD absente dans « ${bloc.libelle} »`,
      ).toBe(true);
    }

    // Hors portée : exécution numérique → CASE-CALC-34.
  });
});
