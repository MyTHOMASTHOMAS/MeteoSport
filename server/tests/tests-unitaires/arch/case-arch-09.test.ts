/**
 * CASE-ARCH-09 — Monopole absolu des imports de modules I/O et système Node.js
 * dans server/src/libs/ (server/src/index.ts sans import I/O ; SIGINT/SIGTERM via
 * process.on global) (SPEC-ARCH-03 AC-1, ADR-001, ADR-004, ADR-005, ADR-010, ADR-012).
 * Phase rouge TDD : audit AST de server/src/ hors server/src/libs/
 * (couches inventoriées signature-server-fondations/domain/config/services/
 * controllers/src + 28 modules SRV-LIB-* autorisés uniquement sous libs/).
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

/** Racine analysée (Données CASE) — hors monopoliste `server/src/libs/`. */
const SERVER_SRC_REL = "server/src";
const LIBS_REL_PREFIX = "server/src/libs/";
const INDEX_REL = "server/src/index.ts";

/**
 * Modules I/O / système surveillés (Données CASE-ARCH-09) :
 * équivalence stricte `node:X`, `X`, `X/*` (ex. `node:fs/promises`, `fs/promises`).
 */
const MODULES_IO_SURVEILLES = Object.freeze([
  "fs",
  "path",
  "http",
  "https",
  "net",
  "dgram",
  "tls",
  "dns",
  "stream",
  "zlib",
  "os",
  "child_process",
  "worker_threads",
  "crypto",
  "vm",
  "module",
  "process",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-09). */
const RESULTAT_ATTENDU = Object.freeze({
  importsNodeIoHorsLibs: 0,
  importsNodeIoDansIndex: 0,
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

function estSousLibs(relPath: string): boolean {
  return relPath === "server/src/libs" || relPath.startsWith(LIBS_REL_PREFIX);
}

function ligneDe(sourceFile: ts.SourceFile, node: ts.Node): number {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  );
}

/**
 * Équivalence stricte `node:X` / `X` / `X/*` (Données CASE, y compris `fs/promises`).
 */
function estModuleIoSurveille(specifier: string): boolean {
  let normalise = specifier;
  if (normalise.startsWith("node:")) {
    normalise = normalise.slice("node:".length);
  }
  for (const surveille of MODULES_IO_SURVEILLES) {
    if (normalise === surveille || normalise.startsWith(`${surveille}/`)) {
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

function analyserImportsIo(
  absPath: string,
  relPath: string,
): readonly ArchitectureViolation[] {
  const texte = fs.readFileSync(absPath, "utf8");
  const sourceFile = ts.createSourceFile(
    absPath,
    texte,
    ts.ScriptTarget.Latest,
    true,
    absPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  const violations: ArchitectureViolation[] = [];
  for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
    if (estModuleIoSurveille(specifier)) {
      violations.push(
        Object.freeze({
          file: relPath,
          line,
          symbol: specifier,
          message: `Import Node.js I/O/système hors server/src/libs/ : « ${specifier} »`,
        }),
      );
    }
  }
  return Object.freeze(violations);
}

function auditerServerHorsLibs(): {
  readonly horsLibs: readonly ArchitectureViolation[];
  readonly dansIndex: readonly ArchitectureViolation[];
} {
  const horsLibs: ArchitectureViolation[] = [];
  const dansIndex: ArchitectureViolation[] = [];

  const fichiers = collecterFichiersTs(
    path.join(RACINE_PROJET, SERVER_SRC_REL),
  );
  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    if (estSousLibs(relPath)) {
      continue;
    }
    const violations = analyserImportsIo(absPath, relPath);
    horsLibs.push(...violations);
    if (relPath === INDEX_REL) {
      dansIndex.push(...violations);
    }
  }

  return Object.freeze({
    horsLibs: Object.freeze(horsLibs),
    dansIndex: Object.freeze(dansIndex),
  });
}

describe("CASE-ARCH-09 — Monopole I/O Node.js dans server/src/libs/", () => {
  it("test_CASE_ARCH_09_server_libs_io_monopoly", () => {
    const { horsLibs, dansIndex } = auditerServerHorsLibs();

    expect(
      horsLibs,
      formatViolationsMessage(
        "Imports Node.js I/O hors server/src/libs/ (attendu : 0) — types/, utils/, domain/, config/, services/, controllers/, middlewares/, routes/, index.ts, app.ts, dependencies.ts, cli/",
        horsLibs,
      ),
    ).toEqual([]);
    expect(horsLibs.length).toBe(RESULTAT_ATTENDU.importsNodeIoHorsLibs);

    expect(
      dansIndex,
      formatViolationsMessage(
        "Imports Node.js I/O dans server/src/index.ts (attendu : 0 ; SIGINT/SIGTERM via process.on global sans import node:process)",
        dansIndex,
      ),
    ).toEqual([]);
    expect(dansIndex.length).toBe(RESULTAT_ATTENDU.importsNodeIoDansIndex);
  });
});
