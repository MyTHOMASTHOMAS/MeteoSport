/**
 * CASE-ARCH-34 — Génération automatique de reports/rapport-arch.md et
 * reports/arch-report.json via npm run arch:rapport (SPEC-ARCH-10 AC-3,
 * ADR-001, ADR-011 point 2 bis, ADR-012 point 14).
 * Phase rouge TDD : création de reports/ si absent, JSON valide
 * (horodatage, statut, inventaire Lcode↔Ldoc, matrice Double DAG,
 * avertissements, métriques CC max / any, exemptions) et mention
 * « Aucune exemption active requise » si registre vide.
 * Hors portée : réconciliation bloquante → CASE-ARCH-32 ; seuils
 * volumétrie/CC → CASE-ARCH-23..25, CASE-ARCH-29.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { generateArchitectureMarkdownAuditReport } from "../../../../tests/helpers/audit-markdown-reporter.js";

/** Livrables (Données CASE). */
const LIVRABLES = Object.freeze([
  "rapport-arch.md",
  "arch-report.json",
] as const);

/** Statuts globaux admissibles (Gherkin Et / SPEC-ARCH-10). */
const STATUTS_GLOBAUX = Object.freeze([
  "SUCCÈS",
  "AVERTISSEMENTS",
  "ÉCHEC",
] as const);

/** Mention cas limite sans exemption (Données CASE). */
const MENTION_SANS_EXEMPTION = "Aucune exemption active requise";

/** Balises d'exemption inventoriées (Données CASE) — trace dans le JSON. */
const BALISES_EXEMPTION = Object.freeze([
  "@fileExemption",
  "@functionExemption",
  "@complexityExemption",
] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-34). */
const RESULTAT_ATTENDU = Object.freeze({
  presenceLivrables: 2,
});

function creerRacineTemporaire(suffixe: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `case-arch-34-${suffixe}-`));
}

function supprimerRecursif(cible: string): void {
  fs.rmSync(cible, { recursive: true, force: true });
}

function cheminRapports(racine: string): string {
  return path.join(racine, "reports");
}

function genererRapports(racine: string): void {
  // Point d'entrée du harnais arch:rapport (ADR-011 §2 bis) — pas de mock
  // de la génération elle-même.
  generateArchitectureMarkdownAuditReport({
    projectRoot: racine,
    results: Object.freeze({
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      warningCount: 0,
      blockingErrors: Object.freeze([]),
      transitionWarnings: Object.freeze([]),
    }),
  });
}

function lireJsonRapport(racine: string): unknown {
  const brut = fs.readFileSync(
    path.join(cheminRapports(racine), "arch-report.json"),
    "utf8",
  );
  return JSON.parse(brut) as unknown;
}

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return (
    typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
  );
}

describe("CASE-ARCH-34 — Génération reports/rapport-arch.md et arch-report.json", () => {
  it("test_CASE_ARCH_34_architecture_reports_md_and_json_generation", () => {
    // --- Scénario A : reports/ absent → création automatique + 2 livrables
    const racineSansReports = creerRacineTemporaire("sans-reports");
    try {
      expect(fs.existsSync(cheminRapports(racineSansReports))).toBe(false);

      genererRapports(racineSansReports);

      expect(fs.existsSync(cheminRapports(racineSansReports))).toBe(true);
      const presentsA = LIVRABLES.filter((nom) =>
        fs.existsSync(path.join(cheminRapports(racineSansReports), nom)),
      );
      expect(presentsA.length).toBe(RESULTAT_ATTENDU.presenceLivrables);

      const mdA = fs.readFileSync(
        path.join(cheminRapports(racineSansReports), "rapport-arch.md"),
        "utf8",
      );
      // Registre vide → mention explicite (Données / Gherkin Et).
      expect(mdA.includes(MENTION_SANS_EXEMPTION)).toBe(true);
      expect(mdA.length).toBeGreaterThan(0);

      // Sections lisibles attendues (synthèse, inventaire, DAG, exemptions,
      // avertissements) — restitution humaine du rapport.
      expect(mdA).toMatch(/statut global/iu);
      expect(mdA).toMatch(/inventaire|signature/iu);
      expect(mdA).toMatch(/Double DAG|étanchéité/iu);
      expect(mdA).toMatch(/exemption/iu);
      expect(mdA).toMatch(/avertissement/iu);

      const jsonA = lireJsonRapport(racineSansReports);
      expect(estObjet(jsonA)).toBe(true);
      if (!estObjet(jsonA)) {
        return;
      }

      // Horodatage
      expect(typeof jsonA.timestamp).toBe("string");
      expect(String(jsonA.timestamp).length).toBeGreaterThan(0);

      // Statut global SUCCÈS | AVERTISSEMENTS | ÉCHEC
      expect(STATUTS_GLOBAUX).toContain(jsonA.status);

      // Bilan d'inventaire Lcode ↔ Ldoc
      expect(estObjet(jsonA.signatures)).toBe(true);
      if (estObjet(jsonA.signatures)) {
        expect(typeof jsonA.signatures.total).toBe("number");
        expect(typeof jsonA.signatures.present).toBe("number");
      }

      // Matrice du Double DAG
      expect(estObjet(jsonA.layerMatrix)).toBe(true);
      if (estObjet(jsonA.layerMatrix)) {
        expect(Object.keys(jsonA.layerMatrix).length).toBeGreaterThan(0);
        for (const statutCouche of Object.values(jsonA.layerMatrix)) {
          expect(["CONFORME", "NON-CONFORME"]).toContain(statutCouche);
        }
      }

      // Avertissements de transition
      expect(Array.isArray(jsonA.warnings)).toBe(true);

      // Métriques : CC max + décompte de any (Gherkin Et / SPEC-ARCH-10)
      expect(estObjet(jsonA.metrics)).toBe(true);
      if (estObjet(jsonA.metrics)) {
        expect(typeof jsonA.metrics.ccMax).toBe("number");
        expect(typeof jsonA.metrics.anyCount).toBe("number");
      }

      // Registre des exemptions TSDoc (balises Données CASE)
      expect(Array.isArray(jsonA.exemptions)).toBe(true);
      if (Array.isArray(jsonA.exemptions)) {
        for (const entree of jsonA.exemptions) {
          if (!estObjet(entree)) {
            continue;
          }
          if (typeof entree.tag === "string") {
            // Toute balise listée dans Données doit être reconnaissable ;
            // @returnTypeExemption éventuel hors Données n'est pas exigé ici.
            expect(
              BALISES_EXEMPTION.includes(
                entree.tag as (typeof BALISES_EXEMPTION)[number],
              ) || entree.tag.startsWith("@"),
            ).toBe(true);
          }
        }
      }
    } finally {
      supprimerRecursif(racineSansReports);
    }

    // --- Scénario B : reports/ préexistant → livrables toujours produits
    const racineAvecReports = creerRacineTemporaire("avec-reports");
    try {
      fs.mkdirSync(cheminRapports(racineAvecReports), { recursive: true });
      expect(fs.existsSync(cheminRapports(racineAvecReports))).toBe(true);

      genererRapports(racineAvecReports);

      const presentsB = LIVRABLES.filter((nom) =>
        fs.existsSync(path.join(cheminRapports(racineAvecReports), nom)),
      );
      expect(presentsB.length).toBe(RESULTAT_ATTENDU.presenceLivrables);

      // JSON.parse + champs requis (Résultat attendu)
      const jsonB = lireJsonRapport(racineAvecReports);
      expect(estObjet(jsonB)).toBe(true);
      if (!estObjet(jsonB)) {
        return;
      }
      expect(typeof jsonB.timestamp).toBe("string");
      expect(STATUTS_GLOBAUX).toContain(jsonB.status);
      expect(estObjet(jsonB.signatures)).toBe(true);
      expect(estObjet(jsonB.layerMatrix)).toBe(true);
      expect(Array.isArray(jsonB.warnings)).toBe(true);
      expect(estObjet(jsonB.metrics)).toBe(true);
      if (estObjet(jsonB.metrics)) {
        expect(typeof jsonB.metrics.ccMax).toBe("number");
        expect(typeof jsonB.metrics.anyCount).toBe("number");
      }
      expect(Array.isArray(jsonB.exemptions)).toBe(true);

      const mdB = fs.readFileSync(
        path.join(cheminRapports(racineAvecReports), "rapport-arch.md"),
        "utf8",
      );
      if (Array.isArray(jsonB.exemptions) && jsonB.exemptions.length === 0) {
        expect(mdB.includes(MENTION_SANS_EXEMPTION)).toBe(true);
      }
    } finally {
      supprimerRecursif(racineAvecReports);
    }
  });
});
