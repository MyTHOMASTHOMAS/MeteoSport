/**
 * CASE-ARCH-01 — Acyclicité stricte du graphe global de dépendances du monorepo
 * et isolation macro shared ≺ (web ∥ server) (SPEC-ARCH-01 AC-1, ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : audit AST des sources sous shared/src/, web/src/ et server/src/.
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
 * Portée d'analyse (section Données du CASE) :
 * shared/src/ (40), web/src/ (141), server/src/ (190) — total 371 modules cibles
 * déclarés dans tdd/docs/signature/ ; ordre macro shared ≺ (web ∥ server).
 */
const WORKSPACES_ANALYSES = Object.freeze([
  Object.freeze({ id: "shared" as const, relDir: "shared/src" }),
  Object.freeze({ id: "web" as const, relDir: "web/src" }),
  Object.freeze({ id: "server" as const, relDir: "server/src" }),
]);

const ALIAS_SHARED = "@meteosport/shared/";

type WorkspaceId = "shared" | "web" | "server";

interface ModuleSource {
  readonly absPath: string;
  readonly relPath: string;
  readonly workspace: WorkspaceId;
}

interface ImportEdge {
  readonly from: string;
  readonly to: string;
  readonly fromWorkspace: WorkspaceId;
  readonly toWorkspace: WorkspaceId;
  readonly specifier: string;
  readonly line: number;
}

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

function workspaceDepuisRelatif(relPosix: string): WorkspaceId | undefined {
  if (relPosix.startsWith("shared/src/") || relPosix === "shared/src") {
    return "shared";
  }
  if (relPosix.startsWith("web/src/") || relPosix === "web/src") {
    return "web";
  }
  if (relPosix.startsWith("server/src/") || relPosix === "server/src") {
    return "server";
  }
  return undefined;
}

function versRelatifPosix(absPath: string): string {
  return path.relative(RACINE_PROJET, absPath).split(path.sep).join("/");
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

/**
 * Détecte un import croisé macro non résolu en fichier local
 * (`@meteosport/web`, `@meteosport/server`, chemin `web/src/…` / `server/src/…`).
 */
function workspaceCibleDepuisSpecifier(
  specifier: string,
): WorkspaceId | undefined {
  const normalise = specifier.replace(/\\/gu, "/");
  if (
    normalise.startsWith("@meteosport/web") ||
    normalise.includes("/web/src/") ||
    normalise.startsWith("web/src/")
  ) {
    return "web";
  }
  if (
    normalise.startsWith("@meteosport/server") ||
    normalise.includes("/server/src/") ||
    normalise.startsWith("server/src/")
  ) {
    return "server";
  }
  if (
    normalise.startsWith(ALIAS_SHARED) ||
    normalise.includes("/shared/src/") ||
    normalise.startsWith("shared/src/")
  ) {
    return "shared";
  }
  return undefined;
}

function resoudreVersModuleConnu(
  specifier: string,
  fromAbs: string,
  indexModules: ReadonlyMap<string, ModuleSource>,
): string | undefined {
  let cibleAbs: string | undefined;

  if (specifier.startsWith(ALIAS_SHARED)) {
    const sousChemin = specifier
      .slice(ALIAS_SHARED.length)
      .replace(/\.js$/u, "");
    cibleAbs = path.resolve(RACINE_PROJET, "shared/src", sousChemin);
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

function construireGrapheMonorepo(): {
  readonly modules: readonly ModuleSource[];
  readonly edges: readonly ImportEdge[];
} {
  const modules: ModuleSource[] = [];
  for (const ws of WORKSPACES_ANALYSES) {
    const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, ws.relDir));
    for (const absPath of fichiers) {
      const relPath = versRelatifPosix(absPath);
      const workspace = workspaceDepuisRelatif(relPath);
      if (!workspace) {
        continue;
      }
      modules.push(
        Object.freeze({
          absPath: path.normalize(absPath),
          relPath,
          workspace,
        }),
      );
    }
  }

  const indexModules = new Map(modules.map((m) => [m.absPath, m]));
  const edges: ImportEdge[] = [];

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

    for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
      const cibleAbs = resoudreVersModuleConnu(
        specifier,
        mod.absPath,
        indexModules,
      );
      if (!cibleAbs) {
        // Imports package / chemin non résolus : signaler seulement les
        // directions macro interdites (shared → web|server, web ↔ server).
        const wsCible = workspaceCibleDepuisSpecifier(specifier);
        const estInterditMacro =
          wsCible !== undefined &&
          ((mod.workspace === "shared" &&
            (wsCible === "web" || wsCible === "server")) ||
            (mod.workspace === "web" && wsCible === "server") ||
            (mod.workspace === "server" && wsCible === "web"));
        if (estInterditMacro) {
          edges.push(
            Object.freeze({
              from: mod.relPath,
              to: `${wsCible}/src/* (${specifier})`,
              fromWorkspace: mod.workspace,
              toWorkspace: wsCible,
              specifier,
              line,
            }),
          );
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
          fromWorkspace: mod.workspace,
          toWorkspace: cible.workspace,
          specifier,
          line,
        }),
      );
    }
  }

  return Object.freeze({
    modules: Object.freeze(modules),
    edges: Object.freeze(edges),
  });
}

function detecterCycles(
  modules: readonly ModuleSource[],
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
            message: `Cycle de dépendances détecté : ${cycle}`,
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

/** Résultat attendu calculé à la main (CASE-ARCH-01). */
const RESULTAT_ATTENDU = Object.freeze({
  cyclesDirectsOuTransitif: 0,
  importsSharedVersWebOuServer: 0,
  importsCroisesWebServer: 0,
});

describe("CASE-ARCH-01 — Macro-DAG monorepo acyclique et isolation shared ≺ (web ∥ server)", () => {
  it("test_CASE_ARCH_01_monorepo_dag_acyclic_and_macro_isolation", () => {
    const { modules, edges } = construireGrapheMonorepo();

    const cycles = detecterCycles(modules, edges);
    expect(
      cycles,
      formatViolationsMessage(
        "Cycles directs ou transitifs sur le graphe global du monorepo (attendu : 0)",
        cycles,
      ),
    ).toEqual([]);
    expect(cycles.length).toBe(RESULTAT_ATTENDU.cyclesDirectsOuTransitif);

    const importsSharedVersWebOuServer = edges.filter(
      (e) =>
        e.fromWorkspace === "shared" &&
        (e.toWorkspace === "web" || e.toWorkspace === "server"),
    );
    const violationsShared: ArchitectureViolation[] =
      importsSharedVersWebOuServer.map((e) =>
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import interdit shared → ${e.toWorkspace} (« ${e.specifier} » → ${e.to})`,
        }),
      );
    expect(
      violationsShared,
      formatViolationsMessage(
        "Imports shared/src/ → (web/ ou server/) (attendu : 0)",
        violationsShared,
      ),
    ).toEqual([]);
    expect(importsSharedVersWebOuServer.length).toBe(
      RESULTAT_ATTENDU.importsSharedVersWebOuServer,
    );

    const importsCroisesWebServer = edges.filter(
      (e) =>
        (e.fromWorkspace === "web" && e.toWorkspace === "server") ||
        (e.fromWorkspace === "server" && e.toWorkspace === "web"),
    );
    const violationsCroisees: ArchitectureViolation[] =
      importsCroisesWebServer.map((e) =>
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import croisé interdit ${e.fromWorkspace} → ${e.toWorkspace} (« ${e.specifier} » → ${e.to})`,
        }),
      );
    expect(
      violationsCroisees,
      formatViolationsMessage(
        "Imports croisés web/src/ ↔ server/src/ (attendu : 0)",
        violationsCroisees,
      ),
    ).toEqual([]);
    expect(importsCroisesWebServer.length).toBe(
      RESULTAT_ATTENDU.importsCroisesWebServer,
    );
  });
});
