/**
 * CASE-ARCH-30 — Conventions de nommage fichiers (kebab-case.<suffixe>.ts /
 * *.tsx) et identifiants (SPEC-ARCH-09 AC-2, ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : regex par couche + AST des symboles sous shared/src/,
 * web/src/ et server/src/ (371 modules cibles, signature.md ; hors *.d.ts).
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

/** Segment kebab-case (Données / revue CASE : TrailService.ts rejeté). */
const MOTIF_KEBAB_SEGMENT = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/**
 * Suffixes `.ts` autorisés (Données CASE) — hors noms spéciaux index/app/…
 */
const SUFFIXES_TS = Object.freeze([
  ".constants.ts",
  ".schema.ts",
  ".types.ts",
  ".utils.ts",
  ".engine.ts",
  ".helper.ts",
  ".lib.ts",
  ".provider.ts",
  ".repository.ts",
  ".config.ts",
  ".service.ts",
  ".controller.ts",
  ".middleware.ts",
  ".routes.ts",
  ".api.ts",
  ".store.ts",
  ".hook.ts",
  ".cli.ts",
] as const);

/** Noms de fichiers `.ts` spéciaux sans suffixe de couche (Données CASE). */
const FICHIERS_TS_SPECIAUX = Object.freeze(
  new Set([
    "index.ts",
    "dependencies.ts",
    "app.ts",
    "sw.ts",
    "service-worker.ts",
  ]),
);

/** Fichiers UI spéciaux (Données CASE). */
const FICHIERS_TSX_SPECIAUX = Object.freeze(new Set(["App.tsx", "main.tsx"]));

/**
 * Suffixes imposés par couche (Gherkin Alors « propre à sa couche » /
 * signatures Double DAG). `index.ts` toujours admis dans ces dossiers.
 */
const SUFFIXES_PAR_COUCHE = Object.freeze([
  Object.freeze({
    motifChemin: /(?:^|\/)constants\//u,
    suffixes: Object.freeze([".constants.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)schemas\//u,
    suffixes: Object.freeze([".schema.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)types\//u,
    suffixes: Object.freeze([".types.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)utils\//u,
    suffixes: Object.freeze([".utils.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)domain\//u,
    // signature-server-domain.md : engines/helpers + types (SRV-DOM-005/008/030/039)
    // et constants (SRV-DOM-055 explanation-templates.constants.ts) ; index.ts via FICHIERS_TS_SPECIAUX.
    suffixes: Object.freeze([
      ".engine.ts",
      ".helper.ts",
      ".types.ts",
      ".constants.ts",
    ] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)libs\//u,
    suffixes: Object.freeze([
      ".lib.ts",
      ".provider.ts",
      ".repository.ts",
    ] as const),
  }),
  Object.freeze({
    // Couche N0 `<workspace>/src/config/` (signature-server-config.md) ; le
    // dossier `services/config/` porte des `.service.ts` (signature-server-services.md).
    motifChemin: /(?:^|\/)src\/config\//u,
    suffixes: Object.freeze([".config.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)services\//u,
    suffixes: Object.freeze([".service.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)controllers\//u,
    suffixes: Object.freeze([".controller.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)middlewares\//u,
    suffixes: Object.freeze([".middleware.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)routes\//u,
    suffixes: Object.freeze([".routes.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)api\//u,
    suffixes: Object.freeze([".api.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)stores\//u,
    suffixes: Object.freeze([".store.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)hooks\//u,
    suffixes: Object.freeze([".hook.ts"] as const),
  }),
  Object.freeze({
    motifChemin: /(?:^|\/)cli\//u,
    suffixes: Object.freeze([".cli.ts"] as const),
  }),
] as const);

/** Couches UI React : uniquement kebab-case.tsx / App.tsx / main.tsx. */
const MOTIF_COUCHE_TSX = /(?:^|\/)(?:components|layouts|pages|app)\//u;

const MOTIF_CAMEL = /^[a-z][a-zA-Z0-9]*$/u;
const MOTIF_PASCAL = /^[A-Z][a-zA-Z0-9]*$/u;
const MOTIF_UPPER_SNAKE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;
const MOTIF_INUTILISE = /^_[a-zA-Z0-9]*$/u;
const MOTIF_HOOK = /^use[A-Z][a-zA-Z0-9]*$/u;
const MOTIF_BOOL = /^(?:is|has|should|can)[A-Z][a-zA-Z0-9]*$/u;

/** Résultat attendu calculé à la main (CASE-ARCH-30). */
const RESULTAT_ATTENDU = Object.freeze({
  fichiersHorsNomenclature: 0,
  symbolesHorsConvention: 0,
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
 * Base kebab + suffixe de couche, ou nom spécial (Données).
 */
function estNomFichierTsConforme(fileName: string): boolean {
  if (FICHIERS_TS_SPECIAUX.has(fileName)) {
    return true;
  }
  for (const suffixe of SUFFIXES_TS) {
    if (!fileName.endsWith(suffixe)) {
      continue;
    }
    const base = fileName.slice(0, -suffixe.length);
    return MOTIF_KEBAB_SEGMENT.test(base);
  }
  return false;
}

function estNomFichierTsxConforme(fileName: string): boolean {
  if (FICHIERS_TSX_SPECIAUX.has(fileName)) {
    return true;
  }
  if (!fileName.endsWith(".tsx")) {
    return false;
  }
  const base = fileName.slice(0, -".tsx".length);
  return MOTIF_KEBAB_SEGMENT.test(base);
}

/**
 * Contrôle du suffixe propre à la couche (Gherkin Alors).
 */
function estSuffixeCoucheConforme(relPath: string, fileName: string): boolean {
  if (fileName.endsWith(".tsx")) {
    if (!MOTIF_COUCHE_TSX.test(relPath) && !relPath.includes("/app/")) {
      // .tsx hors UI : non conforme à la nomenclature UI
      return (
        FICHIERS_TSX_SPECIAUX.has(fileName) ||
        estNomFichierTsxConforme(fileName)
      );
    }
    return estNomFichierTsxConforme(fileName);
  }

  if (FICHIERS_TS_SPECIAUX.has(fileName)) {
    return true;
  }

  for (const couche of SUFFIXES_PAR_COUCHE) {
    if (!couche.motifChemin.test(relPath)) {
      continue;
    }
    return couche.suffixes.some((s) => fileName.endsWith(s));
  }

  // Hors couches à suffixe imposé (ex. racine N6 déjà couverte par spéciaux) :
  // encore kebab-case.<suffixe> de la liste globale.
  return estNomFichierTsConforme(fileName);
}

function messageFichierInvalide(relPath: string, fileName: string): string {
  if (fileName.endsWith(".tsx")) {
    return `Fichier UI hors nomenclature kebab-case.tsx / App.tsx / main.tsx : ${fileName}`;
  }
  for (const couche of SUFFIXES_PAR_COUCHE) {
    if (!couche.motifChemin.test(relPath)) {
      continue;
    }
    return `Fichier hors suffixe de couche (${couche.suffixes.join(" | ")} ou index.ts) : ${fileName}`;
  }
  return `Fichier hors nomenclature kebab-case.<suffixe>.ts : ${fileName}`;
}

function auditerNommageFichiers(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const relDir of REPERTORIES_CIBLES) {
    const dirAbs = path.join(RACINE_PROJET, relDir);
    for (const absPath of collecterFichiersTs(dirAbs)) {
      const relPath = versRelatifPosix(absPath);
      const fileName = path.posix.basename(relPath);

      const nomOk = fileName.endsWith(".tsx")
        ? estNomFichierTsxConforme(fileName)
        : estNomFichierTsConforme(fileName);
      const coucheOk = estSuffixeCoucheConforme(relPath, fileName);

      if (!nomOk || !coucheOk) {
        violations.push(
          Object.freeze({
            file: relPath,
            message: messageFichierInvalide(relPath, fileName),
          }),
        );
      }
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

function estAnnoteBoolean(
  node: ts.VariableDeclaration | ts.ParameterDeclaration,
): boolean {
  if (node.type !== undefined) {
    if (node.type.kind === ts.SyntaxKind.BooleanKeyword) {
      return true;
    }
  }
  if (
    node.initializer !== undefined &&
    (node.initializer.kind === ts.SyntaxKind.TrueKeyword ||
      node.initializer.kind === ts.SyntaxKind.FalseKeyword)
  ) {
    return true;
  }
  return false;
}

function estConstanteGlobale(
  decl: ts.VariableDeclaration,
  sourceFile: ts.SourceFile,
): boolean {
  const liste = decl.parent;
  if (!ts.isVariableDeclarationList(liste)) {
    return false;
  }
  if ((liste.flags & ts.NodeFlags.Const) === 0) {
    return false;
  }
  const stmt = liste.parent;
  if (!ts.isVariableStatement(stmt) || stmt.parent !== sourceFile) {
    return false;
  }
  // Constante globale : donnée statique (littéraux, calculs sur constantes,
  // tableaux / objets de données, `Object.freeze`, `new Set` / `new Map`).
  // Schémas Zod, fabriques, magasins à méthodes restent en camelCase.
  const init = decl.initializer;
  if (init === undefined) {
    return false;
  }
  // Une constante de module nommée UPPER_SNAKE reste admise (table de
  // correspondance, onglets JSX…) ; une donnée statique doit l'être.
  if (ts.isIdentifier(decl.name) && MOTIF_UPPER_SNAKE.test(decl.name.text)) {
    return true;
  }
  return estDonneeStatique(init, true);
}

const CONSTRUCTEURS_COLLECTION = Object.freeze(["Set", "Map"]);

const OBJETS_GLOBAUX_CONSTANTS = Object.freeze(["Math", "Number"]);

/** Chaîne d'accès sur une constante (`Math.PI`, `ACTIVITES.length`). */
function estChaineIdentifiants(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) {
    return (
      MOTIF_UPPER_SNAKE.test(expr.text) ||
      OBJETS_GLOBAUX_CONSTANTS.includes(expr.text)
    );
  }
  return (
    ts.isPropertyAccessExpression(expr) &&
    estChaineIdentifiants(expr.expression)
  );
}

function estElementDonnee(element: ts.Expression): boolean {
  return ts.isSpreadElement(element)
    ? estDonneeStatique(element.expression, false)
    : estDonneeStatique(element, false);
}

function estProprieteDonnee(propriete: ts.ObjectLiteralElementLike): boolean {
  if (ts.isPropertyAssignment(propriete)) {
    return estDonneeStatique(propriete.initializer, false);
  }
  if (ts.isShorthandPropertyAssignment(propriete)) {
    return MOTIF_UPPER_SNAKE.test(propriete.name.text);
  }
  if (ts.isSpreadAssignment(propriete)) {
    return estDonneeStatique(propriete.expression, false);
  }
  return false;
}

/**
 * Indique si une expression est une donnée statique. À la racine, un alias
 * nu n'est une constante que s'il cible déjà une constante UPPER_SNAKE.
 */
function estDonneeStatique(expr: ts.Expression, racine: boolean): boolean {
  if (
    ts.isParenthesizedExpression(expr) ||
    ts.isAsExpression(expr) ||
    ts.isSatisfiesExpression(expr)
  ) {
    return estDonneeStatique(expr.expression, racine);
  }
  if (
    ts.isLiteralExpression(expr) ||
    expr.kind === ts.SyntaxKind.TrueKeyword ||
    expr.kind === ts.SyntaxKind.FalseKeyword ||
    expr.kind === ts.SyntaxKind.NullKeyword
  ) {
    return true;
  }
  if (ts.isTemplateExpression(expr)) {
    return expr.templateSpans.every((span) =>
      estDonneeStatique(span.expression, false),
    );
  }
  if (ts.isPrefixUnaryExpression(expr)) {
    return estDonneeStatique(expr.operand, false);
  }
  if (ts.isBinaryExpression(expr)) {
    return (
      estDonneeStatique(expr.left, false) &&
      estDonneeStatique(expr.right, false)
    );
  }
  if (ts.isIdentifier(expr)) {
    return MOTIF_UPPER_SNAKE.test(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    return !racine && estChaineIdentifiants(expr);
  }
  if (ts.isArrayLiteralExpression(expr)) {
    return expr.elements.every(estElementDonnee);
  }
  if (ts.isObjectLiteralExpression(expr)) {
    return expr.properties.every(estProprieteDonnee);
  }
  if (ts.isCallExpression(expr)) {
    return estObjectFreeze(expr) && expr.arguments.every(estElementDonnee);
  }
  if (ts.isNewExpression(expr)) {
    return (
      ts.isIdentifier(expr.expression) &&
      CONSTRUCTEURS_COLLECTION.includes(expr.expression.text) &&
      // Collection vide : état mutable du module, pas une constante.
      (expr.arguments ?? []).length > 0 &&
      (expr.arguments ?? []).every(estElementDonnee)
    );
  }
  return false;
}

function estObjectFreeze(appel: ts.CallExpression): boolean {
  const cible = appel.expression;
  return (
    ts.isPropertyAccessExpression(cible) &&
    ts.isIdentifier(cible.expression) &&
    cible.expression.text === "Object" &&
    cible.name.text === "freeze"
  );
}

function estComposantReact(
  name: string,
  relPath: string,
  init: ts.Expression | undefined,
): boolean {
  if (!relPath.endsWith(".tsx")) {
    return false;
  }
  if (!MOTIF_PASCAL.test(name)) {
    return false;
  }
  if (init === undefined) {
    return true;
  }
  return ts.isArrowFunction(init) || ts.isFunctionExpression(init);
}

function verifierIdentifiant(
  name: string,
  contexte: {
    readonly genre:
      "fonction" | "methode" | "variable" | "parametre" | "type" | "classe";
    readonly relPath: string;
    readonly estHook: boolean;
    readonly estBool: boolean;
    readonly estConstGlobale: boolean;
    readonly estComposant: boolean;
  },
): string | undefined {
  if (name === "constructor" || name === "") {
    return undefined;
  }
  // Noms calculés / privés ES : hors contrôle CASE.
  if (name.startsWith("#")) {
    return undefined;
  }

  if (contexte.genre === "type" || contexte.genre === "classe") {
    if (!MOTIF_PASCAL.test(name)) {
      return `Identifiant ${contexte.genre} hors PascalCase : ${name}`;
    }
    return undefined;
  }

  if (contexte.estComposant) {
    if (!MOTIF_PASCAL.test(name)) {
      return `Composant React hors PascalCase : ${name}`;
    }
    return undefined;
  }

  if (contexte.estHook) {
    if (!MOTIF_HOOK.test(name)) {
      return `Custom hook hors préfixe use* (useXxx) : ${name}`;
    }
    return undefined;
  }

  if (contexte.estBool) {
    if (!MOTIF_BOOL.test(name)) {
      return `Booléen hors préfixe is*/has*/should*/can* : ${name}`;
    }
    return undefined;
  }

  if (contexte.estConstGlobale) {
    if (!MOTIF_UPPER_SNAKE.test(name)) {
      return `Constante globale hors UPPER_SNAKE_CASE : ${name}`;
    }
    return undefined;
  }

  if (contexte.genre === "fonction" || contexte.genre === "methode") {
    // Fonction PascalCase dans .tsx sans être détectée composant → rejet
    if (relPathEndsWithTsx(contexte.relPath) && MOTIF_PASCAL.test(name)) {
      return undefined; // composant fonction déclaré function Foo()
    }
    if (!MOTIF_CAMEL.test(name)) {
      return `Fonction/méthode hors camelCase : ${name}`;
    }
    return undefined;
  }

  // variable / parametre — préfixe `_` : paramètre volontairement inutilisé.
  if (MOTIF_INUTILISE.test(name)) {
    return undefined;
  }
  if (MOTIF_PASCAL.test(name) && relPathEndsWithTsx(contexte.relPath)) {
    return `Identifiant variable/paramètre en PascalCase (composant attendu en déclaration dédiée) : ${name}`;
  }
  if (!MOTIF_CAMEL.test(name)) {
    return `Variable/paramètre hors camelCase : ${name}`;
  }
  return undefined;
}

function relPathEndsWithTsx(relPath: string): boolean {
  return relPath.endsWith(".tsx");
}

function pousserViolationSymbole(
  violations: ArchitectureViolation[],
  relPath: string,
  sourceFile: ts.SourceFile,
  node: ts.Node,
  symbol: string,
  message: string,
): void {
  violations.push(
    Object.freeze({
      file: relPath,
      line: ligneDe(sourceFile, node),
      symbol,
      message,
    }),
  );
}

function auditerNommageIdentifiants(): ArchitectureViolation[] {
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

      const visiter = (node: ts.Node): void => {
        if (
          ts.isInterfaceDeclaration(node) ||
          ts.isTypeAliasDeclaration(node)
        ) {
          const name = node.name.text;
          const msg = verifierIdentifiant(name, {
            genre: "type",
            relPath,
            estHook: false,
            estBool: false,
            estConstGlobale: false,
            estComposant: false,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (ts.isClassDeclaration(node) && node.name !== undefined) {
          const name = node.name.text;
          const msg = verifierIdentifiant(name, {
            genre: "classe",
            relPath,
            estHook: false,
            estBool: false,
            estConstGlobale: false,
            estComposant: false,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (ts.isEnumDeclaration(node)) {
          const name = node.name.text;
          const msg = verifierIdentifiant(name, {
            genre: "type",
            relPath,
            estHook: false,
            estBool: false,
            estConstGlobale: false,
            estComposant: false,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (ts.isFunctionDeclaration(node) && node.name !== undefined) {
          const name = node.name.text;
          const estHook = name.startsWith("use");
          const estComposant =
            relPathEndsWithTsx(relPath) && MOTIF_PASCAL.test(name);
          const msg = verifierIdentifiant(name, {
            genre: "fonction",
            relPath,
            estHook,
            estBool: false,
            estConstGlobale: false,
            estComposant,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (
          (ts.isMethodDeclaration(node) ||
            ts.isGetAccessorDeclaration(node) ||
            ts.isSetAccessorDeclaration(node)) &&
          node.name !== undefined &&
          ts.isIdentifier(node.name)
        ) {
          const name = node.name.text;
          const msg = verifierIdentifiant(name, {
            genre: "methode",
            relPath,
            estHook: false,
            estBool: false,
            estConstGlobale: false,
            estComposant: false,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
          const name = node.name.text;
          const estHook =
            name.startsWith("use") &&
            (node.initializer === undefined ||
              ts.isArrowFunction(node.initializer) ||
              ts.isFunctionExpression(node.initializer));
          const estComposant = estComposantReact(
            name,
            relPath,
            node.initializer,
          );
          const estBool = estAnnoteBoolean(node);
          const estConstGlobale = estConstanteGlobale(node, sourceFile);
          const msg = verifierIdentifiant(name, {
            genre: "variable",
            relPath,
            estHook,
            estBool,
            estConstGlobale,
            estComposant,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        if (ts.isParameter(node) && ts.isIdentifier(node.name)) {
          const name = node.name.text;
          const estBool = estAnnoteBoolean(node);
          const msg = verifierIdentifiant(name, {
            genre: "parametre",
            relPath,
            estHook: false,
            estBool,
            estConstGlobale: false,
            estComposant: false,
          });
          if (msg !== undefined) {
            pousserViolationSymbole(
              violations,
              relPath,
              sourceFile,
              node,
              name,
              msg,
            );
          }
        }

        ts.forEachChild(node, visiter);
      };

      visiter(sourceFile);
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

describe("CASE-ARCH-30 — Nommage kebab-case.<suffixe> et identifiants", () => {
  it("test_CASE_ARCH_30_naming_conventions_files_and_identifiers", () => {
    // Revue CASE : TrailService.ts rejeté ; trail.service.ts accepté.
    expect(estNomFichierTsConforme("TrailService.ts")).toBe(false);
    expect(estNomFichierTsConforme("trail.service.ts")).toBe(true);
    expect(
      estSuffixeCoucheConforme(
        "server/src/services/trail/trail.service.ts",
        "trail.service.ts",
      ),
    ).toBe(true);
    expect(
      estSuffixeCoucheConforme(
        "server/src/services/trail/TrailService.ts",
        "TrailService.ts",
      ),
    ).toBe(false);

    // UI : kebab-case.tsx / App.tsx / main.tsx ; composant camelCase rejeté.
    expect(estNomFichierTsxConforme("trail-map.tsx")).toBe(true);
    expect(estNomFichierTsxConforme("App.tsx")).toBe(true);
    expect(estNomFichierTsxConforme("main.tsx")).toBe(true);
    expect(estNomFichierTsxConforme("TrailMap.tsx")).toBe(false);

    // Revue CASE : composant nommé en camelCase rejeté.
    expect(
      verifierIdentifiant("trailMap", {
        genre: "fonction",
        relPath: "web/src/components/features/trail/trail-map.tsx",
        estHook: false,
        estBool: false,
        estConstGlobale: false,
        estComposant: true,
      }),
    ).toMatch(/PascalCase/u);
    expect(
      verifierIdentifiant("TrailMap", {
        genre: "fonction",
        relPath: "web/src/components/features/trail/trail-map.tsx",
        estHook: false,
        estBool: false,
        estConstGlobale: false,
        estComposant: true,
      }),
    ).toBeUndefined();

    expect(
      verifierIdentifiant("useTrailSearch", {
        genre: "fonction",
        relPath: "web/src/hooks/trail/use-trail-search.hook.ts",
        estHook: true,
        estBool: false,
        estConstGlobale: false,
        estComposant: false,
      }),
    ).toBeUndefined();
    expect(
      verifierIdentifiant("trailSearch", {
        genre: "fonction",
        relPath: "web/src/hooks/trail/use-trail-search.hook.ts",
        estHook: true,
        estBool: false,
        estConstGlobale: false,
        estComposant: false,
      }),
    ).toMatch(/use\*/u);

    expect(
      verifierIdentifiant("isReady", {
        genre: "variable",
        relPath: "server/src/services/x.ts",
        estHook: false,
        estBool: true,
        estConstGlobale: false,
        estComposant: false,
      }),
    ).toBeUndefined();
    expect(
      verifierIdentifiant("ready", {
        genre: "variable",
        relPath: "server/src/services/x.ts",
        estHook: false,
        estBool: true,
        estConstGlobale: false,
        estComposant: false,
      }),
    ).toMatch(/is\*\/has\*\/should\*\/can\*/u);

    expect(
      verifierIdentifiant("MAX_QUOTA", {
        genre: "variable",
        relPath: "shared/src/constants/weather.constants.ts",
        estHook: false,
        estBool: false,
        estConstGlobale: true,
        estComposant: false,
      }),
    ).toBeUndefined();
    expect(
      verifierIdentifiant("maxQuota", {
        genre: "variable",
        relPath: "shared/src/constants/weather.constants.ts",
        estHook: false,
        estBool: false,
        estConstGlobale: true,
        estComposant: false,
      }),
    ).toMatch(/UPPER_SNAKE_CASE/u);

    const fichiers = auditerNommageFichiers();
    expect(
      fichiers,
      formatViolationsMessage(
        "Fichiers hors nomenclature kebab-case.<suffixe> (attendu : 0)",
        fichiers,
      ),
    ).toEqual([]);
    expect(fichiers.length).toBe(RESULTAT_ATTENDU.fichiersHorsNomenclature);

    const symboles = auditerNommageIdentifiants();
    expect(
      symboles,
      formatViolationsMessage(
        "Symboles hors convention d'identifiant (attendu : 0)",
        symboles,
      ),
    ).toEqual([]);
    expect(symboles.length).toBe(RESULTAT_ATTENDU.symbolesHorsConvention);
  });
});
