/**
 * CASE-ARCH-31 — TSDoc des exports publics et zéro effet de bord à
 * l'importation hors points d'entrée terminaux (SPEC-ARCH-09 AC-3,
 * ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : inspection AST des exports + statements racine sous
 * shared/src/, web/src/ et server/src/ (371 modules, signature.md).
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

/**
 * Points d'entrée autorisés pour démarrage (Données CASE / Gherkin Et).
 * Chemins posix relatifs à la racine projet.
 */
const POINTS_ENTREE_TERMINAUX = Object.freeze(
  new Set([
    "server/src/index.ts",
    "web/src/app/main.tsx",
    "web/src/app/sw.ts",
    "web/src/app/service-worker.ts",
  ]),
);

/**
 * Callees d'effet de bord détectés au niveau module (Données / revue CASE :
 * I/O, timers, listen ; ouverture pool BDD au simple import).
 */
const CALLEES_EFFET_DE_BORD = Object.freeze(
  new Set([
    "setTimeout",
    "setInterval",
    "setImmediate",
    "listen",
    "createPool",
    "createServer",
    "createConnection",
    "connect",
    "fetch",
    "readFileSync",
    "writeFileSync",
    "appendFileSync",
    "mkdirSync",
    "rmSync",
    "readdirSync",
    "openSync",
  ]),
);

const CONSTRUCTEURS_EFFET_DE_BORD = Object.freeze(
  new Set(["Pool", "Client", "Server", "Socket", "WebSocket"]),
);

/** Résultat attendu calculé à la main (CASE-ARCH-31). */
const RESULTAT_ATTENDU = Object.freeze({
  exportsPublicsSansTsDocConforme: 0,
  appelsEffetDeBordTopLevelHorsEntree: 0,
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

function estFonctionLike(
  node: ts.Node,
): node is
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration {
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

function tsDocImmediatementPrecedent(
  node: ts.Node,
  sourceFile: ts.SourceFile,
): string | undefined {
  let cible: ts.Node = node;
  if (ts.isVariableDeclaration(node)) {
    cible = node.parent.parent;
  } else if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const parent = node.parent;
    if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
      cible = parent.parent.parent;
    } else if (
      ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent)
    ) {
      cible = parent;
    }
  }

  const ranges = ts.getLeadingCommentRanges(
    sourceFile.text,
    cible.getFullStart(),
  );
  if (ranges === undefined || ranges.length === 0) {
    // Repli sur getStart (sans trivia) si fullStart n'a rien donné de utile
    const ranges2 = ts.getLeadingCommentRanges(
      sourceFile.text,
      cible.getStart(sourceFile),
    );
    if (ranges2 === undefined || ranges2.length === 0) {
      return undefined;
    }
    for (let i = ranges2.length - 1; i >= 0; i -= 1) {
      const range = ranges2[i];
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

/** Description non vide hors balises @tag (Données TSDoc). */
function aDescriptionTsDoc(tsDoc: string): boolean {
  const sansEnveloppe = tsDoc
    .replace(/^\/\*\*?/u, "")
    .replace(/\*\/$/u, "")
    .replace(/^\s*\*/gmu, "");
  const sansTags = sansEnveloppe.replace(/@[a-zA-Z]+(?:\s+[^\n]*)?/gu, "");
  return sansTags.replace(/\s+/gu, "").length > 0;
}

function aTag(tsDoc: string, tag: string): boolean {
  return new RegExp(`@${tag}\\b`, "u").test(tsDoc);
}

function contientThrow(corps: ts.Node): boolean {
  let trouve = false;
  const visiter = (node: ts.Node): void => {
    if (trouve) {
      return;
    }
    if (node !== corps && estFonctionLike(node)) {
      return;
    }
    if (ts.isThrowStatement(node)) {
      trouve = true;
      return;
    }
    ts.forEachChild(node, visiter);
  };
  visiter(corps);
  return trouve;
}

function aritePositionnelle(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration
    | ts.ConstructorDeclaration
    | ts.GetAccessorDeclaration
    | ts.SetAccessorDeclaration,
): number {
  return node.parameters.length;
}

type GenreExport =
  | "fonction"
  | "methode"
  | "composant_ou_hook"
  | "constante_ou_schema"
  | "type_ou_interface";

/**
 * TSDoc conforme selon kind (Données CASE) :
 * - fonction/méthode/hook/composant : description + @param si arité>0 +
 *   @returns + @throws si throw ;
 * - constante/schéma/type/interface : description seule.
 */
function tsDocConformePour(
  genre: GenreExport,
  tsDoc: string | undefined,
  options: { readonly arite: number; readonly aThrow: boolean },
): string | undefined {
  if (tsDoc === undefined) {
    return "Export public sans bloc TSDoc immédiatement précédent";
  }
  if (!aDescriptionTsDoc(tsDoc)) {
    return "Bloc TSDoc sans description textuelle";
  }
  if (
    genre === "constante_ou_schema" ||
    genre === "type_ou_interface"
  ) {
    return undefined;
  }
  if (options.arite > 0 && !aTag(tsDoc, "param")) {
    return `Fonction/composable exporté avec arité ${options.arite} sans @param`;
  }
  if (!aTag(tsDoc, "returns") && !aTag(tsDoc, "return")) {
    return "Fonction/composable exporté sans @returns";
  }
  if (options.aThrow && !aTag(tsDoc, "throws") && !aTag(tsDoc, "exception")) {
    return "Fonction exportée levant une exception sans @throws";
  }
  return undefined;
}

function nomExportFonction(
  node: ts.FunctionDeclaration | ts.MethodDeclaration,
): string {
  return node.name?.getText() ?? "<anonyme>";
}

function estExportModifie(node: ts.Node): boolean {
  return (
    (ts.canHaveModifiers(node) &&
      ts.getModifiers(node)?.some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword,
      )) ===
    true
  );
}

function auditerTsDocExports(): ArchitectureViolation[] {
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

      const signaler = (
        node: ts.Node,
        symbol: string,
        motif: string,
      ): void => {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol,
            message: motif,
          }),
        );
      };

      const verifierFonctionLike = (
        node:
          | ts.FunctionDeclaration
          | ts.MethodDeclaration
          | ts.GetAccessorDeclaration
          | ts.SetAccessorDeclaration,
        genre: GenreExport,
        symbol: string,
      ): void => {
        const tsDoc = tsDocImmediatementPrecedent(node, sourceFile);
        const aThrow =
          node.body !== undefined ? contientThrow(node.body) : false;
        const motif = tsDocConformePour(genre, tsDoc, {
          arite: aritePositionnelle(node),
          aThrow,
        });
        if (motif !== undefined) {
          signaler(node, symbol, motif);
        }
      };

      for (const stmt of sourceFile.statements) {
        if (ts.isFunctionDeclaration(stmt) && estExportModifie(stmt)) {
          const name = nomExportFonction(stmt);
          const genre: GenreExport =
            name.startsWith("use") ||
            (relPath.endsWith(".tsx") && /^[A-Z]/u.test(name))
              ? "composant_ou_hook"
              : "fonction";
          verifierFonctionLike(stmt, genre, name);
        }

        if (ts.isClassDeclaration(stmt) && estExportModifie(stmt)) {
          const className = stmt.name?.text ?? "<anonyme>";
          const classTsDoc = tsDocImmediatementPrecedent(stmt, sourceFile);
          const motifClasse = tsDocConformePour(
            "type_ou_interface",
            classTsDoc,
            { arite: 0, aThrow: false },
          );
          if (motifClasse !== undefined) {
            signaler(stmt, className, motifClasse);
          }
          for (const membre of stmt.members) {
            if (
              (ts.isMethodDeclaration(membre) ||
                ts.isGetAccessorDeclaration(membre) ||
                ts.isSetAccessorDeclaration(membre)) &&
              membre.name !== undefined &&
              ts.isIdentifier(membre.name) &&
              !membre.name.text.startsWith("#")
            ) {
              const prive =
                ts.getModifiers(membre)?.some(
                  (m) =>
                    m.kind === ts.SyntaxKind.PrivateKeyword ||
                    m.kind === ts.SyntaxKind.ProtectedKeyword,
                ) === true;
              if (prive) {
                continue;
              }
              verifierFonctionLike(
                membre,
                "methode",
                `${className}.${membre.name.text}`,
              );
            }
          }
        }

        if (
          (ts.isInterfaceDeclaration(stmt) ||
            ts.isTypeAliasDeclaration(stmt) ||
            ts.isEnumDeclaration(stmt)) &&
          estExportModifie(stmt)
        ) {
          const name = stmt.name.text;
          const tsDoc = tsDocImmediatementPrecedent(stmt, sourceFile);
          const motif = tsDocConformePour("type_ou_interface", tsDoc, {
            arite: 0,
            aThrow: false,
          });
          if (motif !== undefined) {
            signaler(stmt, name, motif);
          }
        }

        if (ts.isVariableStatement(stmt) && estExportModifie(stmt)) {
          for (const decl of stmt.declarationList.declarations) {
            if (!ts.isIdentifier(decl.name)) {
              continue;
            }
            const name = decl.name.text;
            const init = decl.initializer;
            if (
              init !== undefined &&
              (ts.isArrowFunction(init) || ts.isFunctionExpression(init))
            ) {
              const genre: GenreExport =
                name.startsWith("use") ||
                (relPath.endsWith(".tsx") && /^[A-Z]/u.test(name))
                  ? "composant_ou_hook"
                  : "fonction";
              const tsDoc = tsDocImmediatementPrecedent(decl, sourceFile);
              const aThrow = contientThrow(init);
              const motif = tsDocConformePour(genre, tsDoc, {
                arite: aritePositionnelle(init),
                aThrow,
              });
              if (motif !== undefined) {
                signaler(decl, name, motif);
              }
            } else {
              const tsDoc = tsDocImmediatementPrecedent(decl, sourceFile);
              const motif = tsDocConformePour(
                "constante_ou_schema",
                tsDoc,
                { arite: 0, aThrow: false },
              );
              if (motif !== undefined) {
                signaler(decl, name, motif);
              }
            }
          }
        }
      }
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

function nomCallee(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) {
    return expr.text;
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.name.text;
  }
  return undefined;
}

function expressionEffetDeBord(expr: ts.Expression): string | undefined {
  let courant: ts.Expression = expr;
  while (
    ts.isParenthesizedExpression(courant) ||
    ts.isAsExpression(courant) ||
    ts.isSatisfiesExpression(courant) ||
    ts.isTypeAssertionExpression(courant)
  ) {
    courant = courant.expression;
  }
  if (ts.isAwaitExpression(courant)) {
    return expressionEffetDeBord(courant.expression);
  }
  if (ts.isCallExpression(courant)) {
    const nom = nomCallee(courant.expression);
    if (nom !== undefined && CALLEES_EFFET_DE_BORD.has(nom)) {
      return nom;
    }
    // obj.listen(...) déjà couvert via nom === 'listen'
  }
  if (ts.isNewExpression(courant) && courant.expression !== undefined) {
    const nom = nomCallee(courant.expression);
    if (nom !== undefined && CONSTRUCTEURS_EFFET_DE_BORD.has(nom)) {
      return `new ${nom}`;
    }
  }
  return undefined;
}

/**
 * Scan des statements racine hors déclarations/constantes pures
 * (Résultat attendu / Gherkin Et).
 */
function auditerEffetsDeBordTopLevel(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_CIBLES) {
    const dirAbs = path.join(RACINE_PROJET, relDir);
    for (const absPath of collecterFichiersTs(dirAbs)) {
      const relPath = versRelatifPosix(absPath);
      if (POINTS_ENTREE_TERMINAUX.has(relPath)) {
        continue;
      }
      const contenu = fs.readFileSync(absPath, "utf8");
      const sourceFile = ts.createSourceFile(
        relPath,
        contenu,
        ts.ScriptTarget.Latest,
        true,
        absPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );

      for (const stmt of sourceFile.statements) {
        if (ts.isExpressionStatement(stmt)) {
          const effet = expressionEffetDeBord(stmt.expression);
          if (effet !== undefined) {
            violations.push(
              Object.freeze({
                file: relPath,
                line: ligneDe(sourceFile, stmt),
                symbol: effet,
                message: `Effet de bord top-level « ${effet}() » hors point d'entrée terminal (I/O, timer ou listen)`,
              }),
            );
          }
          continue;
        }

        if (ts.isVariableStatement(stmt)) {
          for (const decl of stmt.declarationList.declarations) {
            if (decl.initializer === undefined) {
              continue;
            }
            const effet = expressionEffetDeBord(decl.initializer);
            if (effet !== undefined) {
              const symbol = ts.isIdentifier(decl.name)
                ? decl.name.text
                : effet;
              violations.push(
                Object.freeze({
                  file: relPath,
                  line: ligneDe(sourceFile, decl),
                  symbol,
                  message: `Initialisation top-level avec effet de bord « ${effet} » (connexion/I/O/timer au simple import)`,
                }),
              );
            }
          }
        }
      }
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

/** Fixture helpers pour la revue CASE (TSDoc kind + libs createPool). */
function analyserFixtureTsDoc(
  source: string,
  fileName = "fixture.ts",
): {
  readonly tsDoc: string | undefined;
  readonly arite: number;
  readonly aThrow: boolean;
  readonly genre: GenreExport;
} {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  for (const stmt of sourceFile.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name !== undefined) {
      return {
        tsDoc: tsDocImmediatementPrecedent(stmt, sourceFile),
        arite: aritePositionnelle(stmt),
        aThrow: stmt.body !== undefined ? contientThrow(stmt.body) : false,
        genre: "fonction",
      };
    }
    if (ts.isVariableStatement(stmt)) {
      const decl = stmt.declarationList.declarations[0];
      if (
        decl !== undefined &&
        ts.isIdentifier(decl.name) &&
        decl.initializer !== undefined &&
        (ts.isArrowFunction(decl.initializer) ||
          ts.isFunctionExpression(decl.initializer))
      ) {
        return {
          tsDoc: tsDocImmediatementPrecedent(decl, sourceFile),
          arite: aritePositionnelle(decl.initializer),
          aThrow: contientThrow(decl.initializer),
          genre: "fonction",
        };
      }
      if (decl !== undefined && ts.isIdentifier(decl.name)) {
        return {
          tsDoc: tsDocImmediatementPrecedent(decl, sourceFile),
          arite: 0,
          aThrow: false,
          genre: "constante_ou_schema",
        };
      }
    }
    if (
      ts.isInterfaceDeclaration(stmt) ||
      ts.isTypeAliasDeclaration(stmt)
    ) {
      return {
        tsDoc: tsDocImmediatementPrecedent(stmt, sourceFile),
        arite: 0,
        aThrow: false,
        genre: "type_ou_interface",
      };
    }
  }
  throw new Error("Fixture sans export analysable");
}

function analyserFixtureEffetDeBord(source: string): string | undefined {
  const sourceFile = ts.createSourceFile(
    "libs/fixture-pool.lib.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  for (const stmt of sourceFile.statements) {
    if (ts.isExpressionStatement(stmt)) {
      const effet = expressionEffetDeBord(stmt.expression);
      if (effet !== undefined) {
        return effet;
      }
    }
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (decl.initializer !== undefined) {
          const effet = expressionEffetDeBord(decl.initializer);
          if (effet !== undefined) {
            return effet;
          }
        }
      }
    }
  }
  return undefined;
}

describe("CASE-ARCH-31 — TSDoc exports publics et zéro effet de bord import", () => {
  it("test_CASE_ARCH_31_public_exports_tsdoc_and_zero_import_side_effects", () => {
    // Fonction : description + @param + @returns ; @throws si throw.
    const fnOk = analyserFixtureTsDoc(`
/**
 * Calcule un score.
 * @param valeur - entrée
 * @returns le score
 * @throws si valeur invalide
 */
export function calculer(valeur: number): number {
  if (valeur < 0) throw new Error("neg");
  return valeur;
}
`);
    expect(
      tsDocConformePour(fnOk.genre, fnOk.tsDoc, {
        arite: fnOk.arite,
        aThrow: fnOk.aThrow,
      }),
    ).toBeUndefined();

    const fnSansTsDoc = analyserFixtureTsDoc(
      `export function calculer(valeur: number): number { return valeur; }\n`,
    );
    expect(
      tsDocConformePour(fnSansTsDoc.genre, fnSansTsDoc.tsDoc, {
        arite: fnSansTsDoc.arite,
        aThrow: false,
      }),
    ).toMatch(/sans bloc TSDoc/u);

    const fnSansParam = analyserFixtureTsDoc(`
/**
 * Calcule.
 * @returns n
 */
export function calculer(valeur: number): number { return valeur; }
`);
    expect(
      tsDocConformePour(fnSansParam.genre, fnSansParam.tsDoc, {
        arite: 1,
        aThrow: false,
      }),
    ).toMatch(/@param/u);

    // Constante / type : description seule.
    const csteOk = analyserFixtureTsDoc(`
/**
 * Seuil maximal.
 */
export const SEUIL_MAX = 10;
`);
    expect(
      tsDocConformePour("constante_ou_schema", csteOk.tsDoc, {
        arite: 0,
        aThrow: false,
      }),
    ).toBeUndefined();

    const typeOk = analyserFixtureTsDoc(`
/**
 * Identifiant de sentier.
 */
export type TrailId = string;
`);
    expect(
      tsDocConformePour("type_ou_interface", typeOk.tsDoc, {
        arite: 0,
        aThrow: false,
      }),
    ).toBeUndefined();

    // Revue CASE : libs/ ouvrant une connexion BDD au simple import.
    expect(
      analyserFixtureEffetDeBord(
        `import { createPool } from "pg";\nexport const pool = createPool();\n`,
      ),
    ).toBe("createPool");
    expect(
      analyserFixtureEffetDeBord(`setInterval(() => {}, 1000);\n`),
    ).toBe("setInterval");
    expect(
      analyserFixtureEffetDeBord(`server.listen(3000);\n`),
    ).toBe("listen");
    expect(
      analyserFixtureEffetDeBord(
        `export function ouvrirPool() { return createPool(); }\n`,
      ),
    ).toBeUndefined();

    expect(POINTS_ENTREE_TERMINAUX.has("server/src/index.ts")).toBe(true);
    expect(POINTS_ENTREE_TERMINAUX.has("web/src/app/main.tsx")).toBe(true);
    expect(POINTS_ENTREE_TERMINAUX.has("web/src/app/sw.ts")).toBe(true);
    expect(
      POINTS_ENTREE_TERMINAUX.has("server/src/libs/db/pg-pool.lib.ts"),
    ).toBe(false);

    const tsDocViolations = auditerTsDocExports();
    expect(
      tsDocViolations,
      formatViolationsMessage(
        "Exports publics sans TSDoc conforme (attendu : 0)",
        tsDocViolations,
      ),
    ).toEqual([]);
    expect(tsDocViolations.length).toBe(
      RESULTAT_ATTENDU.exportsPublicsSansTsDocConforme,
    );

    const effets = auditerEffetsDeBordTopLevel();
    expect(
      effets,
      formatViolationsMessage(
        "Appels d'effet de bord top-level hors points d'entrée (attendu : 0)",
        effets,
      ),
    ).toEqual([]);
    expect(effets.length).toBe(
      RESULTAT_ATTENDU.appelsEffetDeBordTopLevelHorsEntree,
    );
  }, 60_000); // Parcours AST de tout le dépôt : délai élargi en exécution parallèle.
});
