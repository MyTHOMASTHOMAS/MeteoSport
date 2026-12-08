/**
 * CASE-ARCH-02 — Micro-DAG de shared/src/ (constants ≺ schemas ≺ types ≺ utils)
 * et isomorphisme (zéro import Node.js / navigateur) (SPEC-ARCH-01 AC-2).
 * Phase rouge TDD : audit AST des 40 modules SHD-* (signature-shared.md).
 */
import { builtinModules } from "node:module";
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

const SHARED_SRC_REL = "shared/src";

/**
 * Ordre topologique interne (Données CASE / signature-shared.md) :
 * constants/ (N0) ≺ schemas/ (N1) ≺ types/ (N2) ≺ utils/ (N3).
 */
const NIVEAUX_COUCHE = Object.freeze({
  constants: 0,
  schemas: 1,
  types: 2,
  utils: 3,
} as const);

type CoucheShared = keyof typeof NIVEAUX_COUCHE;

/** Cibles internes admissibles (SPEC-ARCH-01 + signature-shared.md ; frères sans cycle). */
const COUCHES_AUTORISEES_PAR_SOURCE: Readonly<
  Record<CoucheShared, readonly CoucheShared[]>
> = Object.freeze({
  constants: Object.freeze(["constants"] as CoucheShared[]),
  schemas: Object.freeze(["constants", "schemas"] as CoucheShared[]),
  types: Object.freeze(["constants", "schemas", "types"] as CoucheShared[]),
  utils: Object.freeze([
    "constants",
    "schemas",
    "types",
    "utils",
  ] as CoucheShared[]),
});

const MODULES_NODE_BUILTIN = Object.freeze(
  new Set(
    builtinModules.flatMap((nom) =>
      nom.startsWith("node:")
        ? [nom, nom.slice("node:".length)]
        : [nom, `node:${nom}`],
    ),
  ),
);

/** Globaux DOM / navigateur cités par le Gherkin CASE-ARCH-02. */
const GLOBAUX_DOM = Object.freeze([
  "window",
  "document",
  "localStorage",
] as const);

const DEPENDANCES_EXTERNES_AUTORISEES = Object.freeze(new Set(["zod"]));

interface ModuleShared {
  readonly absPath: string;
  readonly relPath: string;
  readonly couche: CoucheShared;
}

interface ImportEdge {
  readonly from: string;
  readonly to: string;
  readonly fromCouche: CoucheShared;
  readonly toCouche: CoucheShared;
  readonly specifier: string;
  readonly line: number;
}

/** Résultat attendu calculé à la main (CASE-ARCH-02). */
const RESULTAT_ATTENDU = Object.freeze({
  aretesAscendantesOuCycliques: 0,
  importsNodeOuNavigateur: 0,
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

function coucheDepuisRelatif(relPosix: string): CoucheShared | undefined {
  const prefixe = `${SHARED_SRC_REL}/`;
  if (!relPosix.startsWith(prefixe)) {
    return undefined;
  }
  const reste = relPosix.slice(prefixe.length);
  const segment = reste.split("/")[0];
  if (
    segment === "constants" ||
    segment === "schemas" ||
    segment === "types" ||
    segment === "utils"
  ) {
    return segment;
  }
  return undefined;
}

function candidatsResolution(baseSansExt: string): string[] {
  return [
    `${baseSansExt}.ts`,
    `${baseSansExt}.tsx`,
    `${baseSansExt}.mts`,
    path.join(baseSansExt, "index.ts"),
    path.join(baseSansExt, "index.tsx"),
  ];
}

function resoudreVersModuleShared(
  specifier: string,
  fromAbs: string,
  indexModules: ReadonlyMap<string, ModuleShared>,
): string | undefined {
  let cibleAbs: string | undefined;

  if (specifier.startsWith("@meteosport/shared/")) {
    const sousChemin = specifier
      .slice("@meteosport/shared/".length)
      .replace(/\.js$/u, "");
    cibleAbs = path.resolve(RACINE_PROJET, SHARED_SRC_REL, sousChemin);
  } else if (
    specifier.startsWith("./") ||
    specifier.startsWith("../") ||
    path.isAbsolute(specifier)
  ) {
    const brut = specifier.replace(/\.js$/u, "");
    cibleAbs = path.resolve(path.dirname(fromAbs), brut);
  } else {
    return undefined;
  }

  const normalise = path.normalize(cibleAbs);
  if (indexModules.has(normalise)) {
    return normalise;
  }
  for (const candidat of candidatsResolution(normalise)) {
    const n = path.normalize(candidat);
    if (indexModules.has(n)) {
      return n;
    }
  }
  return undefined;
}

function extraireSpecifiersImport(
  sourceFile: ts.SourceFile,
): ReadonlyArray<{ specifier: string; line: number }> {
  const resultats: { specifier: string; line: number }[] = [];

  const pushLiteral = (node: ts.Expression | undefined): void => {
    if (node && ts.isStringLiteralLike(node)) {
      resultats.push({
        specifier: node.text,
        line:
          sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
            .line + 1,
      });
    }
  };

  const visiter = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      pushLiteral(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      pushLiteral(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      pushLiteral(node.moduleReference.expression);
    } else if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const estImportDynamique = expr.kind === ts.SyntaxKind.ImportKeyword;
      const estRequire =
        ts.isIdentifier(expr) &&
        expr.text === "require" &&
        node.arguments.length >= 1;
      if ((estImportDynamique || estRequire) && node.arguments.length >= 1) {
        pushLiteral(node.arguments[0]);
      }
    }
    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return resultats;
}

function estModuleNode(specifier: string): boolean {
  if (specifier.startsWith("node:")) {
    return true;
  }
  const base = specifier.split("/")[0] ?? specifier;
  return MODULES_NODE_BUILTIN.has(specifier) || MODULES_NODE_BUILTIN.has(base);
}

function estImportWebOuServer(specifier: string): boolean {
  const normalise = specifier.replace(/\\/gu, "/");
  return (
    normalise.includes("/web/src/") ||
    normalise.includes("/server/src/") ||
    normalise.startsWith("web/src/") ||
    normalise.startsWith("server/src/") ||
    normalise.startsWith("@meteosport/web") ||
    normalise.startsWith("@meteosport/server")
  );
}

function detecterGlobauxDom(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const visiter = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      (GLOBAUX_DOM as readonly string[]).includes(node.text)
    ) {
      const parent = node.parent;
      const estProprieteNommee =
        (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
        (ts.isPropertyAssignment(parent) && parent.name === node) ||
        (ts.isBindingElement(parent) && parent.name === node);
      if (!estProprieteNommee) {
        const line =
          sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
            .line + 1;
        violations.push(
          Object.freeze({
            file: relPath,
            line,
            symbol: node.text,
            message: `Référence interdite à l'API DOM/navigateur « ${node.text} »`,
          }),
        );
      }
    }
    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return violations;
}

function construireGrapheShared(): {
  readonly modules: readonly ModuleShared[];
  readonly edges: readonly ImportEdge[];
  readonly violationsExternes: readonly ArchitectureViolation[];
} {
  const dirAbs = path.join(RACINE_PROJET, SHARED_SRC_REL);
  const modules: ModuleShared[] = [];

  for (const absPath of collecterFichiersTs(dirAbs)) {
    const relPath = versRelatifPosix(absPath);
    const couche = coucheDepuisRelatif(relPath);
    if (!couche) {
      continue;
    }
    modules.push(
      Object.freeze({
        absPath: path.normalize(absPath),
        relPath,
        couche,
      }),
    );
  }

  const indexModules = new Map(modules.map((m) => [m.absPath, m]));
  const edges: ImportEdge[] = [];
  const violationsExternes: ArchitectureViolation[] = [];

  for (const mod of modules) {
    const texte = fs.readFileSync(mod.absPath, "utf8");
    const scriptKind = mod.absPath.endsWith(".tsx")
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS;
    const sourceFile = ts.createSourceFile(
      mod.absPath,
      texte,
      ts.ScriptTarget.Latest,
      true,
      scriptKind,
    );

    violationsExternes.push(...detecterGlobauxDom(sourceFile, mod.relPath));

    for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
      if (estModuleNode(specifier)) {
        violationsExternes.push(
          Object.freeze({
            file: mod.relPath,
            line,
            message: `Import Node.js interdit « ${specifier} »`,
          }),
        );
        continue;
      }

      if (estImportWebOuServer(specifier)) {
        violationsExternes.push(
          Object.freeze({
            file: mod.relPath,
            line,
            message: `Import inter-workspace interdit depuis shared (« ${specifier} »)`,
          }),
        );
        continue;
      }

      const cibleAbs = resoudreVersModuleShared(
        specifier,
        mod.absPath,
        indexModules,
      );

      if (!cibleAbs) {
        const estPackage =
          !specifier.startsWith(".") &&
          !specifier.startsWith("/") &&
          !specifier.startsWith("@meteosport/shared/");
        if (
          estPackage &&
          !DEPENDANCES_EXTERNES_AUTORISEES.has(
            specifier.split("/")[0] ?? specifier,
          )
        ) {
          // Paquets non listés : tolérés s'ils ne sont ni Node ni web/server
          // (« utilitaires isomorphes purs » — Données CASE) ; hors contrôle ici.
        }
        continue;
      }

      const cible = indexModules.get(cibleAbs);
      if (!cible || cible.absPath === mod.absPath) {
        continue;
      }

      edges.push(
        Object.freeze({
          from: mod.relPath,
          to: cible.relPath,
          fromCouche: mod.couche,
          toCouche: cible.couche,
          specifier,
          line,
        }),
      );
    }
  }

  return Object.freeze({
    modules: Object.freeze(modules),
    edges: Object.freeze(edges),
    violationsExternes: Object.freeze(violationsExternes),
  });
}

function detecterAretesAscendantes(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  for (const e of edges) {
    const autorisees = COUCHES_AUTORISEES_PAR_SOURCE[e.fromCouche];
    if (!autorisees.includes(e.toCouche)) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Arête ascendante / hors matrice Micro-DAG : ${e.fromCouche}/ → ${e.toCouche}/ (« ${e.specifier} » → ${e.to})`,
        }),
      );
      continue;
    }
    if (NIVEAUX_COUCHE[e.fromCouche] < NIVEAUX_COUCHE[e.toCouche]) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Arête ascendante (N${NIVEAUX_COUCHE[e.fromCouche]} → N${NIVEAUX_COUCHE[e.toCouche]}) : ${e.from} → ${e.to}`,
        }),
      );
    }
  }
  return violations;
}

function detecterCycles(
  modules: readonly ModuleShared[],
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  const adj = new Map<string, string[]>();
  for (const m of modules) {
    adj.set(m.relPath, []);
  }
  for (const e of edges) {
    adj.get(e.from)?.push(e.to);
  }

  const blanc = 0;
  const gris = 1;
  const noir = 2;
  const couleur = new Map<string, number>();
  for (const m of modules) {
    couleur.set(m.relPath, blanc);
  }

  const pile: string[] = [];
  const violations: ArchitectureViolation[] = [];

  const dfs = (noeud: string): void => {
    couleur.set(noeud, gris);
    pile.push(noeud);
    for (const voisin of adj.get(noeud) ?? []) {
      const etat = couleur.get(voisin) ?? blanc;
      if (etat === gris) {
        const idx = pile.indexOf(voisin);
        const cycle = [...pile.slice(idx), voisin].join(" → ");
        violations.push(
          Object.freeze({
            file: voisin,
            message: `Cycle de dépendances dans shared/src/ : ${cycle}`,
          }),
        );
      } else if (etat === blanc) {
        dfs(voisin);
      }
    }
    pile.pop();
    couleur.set(noeud, noir);
  };

  for (const m of modules) {
    if ((couleur.get(m.relPath) ?? blanc) === blanc) {
      dfs(m.relPath);
    }
  }

  return violations;
}

describe("CASE-ARCH-02 — Micro-DAG shared/src/ et isomorphisme", () => {
  it("test_CASE_ARCH_02_shared_micro_dag_and_isomorphism", () => {
    const { modules, edges, violationsExternes } = construireGrapheShared();

    const ascendantes = detecterAretesAscendantes(edges);
    const cycles = detecterCycles(modules, edges);
    const violationsDag = [...ascendantes, ...cycles];

    expect(
      violationsDag,
      formatViolationsMessage(
        "Arêtes ascendantes ou cycliques dans shared/src/ (attendu : 0)",
        violationsDag,
      ),
    ).toEqual([]);
    expect(violationsDag.length).toBe(
      RESULTAT_ATTENDU.aretesAscendantesOuCycliques,
    );

    expect(
      violationsExternes,
      formatViolationsMessage(
        "Imports Node.js ou navigateur dans shared/src/ (attendu : 0)",
        violationsExternes,
      ),
    ).toEqual([]);
    expect(violationsExternes.length).toBe(
      RESULTAT_ATTENDU.importsNodeOuNavigateur,
    );
  });
});
