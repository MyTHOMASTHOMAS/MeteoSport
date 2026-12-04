/**
 * CASE-ARCH-28 — Compilation TypeScript stricte des trois workspaces et
 * validation Zod depuis unknown (SPEC-ARCH-08 AC-3, ADR-001, ADR-006, ADR-012).
 * Phase rouge TDD : options tsconfig résolues + ts.createProgram /
 * getPreEmitDiagnostics (équivalent tsc --noEmit) + AST des frontières Zod.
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
 * Options obligatoires (Données CASE / ADR-012 point 1) — inspectées sur la
 * config résolue de chaque workspace (extends tsconfig.base.json).
 */
const OPTIONS_OBLIGATOIRES = Object.freeze([
  "strict",
  "noUncheckedIndexedAccess",
  "verbatimModuleSyntax",
  "noImplicitOverride",
  "noFallthroughCasesInSwitch",
] as const);

/** Workspaces compilés (Résultat attendu) — hors e2e pour le décompte tsc. */
const WORKSPACES_TSC = Object.freeze([
  Object.freeze({ id: "shared", tsconfig: "shared/tsconfig.json" }),
  Object.freeze({ id: "web", tsconfig: "web/tsconfig.json" }),
  Object.freeze({ id: "server", tsconfig: "server/tsconfig.json" }),
] as const);

/**
 * tsconfig.base.json étendu aussi par e2e/ (Gherkin / Données CASE) — contrôle
 * des 5 drapeaux uniquement (pas de décompte diagnostics e2e).
 */
const TSCONFIG_EXTENDEURS_DRAPEAUX = Object.freeze([
  "shared/tsconfig.json",
  "web/tsconfig.json",
  "server/tsconfig.json",
  "e2e/tsconfig.json",
] as const);

/**
 * Frontières Zod depuis unknown (Données CASE / ADR-012 point 3) —
 * inventaire signature-*.md (SRV-MDW-006, SRV-CFG-*, SRV-SVC-*, SRV-LIB-*,
 * WEB-*, SHD-UTL-004).
 */
const FRONTIERES_ZOD = Object.freeze([
  Object.freeze({
    id: "express-requetes",
    path: "server/src/middlewares/request-validation.middleware.ts",
    role: "validateur" as const,
    signature: "SRV-MDW-006",
  }),
  Object.freeze({
    id: "env-server-schema",
    path: "server/src/config/env.config.ts",
    role: "schema" as const,
    signature: "SRV-CFG-001",
  }),
  Object.freeze({
    id: "parameter-catalog",
    path: "server/src/config/parameter-catalog.config.ts",
    role: "schema" as const,
    signature: "SRV-CFG-002",
  }),
  Object.freeze({
    id: "weather-zones",
    path: "server/src/config/weather-zones.config.ts",
    role: "schema" as const,
    signature: "SRV-CFG-003",
  }),
  Object.freeze({
    id: "referential-import-schema",
    path: "server/src/config/referential-import.config.ts",
    role: "schema" as const,
    signature: "SRV-CFG-004",
  }),
  Object.freeze({
    id: "rule-tables-schema",
    path: "server/src/config/rule-tables.config.ts",
    role: "schema" as const,
    signature: "SRV-CFG-005",
  }),
  Object.freeze({
    id: "startup-config",
    path: "server/src/services/config/startup-config.service.ts",
    role: "validateur" as const,
    signature: "SRV-SVC-001",
  }),
  Object.freeze({
    id: "rule-tables-service",
    path: "server/src/services/config/rule-tables.service.ts",
    role: "validateur" as const,
    signature: "SRV-SVC-002",
  }),
  Object.freeze({
    id: "referential-import-service",
    path: "server/src/services/referential/referential-import.service.ts",
    role: "validateur" as const,
    signature: "SRV-SVC-016",
  }),
  Object.freeze({
    id: "env-reader-server",
    path: "server/src/libs/env/env-reader.lib.ts",
    role: "unknown-source" as const,
    signature: "SRV-LIB-001",
  }),
  Object.freeze({
    id: "data-file-reader",
    path: "server/src/libs/fs/data-file-reader.lib.ts",
    role: "unknown-source" as const,
    signature: "SRV-LIB-004",
  }),
  Object.freeze({
    id: "pg-pool",
    path: "server/src/libs/db/pg-pool.lib.ts",
    role: "unknown-source" as const,
    signature: "SRV-LIB-006",
  }),
  Object.freeze({
    id: "http-json",
    path: "server/src/libs/sources/http-json.lib.ts",
    role: "unknown-source" as const,
    signature: "SRV-LIB-018",
  }),
  Object.freeze({
    id: "local-ai-ollama",
    path: "server/src/libs/ai/local-ai-client.lib.ts",
    role: "validateur" as const,
    signature: "SRV-LIB-025",
  }),
  Object.freeze({
    id: "web-env-reader",
    path: "web/src/libs/env/env-reader.lib.ts",
    role: "unknown-source" as const,
    signature: "WEB-LIB-001",
  }),
  Object.freeze({
    id: "web-env-schema",
    path: "web/src/config/env.config.ts",
    role: "schema" as const,
    signature: "WEB-CFG-001",
  }),
  Object.freeze({
    id: "web-config-service",
    path: "web/src/services/config.service.ts",
    role: "validateur" as const,
    signature: "WEB-SVC-001",
  }),
  Object.freeze({
    id: "web-api-client",
    path: "web/src/services/api-client.service.ts",
    role: "validateur" as const,
    signature: "WEB-SVC-003",
  }),
  Object.freeze({
    id: "schema-parse-utils",
    path: "shared/src/utils/schema-parse.utils.ts",
    role: "validateur" as const,
    signature: "SHD-UTL-004",
  }),
]);

/** Motifs Zod / parse depuis unknown (frontières validateur & schema). */
const MOTIF_USAGE_ZOD =
  /\bfrom\s+["']zod["']|\bz\.\w+|\.safeParse\s*\(|\.parse\s*\(|parserSchema|validerParSchema|safeParseSchema|analyserSchema/u;

/** Motif `unknown` attendu sur les sources brutes I/O. */
const MOTIF_UNKNOWN = /\bunknown\b/u;

/**
 * Casts aveugles interdits aux frontières (revue CASE) — typer `unknown`
 * puis Zod, jamais `req.body as T` / `JSON.parse(...) as T` / rows as T.
 */
const MOTIF_CAST_AVEUGLE =
  /(?:JSON\.parse\s*\([^;]*?\)|req\.(?:body|query|params)|(?:\.\s*rows))\s+as\s+(?!unknown\b)/u;

/** Résultat attendu calculé à la main (CASE-ARCH-28). */
const RESULTAT_ATTENDU = Object.freeze({
  diagnosticsErreurTsc: 0,
  drapeauxObligatoiresManquants: 0,
});

function resoudreConfig(
  tsconfigRel: string,
): ts.ParsedCommandLine {
  const configPath = path.join(RACINE_PROJET, tsconfigRel);
  const lu = ts.readConfigFile(configPath, (chemin) => ts.sys.readFile(chemin));
  expect(lu.error, `Lecture ${tsconfigRel}`).toBeUndefined();
  return ts.parseJsonConfigFileContent(
    lu.config,
    ts.sys,
    path.dirname(configPath),
    undefined,
    configPath,
  );
}

function drapeauxManquants(
  options: ts.CompilerOptions,
  fichier: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  for (const cle of OPTIONS_OBLIGATOIRES) {
    if (options[cle] !== true) {
      violations.push(
        Object.freeze({
          file: fichier,
          symbol: cle,
          message: `Option compilateur obligatoire absente ou inactive (« ${cle}: true » attendu, ADR-012)`,
        }),
      );
    }
  }
  return violations;
}

function diagnosticsErreur(
  programme: ts.Program,
): readonly ts.Diagnostic[] {
  return ts.getPreEmitDiagnostics(programme).filter(
    (d) => d.category === ts.DiagnosticCategory.Error,
  );
}

function formaterDiagnostic(d: ts.Diagnostic): string {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, "\n");
  if (d.file && d.start !== undefined) {
    const { line } = d.file.getLineAndCharacterOfPosition(d.start);
    return `${d.file.fileName}:${line + 1} — ${msg}`;
  }
  return msg;
}

function auditerCompilationWorkspace(tsconfigRel: string): {
  readonly drapeaux: ArchitectureViolation[];
  readonly erreurs: readonly ts.Diagnostic[];
} {
  const parse = resoudreConfig(tsconfigRel);
  const drapeaux = drapeauxManquants(parse.options, tsconfigRel);
  const programme = ts.createProgram({
    rootNames: parse.fileNames,
    options: { ...parse.options, noEmit: true },
  });
  return Object.freeze({
    drapeaux,
    erreurs: diagnosticsErreur(programme),
  });
}

function fichierContientZod(contenu: string): boolean {
  return MOTIF_USAGE_ZOD.test(contenu);
}

function fichierContientUnknown(contenu: string): boolean {
  return MOTIF_UNKNOWN.test(contenu);
}

function auditerFrontieresZod(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  for (const frontiere of FRONTIERES_ZOD) {
    const abs = path.join(RACINE_PROJET, frontiere.path);
    if (!fs.existsSync(abs)) {
      violations.push(
        Object.freeze({
          file: frontiere.path,
          symbol: frontiere.signature,
          message: `Frontière Zod/unknown manquante (${frontiere.id}) — fichier absent`,
        }),
      );
      continue;
    }

    const contenu = fs.readFileSync(abs, "utf8");

    if (
      (frontiere.role === "schema" || frontiere.role === "validateur") &&
      !fichierContientZod(contenu)
    ) {
      violations.push(
        Object.freeze({
          file: frontiere.path,
          symbol: frontiere.signature,
          message: `Frontière « ${frontiere.id} » sans usage Zod (.parse / .safeParse / z.* / schema-parse)`,
        }),
      );
    }

    if (
      frontiere.role === "unknown-source" &&
      !fichierContientUnknown(contenu)
    ) {
      violations.push(
        Object.freeze({
          file: frontiere.path,
          symbol: frontiere.signature,
          message: `Source I/O « ${frontiere.id} » doit exposer le type unknown avant validation Zod`,
        }),
      );
    }

    if (MOTIF_CAST_AVEUGLE.test(contenu)) {
      violations.push(
        Object.freeze({
          file: frontiere.path,
          symbol: frontiere.signature,
          message: `Cast aveugle détecté (req.body/JSON.parse/rows as T) — passer par unknown + schéma Zod`,
        }),
      );
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

/**
 * Scan complémentaire des casts aveugles hors liste (controllers, providers,
 * repositories) — mêmes motifs Données CASE.
 */
function auditerCastsAveuglesPerimetre(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const racines = Object.freeze([
    "server/src/controllers",
    "server/src/libs/db",
    "server/src/libs/sources",
    "server/src/libs/ai",
    "web/src/api",
    "web/src/services",
  ] as const);

  const collecter = (dirAbs: string): string[] => {
    if (!fs.existsSync(dirAbs)) {
      return [];
    }
    const out: string[] = [];
    for (const entree of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      const plein = path.join(dirAbs, entree.name);
      if (entree.isDirectory()) {
        out.push(...collecter(plein));
      } else if (
        entree.isFile() &&
        (entree.name.endsWith(".ts") || entree.name.endsWith(".tsx")) &&
        !entree.name.endsWith(".d.ts")
      ) {
        out.push(plein);
      }
    }
    return out;
  };

  for (const rel of racines) {
    for (const abs of collecter(path.join(RACINE_PROJET, rel))) {
      const contenu = fs.readFileSync(abs, "utf8");
      if (!MOTIF_CAST_AVEUGLE.test(contenu)) {
        continue;
      }
      const relPath = path
        .relative(RACINE_PROJET, abs)
        .split(path.sep)
        .join("/");
      violations.push(
        Object.freeze({
          file: relPath,
          message:
            "Cast aveugle (JSON.parse/req.*/rows as T) sans validation Zod depuis unknown",
        }),
      );
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

describe("CASE-ARCH-28 — Typage strict tsc + frontières Zod unknown", () => {
  it("test_CASE_ARCH_28_strict_typescript_and_zod_unknown_boundaries", () => {
    // 1) Drapeaux obligatoires sur configs résolues (base étendue shared/web/server/e2e).
    const drapeauxManquantsTotal: ArchitectureViolation[] = [];
    for (const tsconfigRel of TSCONFIG_EXTENDEURS_DRAPEAUX) {
      const parse = resoudreConfig(tsconfigRel);
      drapeauxManquantsTotal.push(
        ...drapeauxManquants(parse.options, tsconfigRel),
      );
    }
    expect(
      drapeauxManquantsTotal,
      formatViolationsMessage(
        "Drapeaux tsconfig obligatoires manquants (attendu : 0)",
        drapeauxManquantsTotal,
      ),
    ).toEqual([]);
    expect(drapeauxManquantsTotal.length).toBe(
      RESULTAT_ATTENDU.drapeauxObligatoiresManquants,
    );

    // 2) Compilation tsc --noEmit via API (shared, web, server) → 0 erreur.
    const diagnosticsViolations: ArchitectureViolation[] = [];
    let totalErreurs = 0;
    for (const ws of WORKSPACES_TSC) {
      const bilan = auditerCompilationWorkspace(ws.tsconfig);
      expect(
        bilan.drapeaux,
        formatViolationsMessage(
          `Drapeaux manquants dans ${ws.tsconfig}`,
          bilan.drapeaux,
        ),
      ).toEqual([]);
      totalErreurs += bilan.erreurs.length;
      for (const d of bilan.erreurs) {
        diagnosticsViolations.push(
          Object.freeze({
            file: ws.tsconfig,
            symbol: ws.id,
            message: formaterDiagnostic(d),
          }),
        );
      }
    }
    expect(
      diagnosticsViolations,
      formatViolationsMessage(
        "Diagnostics d'erreur tsc shared/web/server (attendu : 0)",
        diagnosticsViolations,
      ),
    ).toEqual([]);
    expect(totalErreurs).toBe(RESULTAT_ATTENDU.diagnosticsErreurTsc);

    // 3) Frontières externes unknown → Zod (pas de cast aveugle).
    const frontieres = auditerFrontieresZod();
    expect(
      frontieres,
      formatViolationsMessage(
        "Frontières Zod/unknown non conformes (Données CASE)",
        frontieres,
      ),
    ).toEqual([]);

    const castsAveugles = auditerCastsAveuglesPerimetre();
    expect(
      castsAveugles,
      formatViolationsMessage(
        "Casts aveugles hors validation Zod (attendu : 0)",
        castsAveugles,
      ),
    ).toEqual([]);
  }, 120_000); // tsc sur trois espaces de travail : délai élargi.
});
