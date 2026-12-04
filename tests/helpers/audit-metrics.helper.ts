/**
 * Métriques du rapport d'audit d'architecture (`SPEC-ARCH-10`, `CASE-ARCH-34`) :
 * complexité cyclomatique maximale et décompte des `any` explicites sur les
 * sources `shared/src`, `web/src` et `server/src` d'une racine de projet.
 */

import fs from "node:fs";
import path from "node:path";

import ts from "typescript";

/** Métriques exposées dans `arch-report.json`. */
export interface ArchitectureMetrics {
  readonly ccMax: number;
  readonly anyCount: number;
}

const RACINES_SOURCES = Object.freeze(["shared/src", "web/src", "server/src"]);

const NOEUDS_DECISION: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ConditionalExpression,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause,
]);

const OPERATEURS_DECISION: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

/**
 * Liste récursivement les fichiers `.ts` / `.tsx` (hors `.d.ts`).
 *
 * @param dossier - Dossier absolu.
 * @returns Chemins absolus.
 */
function listerSources(dossier: string): string[] {
  if (!fs.existsSync(dossier)) {
    return [];
  }
  const fichiers: string[] = [];
  for (const entree of fs.readdirSync(dossier, { withFileTypes: true })) {
    const plein = path.join(dossier, entree.name);
    if (entree.isDirectory()) {
      fichiers.push(...listerSources(plein));
    } else if (/\.tsx?$/u.test(entree.name) && !entree.name.endsWith(".d.ts")) {
      fichiers.push(plein);
    }
  }
  return fichiers;
}

/**
 * Indique si le nœud ouvre une nouvelle fonction (portée de CC distincte).
 *
 * @param noeud - Nœud AST.
 * @returns `true` pour une déclaration ou expression de fonction.
 */
function estFonction(noeud: ts.Node): noeud is ts.FunctionLikeDeclaration {
  return (
    ts.isFunctionDeclaration(noeud) ||
    ts.isFunctionExpression(noeud) ||
    ts.isArrowFunction(noeud) ||
    ts.isMethodDeclaration(noeud) ||
    ts.isConstructorDeclaration(noeud) ||
    ts.isGetAccessorDeclaration(noeud) ||
    ts.isSetAccessorDeclaration(noeud)
  );
}

/**
 * Complexité cyclomatique d'une fonction (1 + points de décision), sans
 * compter les fonctions imbriquées.
 *
 * @param fonction - Fonction analysée.
 * @returns La complexité.
 */
function complexite(fonction: ts.FunctionLikeDeclaration): number {
  let cc = 1;
  const visiter = (noeud: ts.Node): void => {
    if (noeud !== fonction && estFonction(noeud)) {
      return;
    }
    if (NOEUDS_DECISION.has(noeud.kind)) {
      cc += 1;
    }
    if (
      ts.isBinaryExpression(noeud) &&
      OPERATEURS_DECISION.has(noeud.operatorToken.kind)
    ) {
      cc += 1;
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(fonction);
  return cc;
}

/**
 * Calcule les métriques d'architecture d'une racine de projet.
 *
 * @param projectRoot - Racine du monorepo audité.
 * @returns CC maximale et nombre de `any` explicites (0 sans sources).
 */
export function calculerMetriquesArchitecture(
  projectRoot: string,
): ArchitectureMetrics {
  let ccMax = 0;
  let anyCount = 0;
  for (const racine of RACINES_SOURCES) {
    for (const fichier of listerSources(path.join(projectRoot, racine))) {
      const source = ts.createSourceFile(
        fichier,
        fs.readFileSync(fichier, "utf8"),
        ts.ScriptTarget.Latest,
        true,
      );
      const visiter = (noeud: ts.Node): void => {
        if (noeud.kind === ts.SyntaxKind.AnyKeyword) {
          anyCount += 1;
        }
        if (estFonction(noeud)) {
          ccMax = Math.max(ccMax, complexite(noeud));
        }
        ts.forEachChild(noeud, visiter);
      };
      visiter(source);
    }
  }
  return Object.freeze({ ccMax, anyCount });
}
