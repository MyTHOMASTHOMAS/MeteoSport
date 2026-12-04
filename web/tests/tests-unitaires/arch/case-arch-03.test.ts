/**
 * CASE-ARCH-03 — Micro-DAG de web/src/ (N0 à N10), isolation libs/ vs config/
 * et api/ vs stores/, zéro JSX en N0–N5, autonomie des pages (SPEC-ARCH-01 AC-3).
 * Phase rouge TDD : audit AST des 141 modules WEB-* (signatures web-*).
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

const WEB_SRC_REL = "web/src";

/**
 * Hiérarchie N0–N10 (Données CASE / SPEC-ARCH-01) :
 * (constants ∥ types) ≺ utils ≺ (libs ∥ config) ≺ services ≺ (api ∥ stores)
 * ≺ hooks ≺ components/ui ≺ components/features ≺ layouts ≺ pages ≺ app
 */
const _NIVEAUX_COUCHE = Object.freeze({
  constants: 0,
  types: 0,
  utils: 1,
  libs: 2,
  config: 2,
  services: 3,
  api: 4,
  stores: 4,
  hooks: 5,
  "components/ui": 6,
  "components/features": 7,
  layouts: 8,
  pages: 9,
  app: 10,
} as const);

type CoucheWeb = keyof typeof _NIVEAUX_COUCHE;

/** Sous-couches de components/features/ (signature.md / Données CASE). */
const NIVEAUX_FEATURES = Object.freeze({
  alerts: 0,
  meteo: 0,
  calc: 0,
  "app-shell": 0,
  trail: 1,
  peche: 1,
  comp: 2,
  gpx: 2,
} as const);

type FeatureSub = keyof typeof NIVEAUX_FEATURES;

const FEATURES_RESTREINTES = Object.freeze(
  new Set(["auth", "profile", "admin"] as const),
);

const COUCHES_N0_N5 = Object.freeze(
  new Set<CoucheWeb>([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
  ]),
);

/**
 * Matrice d'admissibilité SPEC-ARCH-01 étage 2B (imports web → web).
 * `shared/` est hors graphe interne (autorisé pour toutes les couches).
 */
const COUCHES_AUTORISEES_PAR_SOURCE: Readonly<
  Record<CoucheWeb, readonly CoucheWeb[]>
> = Object.freeze({
  constants: Object.freeze(["constants"] as CoucheWeb[]),
  types: Object.freeze(["types"] as CoucheWeb[]),
  utils: Object.freeze(["constants", "types", "utils"] as CoucheWeb[]),
  libs: Object.freeze(["constants", "types", "utils", "libs"] as CoucheWeb[]),
  config: Object.freeze([
    "constants",
    "types",
    "utils",
    "config",
  ] as CoucheWeb[]),
  services: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
  ] as CoucheWeb[]),
  api: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
  ] as CoucheWeb[]),
  stores: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "stores",
  ] as CoucheWeb[]),
  hooks: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
  ] as CoucheWeb[]),
  "components/ui": Object.freeze([
    "constants",
    "types",
    "utils",
    "components/ui",
  ] as CoucheWeb[]),
  "components/features": Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
    "components/ui",
    "components/features",
  ] as CoucheWeb[]),
  layouts: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
    "components/ui",
    "components/features",
    "layouts",
  ] as CoucheWeb[]),
  pages: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
    "components/ui",
    "components/features",
    "layouts",
  ] as CoucheWeb[]),
  app: Object.freeze([
    "constants",
    "types",
    "utils",
    "libs",
    "config",
    "services",
    "api",
    "stores",
    "hooks",
    "components/ui",
    "components/features",
    "layouts",
    "pages",
    "app",
  ] as CoucheWeb[]),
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

interface ModuleWeb {
  readonly absPath: string;
  readonly relPath: string;
  readonly couche: CoucheWeb;
  readonly featureSub?: string;
}

interface ImportEdge {
  readonly from: string;
  readonly to: string;
  readonly fromCouche: CoucheWeb;
  readonly toCouche: CoucheWeb;
  readonly fromFeatureSub?: string;
  readonly toFeatureSub?: string;
  readonly specifier: string;
  readonly line: number;
}

/** Résultat attendu calculé à la main (CASE-ARCH-03). */
const RESULTAT_ATTENDU = Object.freeze({
  violationsMatriceN0N10: 0,
  fichiersN0N5AvecJsx: 0,
  importsCroisesPages: 0,
  importsNodeJs: 0,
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

function coucheDepuisRelatif(
  relPosix: string,
): { couche: CoucheWeb; featureSub?: string } | undefined {
  const prefixe = `${WEB_SRC_REL}/`;
  if (!relPosix.startsWith(prefixe)) {
    return undefined;
  }
  const reste = relPosix.slice(prefixe.length);
  const segments = reste.split("/");
  const premier = segments[0];

  if (
    premier === "constants" ||
    premier === "types" ||
    premier === "utils" ||
    premier === "libs" ||
    premier === "config" ||
    premier === "services" ||
    premier === "api" ||
    premier === "stores" ||
    premier === "hooks" ||
    premier === "layouts" ||
    premier === "pages" ||
    premier === "app"
  ) {
    return { couche: premier };
  }

  if (premier === "components" && segments[1] === "ui") {
    return { couche: "components/ui" };
  }
  if (premier === "components" && segments[1] === "features") {
    const featureSub = segments[2];
    return { couche: "components/features", featureSub };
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

function resoudreVersModuleWeb(
  specifier: string,
  fromAbs: string,
  indexModules: ReadonlyMap<string, ModuleWeb>,
): string | undefined {
  let cibleAbs: string | undefined;

  if (
    specifier.startsWith("./") ||
    specifier.startsWith("../") ||
    path.isAbsolute(specifier)
  ) {
    const brut = specifier.replace(/\.js$/u, "");
    cibleAbs = path.resolve(path.dirname(fromAbs), brut);
  } else if (specifier.startsWith("@/") || specifier.startsWith("~/")) {
    const sous = specifier.replace(/^(@|~)\//u, "").replace(/\.js$/u, "");
    cibleAbs = path.resolve(RACINE_PROJET, WEB_SRC_REL, sous);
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

function fichierContientJsx(sourceFile: ts.SourceFile): boolean {
  let trouve = false;
  const visiter = (node: ts.Node): void => {
    if (trouve) {
      return;
    }
    if (
      ts.isJsxElement(node) ||
      ts.isJsxSelfClosingElement(node) ||
      ts.isJsxFragment(node)
    ) {
      trouve = true;
      return;
    }
    ts.forEachChild(node, visiter);
  };
  visiter(sourceFile);
  return trouve;
}

function construireGrapheWeb(): {
  readonly modules: readonly ModuleWeb[];
  readonly edges: readonly ImportEdge[];
  readonly violationsNode: readonly ArchitectureViolation[];
  readonly violationsJsx: readonly ArchitectureViolation[];
} {
  const dirAbs = path.join(RACINE_PROJET, WEB_SRC_REL);
  const modules: ModuleWeb[] = [];

  for (const absPath of collecterFichiersTs(dirAbs)) {
    const relPath = versRelatifPosix(absPath);
    const info = coucheDepuisRelatif(relPath);
    if (!info) {
      continue;
    }
    modules.push(
      Object.freeze({
        absPath: path.normalize(absPath),
        relPath,
        couche: info.couche,
        featureSub: info.featureSub,
      }),
    );
  }

  const indexModules = new Map(modules.map((m) => [m.absPath, m]));
  const edges: ImportEdge[] = [];
  const violationsNode: ArchitectureViolation[] = [];
  const violationsJsx: ArchitectureViolation[] = [];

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

    if (COUCHES_N0_N5.has(mod.couche)) {
      const extensionTsx = mod.absPath.endsWith(".tsx");
      const astJsx = fichierContientJsx(sourceFile);
      if (extensionTsx || astJsx) {
        violationsJsx.push(
          Object.freeze({
            file: mod.relPath,
            message: extensionTsx
              ? `Fichier .tsx interdit en N0–N5 (« ${mod.couche} »)`
              : `Syntaxe JSX interdite en N0–N5 (« ${mod.couche} »)`,
          }),
        );
      }
    }

    for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
      if (estModuleNode(specifier)) {
        violationsNode.push(
          Object.freeze({
            file: mod.relPath,
            line,
            message: `Import Node.js interdit « ${specifier} »`,
          }),
        );
        continue;
      }

      const cibleAbs = resoudreVersModuleWeb(
        specifier,
        mod.absPath,
        indexModules,
      );
      if (!cibleAbs) {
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
          fromFeatureSub: mod.featureSub,
          toFeatureSub: cible.featureSub,
          specifier,
          line,
        }),
      );
    }
  }

  return Object.freeze({
    modules: Object.freeze(modules),
    edges: Object.freeze(edges),
    violationsNode: Object.freeze(violationsNode),
    violationsJsx: Object.freeze(violationsJsx),
  });
}

function detecterViolationsMatrice(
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
          message: `Import hors matrice N0–N10 : ${e.fromCouche} → ${e.toCouche} (« ${e.specifier} » → ${e.to})`,
        }),
      );
      continue;
    }

    // Isolation mutuelle libs ↔ config (réunies seulement via services/ et app/)
    if (
      (e.fromCouche === "libs" && e.toCouche === "config") ||
      (e.fromCouche === "config" && e.toCouche === "libs")
    ) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import mutuel interdit libs/ ↔ config/ (« ${e.specifier} »)`,
        }),
      );
    }

    // Isolation mutuelle api ↔ stores
    if (
      (e.fromCouche === "api" && e.toCouche === "stores") ||
      (e.fromCouche === "stores" && e.toCouche === "api")
    ) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import mutuel interdit api/ ↔ stores/ (« ${e.specifier} »)`,
        }),
      );
    }

    // app/ (N10) point terminal
    if (e.toCouche === "app" && e.fromCouche !== "app") {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import interdit vers app/ (N10 point terminal) depuis « ${e.fromCouche} »`,
        }),
      );
    }

    // constants ∥ types : pas d'import croisé N0
    if (
      (e.fromCouche === "constants" && e.toCouche === "types") ||
      (e.fromCouche === "types" && e.toCouche === "constants")
    ) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import croisé interdit constants/ ↔ types/ (N0 parallèle)`,
        }),
      );
    }

    // Sous-couches features/
    if (
      e.fromCouche === "components/features" &&
      e.toCouche === "components/features"
    ) {
      const fromSub = e.fromFeatureSub;
      const toSub = e.toFeatureSub;
      if (fromSub && toSub && fromSub !== toSub) {
        if (FEATURES_RESTREINTES.has(fromSub as "auth" | "profile" | "admin")) {
          if (toSub !== "alerts") {
            violations.push(
              Object.freeze({
                file: e.from,
                line: e.line,
                message: `features/${fromSub}/ ne peut importer que ui/ et features/alerts/ (pas « ${toSub} »)`,
              }),
            );
          }
        } else if (
          fromSub in NIVEAUX_FEATURES &&
          toSub in NIVEAUX_FEATURES
        ) {
          const nFrom = NIVEAUX_FEATURES[fromSub as FeatureSub];
          const nTo = NIVEAUX_FEATURES[toSub as FeatureSub];
          // ∥ au même niveau : interdire les imports croisés (comme domain/ / services/)
          if (nFrom <= nTo) {
            violations.push(
              Object.freeze({
                file: e.from,
                line: e.line,
                message: `Arête ascendante ou parallèle features/ : ${fromSub} → ${toSub}`,
              }),
            );
          }
        }
      }
    }
  }

  return violations;
}

function detecterCycles(
  modules: readonly ModuleWeb[],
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
            message: `Cycle de dépendances dans web/src/ : ${cycle}`,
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

function detecterImportsCroisesPages(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  return edges
    .filter((e) => e.fromCouche === "pages" && e.toCouche === "pages")
    .map((e) =>
      Object.freeze({
        file: e.from,
        line: e.line,
        message: `Import croisé interdit entre pages/ : « ${e.specifier} » → ${e.to}`,
      }),
    );
}

describe("CASE-ARCH-03 — Micro-DAG web/src/ N0–N10, JSX et Node", () => {
  it("test_CASE_ARCH_03_web_micro_dag_layers_and_jsx_isolation", () => {
    const { modules, edges, violationsNode, violationsJsx } =
      construireGrapheWeb();

    const violationsMatrice = [
      ...detecterViolationsMatrice(edges),
      ...detecterCycles(modules, edges),
    ];
    expect(
      violationsMatrice,
      formatViolationsMessage(
        "Violations de matrice N0..N10 / cycles (attendu : 0)",
        violationsMatrice,
      ),
    ).toEqual([]);
    expect(violationsMatrice.length).toBe(
      RESULTAT_ATTENDU.violationsMatriceN0N10,
    );

    expect(
      violationsJsx,
      formatViolationsMessage(
        "Fichiers N0–N5 contenant du JSX (attendu : 0)",
        violationsJsx,
      ),
    ).toEqual([]);
    expect(violationsJsx.length).toBe(RESULTAT_ATTENDU.fichiersN0N5AvecJsx);

    const importsCroisesPages = detecterImportsCroisesPages(edges);
    expect(
      importsCroisesPages,
      formatViolationsMessage(
        "Imports croisés entre pages/ (attendu : 0)",
        importsCroisesPages,
      ),
    ).toEqual([]);
    expect(importsCroisesPages.length).toBe(
      RESULTAT_ATTENDU.importsCroisesPages,
    );

    expect(
      violationsNode,
      formatViolationsMessage(
        "Imports natifs Node.js sous web/src/ (attendu : 0)",
        violationsNode,
      ),
    ).toEqual([]);
    expect(violationsNode.length).toBe(RESULTAT_ATTENDU.importsNodeJs);
  });
});
