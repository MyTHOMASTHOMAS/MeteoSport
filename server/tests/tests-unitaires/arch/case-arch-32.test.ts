/**
 * CASE-ARCH-32 — Réconciliation bloquante Lcode ↔ Ldoc depuis
 * tdd/docs/signature/ (371 modules cibles) (SPEC-ARCH-10 AC-1,
 * ADR-001, ADR-011 point 2 bis, ADR-012).
 * Phase rouge TDD : extraction Ldoc entre SIGNATURE-INVENTORY-START/END
 * des 13 signature-*.md (hors *.template.md / signature.md) et scan Lcode
 * sous shared/src/, web/src/, server/src/ (hors *.generated.ts, *.d.ts,
 * *.css, assets, dist/, node_modules/, reports/).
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

/** Répertoires Lcode (Données CASE / Gherkin). */
const REPERTORIES_LCODE = Object.freeze([
  "shared/src",
  "web/src",
  "server/src",
] as const);

/** Dossiers exclus du scan Lcode (Données CASE). */
const DOSSIERS_EXCLUS = Object.freeze(
  new Set(["dist", "node_modules", "reports"]),
);

/**
 * Source de vérité Ldoc (Données CASE) :
 * 13 fichiers signature-*.md → 371 modules (40 + 190 + 141).
 */
const DOSSIER_SIGNATURES = "tdd/docs/signature";
const BALISE_INVENTAIRE_DEBUT = "<!-- SIGNATURE-INVENTORY-START -->";
const BALISE_INVENTAIRE_FIN = "<!-- SIGNATURE-INVENTORY-END -->";

/** Ligne d'inventaire : | FILE-ID | chemin/relatif.ts | description | */
const LIGNE_INVENTAIRE =
  /^\|\s*([A-Z]+-[A-Z]+-\d+)\s*\|\s*([^|\s]+)\s*\|/u;

/** @pendingAudit <motif> avec motif non vide (Gherkin Et / Données). */
const MOTIF_PENDING_AUDIT = /@pendingAudit\s+\S+/u;

/** Présence de la balise @deprecated (échec si encore dans Ldoc). */
const MOTIF_DEPRECATED = /@deprecated\b/u;

/** Résultat attendu calculé à la main (CASE-ARCH-32). */
const RESULTAT_ATTENDU = Object.freeze({
  modulesLdocManquantsSurDisque: 0,
  fichiersIntrusSansPendingAudit: 0,
  fichiersDeprecatedEncoreDansLdoc: 0,
});

function versRelatifPosix(absPath: string): string {
  return path.relative(RACINE_PROJET, absPath).split(path.sep).join("/");
}

/**
 * Liste les 13 inventaires de couche (signature-*.md), en excluant
 * signature.md (sans bloc) et les gabarits *.template.md (Données CASE).
 */
function listerFichiersSignatureInventaire(): string[] {
  const dirAbs = path.join(RACINE_PROJET, DOSSIER_SIGNATURES);
  if (!fs.existsSync(dirAbs)) {
    return [];
  }
  return fs
    .readdirSync(dirAbs)
    .filter(
      (nom) =>
        nom.startsWith("signature-") &&
        nom.endsWith(".md") &&
        !nom.endsWith(".template.md"),
    )
    .map((nom) => path.join(dirAbs, nom))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Extrait Ldoc uniquement entre SIGNATURE-INVENTORY-START/END
 * (revue CASE / SPEC-ARCH-10 AC-1).
 */
function extraireLdoc(): ReadonlySet<string> {
  const chemins = new Set<string>();

  for (const fichierAbs of listerFichiersSignatureInventaire()) {
    const contenu = fs.readFileSync(fichierAbs, "utf8");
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

/**
 * Collecte Lcode : fichiers .ts / .tsx sous shared|web|server/src,
 * hors *.generated.ts, *.d.ts, *.css, assets, dist/, node_modules/, reports/.
 */
function collecterLcode(dirAbs: string): string[] {
  if (!fs.existsSync(dirAbs)) {
    return [];
  }
  const fichiers: string[] = [];
  const entrees = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const entree of entrees) {
    const plein = path.join(dirAbs, entree.name);
    if (entree.isDirectory()) {
      if (DOSSIERS_EXCLUS.has(entree.name)) {
        continue;
      }
      fichiers.push(...collecterLcode(plein));
      continue;
    }
    if (!entree.isFile()) {
      continue;
    }
    const nom = entree.name;
    if (nom.endsWith(".d.ts") || nom.endsWith(".generated.ts")) {
      continue;
    }
    if (nom.endsWith(".css")) {
      continue;
    }
    // Assets statiques (manifest, images, etc.) hors .ts/.tsx.
    if (!(nom.endsWith(".ts") || nom.endsWith(".tsx"))) {
      continue;
    }
    fichiers.push(plein);
  }
  return fichiers;
}

function aPendingAuditAvecMotif(contenu: string): boolean {
  return MOTIF_PENDING_AUDIT.test(contenu);
}

function aDeprecated(contenu: string): boolean {
  return MOTIF_DEPRECATED.test(contenu);
}

interface BilanReconciliation {
  readonly ldoc: ReadonlySet<string>;
  readonly lcode: ReadonlySet<string>;
  readonly manquants: ArchitectureViolation[];
  readonly intrusSansPendingAudit: ArchitectureViolation[];
  readonly deprecatedDansLdoc: ArchitectureViolation[];
}

/**
 * Réconciliation bidirectionnelle Lcode ↔ Ldoc (Gherkin Quand/Alors/Et).
 * Causes d'échec bloquant (Données) :
 * - fichier Ldoc absent du disque ;
 * - fichier Lcode hors Ldoc sans @pendingAudit <motif> ;
 * - fichier @deprecated encore présent dans Ldoc.
 */
function reconcilerInventaire(): BilanReconciliation {
  const ldoc = extraireLdoc();
  const lcodeChemins = new Set<string>();

  for (const relDir of REPERTORIES_LCODE) {
    for (const abs of collecterLcode(path.join(RACINE_PROJET, relDir))) {
      lcodeChemins.add(versRelatifPosix(abs));
    }
  }

  const manquants: ArchitectureViolation[] = [];
  for (const fichier of ldoc) {
    const abs = path.join(RACINE_PROJET, fichier);
    if (!fs.existsSync(abs)) {
      manquants.push(
        Object.freeze({
          file: fichier,
          message: `Module Ldoc absent du disque (Ldoc \\ Lcode) — échec bloquant ÉCHEC`,
        }),
      );
    }
  }

  const intrusSansPendingAudit: ArchitectureViolation[] = [];
  for (const fichier of lcodeChemins) {
    if (ldoc.has(fichier)) {
      continue;
    }
    const abs = path.join(RACINE_PROJET, fichier);
    const contenu = fs.readFileSync(abs, "utf8");
    if (aPendingAuditAvecMotif(contenu)) {
      continue;
    }
    intrusSansPendingAudit.push(
      Object.freeze({
        file: fichier,
        message: `Fichier Lcode hors Ldoc sans @pendingAudit <motif> — échec bloquant ÉCHEC`,
      }),
    );
  }

  const deprecatedDansLdoc: ArchitectureViolation[] = [];
  for (const fichier of ldoc) {
    const abs = path.join(RACINE_PROJET, fichier);
    if (!fs.existsSync(abs)) {
      continue;
    }
    const contenu = fs.readFileSync(abs, "utf8");
    if (aDeprecated(contenu)) {
      deprecatedDansLdoc.push(
        Object.freeze({
          file: fichier,
          message: `Fichier @deprecated encore présent dans Ldoc (Ldoc ∩ deprecated) — échec bloquant ÉCHEC`,
        }),
      );
    }
  }

  return Object.freeze({
    ldoc,
    lcode: lcodeChemins,
    manquants: Object.freeze(manquants) as ArchitectureViolation[],
    intrusSansPendingAudit: Object.freeze(
      intrusSansPendingAudit,
    ) as ArchitectureViolation[],
    deprecatedDansLdoc: Object.freeze(
      deprecatedDansLdoc,
    ) as ArchitectureViolation[],
  });
}

describe("CASE-ARCH-32 — Réconciliation bloquante Lcode ↔ Ldoc (signatures)", () => {
  it("test_CASE_ARCH_32_signature_inventory_reconciliation", () => {
    const signatures = listerFichiersSignatureInventaire();
    // Données CASE : 13 inventaires signature-*.md (hors *.template.md).
    expect(signatures.length).toBe(13);

    const bilan = reconcilerInventaire();

    // Données CASE : 371 modules (40 shared + 190 server + 141 web).
    expect(bilan.ldoc.size).toBe(371);

    expect(
      bilan.manquants,
      formatViolationsMessage(
        "Modules Ldoc manquants sur disque (attendu : 0)",
        bilan.manquants,
      ),
    ).toEqual([]);
    expect(bilan.manquants.length).toBe(
      RESULTAT_ATTENDU.modulesLdocManquantsSurDisque,
    );

    expect(
      bilan.intrusSansPendingAudit,
      formatViolationsMessage(
        "Fichiers Lcode hors Ldoc sans @pendingAudit <motif> (attendu : 0)",
        bilan.intrusSansPendingAudit,
      ),
    ).toEqual([]);
    expect(bilan.intrusSansPendingAudit.length).toBe(
      RESULTAT_ATTENDU.fichiersIntrusSansPendingAudit,
    );

    expect(
      bilan.deprecatedDansLdoc,
      formatViolationsMessage(
        "Fichiers @deprecated encore dans Ldoc (attendu : 0)",
        bilan.deprecatedDansLdoc,
      ),
    ).toEqual([]);
    expect(bilan.deprecatedDansLdoc.length).toBe(
      RESULTAT_ATTENDU.fichiersDeprecatedEncoreDansLdoc,
    );
  });
});
