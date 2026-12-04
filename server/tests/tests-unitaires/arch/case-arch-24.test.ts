/**
 * CASE-ARCH-24 — Volumétrie des fonctions, méthodes et composants React
 * bornée à ≤ 300 lignes physiques ou @functionExemption (SPEC-ARCH-07 AC-2,
 * ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : parcours AST des corps sous shared/src/, web/src/ et
 * server/src/ (371 modules cibles, signature.md).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import ts from "typescript";

import {
  formatViolationsMessage,
  type ArchitectureViolation,
} from "../../../../tests/helpers/arch-violation-formatter.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/**
 * Périmètre (Gherkin) — inventaire 371 modules :
 * shared/src (signature-shared.md), web/src (signature-web-*.md),
 * server/src (signature-server-*.md) — tdd/docs/signature/signature.md.
 */
const REPERTORIES_CIBLES = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

/** Seuil unique (Données CASE / SPEC-ARCH-07 AC-2). */
const SEUIL_LIGNES_CORPS = 300;

/**
 * Motif @functionExemption <motif> : balise + raison non vide
 * (SPEC cas limite 3, Gherkin Et).
 */
// Raison non vide sur la même ligne que la balise (pas la fermeture `*/`).
const MOTIF_FUNCTION_EXEMPTION = /@functionExemption[^\S\r\n]+[^\s*]/u;

/** Résultat attendu calculé à la main (CASE-ARCH-24). */
const RESULTAT_ATTENDU = Object.freeze({
  fonctionsAuDelaDuSeuilSansExemption: 0,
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
 * Même formule que CASE-ARCH-23 (Données) + exclusion des lignes `{` / `}` seules
 * pour un BlockStatement (SPEC-ARCH-07 / Gherkin Quand).
 */
function compterLignesPhysiquesCorps(contenu: string): number {
  const lignes = contenu.split(/\r?\n/u);
  const exclusTsDoc = indicesLignesTsDoc(lignes);
  let total = 0;
  let blancsConsecutifs = 0;

  const flushBlancs = (): void => {
    if (blancsConsecutifs === 1) {
      total += 1;
    }
    blancsConsecutifs = 0;
  };

  for (let i = 0; i < lignes.length; i += 1) {
    if (exclusTsDoc.has(i)) {
      continue;
    }
    const ligne = lignes[i] ?? "";
    const trimmee = ligne.trim();
    if (trimmee === "") {
      blancsConsecutifs += 1;
      continue;
    }
    if (trimmee === "{" || trimmee === "}") {
      flushBlancs();
      continue;
    }
    flushBlancs();
    total += 1;
  }
  flushBlancs();

  return total;
}

function estFonctionMesurable(
  node: ts.Node,
): node is
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node)
  );
}

/**
 * Texte du corps : BlockStatement ou Expression de fléchée (Données / Gherkin).
 */
function texteCorpsFonction(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration,
  sourceFile: ts.SourceFile,
): string | undefined {
  const body = node.body;
  if (body === undefined) {
    return undefined;
  }
  if (ts.isBlock(body)) {
    return body.getText(sourceFile);
  }
  return body.getText(sourceFile);
}

/**
 * Nœud porteur du TSDoc immédiatement précédent (variable / propriété /
 * déclaration pour fléchées et FunctionExpression).
 */
function noeudPourTsDocPrecedent(node: ts.Node): ts.Node {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const parent = node.parent;
    if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
      return parent.parent.parent;
    }
    if (
      (ts.isPropertyAssignment(parent) ||
        ts.isPropertyDeclaration(parent) ||
        ts.isBinaryExpression(parent)) &&
      (("initializer" in parent && parent.initializer === node) ||
        (ts.isBinaryExpression(parent) && parent.right === node))
    ) {
      return parent;
    }
  }
  return node;
}

function tsDocImmediatementPrecedent(
  node: ts.Node,
  sourceFile: ts.SourceFile,
): string | undefined {
  const cible = noeudPourTsDocPrecedent(node);
  const ranges = ts.getLeadingCommentRanges(
    sourceFile.text,
    // Les commentaires de tête se trouvent avant `getStart()` (trivia).
    cible.getFullStart(),
  );
  if (ranges === undefined || ranges.length === 0) {
    return undefined;
  }
  for (let i = ranges.length - 1; i >= 0; i -= 1) {
    const range = ranges[i];
    if (range === undefined) {
      continue;
    }
    const texte = sourceFile.text.slice(range.pos, range.end);
    if (texte.trimStart().startsWith("/**")) {
      return texte;
    }
  }
  return undefined;
}

function aFunctionExemptionValide(
  node: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const tsDoc = tsDocImmediatementPrecedent(node, sourceFile);
  if (tsDoc === undefined) {
    return false;
  }
  return MOTIF_FUNCTION_EXEMPTION.test(tsDoc);
}

function nomSymbole(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration,
): string {
  if (
    (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) &&
    node.name !== undefined
  ) {
    return node.name.getText();
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const parent = node.parent;
    if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
      return parent.name.text;
    }
    if (
      ts.isPropertyAssignment(parent) &&
      (ts.isIdentifier(parent.name) || ts.isStringLiteral(parent.name))
    ) {
      return parent.name.getText();
    }
  }
  return "<anonyme>";
}

function ligneDe(sourceFile: ts.SourceFile, node: ts.Node): number {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  );
}

function auditerVolumetrieFonctions(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_CIBLES) {
    const dirAbs = path.join(RACINE_PROJET, relDir);
    for (const absPath of collecterFichiersTs(dirAbs)) {
      const relPath = versRelatifPosix(absPath);
      const contenu = fs.readFileSync(absPath, "utf8");
      const sourceFile = ts.createSourceFile(
        relPath,
        contenu,
        ts.ScriptTarget.Latest,
        true,
        absPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );

      const visiter = (node: ts.Node): void => {
        if (estFonctionMesurable(node)) {
          const texteCorps = texteCorpsFonction(node, sourceFile);
          if (texteCorps !== undefined) {
            const lignes = compterLignesPhysiquesCorps(texteCorps);
            if (
              lignes > SEUIL_LIGNES_CORPS &&
              !aFunctionExemptionValide(node, sourceFile)
            ) {
              const symbole = nomSymbole(node);
              const tsDoc = tsDocImmediatementPrecedent(node, sourceFile);
              const hasTag =
                tsDoc !== undefined && /@functionExemption/u.test(tsDoc);
              violations.push(
                Object.freeze({
                  file: relPath,
                  line: ligneDe(sourceFile, node),
                  symbol: symbole,
                  message: hasTag
                    ? `Corps ${lignes} lignes (> ${SEUIL_LIGNES_CORPS}) : @functionExemption sans motif non vide dans le TSDoc précédent`
                    : `Corps ${lignes} lignes (> ${SEUIL_LIGNES_CORPS}) sans @functionExemption <motif> dans le TSDoc immédiatement précédent`,
                }),
              );
            }
          }
        }
        ts.forEachChild(node, visiter);
      };

      visiter(sourceFile);
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

describe("CASE-ARCH-24 — Volumétrie corps de fonctions ≤ 300 ou @functionExemption", () => {
  it("test_CASE_ARCH_24_function_line_limit_300_and_exemption", () => {
    // Formule de comptage (Données) : 300 conforme ; accolades seules exclues.
    const corps300 = `{\n${Array.from({ length: 300 }, (_, i) => `  const x${i} = ${i};`).join("\n")}\n}`;
    expect(compterLignesPhysiquesCorps(corps300)).toBe(300);

    const corps301 = `{\n${Array.from({ length: 301 }, (_, i) => `  const x${i} = ${i};`).join("\n")}\n}`;
    expect(compterLignesPhysiquesCorps(corps301)).toBe(301);

    const sourceSansExemption = ts.createSourceFile(
      "fixture-sans.ts",
      `function tropLongue() ${corps301}\n`,
      ts.ScriptTarget.Latest,
      true,
    );
    let fnSans: ts.FunctionDeclaration | undefined;
    ts.forEachChild(sourceSansExemption, (n) => {
      if (ts.isFunctionDeclaration(n)) {
        fnSans = n;
      }
    });
    expect(fnSans).toBeDefined();
    expect(aFunctionExemptionValide(fnSans!, sourceSansExemption)).toBe(false);

    const sourceExemptionVide = ts.createSourceFile(
      "fixture-vide.ts",
      `/**\n * @functionExemption\n */\nfunction tropLongue() ${corps301}\n`,
      ts.ScriptTarget.Latest,
      true,
    );
    let fnVide: ts.FunctionDeclaration | undefined;
    ts.forEachChild(sourceExemptionVide, (n) => {
      if (ts.isFunctionDeclaration(n)) {
        fnVide = n;
      }
    });
    expect(fnVide).toBeDefined();
    expect(aFunctionExemptionValide(fnVide!, sourceExemptionVide)).toBe(false);

    const sourceExemptionOk = ts.createSourceFile(
      "fixture-ok.ts",
      `/**\n * @functionExemption orchestration legacy non découpable\n */\nfunction tropLongue() ${corps301}\n`,
      ts.ScriptTarget.Latest,
      true,
    );
    let fnOk: ts.FunctionDeclaration | undefined;
    ts.forEachChild(sourceExemptionOk, (n) => {
      if (ts.isFunctionDeclaration(n)) {
        fnOk = n;
      }
    });
    expect(fnOk).toBeDefined();
    expect(aFunctionExemptionValide(fnOk!, sourceExemptionOk)).toBe(true);

    const violations = auditerVolumetrieFonctions();
    expect(
      violations,
      formatViolationsMessage(
        `Fonctions > ${SEUIL_LIGNES_CORPS} lignes sans @functionExemption <motif> (attendu : 0)`,
        violations,
      ),
    ).toEqual([]);
    expect(violations.length).toBe(
      RESULTAT_ATTENDU.fonctionsAuDelaDuSeuilSansExemption,
    );
  });
});
