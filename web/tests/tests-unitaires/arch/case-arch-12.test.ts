/**
 * CASE-ARCH-12 — Cantonnement des API navigateur dans web/src/libs/
 * (exception fetch/caches dans web/src/app/sw.ts) (SPEC-ARCH-03 AC-4, ADR-006, ADR-011, ADR-012).
 * Phase rouge TDD : audit AST de web/src/ hors libs/ (WEB-LIB-001..008).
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

const WEB_SRC_REL = "web/src";
const LIBS_PREFIX = "web/src/libs/";

/**
 * Exception stricte (Données CASE) : fetch et caches uniquement dans ces fichiers.
 */
const FICHIERS_SW_EXCEPTION = Object.freeze(
  new Set(["web/src/app/sw.ts", "web/src/app/service-worker.ts"]),
);

/** APIs autorisées dans l'exception SW uniquement. */
const APIS_AUTORISEES_SW = Object.freeze(new Set(["fetch", "caches"]));

/**
 * Identifiants globaux surveillés (Données CASE) — hors chaînes propriété
 * `document.cookie`, `navigator.onLine`, `import.meta.env`.
 */
const IDENTIFIANTS_GLOBAUX = Object.freeze([
  "fetch",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "caches",
  "Blob",
] as const);

const PREFIXES_GLOBAL = Object.freeze([
  "window",
  "globalThis",
  "self",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-12). */
const RESULTAT_ATTENDU = Object.freeze({
  accesApisNavigateurHorsLibsEtExceptionSw: 0,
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

function estSousLibs(relPath: string): boolean {
  return relPath === "web/src/libs" || relPath.startsWith(LIBS_PREFIX);
}

function estFichierSwException(relPath: string): boolean {
  return FICHIERS_SW_EXCEPTION.has(relPath);
}

function nomPropriete(node: ts.MemberName | ts.Expression): string | undefined {
  if (ts.isIdentifier(node)) {
    return node.text;
  }
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) {
    return node.text;
  }
  return undefined;
}

function estIdentifiantPrefixeGlobal(node: ts.Expression): boolean {
  return (
    ts.isIdentifier(node) &&
    (PREFIXES_GLOBAL as readonly string[]).includes(node.text)
  );
}

function estReferenceDocument(node: ts.Expression): boolean {
  if (ts.isIdentifier(node) && node.text === "document") {
    return true;
  }
  if (
    (ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)) &&
    estIdentifiantPrefixeGlobal(node.expression)
  ) {
    const prop = ts.isPropertyAccessExpression(node)
      ? nomPropriete(node.name)
      : nomPropriete(node.argumentExpression);
    return prop === "document";
  }
  return false;
}

function estReferenceNavigator(node: ts.Expression): boolean {
  if (ts.isIdentifier(node) && node.text === "navigator") {
    return true;
  }
  if (
    (ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)) &&
    estIdentifiantPrefixeGlobal(node.expression)
  ) {
    const prop = ts.isPropertyAccessExpression(node)
      ? nomPropriete(node.name)
      : nomPropriete(node.argumentExpression);
    return prop === "navigator";
  }
  return false;
}

function estPositionType(node: ts.Node): boolean {
  let courant: ts.Node | undefined = node.parent;
  while (courant) {
    if (
      ts.isTypeNode(courant) ||
      ts.isTypeAliasDeclaration(courant) ||
      ts.isInterfaceDeclaration(courant) ||
      ts.isTypeParameterDeclaration(courant)
    ) {
      return true;
    }
    if (
      ts.isImportDeclaration(courant) ||
      ts.isFunctionDeclaration(courant) ||
      ts.isVariableStatement(courant) ||
      ts.isExpressionStatement(courant) ||
      ts.isBlock(courant) ||
      ts.isSourceFile(courant)
    ) {
      return false;
    }
    courant = courant.parent;
  }
  return false;
}

function estProprieteNommeeSeulement(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.name === node) ||
    (ts.isMethodDeclaration(parent) && parent.name === node) ||
    (ts.isMethodSignature(parent) && parent.name === node) ||
    (ts.isPropertySignature(parent) && parent.name === node) ||
    (ts.isPropertyDeclaration(parent) && parent.name === node)
  );
}

function apiAutoriseeDansContexte(symbole: string, relPath: string): boolean {
  if (!estFichierSwException(relPath)) {
    return false;
  }
  return APIS_AUTORISEES_SW.has(symbole);
}

/**
 * Détecte les 9 API navigateur (Données CASE), y compris préfixes
 * window. / globalThis. / self., hors libs/ et hors exception SW (fetch/caches).
 */
function detecterApisNavigateur(
  sourceFile: ts.SourceFile,
  relPath: string,
): readonly ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const enregistrer = (node: ts.Node, symbole: string): void => {
    if (apiAutoriseeDansContexte(symbole, relPath)) {
      return;
    }
    violations.push(
      Object.freeze({
        file: relPath,
        line: ligneDe(sourceFile, node),
        symbol: symbole,
        message: `Accès API navigateur interdit hors web/src/libs/ « ${symbole} »`,
      }),
    );
  };

  const visiter = (node: ts.Node): void => {
    // import.meta.env
    if (
      ts.isPropertyAccessExpression(node) &&
      nomPropriete(node.name) === "env" &&
      ts.isMetaProperty(node.expression) &&
      node.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
      node.expression.name.text === "meta"
    ) {
      enregistrer(node, "import.meta.env");
    }

    // document.cookie (éventuellement window.document.cookie)
    if (
      (ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)) &&
      estReferenceDocument(node.expression)
    ) {
      const prop = ts.isPropertyAccessExpression(node)
        ? nomPropriete(node.name)
        : nomPropriete(node.argumentExpression);
      if (prop === "cookie") {
        enregistrer(node, "document.cookie");
      }
    }

    // navigator.onLine
    if (
      (ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)) &&
      estReferenceNavigator(node.expression)
    ) {
      const prop = ts.isPropertyAccessExpression(node)
        ? nomPropriete(node.name)
        : nomPropriete(node.argumentExpression);
      if (prop === "onLine") {
        enregistrer(node, "navigator.onLine");
      }
    }

    // window.fetch / globalThis.localStorage / self.caches / …
    if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      if (estIdentifiantPrefixeGlobal(node.expression)) {
        const prop = ts.isPropertyAccessExpression(node)
          ? nomPropriete(node.name)
          : nomPropriete(node.argumentExpression);
        if (
          prop !== undefined &&
          (IDENTIFIANTS_GLOBAUX as readonly string[]).includes(prop)
        ) {
          enregistrer(node, prop);
        }
      }
    }

    // Identifiants globaux nus : fetch, localStorage, Blob, …
    if (ts.isIdentifier(node)) {
      const nom = node.text;
      if ((IDENTIFIANTS_GLOBAUX as readonly string[]).includes(nom)) {
        if (!estProprieteNommeeSeulement(node) && !estPositionType(node)) {
          // Évite le double comptage window.fetch déjà capturé sur le PropertyAccess
          const parent = node.parent;
          const estCibleDePrefixe =
            (ts.isPropertyAccessExpression(parent) &&
              parent.name === node &&
              estIdentifiantPrefixeGlobal(parent.expression)) ||
            (ts.isElementAccessExpression(parent) &&
              parent.argumentExpression === node &&
              estIdentifiantPrefixeGlobal(parent.expression));
          if (!estCibleDePrefixe) {
            enregistrer(node, nom);
          }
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
  const scriptKind = absPath.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    absPath,
    texte,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  return detecterApisNavigateur(sourceFile, relPath);
}

/**
 * Audit : web/src/ hors web/src/libs/ ; exception SW limitée à fetch/caches.
 * Les couches Gherkin (constants … pages) et app/ hors SW sont toutes couvertes.
 */
function auditerConfinementApisNavigateur(): readonly ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, WEB_SRC_REL));

  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    if (estSousLibs(relPath)) {
      continue;
    }
    violations.push(...analyserFichier(absPath, relPath));
  }

  return Object.freeze(violations);
}

describe("CASE-ARCH-12 — Cantonnement API navigateur dans web/src/libs/", () => {
  it("test_CASE_ARCH_12_web_libs_browser_api_confinement", () => {
    const accesHorsAutorise = auditerConfinementApisNavigateur();

    expect(
      accesHorsAutorise,
      formatViolationsMessage(
        "Accès APIs navigateur hors web/src/libs/ (et hors exception SW fetch/caches) (attendu : 0)",
        accesHorsAutorise,
      ),
    ).toEqual([]);
    expect(accesHorsAutorise.length).toBe(
      RESULTAT_ATTENDU.accesApisNavigateurHorsLibsEtExceptionSw,
    );
  });
});
