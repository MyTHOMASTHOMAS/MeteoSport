import fs from "node:fs";
import path from "node:path";

/**
 * Script If — Reprise directe vers le Vérificateur si la tâche active (ou courante)
 * est déjà au statut `A_VERIFIER` (Partie 2).
 *
 * @returns {boolean} true -> port 0 (aller directement à VERIF), false -> port 1 (IF_SPEC -> DEV)
 */
export default function ifCodeP2AVerifier() {
  const planPath = path.join(
    process.cwd(),
    "out",
    "generation-code-partie-2",
    "planification.md",
  );
  if (!fs.existsSync(planPath)) {
    return false;
  }

  const content = fs.readFileSync(planPath, "utf8");
  const activeMatch = content.match(/^TACHE_ACTIVE:\s*(.+)$/m);
  const activeTask = activeMatch?.[1]?.trim() ?? "";

  if (!activeTask || activeTask === "AUCUN") {
    return false;
  }

  const escaped = activeTask.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rowRegex = new RegExp(`^\\|\\s*${escaped}\\s*\\|([^\\n]+)$`, "m");
  const rowMatch = content.match(rowRegex);
  if (rowMatch?.[1]) {
    return /\|\s*A_VERIFIER\s*\|/i.test(rowMatch[1]);
  }

  const hasEnCours = /\|\s*EN_COURS\s*\|/i.test(content);
  const hasAVerifier = /\|\s*A_VERIFIER\s*\|/i.test(content);
  return !hasEnCours && hasAVerifier;
}

