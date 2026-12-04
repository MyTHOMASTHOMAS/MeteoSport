/**
 * CASE-ARCH-29 — Complexité cyclomatique (CC ≤ 10 ou @complexityExemption)
 * et profondeur d'imbrication ≤ 3 niveaux non exemptable (SPEC-ARCH-09 AC-1,
 * ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : parcours AST des graphes de contrôle sous shared/src/,
 * web/src/ et server/src/ (371 modules cibles, signature.md).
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

/** Seuil CC (Données CASE / SPEC-ARCH-09 AC-1). */
const SEUIL_CC = 10;

/** Seuil d'imbrication non exemptable (Données CASE). */
const SEUIL_IMBRICATION = 3;

/**
 * Motif @complexityExemption <motif> : balise + raison non vide
 * (SPEC cas limite 1, Gherkin Alors).
 */
// Raison non vide sur la même ligne que la balise (pas la fermeture du bloc).
const MOTIF_COMPLEXITY_EXEMPTION = /@complexityExemption[^\S\r\n]+[^\s*]/u;

/** Résultat attendu calculé à la main (CASE-ARCH-29). */
const RESULTAT_ATTENDU = Object.freeze({
  fonctionsCcAuDelaSansExemption: 0,
  fonctionsProfondeurAuMoinsQuatre: 0,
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

type FonctionMesurable =
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration;

function estFonctionMesurable(node: ts.Node): node is FonctionMesurable {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

function nomSymbole(node: FonctionMesurable): string {
  if (ts.isConstructorDeclaration(node)) {
    return "constructor";
  }
  if (
    (ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node)) &&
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
 * Nœud porteur du TSDoc immédiatement précédent (variable / propriété /
 * déclaration pour fléchées et FunctionExpression) — même règle que CASE-ARCH-24.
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

function aComplexityExemptionValide(
  node: ts.Node,
  sourceFile: ts.SourceFile,
): boolean {
  const tsDoc = tsDocImmediatementPrecedent(node, sourceFile);
  if (tsDoc === undefined) {
    return false;
  }
  return MOTIF_COMPLEXITY_EXEMPTION.test(tsDoc);
}

/**
 * Contribution unitaires au CC (Données CASE / SPEC-ARCH-09) :
 * if, for, for..in, for..of, while, do..while, catch, ?:, &&, ||,
 * case (y compris default).
 */
function contributionCc(node: ts.Node): number {
  if (ts.isIfStatement(node)) {
    return 1;
  }
  if (
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node)
  ) {
    return 1;
  }
  if (ts.isCatchClause(node)) {
    return 1;
  }
  if (ts.isConditionalExpression(node)) {
    return 1;
  }
  if (ts.isCaseOrDefaultClause(node)) {
    return 1;
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.AmpersandAmpersandToken ||
      op === ts.SyntaxKind.BarBarToken
    ) {
      return 1;
    }
  }
  return 0;
}

/**
 * CC = 1 + somme des contributions sur le corps, hors fonctions imbriquées
 * (chaque fonction a son propre graphe de contrôle).
 */
function calculerComplexiteCyclomatique(corps: ts.Node): number {
  let contributions = 0;

  const visiter = (node: ts.Node): void => {
    if (node !== corps && estFonctionMesurable(node)) {
      return;
    }
    contributions += contributionCc(node);
    ts.forEachChild(node, visiter);
  };

  visiter(corps);
  return 1 + contributions;
}

function estNoeudImbrication(node: ts.Node): boolean {
  return (
    ts.isIfStatement(node) ||
    ts.isSwitchStatement(node) ||
    ts.isForStatement(node) ||
    ts.isForInStatement(node) ||
    ts.isForOfStatement(node) ||
    ts.isWhileStatement(node) ||
    ts.isDoStatement(node) ||
    ts.isTryStatement(node) ||
    ts.isConditionalExpression(node)
  );
}

/**
 * Profondeur max d'imbrication (Données / Gherkin Et) :
 * nœuds if / switch / boucles / try / ternaire ; reset à 0 par fonction
 * imbriquée (analysée séparément) ; else-if au même niveau que l'if parent.
 */
function calculerProfondeurImbrication(corps: ts.Node): number {
  let maxDepth = 0;

  const visiter = (node: ts.Node, depth: number): void => {
    if (node !== corps && estFonctionMesurable(node)) {
      return;
    }

    if (ts.isIfStatement(node)) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      visiter(node.thenStatement, newDepth);
      if (node.elseStatement !== undefined) {
        if (ts.isIfStatement(node.elseStatement)) {
          visiter(node.elseStatement, depth);
        } else {
          visiter(node.elseStatement, newDepth);
        }
      }
      return;
    }

    if (ts.isTryStatement(node)) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      visiter(node.tryBlock, newDepth);
      if (node.catchClause !== undefined) {
        visiter(node.catchClause, newDepth);
      }
      if (node.finallyBlock !== undefined) {
        visiter(node.finallyBlock, newDepth);
      }
      return;
    }

    if (ts.isSwitchStatement(node)) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      visiter(node.expression, depth);
      for (const clause of node.caseBlock.clauses) {
        for (const stmt of clause.statements) {
          visiter(stmt, newDepth);
        }
      }
      return;
    }

    if (
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node)
    ) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      ts.forEachChild(node, (child) => {
        if (
          (ts.isForStatement(node) ||
            ts.isForInStatement(node) ||
            ts.isForOfStatement(node) ||
            ts.isWhileStatement(node) ||
            ts.isDoStatement(node)) &&
          child === node.statement
        ) {
          visiter(child, newDepth);
        } else {
          visiter(child, depth);
        }
      });
      return;
    }

    if (ts.isConditionalExpression(node)) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      visiter(node.condition, depth);
      visiter(node.whenTrue, newDepth);
      visiter(node.whenFalse, newDepth);
      return;
    }

    if (estNoeudImbrication(node)) {
      const newDepth = depth + 1;
      if (newDepth > maxDepth) {
        maxDepth = newDepth;
      }
      ts.forEachChild(node, (child) => visiter(child, newDepth));
      return;
    }

    ts.forEachChild(node, (child) => visiter(child, depth));
  };

  visiter(corps, 0);
  return maxDepth;
}

function corpsFonction(node: FonctionMesurable): ts.Node | undefined {
  return node.body;
}

function auditerComplexiteEtImbrication(): {
  readonly ccSansExemption: ArchitectureViolation[];
  readonly imbricationExcessive: ArchitectureViolation[];
} {
  const ccSansExemption: ArchitectureViolation[] = [];
  const imbricationExcessive: ArchitectureViolation[] = [];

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
          const corps = corpsFonction(node);
          if (corps !== undefined) {
            const cc = calculerComplexiteCyclomatique(corps);
            if (
              cc > SEUIL_CC &&
              !aComplexityExemptionValide(node, sourceFile)
            ) {
              const tsDoc = tsDocImmediatementPrecedent(node, sourceFile);
              const hasTag =
                tsDoc !== undefined && /@complexityExemption/u.test(tsDoc);
              ccSansExemption.push(
                Object.freeze({
                  file: relPath,
                  line: ligneDe(sourceFile, node),
                  symbol: nomSymbole(node),
                  message: hasTag
                    ? `CC=${cc} > ${SEUIL_CC} : @complexityExemption sans motif non vide dans le TSDoc précédent`
                    : `CC=${cc} > ${SEUIL_CC} sans @complexityExemption <motif> dans le TSDoc immédiatement précédent`,
                }),
              );
            }

            const profondeur = calculerProfondeurImbrication(corps);
            if (profondeur >= SEUIL_IMBRICATION + 1) {
              imbricationExcessive.push(
                Object.freeze({
                  file: relPath,
                  line: ligneDe(sourceFile, node),
                  symbol: nomSymbole(node),
                  message: `Profondeur d'imbrication ${profondeur} ≥ 4 (seuil ≤ ${SEUIL_IMBRICATION}, non exemptable même avec @complexityExemption)`,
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

  return Object.freeze({
    ccSansExemption: Object.freeze(ccSansExemption) as ArchitectureViolation[],
    imbricationExcessive: Object.freeze(
      imbricationExcessive,
    ) as ArchitectureViolation[],
  });
}

function premiereFonction(
  source: string,
  fileName = "fixture.ts",
): { readonly fn: FonctionMesurable; readonly sourceFile: ts.SourceFile } {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  let fn: FonctionMesurable | undefined;
  const chercher = (node: ts.Node): void => {
    if (fn !== undefined) {
      return;
    }
    if (estFonctionMesurable(node) && node.body !== undefined) {
      fn = node;
      return;
    }
    ts.forEachChild(node, chercher);
  };
  chercher(sourceFile);
  if (fn === undefined) {
    throw new Error("Aucune fonction mesurable dans la fixture");
  }
  return { fn, sourceFile };
}

describe("CASE-ARCH-29 — CC ≤ 10 ou @complexityExemption et imbrication ≤ 3", () => {
  it("test_CASE_ARCH_29_cyclomatic_complexity_and_nesting_depth", () => {
    // Formule CC = 1 + contributions (Données / revue CASE).
    const { fn: fnSimple } = premiereFonction(
      "function simple() { return 1; }\n",
    );
    expect(calculerComplexiteCyclomatique(fnSimple.body!)).toBe(1);

    const { fn: fnCc12 } = premiereFonction(`
function tropComplexe(x: number) {
  if (x === 0) return 0;
  if (x === 1) return 1;
  if (x === 2) return 2;
  if (x === 3) return 3;
  if (x === 4) return 4;
  if (x === 5) return 5;
  if (x === 6) return 6;
  if (x === 7) return 7;
  if (x === 8) return 8;
  if (x === 9) return 9;
  if (x === 10) return 10;
  return x;
}
`);
    expect(calculerComplexiteCyclomatique(fnCc12.body!)).toBe(12);

    const sourceSansExemption = premiereFonction(`
function tropComplexe(x: number) {
  if (x === 0) return 0;
  if (x === 1) return 1;
  if (x === 2) return 2;
  if (x === 3) return 3;
  if (x === 4) return 4;
  if (x === 5) return 5;
  if (x === 6) return 6;
  if (x === 7) return 7;
  if (x === 8) return 8;
  if (x === 9) return 9;
  if (x === 10) return 10;
  return x;
}
`);
    expect(
      aComplexityExemptionValide(
        sourceSansExemption.fn,
        sourceSansExemption.sourceFile,
      ),
    ).toBe(false);

    const sourceExemptionVide = premiereFonction(`
/**
 * @complexityExemption
 */
function tropComplexe(x: number) {
  if (x === 0) return 0;
  if (x === 1) return 1;
  if (x === 2) return 2;
  if (x === 3) return 3;
  if (x === 4) return 4;
  if (x === 5) return 5;
  if (x === 6) return 6;
  if (x === 7) return 7;
  if (x === 8) return 8;
  if (x === 9) return 9;
  if (x === 10) return 10;
  return x;
}
`);
    expect(
      aComplexityExemptionValide(
        sourceExemptionVide.fn,
        sourceExemptionVide.sourceFile,
      ),
    ).toBe(false);

    const sourceExemptionOk = premiereFonction(`
/**
 * @complexityExemption arbre de décisions métier non découpable
 */
function tropComplexe(x: number) {
  if (x === 0) return 0;
  if (x === 1) return 1;
  if (x === 2) return 2;
  if (x === 3) return 3;
  if (x === 4) return 4;
  if (x === 5) return 5;
  if (x === 6) return 6;
  if (x === 7) return 7;
  if (x === 8) return 8;
  if (x === 9) return 9;
  if (x === 10) return 10;
  return x;
}
`);
    expect(
      aComplexityExemptionValide(
        sourceExemptionOk.fn,
        sourceExemptionOk.sourceFile,
      ),
    ).toBe(true);

    // Profondeur ≥ 4 non exemptable (SPEC cas limite 2 / revue CASE).
    const { fn: fnNest4 } = premiereFonction(`
/**
 * @complexityExemption ne doit pas exonérer l'imbrication
 */
function tropImbriquee(a: boolean, b: boolean, c: boolean, d: boolean) {
  try {
    if (a) {
      for (const x of [1]) {
        if (b && c && d) {
          return x;
        }
      }
    }
  } catch {
    return 0;
  }
  return -1;
}
`);
    expect(calculerProfondeurImbrication(fnNest4.body!)).toBeGreaterThanOrEqual(
      4,
    );

    // Reset à 0 dans chaque fonction imbriquée (Gherkin Quand / revue CASE).
    const { fn: fnParente } = premiereFonction(`
function parente(a: boolean) {
  if (a) {
    const interne = (b: boolean, c: boolean, d: boolean) => {
      try {
        if (b) {
          for (const x of [1]) {
            if (c && d) {
              return x;
            }
          }
        }
      } catch {
        return 0;
      }
      return -1;
    };
    return interne(true, true, true);
  }
  return 0;
}
`);
    expect(calculerProfondeurImbrication(fnParente.body!)).toBeLessThanOrEqual(
      SEUIL_IMBRICATION,
    );
    let fnInterne: FonctionMesurable | undefined;
    const chercherInterne = (node: ts.Node): void => {
      if (fnInterne !== undefined) {
        return;
      }
      if (
        estFonctionMesurable(node) &&
        node !== fnParente &&
        node.body !== undefined
      ) {
        fnInterne = node;
        return;
      }
      ts.forEachChild(node, chercherInterne);
    };
    chercherInterne(fnParente.body!);
    expect(fnInterne).toBeDefined();
    expect(
      calculerProfondeurImbrication(fnInterne!.body!),
    ).toBeGreaterThanOrEqual(4);

    const audit = auditerComplexiteEtImbrication();

    expect(
      audit.ccSansExemption,
      formatViolationsMessage(
        `Fonctions CC > ${SEUIL_CC} sans @complexityExemption <motif> (attendu : 0)`,
        audit.ccSansExemption,
      ),
    ).toEqual([]);
    expect(audit.ccSansExemption.length).toBe(
      RESULTAT_ATTENDU.fonctionsCcAuDelaSansExemption,
    );

    expect(
      audit.imbricationExcessive,
      formatViolationsMessage(
        `Fonctions à profondeur ≥ 4 (seuil ≤ ${SEUIL_IMBRICATION}, non exemptable) (attendu : 0)`,
        audit.imbricationExcessive,
      ),
    ).toEqual([]);
    expect(audit.imbricationExcessive.length).toBe(
      RESULTAT_ATTENDU.fonctionsProfondeurAuMoinsQuatre,
    );
  }, 60_000); // Parcours AST de tout le dépôt : délai élargi en exécution parallèle.
});
