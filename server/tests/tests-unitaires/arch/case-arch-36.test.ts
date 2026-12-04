/**
 * CASE-ARCH-36 — Audit de coût nul et gratuité complète des dépendances,
 * sources et CI (SPEC-ARCH-11 AC-2, REQ-102, Contrainte 2, ADR-001,
 * ADR-005, ADR-009, ADR-010, ADR-011 §2 bis, ADR-012).
 * Phase rouge TDD : inspection des artefacts (package.json racine + 3
 * workspaces, package-lock.json, docker-compose.yml, qualite.yml,
 * .env.example) — aucun import applicatif `src/`.
 *
 * Frontière : quotas runtime → CASE-ARCH-19 / CASE-ARCH-37 ;
 * estimation volume Open-Meteo / Météo-France → CASE-METEO-*.
 *
 * Couches / connecteurs ciblés (signatures, hors import runtime) :
 * - SRV-LIB-019/020 Open-Meteo (`signature-server-libs.md`, ADR-005)
 * - SRV-LIB-022 argon2, SRV-LIB-026 xmlbuilder2, SRV-LIB-027 xmllint-wasm
 * - SRV-DOM-015 solunaire / `suncalc` (ADR-005, `signature-server-domain.md`)
 * - journaliseur `pino` + migrations `node-pg-migrate` (ADR-004, ADR-002)
 * - option IA `IA_ACTIVE=false` (ADR-009) ; CLI `gitleaks` MIT (ADR-012)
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

/** Artefacts audités (Données CASE). */
const ARTEFACTS = Object.freeze({
  packageJsonRacine: "package.json",
  packageLock: "package-lock.json",
  workspaces: Object.freeze([
    "shared/package.json",
    "server/package.json",
    "web/package.json",
  ] as const),
  dockerCompose: "docker-compose.yml",
  workflowCi: ".github/workflows/qualite.yml",
  envExample: ".env.example",
});

/**
 * Paquets dont la licence libre doit être validée explicitement
 * (Gherkin Alors / revue CASE — ADR-005/010/004/002).
 */
const PAQUETS_CLES = Object.freeze([
  "xmllint-wasm",
  "xmlbuilder2",
  "suncalc",
  "pino",
  "argon2",
  "node-pg-migrate",
] as const);

/**
 * Licences libres acceptées (Données CASE : OSI/MIT/ISC/BSD/Apache-2.0
 * et variantes SPDX courantes équivalentes à coût nul).
 */
const LICENCES_LIBRES = Object.freeze(
  new Set([
    "MIT",
    "MIT-0",
    "ISC",
    "BSD",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "BSD-3-Clause-Clear",
    "Apache-2.0",
    "Apache 2.0",
    "0BSD",
    "Unlicense",
    "CC0-1.0",
    "BlueOak-1.0.0",
    "Python-2.0",
    "WTFPL",
    // Gratuites, sans redevance (REQ-102 coût nul) :
    // caniuse-lite (données, CC-BY-4.0), react-leaflet (Hippocratic-2.1).
    "CC-BY-4.0",
    "Hippocratic-2.1",
  ]),
);

/** Motifs de licence commerciale / non libre (échec). */
const LICENCES_INTERDITES = Object.freeze([
  /proprietary/i,
  /commercial/i,
  /UNLICENSED/i,
  /\bSSPL\b/i,
  /\bBUSL\b/i,
  /commons\s*clause/i,
  /elastic\s*license/i,
  /polyform/i,
  /agpl/i,
]);

/**
 * Images / services Compose locaux autorisés (ADR-001/002/004 — Mailpit,
 * PostGIS, Nginx, API Node ; hors cloud payant).
 */
const IMAGES_COMPOSE_AUTORISEES = Object.freeze([
  /^postgis\/postgis/i,
  /^axllent\/mailpit/i,
  /^nginx/i,
  /^node:/i,
  /^postgres/i,
]);

/** Motifs d'hébergement / actions CI payants à rejeter. */
const SERVICES_PAYANTS = Object.freeze([
  /amazonaws\.com/i,
  /cloud\.google/i,
  /azure/i,
  /heroku/i,
  /stripe/i,
  /mongodb\.net/i,
  /redis\.cloud/i,
  /gitleaks\/gitleaks-action/i,
  /securego\/gitleaks-action/i,
]);

/** Résultat attendu calculé à la main (CASE-ARCH-36). */
const RESULTAT_ATTENDU = Object.freeze({
  servicesOuDependancesPayantes: 0,
  iaActiveParDefaut: "false",
});

type EntreeLock = Readonly<{
  chemin: string;
  nom: string;
  license: string | undefined;
}>;

function lireTexte(relatif: string): string {
  return fs.readFileSync(path.join(RACINE_PROJET, relatif), "utf8");
}

function artefactExiste(relatif: string): boolean {
  return fs.existsSync(path.join(RACINE_PROJET, relatif));
}

function normaliserLicence(brute: string): string {
  return brute.trim().replace(/^["'(]+|["')]+$/g, "");
}

function licenceEstLibre(licence: string): boolean {
  const normalisee = normaliserLicence(licence);
  if (LICENCES_LIBRES.has(normalisee)) {
    return true;
  }
  // SPDX composés du type "MIT OR Apache-2.0"
  const parties = normalisee.split(/\s+OR\s+/i).map((p) => p.trim());
  if (parties.length > 1) {
    return parties.some((p) => LICENCES_LIBRES.has(p));
  }
  // "MIT AND ..."
  const et = normalisee.split(/\s+AND\s+/i).map((p) => p.trim());
  if (et.length > 1) {
    return et.every((p) => LICENCES_LIBRES.has(p));
  }
  return false;
}

function licenceEstInterdite(licence: string): boolean {
  return LICENCES_INTERDITES.some((motif) => motif.test(licence));
}

/**
 * Extrait les licences déclarées dans `package-lock.json` (lockfileVersion 3).
 */
function extraireLicencesLockfile(): EntreeLock[] {
  const brut = lireTexte(ARTEFACTS.packageLock);
  const lock = JSON.parse(brut) as {
    packages?: Record<string, { name?: string; license?: string | string[] }>;
  };
  const packages = lock.packages ?? {};
  const entrees: EntreeLock[] = [];

  for (const [chemin, meta] of Object.entries(packages)) {
    if (chemin === "" || !chemin.includes("node_modules/")) {
      continue;
    }
    const segments = chemin.split("node_modules/");
    const nom = segments[segments.length - 1] ?? chemin;
    const licenseBrute = meta.license;
    const license =
      typeof licenseBrute === "string"
        ? licenseBrute
        : Array.isArray(licenseBrute)
          ? licenseBrute.join(" OR ")
          : undefined;
    entrees.push({ chemin, nom, license });
  }
  return entrees;
}

/**
 * Noms de dépendances déclarées dans package.json (prod + dev).
 */
function dependancesDeclarees(relatifPackageJson: string): string[] {
  const brut = lireTexte(relatifPackageJson);
  const pkg = JSON.parse(brut) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  };
  return [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
    ...Object.keys(pkg.optionalDependencies ?? {}),
  ];
}

function trouverDansLock(
  entrees: readonly EntreeLock[],
  nomPaquet: string,
): EntreeLock | undefined {
  return entrees.find(
    (e) => e.nom === nomPaquet || e.nom.endsWith(`/${nomPaquet}`),
  );
}

describe("CASE-ARCH-36 — audit coût nul REQ-102", () => {
  it("test_CASE_ARCH_36_zero_cost_dependencies_and_services_audit", () => {
    const violations: ArchitectureViolation[] = [];

    // --- Présence des artefacts (Données CASE) ---
    for (const relatif of [
      ARTEFACTS.packageJsonRacine,
      ARTEFACTS.packageLock,
      ...ARTEFACTS.workspaces,
      ARTEFACTS.dockerCompose,
      ARTEFACTS.workflowCi,
      ARTEFACTS.envExample,
    ]) {
      if (!artefactExiste(relatif)) {
        violations.push({
          file: relatif,
          message: "artefact audité manquant (Données CASE-ARCH-36)",
        });
      }
    }

    // --- Licences npm (package.json + package-lock.json) ---
    let entreesLock: EntreeLock[] = [];
    if (artefactExiste(ARTEFACTS.packageLock)) {
      entreesLock = extraireLicencesLockfile();

      for (const entree of entreesLock) {
        if (entree.license === undefined || entree.license.trim() === "") {
          continue;
        }
        if (
          licenceEstInterdite(entree.license) ||
          !licenceEstLibre(entree.license)
        ) {
          violations.push({
            file: ARTEFACTS.packageLock,
            symbol: entree.nom,
            message: `licence non libre / commerciale : « ${entree.license} »`,
          });
        }
      }
    }

    for (const paquet of PAQUETS_CLES) {
      const trouve = trouverDansLock(entreesLock, paquet);
      if (trouve === undefined) {
        // Absent du lock : vérifier aussi les package.json workspaces (déclaration).
        const declares = [
          ARTEFACTS.packageJsonRacine,
          ...ARTEFACTS.workspaces,
        ].flatMap((f) =>
          artefactExiste(f) ? dependancesDeclarees(f) : ([] as string[]),
        );
        if (!declares.includes(paquet)) {
          violations.push({
            file: ARTEFACTS.packageLock,
            symbol: paquet,
            message:
              "paquet clé absent du lockfile / package.json — licence libre non vérifiable (Gherkin Alors)",
          });
        } else {
          violations.push({
            file: ARTEFACTS.packageLock,
            symbol: paquet,
            message:
              "paquet déclaré mais sans entrée licence dans package-lock.json",
          });
        }
        continue;
      }
      if (
        trouve.license === undefined ||
        !licenceEstLibre(trouve.license) ||
        licenceEstInterdite(trouve.license)
      ) {
        violations.push({
          file: ARTEFACTS.packageLock,
          symbol: paquet,
          message: `paquet clé sans licence libre OSI (trouvé : « ${trouve.license ?? "absente"} »)`,
        });
      }
    }

    // --- docker-compose.yml : Mailpit local, aucun service cloud payant ---
    if (artefactExiste(ARTEFACTS.dockerCompose)) {
      const compose = lireTexte(ARTEFACTS.dockerCompose);
      for (const motif of SERVICES_PAYANTS) {
        if (motif.test(compose)) {
          violations.push({
            file: ARTEFACTS.dockerCompose,
            message: `service / hébergement payant détecté (motif ${motif})`,
          });
        }
      }
      if (!/mailpit/i.test(compose)) {
        violations.push({
          file: ARTEFACTS.dockerCompose,
          message: "Mailpit local attendu (ADR-004 / Gherkin Et)",
        });
      }
      const images = [
        ...compose.matchAll(/^\s*image:\s*["']?([^\s"']+)/gim),
      ].map((m) => m[1] ?? "");
      for (const image of images) {
        const autorisee = IMAGES_COMPOSE_AUTORISEES.some((m) => m.test(image));
        if (!autorisee) {
          violations.push({
            file: ARTEFACTS.dockerCompose,
            symbol: image,
            message:
              "image Compose hors catalogue local gratuit (PostGIS, Mailpit, Nginx, Node)",
          });
        }
      }
      // Profil optionnel db-test / IA : pas de conteneur IA payant géré dans le projet
      if (/ollama\/ollama|openai|anthropic/i.test(compose)) {
        violations.push({
          file: ARTEFACTS.dockerCompose,
          message:
            "conteneur / service IA payant ou géré dans le projet (ADR-009 : API Ollama externe optionnelle uniquement)",
        });
      }
    }

    // --- CI : binaire CLI gitleaks MIT, pas d'action payante ---
    if (artefactExiste(ARTEFACTS.workflowCi)) {
      const workflow = lireTexte(ARTEFACTS.workflowCi);
      for (const motif of SERVICES_PAYANTS) {
        if (motif.test(workflow)) {
          violations.push({
            file: ARTEFACTS.workflowCi,
            message: `action / service CI payant détecté (motif ${motif})`,
          });
        }
      }
      const utiliseActionGitleaksPayante =
        /uses:\s*['"]?[^'"\s]*gitleaks[^'"\s]*action/i.test(workflow);
      const utiliseCliGitleaks =
        /\bgitleaks\s+(detect|dir|git)\b/i.test(workflow) ||
        /run:\s*[^\n]*\bgitleaks\b/i.test(workflow);
      if (utiliseActionGitleaksPayante || !utiliseCliGitleaks) {
        violations.push({
          file: ARTEFACTS.workflowCi,
          message:
            "gitleaks doit être le binaire CLI MIT (ADR-012), pas une GitHub Action tierce payante en dépôt privé",
        });
      }
    }

    // --- .env.example : IA_ACTIVE=false, aucune clé payante obligatoire ---
    let iaActive = "";
    if (artefactExiste(ARTEFACTS.envExample)) {
      const envExample = lireTexte(ARTEFACTS.envExample);
      const matchIa = envExample.match(/^\s*IA_ACTIVE\s*=\s*(.*)$/m);
      iaActive = (matchIa?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
      if (iaActive !== RESULTAT_ATTENDU.iaActiveParDefaut) {
        violations.push({
          file: ARTEFACTS.envExample,
          symbol: "IA_ACTIVE",
          message: `doit valoir « false » par défaut (trouvé : « ${iaActive || "absent"} », ADR-009)`,
        });
      }
      // Pas de secret / clé commerciale préremplie obligatoire
      const clesPayantesPreRemplies = [
        ...envExample.matchAll(
          /^\s*(STRIPE_|AWS_SECRET|OPENAI_API_KEY|MAPBOX_ACCESS_TOKEN)\s*=\s*(\S+)/gm,
        ),
      ].filter(
        (m) => (m[2] ?? "").length > 0 && m[2] !== '""' && m[2] !== "''",
      );
      for (const m of clesPayantesPreRemplies) {
        violations.push({
          file: ARTEFACTS.envExample,
          symbol: m[1],
          message:
            "clé de service payant préremplie — interdite au démarrage (REQ-102)",
        });
      }
    }

    const message = formatViolationsMessage(
      "CASE-ARCH-36 — services / dépendances payantes ou non libres",
      violations,
    );
    expect(message, message).toBe("");
    expect(
      violations.length,
      "services ou dépendances payantes / non libres (résultat attendu = 0)",
    ).toBe(RESULTAT_ATTENDU.servicesOuDependancesPayantes);

    // Démarrage avec IA_ACTIVE=false sans service IA externe obligatoire
    expect(iaActive, "démarrage avec IA_ACTIVE=false (Résultat attendu)").toBe(
      RESULTAT_ATTENDU.iaActiveParDefaut,
    );
  });
});
