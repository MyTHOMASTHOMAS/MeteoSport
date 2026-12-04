/**
 * CASE-ARCH-27 — Immutabilité stricte des entrées dans domain/ et shared/utils/
 * (readonly + Object.freeze récursif) (SPEC-ARCH-08 AC-2, ADR-008, ADR-011
 * point 2 bis, ADR-012).
 * Phase rouge TDD : AST global (mutations/réassignations de paramètres) +
 * échantillon deepFreeze obligatoire 4 utils SHD-UTL-* + 7 moteurs SRV-DOM-*.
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
 * Utils partagés obligatoires (Données CASE 4/4) — imports directs fichiers
 * (pas d'index.ts sous utils/, signature-shared.md SHD-UTL-001..004).
 */
import * as datetimeUtils from "@meteosport/shared/utils/datetime.utils.js";
import * as displayRoundingUtils from "@meteosport/shared/utils/display-rounding.utils.js";
import * as geoDistanceUtils from "@meteosport/shared/utils/geo-distance.utils.js";
import * as schemaParseUtils from "@meteosport/shared/utils/schema-parse.utils.js";

/**
 * Moteurs domain obligatoires via points d'entrée sous-domaines (Double DAG
 * ADR-001 / signature-server-domain.md) :
 * SRV-DOM-027 gpx/, SRV-DOM-035+036 calc/, SRV-DOM-042+048 trail/,
 * SRV-DOM-052 peche/, SRV-DOM-059 comp/.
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

/** Périmètre AST (Données CASE) — couverture totale. */
const REPERTORIES_AST = Object.freeze([
  "server/src/domain",
  "shared/src/utils",
] as const);

/**
 * Opérations prohibées sur arguments (Données CASE).
 */
const METHODES_MUTANTES = Object.freeze([
  "sort",
  "reverse",
  "push",
  "pop",
  "splice",
  "fill",
  "copyWithin",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-27). */
const RESULTAT_ATTENDU = Object.freeze({
  mutationsInPlaceSurEntreesGelees: 0,
  violationsAstMutationParametres: 0,
});

/**
 * Échantillon deepFreeze obligatoire — shared/src/utils/ (4 / 4).
 * Candidats d'export imaginés depuis signature-shared.md (SHD-UTL-001..004).
 */
const ECHANTILLONS_UTILS = Object.freeze([
  Object.freeze({
    id: "SHD-UTL-001",
    fichier: "shared/src/utils/datetime.utils.ts",
    module: datetimeUtils as Record<string, unknown>,
    candidats: Object.freeze([
      "estMemeJour",
      "versFuseauReunion",
      "convertirVersFuseauReunion",
      "ajouterDuree",
    ]),
  }),
  Object.freeze({
    id: "SHD-UTL-002",
    fichier: "shared/src/utils/display-rounding.utils.ts",
    module: displayRoundingUtils as Record<string, unknown>,
    candidats: Object.freeze([
      "arrondirTempsAffichage",
      "arrondirEauAffichage",
      "arrondirEnergieAffichage",
      "arrondirPourAffichage",
    ]),
  }),
  Object.freeze({
    id: "SHD-UTL-003",
    fichier: "shared/src/utils/geo-distance.utils.ts",
    module: geoDistanceUtils as Record<string, unknown>,
    candidats: Object.freeze([
      "distanceGeodesique",
      "calculerDistanceGeodesique",
      "distanceEntrePoints",
    ]),
  }),
  Object.freeze({
    id: "SHD-UTL-004",
    fichier: "shared/src/utils/schema-parse.utils.ts",
    module: schemaParseUtils as Record<string, unknown>,
    candidats: Object.freeze([
      "parserSchema",
      "validerParSchema",
      "safeParseSchema",
      "analyserSchema",
    ]),
  }),
]);

/**
 * Échantillon deepFreeze obligatoire — domain/ (7 moteurs).
 * Candidats alignés CASE-ARCH-08 + descriptions signature-server-domain.md.
 */
const ECHANTILLONS_DOMAIN = Object.freeze([
  Object.freeze({
    id: "SRV-DOM-027",
    moteur: "track-simplification.engine",
    sousDomaine: "gpx",
    module: gpxDomaine as Record<string, unknown>,
    candidats: Object.freeze(["simplifierTrace"]),
  }),
  Object.freeze({
    id: "SRV-DOM-042",
    moteur: "constrained-path.engine",
    sousDomaine: "trail",
    module: trailDomaine as Record<string, unknown>,
    // Export réel du moteur (utilisé par CASE-TRAIL-*) + nom imaginé.
    candidats: Object.freeze(["construireTrajetChoisi", "trouverCheminContraint"]),
  }),
  Object.freeze({
    id: "SRV-DOM-048",
    moteur: "advised-route.engine",
    sousDomaine: "trail",
    module: trailDomaine as Record<string, unknown>,
    // Export réel du moteur (utilisé par CASE-TRAIL-*) + noms imaginés.
    candidats: Object.freeze([
      "choisirTrajetConseille",
      "evaluerTrajetConseille",
      "classerTrajetConseille",
      "filtrerTrajetConseille",
    ]),
  }),
  Object.freeze({
    id: "SRV-DOM-052",
    moteur: "spot-scoring.engine",
    sousDomaine: "peche",
    module: pecheDomaine as Record<string, unknown>,
    candidats: Object.freeze(["scorerSpots", "classerSpots"]),
  }),
  Object.freeze({
    id: "SRV-DOM-059",
    moteur: "comparator.engine",
    sousDomaine: "comp",
    module: compDomaine as Record<string, unknown>,
    candidats: Object.freeze([
      "comparerActivites",
      "calculerScoreComparatif",
      "comparerTrailPeche",
    ]),
  }),
  Object.freeze({
    id: "SRV-DOM-036",
    moteur: "water-points.engine",
    sousDomaine: "calc",
    module: calcDomaine as Record<string, unknown>,
    // Candidat confirmé CASE-CALC-18..20 : calculerPointsEau
    candidats: Object.freeze([
      "calculerPointsEau",
      "selectionnerPointsEau",
      "listerPointsEau",
      "pointsEauProches",
    ]),
  }),
  Object.freeze({
    id: "SRV-DOM-035",
    moteur: "equipment.engine",
    sousDomaine: "calc",
    module: calcDomaine as Record<string, unknown>,
    // Candidat confirmé CASE-CALC-14..17 : calculerEquipement
    candidats: Object.freeze([
      "calculerEquipement",
      "etablirEquipement",
      "listerEquipement",
      "determinerEquipement",
    ]),
  }),
]);

/**
 * Fixture minimale figée pour deepFreeze (ADR-011 pt 2 bis) — tableaux/objets
 * susceptibles d'être mutés in-place si le moteur ne copie pas.
 */
const FIXTURE_ENTREE_BRUTE = Object.freeze({
  items: Object.freeze([
    Object.freeze({ id: "a", valeur: 1 }),
    Object.freeze({ id: "b", valeur: 2 }),
  ]),
  trails: Object.freeze([Object.freeze({ id: "t1", longueurM: 1000 })]),
  points: Object.freeze([
    Object.freeze({ lat: -20.882, lon: 55.45 }),
    Object.freeze({ lat: -21.01, lon: 55.27 }),
  ]),
  parametres: Object.freeze({}),
  now: Object.freeze(new Date("2026-12-01T08:00:00.000+04:00")),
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
 * Object.freeze récursif (mécanisme ADR-011 pt 2 bis / Données CASE).
 */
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

function estFonctionOuMethode(
  node: ts.Node,
): node is
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node)
  );
}

function nomsParametres(
  node:
    | ts.FunctionDeclaration
    | ts.FunctionExpression
    | ts.ArrowFunction
    | ts.MethodDeclaration,
): string[] {
  const noms: string[] = [];
  for (const p of node.parameters) {
    if (ts.isIdentifier(p.name)) {
      noms.push(p.name.text);
    }
  }
  return noms;
}

/**
 * Vérifie qu'un type de paramètre tableau porte `readonly` / `ReadonlyArray`
 * / `Readonly<...>` (Données CASE — signatures publiques).
 */
function typeParametreSansReadonly(typeNode: ts.TypeNode): boolean {
  if (ts.isArrayTypeNode(typeNode)) {
    // `readonly T[]` est un `TypeOperatorNode` enveloppant le tableau : un
    // `ArrayTypeNode` nu est donc toujours mutable.
    return true;
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const nom = typeNode.typeName.getText();
    if (nom === "Array") {
      return true;
    }
    if (nom === "ReadonlyArray" || nom === "Readonly") {
      return false;
    }
  }
  if (ts.isTypeLiteralNode(typeNode)) {
    return typeNode.members.some((m) => {
      if (ts.isPropertySignature(m) || ts.isMethodSignature(m)) {
        return (
          m.modifiers === undefined ||
          !m.modifiers.some((mod) => mod.kind === ts.SyntaxKind.ReadonlyKeyword)
        );
      }
      return false;
    });
  }
  return false;
}

function detecterMutationsEtReadonlyParametres(
  sourceFile: ts.SourceFile,
  relPath: string,
): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];

  const analyserFonction = (
    node:
      | ts.FunctionDeclaration
      | ts.FunctionExpression
      | ts.ArrowFunction
      | ts.MethodDeclaration,
    symbol: string,
  ): void => {
    const params = nomsParametres(node);
    const paramsSet = new Set(params);

    for (const p of node.parameters) {
      if (p.type && typeParametreSansReadonly(p.type)) {
        const nom = ts.isIdentifier(p.name) ? p.name.text : p.name.getText();
        violations.push(
          Object.freeze({
            file: relPath,
            line: ligneDe(sourceFile, p),
            symbol: `${symbol}(${nom})`,
            message:
              "Paramètre objet/tableau sans readonly / ReadonlyArray<T> / Readonly<> (SPEC-ARCH-08 AC-2)",
          }),
        );
      }
    }

    const corps = node.body;
    if (!corps) {
      return;
    }

    const visiter = (n: ts.Node): void => {
      if (
        ts.isCallExpression(n) &&
        ts.isPropertyAccessExpression(n.expression)
      ) {
        const cible = n.expression.expression;
        const methode = n.expression.name.text;
        if (
          ts.isIdentifier(cible) &&
          paramsSet.has(cible.text) &&
          (METHODES_MUTANTES as readonly string[]).includes(methode)
        ) {
          violations.push(
            Object.freeze({
              file: relPath,
              line: ligneDe(sourceFile, n),
              symbol: `${symbol} / ${cible.text}.${methode}`,
              message: `Mutation in-place interdite sur paramètre « ${cible.text}.${methode}(...) »`,
            }),
          );
        }
      }

      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken
      ) {
        const gauche = n.left;
        if (
          ts.isPropertyAccessExpression(gauche) &&
          ts.isIdentifier(gauche.expression) &&
          paramsSet.has(gauche.expression.text)
        ) {
          violations.push(
            Object.freeze({
              file: relPath,
              line: ligneDe(sourceFile, n),
              symbol: `${symbol} / ${gauche.getText(sourceFile)}`,
              message: `Affectation directe sur paramètre interdite (« ${gauche.getText(sourceFile)} = ... »)`,
            }),
          );
        }
        if (ts.isIdentifier(gauche) && paramsSet.has(gauche.text)) {
          violations.push(
            Object.freeze({
              file: relPath,
              line: ligneDe(sourceFile, n),
              symbol: `${symbol} / ${gauche.text}`,
              message: `Réassignation de paramètre interdite (« ${gauche.text} = ... »)`,
            }),
          );
        }
      }

      ts.forEachChild(n, visiter);
    };

    visiter(corps);
  };

  const visiterExports = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name && node.modifiers?.some(
      (m) => m.kind === ts.SyntaxKind.ExportKeyword,
    )) {
      analyserFonction(node, node.name.text);
    }

    if (ts.isVariableStatement(node) && node.modifiers?.some(
      (m) => m.kind === ts.SyntaxKind.ExportKeyword,
    )) {
      for (const decl of node.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.initializer &&
          (ts.isArrowFunction(decl.initializer) ||
            ts.isFunctionExpression(decl.initializer))
        ) {
          analyserFonction(decl.initializer, decl.name.text);
        }
      }
    }

    if (ts.isClassDeclaration(node) && node.modifiers?.some(
      (m) => m.kind === ts.SyntaxKind.ExportKeyword,
    )) {
      const nomClasse = node.name?.text ?? "<classe>";
      for (const membre of node.members) {
        if (ts.isMethodDeclaration(membre) && membre.name) {
          analyserFonction(membre, `${nomClasse}.${membre.name.getText()}`);
        }
      }
    }

    ts.forEachChild(node, visiterExports);
  };

  visiterExports(sourceFile);

  // Fonctions non exportées mais présentes : le CASE cible les signatures
  // publiques ; pour la couverture « absence de mutation », on analyse aussi
  // toute fonction/méthode du fichier (implémentations moteurs).
  const visiterToutes = (node: ts.Node): void => {
    if (estFonctionOuMethode(node)) {
      const dejaExport =
        (ts.isFunctionDeclaration(node) &&
          node.modifiers?.some(
            (m) => m.kind === ts.SyntaxKind.ExportKeyword,
          )) ||
        false;
      if (!dejaExport && ts.isFunctionDeclaration(node) && node.name) {
        analyserFonction(node, node.name.text);
      } else if (
        (ts.isFunctionExpression(node) || ts.isArrowFunction(node)) &&
        ts.isVariableDeclaration(node.parent) &&
        ts.isIdentifier(node.parent.name)
      ) {
        const varStmt = node.parent.parent?.parent;
        const estExportVar =
          varStmt !== undefined &&
          ts.isVariableStatement(varStmt) &&
          !!varStmt.modifiers?.some(
            (m) => m.kind === ts.SyntaxKind.ExportKeyword,
          );
        if (!estExportVar) {
          analyserFonction(node, node.parent.name.text);
        }
      }
    }
    ts.forEachChild(node, visiterToutes);
  };
  visiterToutes(sourceFile);

  return violations;
}

function auditerAstImmutabilite(): ArchitectureViolation[] {
  const violations: ArchitectureViolation[] = [];
  const vues = new Set<string>();

  for (const relDir of REPERTORIES_AST) {
    const fichiers = collecterFichiersTs(path.join(RACINE_PROJET, relDir));
    for (const absPath of fichiers) {
      const relPath = versRelatifPosix(absPath);
      const texte = fs.readFileSync(absPath, "utf8");
      const sourceFile = ts.createSourceFile(
        relPath,
        texte,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS,
      );
      for (const v of detecterMutationsEtReadonlyParametres(
        sourceFile,
        relPath,
      )) {
        const cle = `${v.file}:${v.line}:${v.symbol}:${v.message}`;
        if (vues.has(cle)) {
          continue;
        }
        vues.add(cle);
        violations.push(v);
      }
    }
  }

  return Object.freeze(violations) as ArchitectureViolation[];
}

/**
 * Résout un export exécutable **parmi les candidats nommés** uniquement.
 * Pas de repli sur un autre export du même index (sinon un moteur voisin
 * masquerait un échantillon obligatoire incomplet — revue CASE-ARCH-27).
 */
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
  const message = `Échantillon obligatoire incomplet : aucun des candidats exécutables pour ${libelle} (candidats : ${candidats.join(", ")})`;
  expect(undefined, message).toBeDefined();
  throw new Error(message);
}

function empreinteJson(valeur: unknown): string {
  return JSON.stringify(valeur, (_cle, v) =>
    v instanceof Date ? v.toISOString() : v,
  );
}

/**
 * Exécute une fonction sur entrée deepFreeze : aucune TypeError, entrées
 * inchangées, nouvelle référence si la sortie est une structure.
 */
function assertImmutabiliteRuntime(
  libelle: string,
  fn: (...args: unknown[]) => unknown,
): void {
  const clone = JSON.parse(
    JSON.stringify(FIXTURE_ENTREE_BRUTE, (_c, v) =>
      v instanceof Date ? v.toISOString() : v,
    ),
  ) as Record<string, unknown>;
  clone.now = new Date("2026-12-01T08:00:00.000+04:00");
  const entree = deepFreeze(clone);

  const empreinteAvant = empreinteJson(entree);
  const refItems = Reflect.get(entree, "items");
  const refTrails = Reflect.get(entree, "trails");
  const refPoints = Reflect.get(entree, "points");

  let sortie: unknown;
  let erreur: unknown;
  try {
    sortie = fn(entree);
  } catch (e) {
    erreur = e;
  }

  expect(
    erreur instanceof TypeError,
    `${libelle} : TypeError sur entrée deepFreeze (mutation in-place suspectée) — ${String(erreur)}`,
  ).toBe(false);

  expect(
    empreinteJson(entree),
    `${libelle} : entrée modifiée après appel`,
  ).toBe(empreinteAvant);
  expect(Reflect.get(entree, "items"), `${libelle} : ref items`).toBe(
    refItems,
  );
  expect(Reflect.get(entree, "trails"), `${libelle} : ref trails`).toBe(
    refTrails,
  );
  expect(Reflect.get(entree, "points"), `${libelle} : ref points`).toBe(
    refPoints,
  );

  if (sortie !== null && typeof sortie === "object" && erreur === undefined) {
    expect(
      sortie,
      `${libelle} : transformation doit renvoyer une nouvelle structure (≠ entrée)`,
    ).not.toBe(entree);
    for (const arg of [refItems, refTrails, refPoints]) {
      expect(sortie).not.toBe(arg);
    }
  }
}

describe("CASE-ARCH-27 — Immutabilité des entrées domain/ + shared/utils/", () => {
  it("test_CASE_ARCH_27_domain_and_utils_inputs_immutability", () => {
    // Échantillon obligatoire complet (revue CASE).
    expect(ECHANTILLONS_UTILS.length).toBe(4);
    expect(ECHANTILLONS_DOMAIN.length).toBe(7);

    const violationsAst = auditerAstImmutabilite();
    expect(
      violationsAst,
      formatViolationsMessage(
        "Violations AST mutation/réassignation/readonly paramètres (attendu : 0)",
        violationsAst,
      ),
    ).toEqual([]);
    expect(violationsAst.length).toBe(
      RESULTAT_ATTENDU.violationsAstMutationParametres,
    );

    for (const echantillon of ECHANTILLONS_UTILS) {
      const { nom, fn } = resoudreExportExecutable(
        echantillon.id,
        echantillon.module,
        echantillon.candidats,
      );
      assertImmutabiliteRuntime(`${echantillon.id}.${nom}`, fn);
    }

    for (const echantillon of ECHANTILLONS_DOMAIN) {
      const { nom, fn } = resoudreExportExecutable(
        `${echantillon.id} (${echantillon.moteur})`,
        echantillon.module,
        echantillon.candidats,
      );
      assertImmutabiliteRuntime(
        `${echantillon.id}.${echantillon.sousDomaine}.${nom}`,
        fn,
      );
    }

    // Résultat attendu : 0 mutation in-place sur entrées gelées (échantillon).
    expect(RESULTAT_ATTENDU.mutationsInPlaceSurEntreesGelees).toBe(0);
  });
});
