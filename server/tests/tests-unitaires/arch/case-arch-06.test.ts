/**
 * CASE-ARCH-06 — Pureté zéro-I/O de server/src/domain/ et shared/src/
 * (zéro module Node.js, zéro process.env/cwd, zéro fetch/WebSocket)
 * (SPEC-ARCH-02 AC-1, ADR-008, ADR-010, ADR-012).
 * Phase rouge TDD : audit AST des 60 modules SRV-DOM-* et 40 modules SHD-*.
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
 * Répertoires cibles (Données CASE) — inventaires :
 * SRV-DOM-* (signature-server-domain.md, 60 modules),
 * SHD-* (signature-shared.md, 40 modules).
 */
const REPERTORIES_CIBLES = Object.freeze([
  "server/src/domain",
  "shared/src",
] as const);

/**
 * Modules Node.js bannis (Données / Gherkin CASE-ARCH-06) :
 * équivalence stricte `node:X`, `X`, `X/*` (ex. `node:fs/promises`, `fs/promises`, `fs`).
 */
const MODULES_NODE_BANNIS = Object.freeze([
  "fs",
  "child_process",
  "worker_threads",
  "net",
  "dgram",
  "tls",
  "dns",
  "http",
  "https",
  "stream",
  "zlib",
  "crypto",
  "os",
  "path",
  "url",
  "vm",
  "module",
  "process",
] as const);

/** Symboles globaux bannis (Données / Gherkin CASE-ARCH-06). */
const GLOBAUX_BANNIS = Object.freeze(["fetch", "WebSocket"] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-06). */
const RESULTAT_ATTENDU = Object.freeze({
  importsSystemeNode: 0,
  accesProcessEnvCwdFetchWebSocket: 0,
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

/**
 * Équivalence stricte `node:X` / `X` / `X/*` (Données CASE).
 */
function estModuleNodeBanni(specifier: string): boolean {
  let normalise = specifier;
  if (normalise.startsWith("node:")) {
    normalise = normalise.slice("node:".length);
  }
  for (const banni of MODULES_NODE_BANNIS) {
    if (normalise === banni || normalise.startsWith(`${banni}/`)) {
      return true;
    }
  }
  return false;
}

function extraireSpecifiersImport(
  sourceFile: ts.SourceFile,
): ReadonlyArray<{ specifier: string; line: number }> {
  const resultats: { specifier: string; line: number }[] = [];

  const pushLiteral = (node: ts.Expression | undefined): void => {
    if (node && ts.isStringLiteralLike(node)) {
      resultats.push({
        specifier: node.text,
        line: ligneDe(sourceFile, node),
      });
    }
  };

  const visiter = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      pushLiteral(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      pushLiteral(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      pushLiteral(node.arguments[0]);
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    ) {
      pushLiteral(node.arguments[0]);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      pushLiteral(node.moduleReference.expression);
    }
    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return Object.freeze(resultats);
}

function estIdentifiantProcess(expr: ts.Expression): boolean {
  return ts.isIdentifier(expr) && expr.text === "process";
}

function nomProprieteAcces(
  node: ts.PropertyAccessExpression | ts.ElementAccessExpression,
): string | undefined {
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  const arg = node.argumentExpression;
  if (ts.isStringLiteralLike(arg)) {
    return arg.text;
  }
  return undefined;
}

/**
 * Détecte `process.env`, `process.cwd()`, `fetch`, `WebSocket`
 * (Gherkin / Données CASE — hors Math.random / Date → CASE-ARCH-07).
 */
function detecterAccesGlobauxBannis(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const visiter = (node: ts.Node): void => {
    if (
      (ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)) &&
      estIdentifiantProcess(node.expression)
    ) {
      const prop = nomProprieteAcces(node);
      if (prop === "env") {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: "process.env",
            message: `Accès interdit à process.env : « ${node.getText(sourceFile)} »`,
          }),
        );
      } else if (prop === "cwd") {
        const parent = node.parent;
        const estAppel =
          ts.isCallExpression(parent) && parent.expression === node;
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: estAppel ? "process.cwd()" : "process.cwd",
            message: `Accès interdit à process.cwd() : « ${estAppel ? parent.getText(sourceFile) : node.getText(sourceFile)} »`,
          }),
        );
      }
    }

    if (
      ts.isIdentifier(node) &&
      (GLOBAUX_BANNIS as readonly string[]).includes(node.text)
    ) {
      const parent = node.parent;
      const estProprieteNommee =
        (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
        (ts.isPropertyAssignment(parent) && parent.name === node) ||
        (ts.isMethodDeclaration(parent) && parent.name === node) ||
        (ts.isMethodSignature(parent) && parent.name === node) ||
        (ts.isPropertyDeclaration(parent) && parent.name === node) ||
        (ts.isPropertySignature(parent) && parent.name === node) ||
        (ts.isBindingElement(parent) && parent.propertyName === node) ||
        (ts.isEnumMember(parent) && parent.name === node) ||
        (ts.isQualifiedName(parent) && parent.right === node);
      if (!estProprieteNommee) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: node.text,
            message: `Accès interdit au symbole global « ${node.text} »`,
          }),
        );
      }
    }

    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return violations;
}

function analyserFichier(
  absPath: string,
  relPath: string,
): {
  readonly importsSysteme: readonly ArchitectureViolation[];
  readonly accesGlobaux: readonly ArchitectureViolation[];
} {
  const texte = fs.readFileSync(absPath, "utf8");
  const sourceFile = ts.createSourceFile(
    absPath,
    texte,
    ts.ScriptTarget.Latest,
    true,
    absPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  const importsSysteme: ArchitectureViolation[] = [];
  for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
    if (estModuleNodeBanni(specifier)) {
      importsSysteme.push(
        Object.freeze({
          file: relPath,
          line,
          symbol: specifier,
          message: `Import système Node.js interdit : « ${specifier} »`,
        }),
      );
    }
  }

  return Object.freeze({
    importsSysteme: Object.freeze(importsSysteme),
    accesGlobaux: Object.freeze(
      detecterAccesGlobauxBannis(sourceFile, relPath),
    ),
  });
}

function auditerDomainEtShared(): {
  readonly importsSysteme: readonly ArchitectureViolation[];
  readonly accesGlobaux: readonly ArchitectureViolation[];
} {
  const importsSysteme: ArchitectureViolation[] = [];
  const accesGlobaux: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_CIBLES) {
    const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, relDir));
    for (const absPath of fichiers) {
      const relPath = versRelatifPosix(absPath);
      const resultat = analyserFichier(absPath, relPath);
      importsSysteme.push(...resultat.importsSysteme);
      accesGlobaux.push(...resultat.accesGlobaux);
    }
  }

  return Object.freeze({
    importsSysteme: Object.freeze(importsSysteme),
    accesGlobaux: Object.freeze(accesGlobaux),
  });
}

describe("CASE-ARCH-06 — Pureté zéro-I/O de domain/ et shared/", () => {
  it("test_CASE_ARCH_06_domain_and_shared_zero_io", () => {
    const { importsSysteme, accesGlobaux } = auditerDomainEtShared();

    expect(
      importsSysteme,
      formatViolationsMessage(
        "Imports système Node.js dans server/src/domain/ + shared/src/ (attendu : 0)",
        importsSysteme,
      ),
    ).toEqual([]);
    expect(importsSysteme.length).toBe(RESULTAT_ATTENDU.importsSystemeNode);

    expect(
      accesGlobaux,
      formatViolationsMessage(
        "Accès process.env / process.cwd() / fetch / WebSocket (attendu : 0)",
        accesGlobaux,
      ),
    ).toEqual([]);
    expect(accesGlobaux.length).toBe(
      RESULTAT_ATTENDU.accesProcessEnvCwdFetchWebSocket,
    );
  });
});
