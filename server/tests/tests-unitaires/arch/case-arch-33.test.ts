/**
 * CASE-ARCH-33 — Gouvernance des transitions @pendingAudit / @deprecated
 * en AVERTISSEMENT non bloquant (SPEC-ARCH-10 AC-2, ADR-011 point 2 bis,
 * ADR-012 points 7–8).
 * Phase rouge TDD : classification des balises de transition hors Ldoc
 * (signature-*.md) et rejet bloquant double balise / motif vide /
 * suffixes *.added.ts / *.del.ts — sans vérifier manquants/intrus (→ 32)
 * ni la structure des reports/ (→ 34).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  formatViolationsMessage,
  type ArchitectureViolation,
} from "../../../../tests/helpers/arch-violation-formatter.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Répertoires sources (Gherkin Étant donné). */
const REPERTORIES_SOURCES = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

const DOSSIERS_EXCLUS = Object.freeze(
  new Set(["dist", "node_modules", "reports"]),
);

const DOSSIER_SIGNATURES = "tdd/docs/signature";
const BALISE_INVENTAIRE_DEBUT = "<!-- SIGNATURE-INVENTORY-START -->";
const BALISE_INVENTAIRE_FIN = "<!-- SIGNATURE-INVENTORY-END -->";
const LIGNE_INVENTAIRE = /^\|\s*([A-Z]+-[A-Z]+-\d+)\s*\|\s*([^|\s]+)\s*\|/u;

/** Balises tolérées avec motif non vide (Données CASE). */
// Motif non vide sur la même ligne que la balise : `\s+` ne doit pas franchir
// la fin de ligne et prendre la fermeture du bloc pour un motif.
const MOTIF_PENDING_AUDIT = /@pendingAudit[^\S\r\n]+([^\s*]\S*)/u;
const MOTIF_DEPRECATED = /@deprecated[^\S\r\n]+([^\s*]\S*)/u;
const TAG_PENDING_AUDIT = /@pendingAudit\b/u;
const TAG_DEPRECATED = /@deprecated\b/u;

/** Suffixes destructeurs interdits (Données / Gherkin Et). */
const SUFFIXE_ADDED = /\.added\.ts$/u;
const SUFFIXE_DEL = /\.del\.ts$/u;

/** Statuts d'audit (Données CASE / SPEC-ARCH-10). */
type StatutTransition = "AVERTISSEMENT" | "ÉCHEC" | "OK";

interface ClassificationTransition {
  readonly statut: StatutTransition;
  readonly bloque: boolean;
  readonly motif: string;
}

/** Résultat attendu calculé à la main (CASE-ARCH-33). */
const RESULTAT_ATTENDU = Object.freeze({
  echecBuildSurTransitionsValides: 0,
  fichiersAddedDelOuDoubleBaliseAcceptes: 0,
});

function versRelatifPosix(absPath: string): string {
  return path.relative(RACINE_PROJET, absPath).split(path.sep).join("/");
}

function extraireLdoc(): ReadonlySet<string> {
  const chemins = new Set<string>();
  const dirAbs = path.join(RACINE_PROJET, DOSSIER_SIGNATURES);
  if (!fs.existsSync(dirAbs)) {
    return chemins;
  }
  const fichiers = fs
    .readdirSync(dirAbs)
    .filter(
      (nom) =>
        nom.startsWith("signature-") &&
        nom.endsWith(".md") &&
        !nom.endsWith(".template.md"),
    );
  for (const nom of fichiers) {
    const contenu = fs.readFileSync(path.join(dirAbs, nom), "utf8");
    const debut = contenu.indexOf(BALISE_INVENTAIRE_DEBUT);
    const fin = contenu.indexOf(BALISE_INVENTAIRE_FIN);
    if (debut === -1 || fin === -1 || fin <= debut) {
      continue;
    }
    const bloc = contenu.slice(debut + BALISE_INVENTAIRE_DEBUT.length, fin);
    for (const ligne of bloc.split(/\r?\n/u)) {
      const m = LIGNE_INVENTAIRE.exec(ligne);
      if (m?.[2]) {
        chemins.add(m[2].trim());
      }
    }
  }
  return chemins;
}

function collecterFichiersTs(dirAbs: string): string[] {
  if (!fs.existsSync(dirAbs)) {
    return [];
  }
  const fichiers: string[] = [];
  for (const entree of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const plein = path.join(dirAbs, entree.name);
    if (entree.isDirectory()) {
      if (DOSSIERS_EXCLUS.has(entree.name)) {
        continue;
      }
      fichiers.push(...collecterFichiersTs(plein));
      continue;
    }
    if (!entree.isFile()) {
      continue;
    }
    const nom = entree.name;
    if (nom.endsWith(".d.ts") || nom.endsWith(".generated.ts")) {
      continue;
    }
    // Inclut *.added.ts / *.del.ts pour le rejet bloquant.
    if (nom.endsWith(".ts") || nom.endsWith(".tsx")) {
      fichiers.push(plein);
    }
  }
  return fichiers;
}

function aMotifNonVide(
  contenu: string,
  tag: "pendingAudit" | "deprecated",
): boolean {
  const re = tag === "pendingAudit" ? MOTIF_PENDING_AUDIT : MOTIF_DEPRECATED;
  return re.test(contenu);
}

/**
 * Classifie une transition TSDoc (Données / Gherkin Alors/Et) :
 * - AVERTISSEMENT non bloquant : @pendingAudit <motif> hors Ldoc,
 *   @deprecated <motif> déjà retiré de Ldoc ;
 * - ÉCHEC bloquant : double balise, motif vide, *.added.ts / *.del.ts.
 */
function classifierTransition(options: {
  readonly cheminRelatif: string;
  readonly contenu: string;
  readonly dansLdoc: boolean;
}): ClassificationTransition {
  const { cheminRelatif, contenu, dansLdoc } = options;

  if (SUFFIXE_ADDED.test(cheminRelatif) || SUFFIXE_DEL.test(cheminRelatif)) {
    return Object.freeze({
      statut: "ÉCHEC",
      bloque: true,
      motif: `Suffixe destructeur interdit (${cheminRelatif.endsWith(".added.ts") ? "*.added.ts" : "*.del.ts"})`,
    });
  }

  const aPending = TAG_PENDING_AUDIT.test(contenu);
  const aDeprecated = TAG_DEPRECATED.test(contenu);

  if (aPending && aDeprecated) {
    return Object.freeze({
      statut: "ÉCHEC",
      bloque: true,
      motif: "Double balise @pendingAudit + @deprecated",
    });
  }

  if (aPending) {
    if (!aMotifNonVide(contenu, "pendingAudit")) {
      return Object.freeze({
        statut: "ÉCHEC",
        bloque: true,
        motif: "@pendingAudit dépourvu de motif non vide",
      });
    }
    if (!dansLdoc) {
      return Object.freeze({
        statut: "AVERTISSEMENT",
        bloque: false,
        motif: "@pendingAudit <motif> hors Ldoc (homologation)",
      });
    }
  }

  if (aDeprecated) {
    if (!aMotifNonVide(contenu, "deprecated")) {
      return Object.freeze({
        statut: "ÉCHEC",
        bloque: true,
        motif: "@deprecated dépourvu de motif non vide",
      });
    }
    if (!dansLdoc) {
      return Object.freeze({
        statut: "AVERTISSEMENT",
        bloque: false,
        motif: "@deprecated <motif> retiré de Ldoc (dette résiduelle)",
      });
    }
  }

  return Object.freeze({
    statut: "OK",
    bloque: false,
    motif: "aucune transition gouvernée",
  });
}

interface BilanTransitions {
  readonly avertissements: ArchitectureViolation[];
  readonly echecsBloquants: ArchitectureViolation[];
  readonly echecsSurTransitionsValides: number;
}

/**
 * Audit des transitions sur le disque (hors portée manquants/intrus nus → 32,
 * hors structure reports/ → 34).
 */
function auditerTransitions(): BilanTransitions {
  const ldoc = extraireLdoc();
  const avertissements: ArchitectureViolation[] = [];
  const echecsBloquants: ArchitectureViolation[] = [];
  let echecsSurTransitionsValides = 0;

  for (const relDir of REPERTORIES_SOURCES) {
    for (const abs of collecterFichiersTs(path.join(RACINE_PROJET, relDir))) {
      const rel = versRelatifPosix(abs);
      const contenu = fs.readFileSync(abs, "utf8");
      const dansLdoc = ldoc.has(rel);
      const classe = classifierTransition({
        cheminRelatif: rel,
        contenu,
        dansLdoc,
      });

      if (classe.statut === "AVERTISSEMENT") {
        avertissements.push(
          Object.freeze({
            file: rel,
            message: `AVERTISSEMENT non bloquant — ${classe.motif}`,
          }),
        );
        if (classe.bloque) {
          echecsSurTransitionsValides += 1;
        }
      } else if (classe.statut === "ÉCHEC") {
        echecsBloquants.push(
          Object.freeze({
            file: rel,
            message: `ÉCHEC bloquant — ${classe.motif}`,
          }),
        );
      }
    }
  }

  return Object.freeze({
    avertissements: Object.freeze(avertissements) as ArchitectureViolation[],
    echecsBloquants: Object.freeze(echecsBloquants) as ArchitectureViolation[],
    echecsSurTransitionsValides,
  });
}

describe("CASE-ARCH-33 — Gouvernance transitions @pendingAudit / @deprecated", () => {
  it("test_CASE_ARCH_33_transition_tags_warnings_governance", () => {
    // Cas synthétiques (revue CASE / Données) : AVERTISSEMENT sans échec.
    const pendingHorsLdoc = classifierTransition({
      cheminRelatif: "server/src/libs/exemple-nouveau.lib.ts",
      contenu:
        "/**\n * @pendingAudit en cours d'homologation signature\n */\nexport {};\n",
      dansLdoc: false,
    });
    expect(pendingHorsLdoc.statut).toBe("AVERTISSEMENT");
    expect(pendingHorsLdoc.bloque).toBe(false);

    const deprecatedHorsLdoc = classifierTransition({
      cheminRelatif: "shared/src/utils/ancien.utils.ts",
      contenu:
        "/**\n * @deprecated remplacé par display-rounding.utils\n */\nexport {};\n",
      dansLdoc: false,
    });
    expect(deprecatedHorsLdoc.statut).toBe("AVERTISSEMENT");
    expect(deprecatedHorsLdoc.bloque).toBe(false);

    // ÉCHEC bloquant : double balise, motif vide, suffixes *.added.ts / *.del.ts.
    const doubleBalise = classifierTransition({
      cheminRelatif: "web/src/utils/incoherent.utils.ts",
      contenu:
        "/**\n * @pendingAudit motif\n * @deprecated motif\n */\nexport {};\n",
      dansLdoc: false,
    });
    expect(doubleBalise.statut).toBe("ÉCHEC");
    expect(doubleBalise.bloque).toBe(true);

    const pendingSansMotif = classifierTransition({
      cheminRelatif: "server/src/utils/sans-motif.ts",
      contenu: "/**\n * @pendingAudit\n */\nexport {};\n",
      dansLdoc: false,
    });
    expect(pendingSansMotif.statut).toBe("ÉCHEC");
    expect(pendingSansMotif.bloque).toBe(true);

    const deprecatedSansMotif = classifierTransition({
      cheminRelatif: "server/src/utils/sans-motif-dep.ts",
      contenu: "/**\n * @deprecated\n */\nexport {};\n",
      dansLdoc: false,
    });
    expect(deprecatedSansMotif.statut).toBe("ÉCHEC");
    expect(deprecatedSansMotif.bloque).toBe(true);

    const addedTs = classifierTransition({
      cheminRelatif: "server/src/utils/legacy.added.ts",
      contenu: "export {};\n",
      dansLdoc: false,
    });
    expect(addedTs.statut).toBe("ÉCHEC");
    expect(addedTs.bloque).toBe(true);

    const delTs = classifierTransition({
      cheminRelatif: "server/src/utils/legacy.del.ts",
      contenu: "export {};\n",
      dansLdoc: false,
    });
    expect(delTs.statut).toBe("ÉCHEC");
    expect(delTs.bloque).toBe(true);

    // Audit disque : 0 échec sur transitions valides (statut AVERTISSEMENTS) ;
    // 0 fichier *.added.ts / *.del.ts ou double balise accepté.
    const bilan = auditerTransitions();

    expect(bilan.echecsSurTransitionsValides).toBe(
      RESULTAT_ATTENDU.echecBuildSurTransitionsValides,
    );

    expect(
      bilan.echecsBloquants,
      formatViolationsMessage(
        "Transitions invalides acceptées (*.added.ts / *.del.ts, double balise, motif vide) — attendu : 0",
        bilan.echecsBloquants,
      ),
    ).toEqual([]);
    expect(bilan.echecsBloquants.length).toBe(
      RESULTAT_ATTENDU.fichiersAddedDelOuDoubleBaliseAcceptes,
    );

    // Les AVERTISSEMENT valides ne bloquent pas (build vert / job non échoué).
    for (const avis of bilan.avertissements) {
      expect(avis.message.startsWith("AVERTISSEMENT non bloquant")).toBe(true);
    }
  });
});
