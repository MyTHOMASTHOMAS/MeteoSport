import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const CASES_DIR = path.join(ROOT_DIR, "tdd", "tests", "cases");
const OUT_DIR = path.join(ROOT_DIR, "out", "generation-tests");
const PLAN_PATH = path.join(OUT_DIR, "planification.md");
const TEMP_FILES = ["last-spec.txt", "rapport-batch.md", "rapport-dev.md"];

const TABLE_HEADER =
  "| # | ID CASE | SPEC | Fichier CASE | Fichier test cible | Statut | Observations |";
const TABLE_SEPARATOR = "|---|---|---|---|---|---|---|";

/**
 * Parcourt récursivement les fiches `CASE-*.md` hors `_exemple` et gabarits.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function collectCaseFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "_exemple") continue;
      results.push(...collectCaseFiles(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.startsWith("CASE-") &&
      entry.name.endsWith(".md") &&
      entry.name !== "CASE.template.md"
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Extrait les métadonnées (domaine, ID CASE, SPEC, fichier test cible) d'une fiche CASE.
 *
 * @param {string} absPath
 */
function parseCaseMetadata(absPath) {
  const relPath = path.relative(ROOT_DIR, absPath).split(path.sep).join("/");
  const relFromCases = path.relative(CASES_DIR, absPath).split(path.sep);
  const domaine = relFromCases[0] ?? "";
  const idCase = path.basename(absPath, ".md");
  const content = fs.readFileSync(absPath, "utf8");

  const specMatch = content.match(
    /\*\*Sp[ée]cification\s*:\*\*\s*`?(SPEC-[A-Z0-9-]+)`?/i,
  );
  const spec = specMatch?.[1]?.trim() ?? "INCONNUE";

  const fileMatch = content.match(
    /\*\*Fichier\s*:\*\*\s*`?([^`\s\n]+\.(?:test|spec)\.tsx?)`?/i,
  );
  const targetTestFile = fileMatch?.[1]?.trim() ?? "";
  const isManual = !targetTestFile && /aucun test automatis[ée]/i.test(content);

  return {
    domaine,
    idCase,
    spec,
    caseFile: relPath,
    targetTestFile: isManual ? "AUCUN (recette manuelle)" : targetTestFile,
    isManual,
  };
}

/**
 * Vérifie si un fichier de test cible existe déjà sur disque avec au moins un test écrit.
 *
 * @param {string} targetTestFile
 * @returns {boolean}
 */
function hasExistingTestFile(targetTestFile) {
  if (!targetTestFile || targetTestFile.startsWith("AUCUN")) return false;
  const fullPath = path.resolve(ROOT_DIR, targetTestFile);
  if (!fs.existsSync(fullPath)) return false;
  const stat = fs.statSync(fullPath);
  if (!stat.isFile() || stat.size === 0) return false;
  const content = fs.readFileSync(fullPath, "utf8");
  return /\b(?:test|it)\s*(?:\.\s*(?:each|for|concurrent|only|skip|todo))?\s*\(|test_CASE_[A-Z0-9_]+/.test(
    content,
  );
}

/**
 * Compare deux entrées par `(domaine, SPEC, ID CASE)` en tri naturel numérique.
 */
function compareCases(a, b) {
  const domCmp = a.domaine.localeCompare(b.domaine, "fr", { numeric: true });
  if (domCmp !== 0) return domCmp;
  const specCmp = a.spec.localeCompare(b.spec, "fr", { numeric: true });
  if (specCmp !== 0) return specCmp;
  return a.idCase.localeCompare(b.idCase, "fr", { numeric: true });
}

/**
 * Parse les lignes existantes de `planification.md`.
 *
 * @param {string} content
 */
function parseExistingPlan(content) {
  const existingById = new Map();
  const lines = content.split(/\r?\n/u);

  for (const line of lines) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 7) continue;
    const [
      numStr,
      idCase,
      spec,
      caseFile,
      targetTestFile,
      status,
      ...obsParts
    ] = cells;
    if (!/^\d+$/.test(numStr) || !idCase.startsWith("CASE-")) continue;
    existingById.set(idCase, {
      idCase,
      spec,
      caseFile,
      targetTestFile,
      status,
      observations: obsParts.join(" | ").trim() || "-",
    });
  }

  return existingById;
}

/**
 * Formate et écrit `out/generation-tests/planification.md`.
 */
function writePlan(rows) {
  const enCoursRow = rows.find((row) => row.status === "EN_COURS");
  const caseActive = enCoursRow ? enCoursRow.caseFile : "AUCUN";
  const specActive = enCoursRow ? enCoursRow.spec : "AUCUNE";

  const lines = [
    `CASE_ACTIVE: ${caseActive}`,
    `SPEC_ACTIVE: ${specActive}`,
    "",
    TABLE_HEADER,
    TABLE_SEPARATOR,
  ];

  rows.forEach((row, index) => {
    lines.push(
      `| ${index + 1} | ${row.idCase} | ${row.spec} | ${row.caseFile} | ${row.targetTestFile} | ${row.status} | ${row.observations} |`,
    );
  });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(PLAN_PATH, `${lines.join("\n")}\n`, "utf8");

  return { caseActive, specActive };
}

function main() {
  const allCases = collectCaseFiles(CASES_DIR)
    .map(parseCaseMetadata)
    .sort(compareCases);

  if (!fs.existsSync(PLAN_PATH)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    for (const tempFile of TEMP_FILES) {
      const target = path.join(OUT_DIR, tempFile);
      if (fs.existsSync(target)) fs.unlinkSync(target);
    }

    let enCoursAssigned = false;
    const rows = allCases.map((item) => {
      if (item.isManual) {
        return {
          ...item,
          status: "VALIDE",
          observations: "Fiche de recette manuelle — aucun test automatisé",
        };
      }
      if (hasExistingTestFile(item.targetTestFile)) {
        return {
          ...item,
          status: "A_VERIFIER",
          observations:
            "Existant sur disque (reconstitué) — à vérifier par Chef",
        };
      }
      if (!enCoursAssigned) {
        enCoursAssigned = true;
        return {
          ...item,
          status: "EN_COURS",
          observations: "-",
        };
      }
      return {
        ...item,
        status: "A_FAIRE",
        observations: "-",
      };
    });

    const { caseActive, specActive } = writePlan(rows);
    const counts = countStatuses(rows);
    console.log(
      `[PLAN-TESTS] Reconstitution depuis le disque (${rows.length} CASE) : ${counts.valide} VALIDE, ${counts.aVerifier} A_VERIFIER, ${counts.enCours} EN_COURS, ${counts.aFaire} A_FAIRE — CASE_ACTIVE=${caseActive} (${specActive}).`,
    );
    return;
  }

  // Cas A : planification.md existe déjà -> préserver les statuts existants et compléter les manquants
  const existingContent = fs.readFileSync(PLAN_PATH, "utf8");
  const existingById = parseExistingPlan(existingContent);

  const rows = allCases.map((item) => {
    const prev = existingById.get(item.idCase);
    if (prev) {
      return {
        ...item,
        spec: prev.spec || item.spec,
        caseFile: prev.caseFile || item.caseFile,
        targetTestFile: prev.targetTestFile || item.targetTestFile,
        status: prev.status,
        observations: prev.observations,
      };
    }
    if (item.isManual) {
      return {
        ...item,
        status: "VALIDE",
        observations: "Fiche de recette manuelle — aucun test automatisé",
      };
    }
    if (hasExistingTestFile(item.targetTestFile)) {
      return {
        ...item,
        status: "A_VERIFIER",
        observations: "Existant sur disque (nouveau) — à vérifier par Chef",
      };
    }
    return {
      ...item,
      status: "A_FAIRE",
      observations: "-",
    };
  });

  if (!rows.some((row) => row.status === "EN_COURS")) {
    const firstTodo = rows.find((row) => row.status === "A_FAIRE");
    if (firstTodo) {
      firstTodo.status = "EN_COURS";
    }
  }

  const { caseActive, specActive } = writePlan(rows);
  const counts = countStatuses(rows);
  console.log(
    `[PLAN-TESTS] Reprise session (${rows.length} CASE) : ${counts.valide} VALIDE, ${counts.aVerifier} A_VERIFIER, ${counts.enCours} EN_COURS, ${counts.aFaire} A_FAIRE — CASE_ACTIVE=${caseActive} (${specActive}).`,
  );
}

function countStatuses(rows) {
  let valide = 0;
  let aVerifier = 0;
  let enCours = 0;
  let aFaire = 0;
  for (const row of rows) {
    if (row.status === "VALIDE") valide += 1;
    else if (row.status === "A_VERIFIER") aVerifier += 1;
    else if (row.status === "EN_COURS") enCours += 1;
    else if (row.status === "A_FAIRE") aFaire += 1;
  }
  return { valide, aVerifier, enCours, aFaire };
}

main();
