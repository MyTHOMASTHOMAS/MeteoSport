/**
 * CASE-ARCH-26 — Bannissement absolu du type `any` (no-explicit-any) et
 * interdiction de `@ts-ignore` dans shared/src/, web/src/ et server/src/
 * (SPEC-ARCH-08 AC-1, ADR-001, ADR-011, ADR-012).
 * Phase rouge TDD : parcours AST `AnyKeyword` + scan lexical des directives
 * de contournement sur les 371 modules cibles (signature.md).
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
 * Périmètre analysé (Données CASE) — inventaire 371 modules :
 * shared/src (signature-shared.md), web/src (signature-web-*.md),
 * server/src (signature-server-*.md) — tdd/docs/signature/signature.md.
 */
const REPERTORIES_CIBLES = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

/**
 * Motifs interdits (Données CASE / ADR-012 point 3) :
 * - AST `ts.SyntaxKind.AnyKeyword`
 * - directive `@ts-ignore`
 * - `@ts-expect-error` sans description (justification explicite obligatoire)
 */
const MOTIF_TS_IGNORE = /@ts-ignore\b/u;
const MOTIF_TS_EXPECT_ERROR_SANS_DESCRIPTION =
  /@ts-expect-error(?!\s+\S)/u;

/** Résultat attendu calculé à la main (CASE-ARCH-26). */
const RESULTAT_ATTENDU = Object.freeze({
  occurrencesAnyKeyword: 0,
  occurrencesTsIgnore: 0,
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

function ligneDe(sourceFile: ts.SourceFile, pos: number): number {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

/**
 * Scan lexical des commentaires (Résultat attendu CASE) — détecte
 * `@ts-ignore` et `@ts-expect-error` sans justification explicite.
 * Les chaînes littérales hors commentaires ne sont pas examinées : on
 * s'appuie sur les plages de commentaires TypeScript (une seule passe).
 */
function auditerDirectivesContournement(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const texte = sourceFile.getFullText();
  const plagesVues = new Set<string>();

  const examinerPlage = (pos: number, fin: number): void => {
    const cle = `${pos}:${fin}`;
    if (plagesVues.has(cle)) {
      return;
    }
    plagesVues.add(cle);
    const commentaire = texte.slice(pos, fin);
    if (MOTIF_TS_IGNORE.test(commentaire)) {
      violations.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, pos),
          symbol: "@ts-ignore",
          message:
            "Directive @ts-ignore interdite (ADR-012 / SPEC-ARCH-08 AC-1) — utiliser unknown + Zod ou @ts-expect-error avec justification",
        }),
      );
    }
    if (MOTIF_TS_EXPECT_ERROR_SANS_DESCRIPTION.test(commentaire)) {
      violations.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, pos),
          symbol: "@ts-expect-error",
          message:
            "Directive @ts-expect-error sans justification explicite (ADR-012 ban-ts-comment)",
        }),
      );
    }
  };

  const collecterPlages = (node: ts.Node): void => {
    const leading = ts.getLeadingCommentRanges(texte, node.pos);
    if (leading) {
      for (const plage of leading) {
        examinerPlage(plage.pos, plage.end);
      }
    }
    const trailing = ts.getTrailingCommentRanges(texte, node.end);
    if (trailing) {
      for (const plage of trailing) {
        examinerPlage(plage.pos, plage.end);
      }
    }
    ts.forEachChild(node, collecterPlages);
  };

  collecterPlages(sourceFile);
  const orphelins = ts.getLeadingCommentRanges(texte, 0);
  if (orphelins) {
    for (const plage of orphelins) {
      examinerPlage(plage.pos, plage.end);
    }
  }

  return violations;
}

/**
 * Parcourt l'AST à la recherche de tout nœud `AnyKeyword`
 * (annotation `: any`, cast `as any`, générique `<any>`, tableau `any[]`).
 */
function auditerAnyKeyword(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const visiter = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      violations.push(
        Object.freeze({
          file: relPath,
          line: ligneDe(sourceFile, node.getStart(sourceFile)),
          symbol: "any",
          message:
            "Occurrence AST AnyKeyword interdite (no-explicit-any) — typer unknown puis valider par schéma Zod",
        }),
      );
    }
    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return violations;
}

function auditerBannissementAny(): {
  readonly anyKeyword: ArchitectureViolation[];
  readonly tsIgnore: ArchitectureViolation[];
  readonly tsExpectErrorSansDescription: ArchitectureViolation[];
} {
  const anyKeyword: ArchitectureViolation[] = [];
  const tsIgnore: ArchitectureViolation[] = [];
  const tsExpectErrorSansDescription: ArchitectureViolation[] = [];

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

      anyKeyword.push(...auditerAnyKeyword(sourceFile, relPath));

      for (const v of auditerDirectivesContournement(sourceFile, relPath)) {
        if (v.symbol === "@ts-ignore") {
          tsIgnore.push(v);
        } else {
          tsExpectErrorSansDescription.push(v);
        }
      }
    }
  }

  return Object.freeze({
    anyKeyword: Object.freeze(anyKeyword) as ArchitectureViolation[],
    tsIgnore: Object.freeze(tsIgnore) as ArchitectureViolation[],
    tsExpectErrorSansDescription: Object.freeze(
      tsExpectErrorSansDescription,
    ) as ArchitectureViolation[],
  });
}

describe("CASE-ARCH-26 — Bannissement absolu de any (no-explicit-any)", () => {
  it("test_CASE_ARCH_26_no_explicit_any_ban", () => {
    // Revue CASE : détecteur échoue sur cast `(payload as any)` et param `x: any`.
    const sourceKo = ts.createSourceFile(
      "fixture-any.ts",
      [
        "function f(x: any): any[] {",
        "  return (payload as any) as Array<any>;",
        "}",
        "",
      ].join("\n"),
      ts.ScriptTarget.Latest,
      true,
    );
    const violationsFixture = auditerAnyKeyword(sourceKo, "fixture-any.ts");
    expect(violationsFixture.length).toBeGreaterThan(0);
    expect(
      violationsFixture.some((v) => v.symbol === "any"),
    ).toBe(true);

    const sourceIgnore = ts.createSourceFile(
      "fixture-ts-ignore.ts",
      "// @ts-ignore\nconst n = 1;\n",
      ts.ScriptTarget.Latest,
      true,
    );
    const ignoreViolations = auditerDirectivesContournement(
      sourceIgnore,
      "fixture-ts-ignore.ts",
    );
    expect(
      ignoreViolations.some((v) => v.symbol === "@ts-ignore"),
    ).toBe(true);

    const sourceExpectOk = ts.createSourceFile(
      "fixture-ts-expect-ok.ts",
      "// @ts-expect-error justification explicite du contournement\nconst m = 1;\n",
      ts.ScriptTarget.Latest,
      true,
    );
    const expectOk = auditerDirectivesContournement(
      sourceExpectOk,
      "fixture-ts-expect-ok.ts",
    );
    expect(expectOk).toEqual([]);

    const sourceExpectKo = ts.createSourceFile(
      "fixture-ts-expect-ko.ts",
      "// @ts-expect-error\nconst p = 1;\n",
      ts.ScriptTarget.Latest,
      true,
    );
    const expectKo = auditerDirectivesContournement(
      sourceExpectKo,
      "fixture-ts-expect-ko.ts",
    );
    expect(
      expectKo.some((v) => v.symbol === "@ts-expect-error"),
    ).toBe(true);

    const bilan = auditerBannissementAny();

    expect(
      bilan.anyKeyword,
      formatViolationsMessage(
        "Occurrences AST AnyKeyword (attendu : 0)",
        bilan.anyKeyword,
      ),
    ).toEqual([]);
    expect(bilan.anyKeyword.length).toBe(
      RESULTAT_ATTENDU.occurrencesAnyKeyword,
    );

    expect(
      bilan.tsIgnore,
      formatViolationsMessage(
        "Occurrences @ts-ignore (attendu : 0)",
        bilan.tsIgnore,
      ),
    ).toEqual([]);
    expect(bilan.tsIgnore.length).toBe(RESULTAT_ATTENDU.occurrencesTsIgnore);

    expect(
      bilan.tsExpectErrorSansDescription,
      formatViolationsMessage(
        "@ts-expect-error sans justification explicite (attendu : 0)",
        bilan.tsExpectErrorSansDescription,
      ),
    ).toEqual([]);
  });
});
