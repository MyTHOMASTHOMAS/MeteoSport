import fs from "node:fs";
import path from "node:path";

/**
 * Script If — Détection de changement de SPEC pour ClearContext Dev & Vérificateur (Partie 1).
 * Compare `SPEC_ACTIVE` dans `out/generation-code-partie-1/planification.md` avec `last-spec.txt`.
 *
 * @returns {boolean} true -> port 0 (nouvelle SPEC -> ClearContext Dev + Vérif), false -> port 1 (même SPEC)
 */
export default function ifCodeP1ChangementSpec() {
  const rootDir = process.cwd();
  const outDir = path.join(rootDir, "out", "generation-code-partie-1");
  const planPath = path.join(outDir, "planification.md");
  const lastSpecPath = path.join(outDir, "last-spec.txt");

  if (!fs.existsSync(planPath)) {
    return false;
  }

  const content = fs.readFileSync(planPath, "utf8");
  const activeTaskMatch = content.match(/^TACHE_ACTIVE:\s*(.+)$/m);
  const activeTask = activeTaskMatch?.[1]?.trim() ?? "";
  if (!activeTask || activeTask === "AUCUN") {
    return false;
  }

  let currentSpec = content.match(/^SPEC_ACTIVE:\s*(.+)$/m)?.[1]?.trim() ?? "";
  if (!currentSpec || currentSpec === "AUCUNE") {
    const escaped = activeTask.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rowMatch = content.match(new RegExp(`^\\|\\s*${escaped}\\s*\\|\\s*([^|\\s]+)\\s*\\|`, "m"));
    currentSpec = rowMatch?.[1]?.trim() ?? "";
  }

  if (!currentSpec || currentSpec === "AUCUNE") {
    return true;
  }

  const lastSpec = fs.existsSync(lastSpecPath)
    ? fs.readFileSync(lastSpecPath, "utf8").trim()
    : "";

  if (currentSpec !== lastSpec) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(lastSpecPath, `${currentSpec}\n`, "utf8");
    return true;
  }

  return false;
}

