/**
 * CASE-ARCH-08 — Pureté comportementale et déterminisme synchrone des moteurs
 * de server/src/domain/ (SPEC-ARCH-02 AC-3, ADR-008, ADR-010, ADR-011).
 * Phase rouge TDD : AST global (0 état mutable de module) + échantillon
 * obligatoire calc/trail/peche/comp/gpx via index.ts (deepStrictEqual × 2).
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

/**
 * Points d'entrée publics obligatoires (Données CASE / Double DAG) :
 * SRV-DOM-038 calc/, SRV-DOM-049 trail/, SRV-DOM-053 peche/,
 * SRV-DOM-060 comp/, SRV-DOM-029 gpx/ (signature-server-domain.md).
 */
import * as calcDomaine from "../../../src/domain/calc/index.js";
import * as trailDomaine from "../../../src/domain/trail/index.js";
import * as pecheDomaine from "../../../src/domain/peche/index.js";
import * as compDomaine from "../../../src/domain/comp/index.js";
import * as gpxDomaine from "../../../src/domain/gpx/index.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const DOMAIN_SRC_REL = "server/src/domain";

/** Méthodes mutantes sur Map / Set / Array (état de module). */
const METHODES_MUTANTES = Object.freeze([
  "set",
  "add",
  "delete",
  "clear",
  "push",
  "pop",
  "shift",
  "unshift",
  "splice",
  "sort",
  "reverse",
  "fill",
  "copyWithin",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-08). */
const RESULTAT_ATTENDU = Object.freeze({
  etatGlobalMutableModule: 0,
  ecartAppel1Appel2: 0,
});

/**
 * Échantillon d'exécution obligatoire — au moins 1 export exécutable par
 * index.ts calc/trail/peche/comp/gpx (Données CASE ; candidats imaginés depuis
 * signature-server-domain.md, alignés CASE-ARCH-27).
 */
const ECHANTILLONS_OBLIGATOIRES = Object.freeze([
  Object.freeze({
    sousDomaine: "calc",
    indexId: "SRV-DOM-038",
    moteurs: Object.freeze([
      "verdict.engine",
      "travel-time.engine",
    ] as const),
    module: calcDomaine as Record<string, unknown>,
    candidats: Object.freeze([
      "evaluerVerdict",
      "calculerVerdict",
      "determinerVerdict",
      "calculerTempsParcours",
      "calculerHeuresPassage",
      "estimerTempsParcours",
    ]),
  }),
  Object.freeze({
    sousDomaine: "trail",
    indexId: "SRV-DOM-049",
    moteurs: Object.freeze([
      "constrained-path.engine",
      "advised-route.engine",
    ] as const),
    module: trailDomaine as Record<string, unknown>,
    candidats: Object.freeze([
      "trouverCheminContraint",
      "calculerCheminContraint",
      "evaluerTrajetConseille",
      "classerTrajetConseille",
      "filtrerTrajetConseille",
    ]),
  }),
  Object.freeze({
    sousDomaine: "peche",
    indexId: "SRV-DOM-053",
    moteurs: Object.freeze(["spot-scoring.engine"] as const),
    module: pecheDomaine as Record<string, unknown>,
    candidats: Object.freeze(["scorerSpots", "classerSpots", "evaluerSpots"]),
  }),
  Object.freeze({
    sousDomaine: "comp",
    indexId: "SRV-DOM-060",
    moteurs: Object.freeze(["comparator.engine"] as const),
    module: compDomaine as Record<string, unknown>,
    candidats: Object.freeze([
      "comparerActivites",
      "calculerScoreComparatif",
      "comparerTrailPeche",
    ]),
  }),
  Object.freeze({
    sousDomaine: "gpx",
    indexId: "SRV-DOM-029",
    moteurs: Object.freeze([
      "track-simplification.engine",
      "gpx-document.engine",
    ] as const),
    module: gpxDomaine as Record<string, unknown>,
    candidats: Object.freeze([
      "simplifierTrace",
      "construireDocumentGpx",
      "creerDocumentGpx",
      "assemblerDocumentGpx",
    ]),
  }),
]);

/**
 * Fixture figée locale (Données CASE) — pas de db-test, pas de réseau ;
 * `now` injecté constant ; collections permutables pour le 2e appel.
 */
const NOW_FIXE = Object.freeze(new Date("2026-12-01T08:00:00.000+04:00"));

function creerFixtureEntree(permutationCollections: boolean): Record<string, unknown> {
  const criteres = permutationCollections
    ? [
        Object.freeze({ id: "c2", issue: "non_declenchee" }),
        Object.freeze({ id: "c1", issue: "declenchee" }),
      ]
    : [
        Object.freeze({ id: "c1", issue: "declenchee" }),
        Object.freeze({ id: "c2", issue: "non_declenchee" }),
      ];
  const points = permutationCollections
    ? [
        Object.freeze({ lat: -21.01, lon: 55.27, alt: 800 }),
        Object.freeze({ lat: -20.882, lon: 55.45, alt: 50 }),
      ]
    : [
        Object.freeze({ lat: -20.882, lon: 55.45, alt: 50 }),
        Object.freeze({ lat: -21.01, lon: 55.27, alt: 800 }),
      ];
  const spots = permutationCollections
    ? [
        Object.freeze({ id: "s2", distanceM: 2000 }),
        Object.freeze({ id: "s1", distanceM: 500 }),
      ]
    : [
        Object.freeze({ id: "s1", distanceM: 500 }),
        Object.freeze({ id: "s2", distanceM: 2000 }),
      ];
  const sentiers = permutationCollections
    ? [
        Object.freeze({ id: "t2", longueurM: 3000 }),
        Object.freeze({ id: "t1", longueurM: 1000 }),
      ]
    : [
        Object.freeze({ id: "t1", longueurM: 1000 }),
        Object.freeze({ id: "t2", longueurM: 3000 }),
      ];

  return deepFreeze({
    now: NOW_FIXE,
    parametres: Object.freeze({}),
    criteres: Object.freeze(criteres),
    points: Object.freeze(points),
    spots: Object.freeze(spots),
    sentiers: Object.freeze(sentiers),
    troncons: Object.freeze([
      Object.freeze({ id: "tr1", longueurM: 500, denivelePositifM: 50 }),
    ]),
    vigilanceMajeure: false,
    sportsFavoris: Object.freeze(["trail", "peche"] as const),
  });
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

function versRelatifPosix(absPath: string): string {
  return path.relative(RACINE_PROJET, absPath).split(path.sep).join("/");
}

function ligneDe(sourceFile: ts.SourceFile, node: ts.Node): number {
  return (
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1
  );
}

function deepFreeze<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  const objet = valeur as object;
  for (const cle of Reflect.ownKeys(objet)) {
    const enfant = Reflect.get(objet, cle);
    if (enfant !== null && typeof enfant === "object") {
      deepFreeze(enfant);
    }
  }
  return Object.freeze(valeur);
}

function estNewMapOuSet(expr: ts.Expression | undefined): boolean {
  if (!expr || !ts.isNewExpression(expr)) {
    return false;
  }
  if (!ts.isIdentifier(expr.expression)) {
    return false;
  }
  return expr.expression.text === "Map" || expr.expression.text === "Set";
}

function estLitteralCollection(expr: ts.Expression | undefined): boolean {
  if (!expr) {
    return false;
  }
  return (
    ts.isArrayLiteralExpression(expr) || ts.isObjectLiteralExpression(expr)
  );
}

/**
 * Scan AST — état global mutable de module (Données CASE) :
 * 0 let/var muté, 0 Map/Set/Array/objet muté au niveau module.
 */
function detecterEtatMutableModule(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const collectionsModule = new Set<string>();

  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) {
      continue;
    }
    const flags = stmt.declarationList.flags;
    const estLet = (flags & ts.NodeFlags.Let) !== 0;
    const estConst = (flags & ts.NodeFlags.Const) !== 0;
    const estVarKeyword = !estLet && !estConst;

    if (estLet || estVarKeyword) {
      for (const decl of stmt.declarationList.declarations) {
        const nom = ts.isIdentifier(decl.name) ? decl.name.text : undefined;
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, decl),
            symbol: nom,
            message: `Binding mutable de module interdit (${estLet ? "let" : "var"} « ${nom ?? "?"} »)`,
          }),
        );
        if (nom) {
          collectionsModule.add(nom);
        }
      }
      continue;
    }

    // const au niveau module
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name)) {
        continue;
      }
      const nom = decl.name.text;
      if (estNewMapOuSet(decl.initializer)) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, decl),
            symbol: nom,
            message: `Cache / collection mutable de module interdit (const ${nom} = new Map|Set) — cache persistant inter-appels`,
          }),
        );
        collectionsModule.add(nom);
      } else if (estLitteralCollection(decl.initializer)) {
        collectionsModule.add(nom);
      }
    }
  }

  // Mutations ultérieures sur identifiants de module (Array/objet/Map/Set)
  const visiter = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const cible = node.expression.expression;
      const methode = node.expression.name.text;
      if (
        ts.isIdentifier(cible) &&
        collectionsModule.has(cible.text) &&
        (METHODES_MUTANTES as readonly string[]).includes(methode)
      ) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: `${cible.text}.${methode}`,
            message: `Mutation de collection de module interdite (« ${cible.text}.${methode}(...) »)`,
          }),
        );
      }
    }

    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const gauche = node.left;
      if (
        ts.isPropertyAccessExpression(gauche) &&
        ts.isIdentifier(gauche.expression) &&
        collectionsModule.has(gauche.expression.text)
      ) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: `${gauche.expression.text}.${gauche.name.text}`,
            message: `Mutation d'objet de module interdite (« ${gauche.getText(sourceFile)} = ... »)`,
          }),
        );
      }
      if (
        ts.isElementAccessExpression(gauche) &&
        ts.isIdentifier(gauche.expression) &&
        collectionsModule.has(gauche.expression.text)
      ) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: gauche.expression.text,
            message: `Mutation d'élément de collection de module interdite (« ${gauche.getText(sourceFile)} = ... »)`,
          }),
        );
      }
      if (ts.isIdentifier(gauche) && collectionsModule.has(gauche.text)) {
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, node),
            symbol: gauche.text,
            message: `Réassignation d'identifiant de module interdite (« ${gauche.text} = ... »)`,
          }),
        );
      }
    }

    ts.forEachChild(node, visiter);
  };

  visiter(sourceFile);
  return violations;
}

function auditerEtatMutableDomain(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const fichiers = collecterFichiersTs(
    path.join(RACINE_PROJET, DOMAIN_SRC_REL),
  );
  for (const absPath of fichiers) {
    const relPath = versRelatifPosix(absPath);
    const texte = fs.readFileSync(absPath, "utf8");
    const sourceFile = ts.createSourceFile(
      absPath,
      texte,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );
    violations.push(...detecterEtatMutableModule(sourceFile, relPath));
  }
  return Object.freeze(violations) as ArchitectureViolation[];
}

function resoudreExportExecutable(
  libelle: string,
  module: Record<string, unknown>,
  candidats: readonly string[],
): { nom: string; fn: (...args: unknown[]) => unknown } {
  for (const nom of candidats) {
    const valeur = module[nom];
    if (typeof valeur === "function") {
      return {
        nom,
        fn: valeur as (...args: unknown[]) => unknown,
      };
    }
  }
  const fallback = Object.entries(module).find(
    ([, valeur]) => typeof valeur === "function",
  );
  expect(
    fallback,
    `Échantillon obligatoire incomplet : aucun export exécutable pour ${libelle} (candidats : ${candidats.join(", ")})`,
  ).toBeDefined();
  return {
    nom: fallback![0],
    fn: fallback![1] as (...args: unknown[]) => unknown,
  };
}

function assertReproductibilite(
  libelle: string,
  fn: (...args: unknown[]) => unknown,
): void {
  const entree1 = creerFixtureEntree(false);
  const sortie1 = fn(entree1);

  // 2e appel après permutation stable des collections (Données CASE)
  const entree2 = creerFixtureEntree(true);
  const sortie2 = fn(entree2);

  expect(
    sortie1,
    `${libelle} : écart appel1 vs appel2 (deepStrictEqual attendu, écart = 0)`,
  ).toEqual(sortie2);

  // Même entrée exacte, deux appels successifs
  const sortie1bis = fn(entree1);
  expect(
    sortie1bis,
    `${libelle} : deux appels successifs sur les mêmes entrées doivent être strictement égaux`,
  ).toEqual(sortie1);
}

describe("CASE-ARCH-08 — Pureté comportementale et déterminisme synchrone de domain/", () => {
  it("test_CASE_ARCH_08_domain_synchronous_purity_and_reproducibility", () => {
    // Échantillon obligatoire : 5 sous-domaines (revue CASE).
    expect(ECHANTILLONS_OBLIGATOIRES.length).toBe(5);

    const etatMutable = auditerEtatMutableDomain();
    expect(
      etatMutable,
      formatViolationsMessage(
        "État global mutable de module dans server/src/domain/ (attendu : 0)",
        etatMutable,
      ),
    ).toEqual([]);
    expect(etatMutable.length).toBe(RESULTAT_ATTENDU.etatGlobalMutableModule);

    let ecarts = 0;
    for (const echantillon of ECHANTILLONS_OBLIGATOIRES) {
      const libelle = `${echantillon.indexId} (${echantillon.sousDomaine}/ — ${echantillon.moteurs.join(" | ")})`;
      const { nom, fn } = resoudreExportExecutable(
        libelle,
        echantillon.module,
        echantillon.candidats,
      );
      try {
        assertReproductibilite(`${libelle}.${nom}`, fn);
      } catch (erreur) {
        ecarts += 1;
        throw erreur;
      }
    }

    expect(ecarts).toBe(RESULTAT_ATTENDU.ecartAppel1Appel2);
  });
});
