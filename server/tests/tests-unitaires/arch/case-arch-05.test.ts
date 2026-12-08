/**
 * CASE-ARCH-05 — Pureté déclarative des couches types/ (import type exclusif,
 * zéro runtime, verbatimModuleSyntax) (SPEC-ARCH-01 AC-5, ADR-012).
 * Phase rouge TDD : audit AST de shared|server|web /src/types/.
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
 * SHD-TYP-* (signature-shared.md), SRV-TYP-* (signature-server-fondations.md),
 * WEB-TYP-* (signature-web-fondations.md).
 */
const REPERTORIES_TYPES = Object.freeze([
  "shared/src/types",
  "server/src/types",
  "web/src/types",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-05). */
const RESULTAT_ATTENDU = Object.freeze({
  declarationsRuntimeOuEnum: 0,
  importsNonTypeOnly: 0,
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
 * Nœuds AST autorisés au premier niveau (Données CASE) :
 * InterfaceDeclaration, TypeAliasDeclaration,
 * ImportDeclaration / ExportDeclaration type-only.
 */
function analyserFichierTypes(
  absPath: string,
  relPath: string,
): {
  readonly runtimeOuEnum: readonly ArchitectureViolation[];
  readonly importsNonType: readonly ArchitectureViolation[];
} {
  const texte = fs.readFileSync(absPath, "utf8");
  const sourceFile = ts.createSourceFile(
    absPath,
    texte,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  const runtimeOuEnum: ArchitectureViolation[] = [];
  const importsNonType: ArchitectureViolation[] = [];

  for (const stmt of sourceFile.statements) {
    if (ts.isImportDeclaration(stmt)) {
      const typeOnly = stmt.importClause?.isTypeOnly === true;
      if (!typeOnly) {
        importsNonType.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, stmt),
            message: `Import non-type-only interdit (isTypeOnly === false) : « ${stmt.getText(sourceFile).split("\n")[0]} »`,
          }),
        );
      }
      continue;
    }

    if (ts.isExportDeclaration(stmt)) {
      if (!stmt.isTypeOnly) {
        runtimeOuEnum.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, stmt),
            message: `Export de valeur interdit dans types/ (attendu : export type) : « ${stmt.getText(sourceFile).split("\n")[0]} »`,
          }),
        );
      }
      continue;
    }

    if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) {
      continue;
    }

    if (ts.isClassDeclaration(stmt)) {
      runtimeOuEnum.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, stmt),
          symbol: stmt.name?.text,
          message: `ClassDeclaration interdite dans types/ (« ${stmt.name?.text ?? "(anonyme)"} »)`,
        }),
      );
      continue;
    }

    if (ts.isFunctionDeclaration(stmt)) {
      runtimeOuEnum.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, stmt),
          symbol: stmt.name?.text,
          message: `FunctionDeclaration interdite dans types/ (« ${stmt.name?.text ?? "(anonyme)"} »)`,
        }),
      );
      continue;
    }

    if (ts.isEnumDeclaration(stmt)) {
      const estConst = (stmt.modifiers ?? []).some(
        (m) => m.kind === ts.SyntaxKind.ConstKeyword,
      );
      runtimeOuEnum.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, stmt),
          symbol: stmt.name.text,
          message: `${estConst ? "const enum" : "enum"} interdit dans types/ (« ${stmt.name.text} »)`,
        }),
      );
      continue;
    }

    if (ts.isVariableStatement(stmt)) {
      runtimeOuEnum.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, stmt),
          message: `Déclaration de variable / export const valeur interdit dans types/ : « ${stmt.getText(sourceFile).split("\n")[0]} »`,
        }),
      );
      continue;
    }

    if (
      ts.isModuleDeclaration(stmt) ||
      ts.isImportEqualsDeclaration(stmt) ||
      ts.isExportAssignment(stmt) ||
      ts.isExpressionStatement(stmt) ||
      ts.isBlock(stmt) ||
      ts.isIfStatement(stmt) ||
      ts.isForStatement(stmt) ||
      ts.isWhileStatement(stmt)
    ) {
      runtimeOuEnum.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, stmt),
          message: `Instruction exécutable / nœud non déclaratif interdit dans types/ (kind=${ts.SyntaxKind[stmt.kind]})`,
        }),
      );
      continue;
    }

    // Tout autre statement de premier niveau non listé = runtime / illicite
    runtimeOuEnum.push(
      Object.freeze({
        file: relPath,
        line: ligneDe(sourceFile, stmt),
        message: `Nœud AST de premier niveau non autorisé dans types/ (kind=${ts.SyntaxKind[stmt.kind]})`,
      }),
    );
  }

  return Object.freeze({
    runtimeOuEnum: Object.freeze(runtimeOuEnum),
    importsNonType: Object.freeze(importsNonType),
  });
}

function auditerCouchesTypes(): {
  readonly runtimeOuEnum: readonly ArchitectureViolation[];
  readonly importsNonType: readonly ArchitectureViolation[];
} {
  const runtimeOuEnum: ArchitectureViolation[] = [];
  const importsNonType: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_TYPES) {
    const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, relDir));
    for (const absPath of fichiers) {
      const relPath = versRelatifPosix(absPath);
      const resultat = analyserFichierTypes(absPath, relPath);
      runtimeOuEnum.push(...resultat.runtimeOuEnum);
      importsNonType.push(...resultat.importsNonType);
    }
  }

  return Object.freeze({
    runtimeOuEnum: Object.freeze(runtimeOuEnum),
    importsNonType: Object.freeze(importsNonType),
  });
}

describe("CASE-ARCH-05 — Pureté déclarative des couches types/", () => {
  it("test_CASE_ARCH_05_types_layers_declarative_purity_and_import_type", () => {
    const { runtimeOuEnum, importsNonType } = auditerCouchesTypes();

    expect(
      runtimeOuEnum,
      formatViolationsMessage(
        "Déclarations runtime ou enum dans */src/types/ (attendu : 0)",
        runtimeOuEnum,
      ),
    ).toEqual([]);
    expect(runtimeOuEnum.length).toBe(
      RESULTAT_ATTENDU.declarationsRuntimeOuEnum,
    );

    expect(
      importsNonType,
      formatViolationsMessage(
        "Clauses d'import non-type (isTypeOnly === false) (attendu : 0)",
        importsNonType,
      ),
    ).toEqual([]);
    expect(importsNonType.length).toBe(RESULTAT_ATTENDU.importsNonTypeOnly);
  });
});
