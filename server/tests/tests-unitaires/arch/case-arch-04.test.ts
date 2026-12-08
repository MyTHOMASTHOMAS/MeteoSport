/**
 * CASE-ARCH-04 — Micro-DAG de server/src/ (N0 à N6), isolation domain/ ∥ libs/ ∥ config/
 * et étanchéité controllers/middlewares/routes (SPEC-ARCH-01 AC-4).
 * Phase rouge TDD : audit AST des 190 modules SRV-* (signatures server-*).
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

const SERVER_SRC_REL = "server/src";

/**
 * Hiérarchie N0–N6 (Données CASE / SPEC-ARCH-01) :
 * types ≺ utils ≺ (domain ∥ libs ∥ config) ≺ services ≺ (controllers ∥ middlewares)
 * ≺ routes ≺ Composition Root (index.ts / app.ts / dependencies.ts / cli/).
 */
const _NIVEAUX_COUCHE = Object.freeze({
  types: 0,
  utils: 1,
  domain: 2,
  libs: 2,
  config: 2,
  services: 3,
  controllers: 4,
  middlewares: 4,
  routes: 5,
  root: 6,
} as const);

type CoucheServer = keyof typeof _NIVEAUX_COUCHE;

/** Ordre interne domain/ (Données CASE / signature-server-domain.md). */
const NIVEAUX_DOMAIN = Object.freeze({
  geo: 0,
  rules: 0,
  meteo: 1,
  referential: 1,
  auth: 1,
  admin: 1,
  gpx: 1,
  calc: 2,
  trail: 3,
  peche: 3,
  explanation: 4,
  comp: 4,
} as const);

type DomainSub = keyof typeof NIVEAUX_DOMAIN;

/** Ordre interne services/ (signature.md / signature-server-services.md). */
const NIVEAUX_SERVICES = Object.freeze({
  config: 0,
  auth: 1,
  referential: 1,
  admin: 2,
  meteo: 2,
  calc: 3,
  trail: 4,
  peche: 4,
  comp: 5,
  gpx: 5,
} as const);

type ServiceSub = keyof typeof NIVEAUX_SERVICES;

const COUCHES_N2 = Object.freeze(
  new Set<CoucheServer>(["domain", "libs", "config"]),
);
const COUCHES_N4_N5 = Object.freeze(
  new Set<CoucheServer>(["controllers", "middlewares", "routes"]),
);

/**
 * Matrice d'admissibilité SPEC-ARCH-01 étage 2C (+ Composition Root N6 élargi
 * signature-server-src.md : app.ts, dependencies.ts, cli/).
 */
const COUCHES_AUTORISEES_PAR_SOURCE: Readonly<
  Record<CoucheServer, readonly CoucheServer[]>
> = Object.freeze({
  types: Object.freeze(["types"] as CoucheServer[]),
  utils: Object.freeze(["types", "utils"] as CoucheServer[]),
  domain: Object.freeze(["types", "utils", "domain"] as CoucheServer[]),
  libs: Object.freeze(["types", "utils", "libs"] as CoucheServer[]),
  config: Object.freeze(["types", "utils", "config"] as CoucheServer[]),
  services: Object.freeze([
    "types",
    "utils",
    "domain",
    "libs",
    "config",
    "services",
  ] as CoucheServer[]),
  controllers: Object.freeze([
    "types",
    "utils",
    "services",
    "controllers",
  ] as CoucheServer[]),
  middlewares: Object.freeze([
    "types",
    "utils",
    "services",
    "middlewares",
  ] as CoucheServer[]),
  routes: Object.freeze([
    "types",
    "controllers",
    "middlewares",
    "routes",
  ] as CoucheServer[]),
  root: Object.freeze([
    "types",
    "utils",
    "domain",
    "libs",
    "config",
    "services",
    "controllers",
    "middlewares",
    "routes",
    "root",
  ] as CoucheServer[]),
});

interface ModuleServer {
  readonly absPath: string;
  readonly relPath: string;
  readonly couche: CoucheServer;
  readonly domainSub?: string;
  readonly serviceSub?: string;
  readonly estIndexTs: boolean;
  readonly estFichierIndexSousDomaine: boolean;
}

interface ImportEdge {
  readonly from: string;
  readonly to: string;
  readonly fromCouche: CoucheServer;
  readonly toCouche: CoucheServer;
  readonly fromDomainSub?: string;
  readonly toDomainSub?: string;
  readonly fromServiceSub?: string;
  readonly toServiceSub?: string;
  readonly toEstIndexSousDomaine: boolean;
  readonly toEstIndexTs: boolean;
  readonly specifier: string;
  readonly line: number;
}

/** Résultat attendu calculé à la main (CASE-ARCH-04). */
const RESULTAT_ATTENDU = Object.freeze({
  importsN4N5VersN2: 0,
  importsMutuelsN2: 0,
  importsEntrantsIndex: 0,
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

function coucheDepuisRelatif(relPosix: string):
  | {
      couche: CoucheServer;
      domainSub?: string;
      serviceSub?: string;
      estIndexTs: boolean;
      estFichierIndexSousDomaine: boolean;
    }
  | undefined {
  const prefixe = `${SERVER_SRC_REL}/`;
  if (!relPosix.startsWith(prefixe) && relPosix !== SERVER_SRC_REL) {
    return undefined;
  }
  const reste =
    relPosix === SERVER_SRC_REL ? "" : relPosix.slice(prefixe.length);
  const segments = reste.split("/").filter((s) => s.length > 0);
  const base = path.posix.basename(relPosix);
  const estIndexTs = relPosix === `${SERVER_SRC_REL}/index.ts`;

  if (
    segments.length === 1 &&
    (base === "index.ts" || base === "app.ts" || base === "dependencies.ts")
  ) {
    return {
      couche: "root",
      estIndexTs,
      estFichierIndexSousDomaine: false,
    };
  }
  if (segments[0] === "cli") {
    return {
      couche: "root",
      estIndexTs: false,
      estFichierIndexSousDomaine: false,
    };
  }

  const premier = segments[0];
  if (
    premier === "types" ||
    premier === "utils" ||
    premier === "libs" ||
    premier === "config" ||
    premier === "controllers" ||
    premier === "middlewares" ||
    premier === "routes"
  ) {
    return {
      couche: premier,
      estIndexTs: false,
      estFichierIndexSousDomaine: false,
    };
  }
  if (premier === "domain") {
    const domainSub = segments[1];
    const estFichierIndexSousDomaine =
      segments.length === 3 && segments[2] === "index.ts";
    return {
      couche: "domain",
      domainSub,
      estIndexTs: false,
      estFichierIndexSousDomaine,
    };
  }
  if (premier === "services") {
    const serviceSub = segments[1];
    return {
      couche: "services",
      serviceSub,
      estIndexTs: false,
      estFichierIndexSousDomaine: false,
    };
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

function resoudreVersModuleServer(
  specifier: string,
  fromAbs: string,
  indexModules: ReadonlyMap<string, ModuleServer>,
): string | undefined {
  let cibleAbs: string | undefined;

  if (specifier.startsWith("@meteosport/shared/")) {
    return undefined;
  }
  if (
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

function construireGrapheServer(): {
  readonly modules: readonly ModuleServer[];
  readonly edges: readonly ImportEdge[];
} {
  const dirAbs = path.join(RACINE_PROJET, SERVER_SRC_REL);
  const modules: ModuleServer[] = [];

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
        domainSub: info.domainSub,
        serviceSub: info.serviceSub,
        estIndexTs: info.estIndexTs,
        estFichierIndexSousDomaine: info.estFichierIndexSousDomaine,
      }),
    );
  }

  const indexModules = new Map(modules.map((m) => [m.absPath, m]));
  const edges: ImportEdge[] = [];

  for (const mod of modules) {
    const texte = fs.readFileSync(mod.absPath, "utf8");
    const sourceFile = ts.createSourceFile(
      mod.absPath,
      texte,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );

    for (const { specifier, line } of extraireSpecifiersImport(sourceFile)) {
      const cibleAbs = resoudreVersModuleServer(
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
          fromDomainSub: mod.domainSub,
          toDomainSub: cible.domainSub,
          fromServiceSub: mod.serviceSub,
          toServiceSub: cible.serviceSub,
          toEstIndexSousDomaine: cible.estFichierIndexSousDomaine,
          toEstIndexTs: cible.estIndexTs,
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
          message: `Import hors matrice N0–N6 : ${e.fromCouche} → ${e.toCouche} (« ${e.specifier} » → ${e.to})`,
        }),
      );
    }

    // Composition Root : cli/ n'importe pas app.ts (signature-server-src.md)
    if (
      e.from.startsWith(`${SERVER_SRC_REL}/cli/`) &&
      e.to === `${SERVER_SRC_REL}/app.ts`
    ) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `cli/ ne doit pas importer app.ts (signature-server-src.md)`,
        }),
      );
    }
  }

  return violations;
}

function detecterSousCouchesDomain(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const e of edges) {
    if (e.fromCouche !== "domain" || e.toCouche !== "domain") {
      continue;
    }
    const fromSub = e.fromDomainSub;
    const toSub = e.toDomainSub;
    if (!fromSub || !toSub || fromSub === toSub) {
      continue;
    }
    if (!(fromSub in NIVEAUX_DOMAIN) || !(toSub in NIVEAUX_DOMAIN)) {
      continue;
    }
    if (!e.toEstIndexSousDomaine) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Import inter-sous-domaines hors index.ts : domain/${fromSub}/ → ${e.to}`,
        }),
      );
    }
    const nFrom = NIVEAUX_DOMAIN[fromSub as DomainSub];
    const nTo = NIVEAUX_DOMAIN[toSub as DomainSub];
    if (nFrom <= nTo) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Arête ascendante ou parallèle domain/ : ${fromSub} → ${toSub}`,
        }),
      );
    }
  }

  return violations;
}

function detecterSousCouchesServices(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const e of edges) {
    if (e.fromCouche !== "services" || e.toCouche !== "services") {
      continue;
    }
    const fromSub = e.fromServiceSub;
    const toSub = e.toServiceSub;
    if (!fromSub || !toSub || fromSub === toSub) {
      continue;
    }
    if (!(fromSub in NIVEAUX_SERVICES) || !(toSub in NIVEAUX_SERVICES)) {
      continue;
    }
    const nFrom = NIVEAUX_SERVICES[fromSub as ServiceSub];
    const nTo = NIVEAUX_SERVICES[toSub as ServiceSub];
    if (nFrom <= nTo) {
      violations.push(
        Object.freeze({
          file: e.from,
          line: e.line,
          message: `Arête ascendante ou parallèle services/ : ${fromSub} → ${toSub}`,
        }),
      );
    }
  }

  return violations;
}

function detecterCycles(
  modules: readonly ModuleServer[],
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
            message: `Cycle de dépendances dans server/src/ : ${cycle}`,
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

function detecterImportsN4N5VersN2(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  return edges
    .filter(
      (e) => COUCHES_N4_N5.has(e.fromCouche) && COUCHES_N2.has(e.toCouche),
    )
    .map((e) =>
      Object.freeze({
        file: e.from,
        line: e.line,
        message: `Import interdit N4/N5 → N2 : ${e.fromCouche} → ${e.toCouche} (« ${e.specifier} » → ${e.to})`,
      }),
    );
}

function detecterImportsMutuelsN2(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  return edges
    .filter(
      (e) =>
        COUCHES_N2.has(e.fromCouche) &&
        COUCHES_N2.has(e.toCouche) &&
        e.fromCouche !== e.toCouche,
    )
    .map((e) =>
      Object.freeze({
        file: e.from,
        line: e.line,
        message: `Import mutuel interdit entre couches N2 : ${e.fromCouche} → ${e.toCouche} (« ${e.specifier} »)`,
      }),
    );
}

function detecterImportsEntrantsIndex(
  edges: readonly ImportEdge[],
): ArchitectureViolation[] {
  return edges
    .filter((e) => e.toEstIndexTs)
    .map((e) =>
      Object.freeze({
        file: e.from,
        line: e.line,
        message: `Import entrant interdit vers server/src/index.ts depuis « ${e.from} »`,
      }),
    );
}

describe("CASE-ARCH-04 — Micro-DAG server/src/ N0–N6 et étanchéité HTTP", () => {
  it("test_CASE_ARCH_04_server_micro_dag_and_controller_isolation", () => {
    const { modules, edges } = construireGrapheServer();

    const violationsOrdre = [
      ...detecterViolationsMatrice(edges),
      ...detecterCycles(modules, edges),
      ...detecterSousCouchesDomain(edges),
      ...detecterSousCouchesServices(edges),
    ];
    expect(
      violationsOrdre,
      formatViolationsMessage(
        "Ordre topologique N0–N6 / sous-couches domain|services / cycles (attendu : 0)",
        violationsOrdre,
      ),
    ).toEqual([]);

    const importsN4N5VersN2 = detecterImportsN4N5VersN2(edges);
    expect(
      importsN4N5VersN2,
      formatViolationsMessage(
        "Imports interdits depuis N4/N5 vers N2 (attendu : 0)",
        importsN4N5VersN2,
      ),
    ).toEqual([]);
    expect(importsN4N5VersN2.length).toBe(RESULTAT_ATTENDU.importsN4N5VersN2);

    const importsMutuelsN2 = detecterImportsMutuelsN2(edges);
    expect(
      importsMutuelsN2,
      formatViolationsMessage(
        "Imports mutuels entre domain/, libs/, config/ (attendu : 0)",
        importsMutuelsN2,
      ),
    ).toEqual([]);
    expect(importsMutuelsN2.length).toBe(RESULTAT_ATTENDU.importsMutuelsN2);

    const importsEntrantsIndex = detecterImportsEntrantsIndex(edges);
    expect(
      importsEntrantsIndex,
      formatViolationsMessage(
        "Imports entrants vers server/src/index.ts (attendu : 0)",
        importsEntrantsIndex,
      ),
    ).toEqual([]);
    expect(importsEntrantsIndex.length).toBe(
      RESULTAT_ATTENDU.importsEntrantsIndex,
    );
  });
});
