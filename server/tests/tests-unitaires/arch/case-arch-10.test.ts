/**
 * CASE-ARCH-10 — Monopole de process.env et process.cwd() dans le connecteur
 * dédié server/src/libs/env/ (SPEC-ARCH-03 AC-2, ADR-003, ADR-005, ADR-009, ADR-012).
 * Phase rouge TDD : audit AST de server/src/ (fichiers .ts/.tsx) hors libs/env/
 * (seul SRV-LIB-001 env-reader.lib.ts autorisé — signature-server-libs.md).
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

/** Périmètre analysé (Données CASE). */
const SERVER_SRC_REL = "server/src";

/**
 * Connecteur seul autorisé (Données CASE / SRV-LIB-001) :
 * `server/src/libs/env/env-reader.lib.ts` sous `server/src/libs/env/`.
 */
const ENV_CONNECTEUR_REL_PREFIX = "server/src/libs/env/";

/** Résultat attendu calculé à la main (CASE-ARCH-10). */
const RESULTAT_ATTENDU = Object.freeze({
  accesProcessEnvCwdHorsLibsEnv: 0,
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

function estConnecteurEnvAutorise(relPath: string): boolean {
  return (
    relPath === "server/src/libs/env" ||
    relPath.startsWith(ENV_CONNECTEUR_REL_PREFIX)
  );
}

function ligneDe(sourceFile: ts.SourceFile, node: ts.Node): number {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  );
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

function nomElementLiaison(element: ts.BindingElement): string | undefined {
  if (element.propertyName && ts.isIdentifier(element.propertyName)) {
    return element.propertyName.text;
  }
  if (ts.isIdentifier(element.name)) {
    return element.name.text;
  }
  return undefined;
}

/**
 * Détecte `process.env` (accès ou déstructuration) et `process.cwd()`
 * (Données / revue CASE — PropertyAccessExpression, ElementAccessExpression,
 * CallExpression, ObjectBindingPattern).
 */
function detecterAccesProcessEnvCwd(
  sourceFile: ts.SourceFile,
  relPath: string,
): readonly ArchitectureViolation[] {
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
            message: `Accès interdit à process.env hors libs/env/ : « ${node.getText(sourceFile)} »`,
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
            message: `Accès interdit à process.cwd() hors libs/env/ : « ${estAppel ? parent.getText(sourceFile) : node.getText(sourceFile)} »`,
          }),
        );
      }
    }

    // Déstructuration : `const { env } = process` / `const { cwd } = process`
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      estIdentifiantProcess(node.initializer) &&
      ts.isObjectBindingPattern(node.name)
    ) {
      for (const element of node.name.elements) {
        const nom = nomElementLiaison(element);
        if (nom === "env") {
          violations.push(
            Object.freeze({
              file: relPath,
              line: ligneDe(sourceFile, element),
              symbol: "process.env",
              message: `Déstructuration interdite de process.env hors libs/env/ : « ${node.getText(sourceFile)} »`,
            }),
          );
        } else if (nom === "cwd") {
          violations.push(
            Object.freeze({
              file: relPath,
              line: ligneDe(sourceFile, element),
              symbol: "process.cwd",
              message: `Déstructuration interdite de process.cwd hors libs/env/ : « ${node.getText(sourceFile)} »`,
            }),
          );
        }
      }
    }

    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return Object.freeze(violations);
}

function analyserFichier(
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
  return detecterAccesProcessEnvCwd(sourceFile, relPath);
}

function auditerProcessEnvCwdHorsLibsEnv(): readonly ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const fichiers = collecterFichiersTs(
    path.join(RACINE_PROJET, SERVER_SRC_REL),
  );

  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    if (estConnecteurEnvAutorise(relPath)) {
      continue;
    }
    violations.push(...analyserFichier(absPath, relPath));
  }

  return Object.freeze(violations);
}

describe("CASE-ARCH-10 — Monopole process.env / process.cwd() dans libs/env/", () => {
  it("test_CASE_ARCH_10_server_process_env_and_cwd_monopoly", () => {
    const accesInterdits = auditerProcessEnvCwdHorsLibsEnv();

    expect(
      accesInterdits,
      formatViolationsMessage(
        "Accès process.env / process.cwd() hors server/src/libs/env/ (attendu : 0) — domain/, config/, services/, controllers/, middlewares/, routes/, index.ts, et reste de libs/",
        accesInterdits,
      ),
    ).toEqual([]);
    expect(accesInterdits.length).toBe(
      RESULTAT_ATTENDU.accesProcessEnvCwdHorsLibsEnv,
    );
  });
});
