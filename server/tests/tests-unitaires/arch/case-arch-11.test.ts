/**
 * CASE-ARCH-11 — Cécité métier et de configuration des couches libs/
 * (server/src/libs/ n'importe ni domain/ ni config/ ;
 *  web/src/libs/ n'importe pas web/src/config/)
 * (SPEC-ARCH-03 AC-3, ADR-001, ADR-005, ADR-006, ADR-010).
 * Phase rouge TDD : audit AST des 28 modules SRV-LIB-* et 8 modules WEB-LIB-*
 * (signature-server-libs.md, signature-web-infra.md).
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

/** Répertoires sources (Données CASE). */
const SERVER_LIBS_REL = "server/src/libs";
const WEB_LIBS_REL = "web/src/libs";

/** Cibles interdites côté server (Résultat attendu / Gherkin). */
const SERVER_DOMAIN_PREFIX = "server/src/domain";
const SERVER_CONFIG_PREFIX = "server/src/config";

/** Cible interdite côté web (Résultat attendu / Gherkin). */
const WEB_CONFIG_PREFIX = "web/src/config";

/** Résultat attendu calculé à la main (CASE-ARCH-11). */
const RESULTAT_ATTENDU = Object.freeze({
  importsServerLibsVersDomainOuConfig: 0,
  importsWebLibsVersConfig: 0,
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

function estSousPrefixe(relPath: string, prefix: string): boolean {
  return relPath === prefix || relPath.startsWith(`${prefix}/`);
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

/**
 * Résout un specifier relatif vers un chemin projet posix (sans exiger
 * l'existence du fichier cible — phase rouge, src/ encore absent).
 */
function resoudreCibleRelative(
  fromAbs: string,
  specifier: string,
): string | undefined {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return undefined;
  }
  const brut = specifier.replace(/\.(js|ts|tsx|mjs|cjs)$/u, "");
  const cibleAbs = path.resolve(path.dirname(fromAbs), brut);
  return versRelatifPosix(cibleAbs);
}

function analyserImportsInterdits(
  absPath: string,
  relPath: string,
  estInterdit: (cibleRel: string) => string | undefined,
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
    const cibleRel = resoudreCibleRelative(absPath, specifier);
    if (!cibleRel) {
      continue;
    }
    const motif = estInterdit(cibleRel);
    if (motif) {
      violations.push(
        Object.freeze({
          file: relPath,
          line,
          symbol: specifier,
          message: `Import interdit depuis libs/ vers ${motif} : « ${specifier} » → ${cibleRel}`,
        }),
      );
    }
  }
  return Object.freeze(violations);
}

function auditerServerLibs(): readonly ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const fichiers = collecterFichiersTs(
    path.join(RACINE_PROJET, SERVER_LIBS_REL),
  );

  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    violations.push(
      ...analyserImportsInterdits(absPath, relPath, (cibleRel) => {
        if (estSousPrefixe(cibleRel, SERVER_DOMAIN_PREFIX)) {
          return "server/src/domain/";
        }
        if (estSousPrefixe(cibleRel, SERVER_CONFIG_PREFIX)) {
          return "server/src/config/";
        }
        return undefined;
      }),
    );
  }

  return Object.freeze(violations);
}

function auditerWebLibs(): readonly ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, WEB_LIBS_REL));

  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    violations.push(
      ...analyserImportsInterdits(absPath, relPath, (cibleRel) => {
        if (estSousPrefixe(cibleRel, WEB_CONFIG_PREFIX)) {
          return "web/src/config/";
        }
        return undefined;
      }),
    );
  }

  return Object.freeze(violations);
}

describe("CASE-ARCH-11 — Cécité métier/config des couches libs/", () => {
  it("test_CASE_ARCH_11_libs_domain_and_config_blindness", () => {
    const serverVersDomainOuConfig = auditerServerLibs();
    const webVersConfig = auditerWebLibs();

    expect(
      serverVersDomainOuConfig,
      formatViolationsMessage(
        "Imports server/src/libs/ → domain/ ou config/ (attendu : 0)",
        serverVersDomainOuConfig,
      ),
    ).toEqual([]);
    expect(serverVersDomainOuConfig.length).toBe(
      RESULTAT_ATTENDU.importsServerLibsVersDomainOuConfig,
    );

    expect(
      webVersConfig,
      formatViolationsMessage(
        "Imports web/src/libs/ → web/src/config/ (attendu : 0)",
        webVersConfig,
      ),
    ).toEqual([]);
    expect(webVersConfig.length).toBe(
      RESULTAT_ATTENDU.importsWebLibsVersConfig,
    );
  });
});
