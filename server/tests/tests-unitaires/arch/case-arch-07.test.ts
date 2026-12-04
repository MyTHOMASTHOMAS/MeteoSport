/**
 * CASE-ARCH-07 — Déterminisme syntaxique de server/src/domain/
 * (zéro Math.random, Date.now, new Date() sans argument, ni client IA)
 * (SPEC-ARCH-02 AC-2, ADR-008, ADR-009, ADR-011, ADR-012).
 * Phase rouge TDD : audit AST des 60 modules SRV-DOM-* (signature-server-domain.md).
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

/** Répertoire cible (Données CASE) — 60 modules SRV-DOM-*. */
const DOMAIN_SRC_REL = "server/src/domain";

/**
 * Chemins / motifs d'import IA bannis (Données CASE / ADR-009) :
 * adaptateur Ollama cantonné à libs/ + services/
 * (`SRV-LIB-025` local-ai-client, `SRV-TYP-011` explanation-ai, `SRV-SVC-026`).
 */
const MOTIFS_IMPORT_IA = Object.freeze([
  /local-ai-client/iu,
  /explanation-ai/iu,
  /libs\/ai\b/iu,
  /(?:^|\/)ai\//iu,
  /ollama/iu,
  /openai/iu,
  /services\/calc\/explanation\.service/iu,
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-07). */
const RESULTAT_ATTENDU = Object.freeze({
  appelsNonDeterministes: 0,
  importsModuleIa: 0,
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

function estAccesMathRandom(expr: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "Math" &&
    expr.name.text === "random"
  );
}

function estAccesDateNow(expr: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === "Date" &&
    expr.name.text === "now"
  );
}

function estConstructeurDate(expr: ts.Expression): boolean {
  return ts.isIdentifier(expr) && expr.text === "Date";
}

/**
 * Détecte Math.random(), Date.now() et new Date() sans argument
 * (Données CASE — new Date(valeur) reste permis).
 */
function detecterAppelsNonDeterministes(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const visiter = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      if (estAccesMathRandom(node.expression)) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: "Math.random()",
            message: `Invocation interdite Math.random() : « ${node.getText(sourceFile)} »`,
          }),
        );
      } else if (estAccesDateNow(node.expression)) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: "Date.now()",
            message: `Invocation interdite Date.now() : « ${node.getText(sourceFile)} »`,
          }),
        );
      }
    }

    if (ts.isNewExpression(node) && estConstructeurDate(node.expression)) {
      const arity = node.arguments?.length ?? 0;
      if (arity === 0) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: "new Date()",
            message: `Construction interdite new Date() sans argument (arguments.length === 0) : « ${node.getText(sourceFile)} »`,
          }),
        );
      }
    }

    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return violations;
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

function estImportIa(specifier: string): boolean {
  const normalise = specifier.replace(/\\/gu, "/");
  return MOTIFS_IMPORT_IA.some((motif) => motif.test(normalise));
}

/**
 * Résout un specifier relatif vers un chemin sous server/src/ pour
 * détecter un import vers libs/ai/ même via chemins relatifs.
 */
function resoudreVersLibsAi(
  specifier: string,
  fromAbs: string,
): string | undefined {
  if (
    !(
      specifier.startsWith("./") ||
      specifier.startsWith("../") ||
      path.isAbsolute(specifier)
    )
  ) {
    return undefined;
  }
  const brut = specifier.replace(/\.js$/u, "");
  const cibleAbs = path.normalize(path.resolve(path.dirname(fromAbs), brut));
  const rel = versRelatifPosix(cibleAbs);
  if (
    rel.includes("server/src/libs/ai/") ||
    /local-ai-client/iu.test(rel) ||
    /explanation-ai\.types/iu.test(rel) ||
    /services\/calc\/explanation\.service/iu.test(rel)
  ) {
    return rel;
  }
  // Candidats avec extensions / index
  for (const candidat of [
    `${cibleAbs}.ts`,
    `${cibleAbs}.tsx`,
    path.join(cibleAbs, "index.ts"),
  ]) {
    const r = versRelatifPosix(path.normalize(candidat));
    if (
      r.includes("server/src/libs/ai/") ||
      /local-ai-client/iu.test(r) ||
      /explanation-ai\.types/iu.test(r) ||
      /services\/calc\/explanation\.service/iu.test(r)
    ) {
      return r;
    }
  }
  return undefined;
}

function detecterImportsIa(
  sourceFile: ts.SourceFile,
  absPath: string,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
    if (estImportIa(specifier)) {
      violations.push(
        Object.freeze({
          file: relPath,
          line,
          symbol: specifier,
          message: `Import de module / client IA interdit dans domain/ (ADR-009) : « ${specifier} »`,
        }),
      );
      continue;
    }
    const resolu = resoudreVersLibsAi(specifier, absPath);
    if (resolu !== undefined) {
      violations.push(
        Object.freeze({
          file: relPath,
          line,
          symbol: specifier,
          message: `Import résolu vers module IA interdit (« ${resolu} ») via « ${specifier} »`,
        }),
      );
    }
  }

  return violations;
}

function analyserFichier(
  absPath: string,
  relPath: string,
): {
  readonly appelsNonDeterministes: readonly ArchitectureViolation[];
  readonly importsIa: readonly ArchitectureViolation[];
} {
  const texte = fs.readFileSync(absPath, "utf8");
  const sourceFile = ts.createSourceFile(
    absPath,
    texte,
    ts.ScriptTarget.Latest,
    true,
    absPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  return Object.freeze({
    appelsNonDeterministes: Object.freeze(
      detecterAppelsNonDeterministes(sourceFile, relPath),
    ),
    importsIa: Object.freeze(
      detecterImportsIa(sourceFile, absPath, relPath),
    ),
  });
}

function auditerDomain(): {
  readonly appelsNonDeterministes: readonly ArchitectureViolation[];
  readonly importsIa: readonly ArchitectureViolation[];
} {
  const appelsNonDeterministes: ArchitectureViolation[] = [];
  const importsIa: ArchitectureViolation[] = [];

  const fichiers = collecterFichiersTs(
    path.join(RACINE_PROJET, DOMAIN_SRC_REL),
  );
  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    const resultat = analyserFichier(absPath, relPath);
    appelsNonDeterministes.push(...resultat.appelsNonDeterministes);
    importsIa.push(...resultat.importsIa);
  }

  return Object.freeze({
    appelsNonDeterministes: Object.freeze(appelsNonDeterministes),
    importsIa: Object.freeze(importsIa),
  });
}

describe("CASE-ARCH-07 — Déterminisme syntaxique de domain/", () => {
  it("test_CASE_ARCH_07_domain_syntactic_determinism_no_clock_random_ai", () => {
    const { appelsNonDeterministes, importsIa } = auditerDomain();

    expect(
      appelsNonDeterministes,
      formatViolationsMessage(
        "Appels Math.random() / Date.now() / new Date() vide dans server/src/domain/ (attendu : 0)",
        appelsNonDeterministes,
      ),
    ).toEqual([]);
    expect(appelsNonDeterministes.length).toBe(
      RESULTAT_ATTENDU.appelsNonDeterministes,
    );

    expect(
      importsIa,
      formatViolationsMessage(
        "Imports de module IA dans server/src/domain/ (attendu : 0)",
        importsIa,
      ),
    ).toEqual([]);
    expect(importsIa.length).toBe(RESULTAT_ATTENDU.importsModuleIa);
  });
});
