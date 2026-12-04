/**
 * CASE-ARCH-23 — Volumétrie des fichiers sources (.ts et .tsx) bornée à ≤ 300
 * lignes physiques ou @fileExemption en ligne 1 (SPEC-ARCH-07 AC-1,
 * ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : audit des 371 modules cibles (signature.md) sous
 * shared/src/, web/src/ et server/src/ (hors *.d.ts, *.generated.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  formatViolationsMessage,
  type ArchitectureViolation,
} from "../../../../tests/helpers/arch-violation-formatter.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/**
 * Périmètre analysé (Données CASE) — inventaire 371 modules :
 * shared/src (40, signature-shared.md), web/src (141, signature-web-*.md),
 * server/src (190, signature-server-*.md) — tdd/docs/signature/signature.md.
 */
const REPERTORIES_CIBLES = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

/** Seuil unique (Données CASE / SPEC-ARCH-07 AC-1). */
const SEUIL_LIGNES_FICHIER = 300;

/**
 * Motif @fileExemption <motif> : balise + raison non vide (SPEC cas limite 3).
 */
// Raison non vide sur la même ligne que la balise : `\s+` ne doit pas
// franchir la fin de ligne et prendre la fermeture `*/` pour une raison.
const MOTIF_FILE_EXEMPTION = /@fileExemption[^\S\r\n]+[^\s*]/u;

/** Résultat attendu calculé à la main (CASE-ARCH-23). */
const RESULTAT_ATTENDU = Object.freeze({
  fichiersAuDelaDuSeuilSansExemptionL1: 0,
});

function collecterFichiersTs(dirAbs: string): string[] {
  if (!fs.existsSync(dirAbs)) {
    return [];
  }
  const fichiers: string[] = [];
  const entrees = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const entree of entrees) {
    const plein = path.join(dirAbs, entree.name);
    if (entree.isDirectory()) {
      fichiers.push(...collecterFichiersTs(plein));
      continue;
    }
    if (!entree.isFile()) {
      continue;
    }
    if (
      entree.name.endsWith(".d.ts") ||
      entree.name.endsWith(".generated.ts")
    ) {
      continue;
    }
    if (entree.name.endsWith(".ts") || entree.name.endsWith(".tsx")) {
      fichiers.push(plein);
    }
  }
  return fichiers;
}

function versRelatifPosix(absPath: string): string {
  return path.relative(RACINE_PROJET, absPath).split(path.sep).join("/");
}

/**
 * Marque les indices de lignes appartenant à un bloc TSDoc `/** ... *\/`
 * (hors commentaires `//` et `/* *\/` non-TSDoc, inclus dans le comptage).
 */
function indicesLignesTsDoc(lignes: readonly string[]): ReadonlySet<number> {
  const exclus = new Set<number>();
  let dansTsDoc = false;

  for (let i = 0; i < lignes.length; i += 1) {
    const ligne = lignes[i] ?? "";
    let reste = ligne;

    if (!dansTsDoc) {
      const debut = reste.indexOf("/**");
      if (debut === -1) {
        continue;
      }
      dansTsDoc = true;
      exclus.add(i);
      reste = reste.slice(debut + 3);
    } else {
      exclus.add(i);
    }

    while (dansTsDoc) {
      const fin = reste.indexOf("*/");
      if (fin === -1) {
        break;
      }
      dansTsDoc = false;
      reste = reste.slice(fin + 2);
      const prochain = reste.indexOf("/**");
      if (prochain === -1) {
        break;
      }
      dansTsDoc = true;
      reste = reste.slice(prochain + 3);
    }
  }

  return exclus;
}

/**
 * Règle de comptage (Données CASE) :
 * - hors blocs TSDoc `/** ... *\/` ;
 * - `//` et `/* *\/` non-TSDoc inclus ;
 * - séquence de blancs consécutifs = 0 ; blanc isolé = 1.
 */
function compterLignesPhysiques(contenu: string): number {
  const lignes = contenu.split(/\r?\n/u);
  const exclusTsDoc = indicesLignesTsDoc(lignes);
  let total = 0;
  let blancsConsecutifs = 0;

  const flushBlancs = (): void => {
    if (blancsConsecutifs === 1) {
      total += 1;
    }
    // séquence ≥ 2 → 0
    blancsConsecutifs = 0;
  };

  for (let i = 0; i < lignes.length; i += 1) {
    if (exclusTsDoc.has(i)) {
      continue;
    }
    const ligne = lignes[i] ?? "";
    if (ligne.trim() === "") {
      blancsConsecutifs += 1;
      continue;
    }
    flushBlancs();
    total += 1;
  }
  flushBlancs();

  return total;
}

/**
 * Premier bloc TSDoc démarrant en ligne physique 1 + @fileExemption <motif>
 * avec raison non vide (Gherkin Alors/Et, SPEC cas limites 2–4).
 */
function aExemptionFichierValideEnLigne1(contenu: string): boolean {
  const lignes = contenu.split(/\r?\n/u);
  if (lignes.length === 0) {
    return false;
  }
  const premiere = lignes[0] ?? "";
  if (!premiere.trimStart().startsWith("/**")) {
    return false;
  }

  const exclus = indicesLignesTsDoc(lignes);
  if (!exclus.has(0)) {
    return false;
  }

  const morceaux: string[] = [];
  for (const idx of [...exclus].sort((a, b) => a - b)) {
    if (idx > 0 && !exclus.has(idx - 1) && morceaux.length > 0) {
      break;
    }
    morceaux.push(lignes[idx] ?? "");
  }
  const bloc = morceaux.join("\n");
  return MOTIF_FILE_EXEMPTION.test(bloc);
}

function estFichierConformeAuSeuil(contenu: string): boolean {
  const lignes = compterLignesPhysiques(contenu);
  if (lignes <= SEUIL_LIGNES_FICHIER) {
    return true;
  }
  return aExemptionFichierValideEnLigne1(contenu);
}

/**
 * Construit un corps synthétique de N lignes physiques comptées
 * (hors TSDoc) pour les cas limites 300 / 301 (revue CASE).
 */
function corpsAvecNLignesPhysiques(n: number): string {
  return Array.from({ length: n }, (_, i) => `const x${i} = ${i};`).join("\n");
}

function auditerVolumetrieFichiers(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_CIBLES) {
    const dirAbs = path.join(RACINE_PROJET, relDir);
    for (const absPath of collecterFichiersTs(dirAbs)) {
      const relPath = versRelatifPosix(absPath);
      const contenu = fs.readFileSync(absPath, "utf8");
      const lignes = compterLignesPhysiques(contenu);

      if (lignes <= SEUIL_LIGNES_FICHIER) {
        continue;
      }
      if (aExemptionFichierValideEnLigne1(contenu)) {
        continue;
      }

      const hasTag = /@fileExemption/u.test(
        (contenu.split(/\r?\n/u)[0] ?? "") +
          "\n" +
          (contenu.match(/^\/\*\*[\s\S]*?\*\//u)?.[0] ?? ""),
      );
      violations.push(
        Object.freeze({
          file: relPath,
          line: 1,
          message: hasTag
            ? `Fichier ${lignes} lignes physiques (> ${SEUIL_LIGNES_FICHIER}) : @fileExemption sans motif non vide en TSDoc L1`
            : `Fichier ${lignes} lignes physiques (> ${SEUIL_LIGNES_FICHIER}) sans @fileExemption <motif> en TSDoc L1`,
        }),
      );
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

describe("CASE-ARCH-23 — Volumétrie fichiers ≤ 300 lignes ou @fileExemption L1", () => {
  it("test_CASE_ARCH_23_file_line_limit_300_and_file_exemption", () => {
    // Cas limites SPEC-ARCH-07 (revue CASE) : 300 conforme ; 301 sans exemption
    // et @fileExemption sans motif → non conforme.
    expect(compterLignesPhysiques(corpsAvecNLignesPhysiques(300))).toBe(300);
    expect(estFichierConformeAuSeuil(corpsAvecNLignesPhysiques(300))).toBe(
      true,
    );

    const corps301 = corpsAvecNLignesPhysiques(301);
    expect(compterLignesPhysiques(corps301)).toBe(301);
    expect(estFichierConformeAuSeuil(corps301)).toBe(false);

    const avecExemptionVide = `/**\n * @fileExemption\n */\n${corps301}`;
    expect(aExemptionFichierValideEnLigne1(avecExemptionVide)).toBe(false);
    expect(estFichierConformeAuSeuil(avecExemptionVide)).toBe(false);

    const avecExemptionValide = `/**\n * @fileExemption module généré hors découpage manuel\n */\n${corps301}`;
    expect(aExemptionFichierValideEnLigne1(avecExemptionValide)).toBe(true);
    expect(estFichierConformeAuSeuil(avecExemptionValide)).toBe(true);

    // Blanc isolé = 1 ; séquence de blancs consécutifs = 0 ; TSDoc exclu.
    expect(compterLignesPhysiques("const a = 1;\n\nconst b = 2;")).toBe(3);
    expect(compterLignesPhysiques("const a = 1;\n\n\nconst b = 2;")).toBe(2);
    expect(
      compterLignesPhysiques("/**\n * doc\n */\nconst a = 1;\n// commentaire"),
    ).toBe(2);

    const violations = auditerVolumetrieFichiers();
    expect(
      violations,
      formatViolationsMessage(
        `Fichiers > ${SEUIL_LIGNES_FICHIER} lignes sans @fileExemption <motif> en L1 (attendu : 0)`,
        violations,
      ),
    ).toEqual([]);
    expect(violations.length).toBe(
      RESULTAT_ATTENDU.fichiersAuDelaDuSeuilSansExemptionL1,
    );
  });
});
