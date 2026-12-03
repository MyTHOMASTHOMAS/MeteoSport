/**
 * CASE-ARCH-25 — Arité maximale des fonctions et méthodes bornée à ≤ 4
 * paramètres positionnels (SPEC-ARCH-07 AC-3, ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : comptage AST `parameters.length` sur shared/src/, web/src/
 * et server/src/ (371 modules cibles, signature.md).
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
 * Périmètre analysé (Données CASE) — inventaire 371 modules :
 * shared/src (signature-shared.md), web/src (signature-web-*.md),
 * server/src (signature-server-*.md) — tdd/docs/signature/signature.md.
 */
const REPERTORIES_CIBLES = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

/** Seuil d'arité (Données CASE) — non exemptable. */
const ARITE_MAX = 4;

/** Résultat attendu calculé à la main (CASE-ARCH-25). */
const RESULTAT_ATTENDU = Object.freeze({
  fonctionsAvecAuMoinsCinqParametres: 0,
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

function ligneDe(sourceFile: ts.SourceFile, node: ts.Node): number {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  );
}

function estFonctionOuMethode(
  node: ts.Node,
): node is
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node)
  );
}

function nomSymbole(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration
    | ts.ConstructorDeclaration,
): string {
  if (ts.isConstructorDeclaration(node)) {
    return "constructor";
  }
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

/**
 * Arité positionnelle (Données / Résultat attendu) : `node.parameters.length`.
 */
function aritePositionnelle(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration
    | ts.ConstructorDeclaration,
): number {
  return node.parameters.length;
}

function auditerAriteFonctions(): ArchitectureViolation[] {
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
        if (estFonctionOuMethode(node)) {
          const arite = aritePositionnelle(node);
          if (arite >= 5) {
            violations.push(
              Object.freeze({
                file: relPath,
                line: ligneDe(sourceFile, node),
                symbol: nomSymbole(node),
                message: `Arité ${arite} > ${ARITE_MAX} paramètres positionnels (regrouper dans un objet d'options typé ou props React)`,
              }),
            );
          }
        }
        ts.forEachChild(node, visiter);
      };

      visiter(sourceFile);
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

describe("CASE-ARCH-25 — Arité maximale ≤ 4 paramètres positionnels", () => {
  it("test_CASE_ARCH_25_function_arity_max_4", () => {
    // Revue CASE : arité 4 (err, req, res, next) acceptée ; 5 rejetée.
    const sourceOk = ts.createSourceFile(
      "fixture-middleware.ts",
      "function erreurExpress(err: unknown, req: unknown, res: unknown, next: unknown) {}\n",
      ts.ScriptTarget.Latest,
      true,
    );
    let fnOk: ts.FunctionDeclaration | undefined;
    ts.forEachChild(sourceOk, (n) => {
      if (ts.isFunctionDeclaration(n)) {
        fnOk = n;
      }
    });
    expect(fnOk).toBeDefined();
    expect(aritePositionnelle(fnOk!)).toBe(ARITE_MAX);
    expect(aritePositionnelle(fnOk!) <= ARITE_MAX).toBe(true);

    const sourceKo = ts.createSourceFile(
      "fixture-cinq.ts",
      "function trop(a: number, b: number, c: number, d: number, e: number) {}\n",
      ts.ScriptTarget.Latest,
      true,
    );
    let fnKo: ts.FunctionDeclaration | undefined;
    ts.forEachChild(sourceKo, (n) => {
      if (ts.isFunctionDeclaration(n)) {
        fnKo = n;
      }
    });
    expect(fnKo).toBeDefined();
    expect(aritePositionnelle(fnKo!)).toBe(5);
    expect(aritePositionnelle(fnKo!) >= 5).toBe(true);

    const violations = auditerAriteFonctions();
    expect(
      violations,
      formatViolationsMessage(
        "Fonctions déclarant >= 5 paramètres positionnels (attendu : 0)",
        violations,
      ),
    ).toEqual([]);
    expect(violations.length).toBe(
      RESULTAT_ATTENDU.fonctionsAvecAuMoinsCinqParametres,
    );
  });
});
