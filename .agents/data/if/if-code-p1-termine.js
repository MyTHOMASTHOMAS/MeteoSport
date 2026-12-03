import fs from "node:fs";
import path from "node:path";

/**
 * Script If — Vérifie si toute la planification Partie 1 est terminée.
 * Retourne true (port 0 -> Clôture Chef) uniquement si `TACHE_ACTIVE: AUCUN`
 * et qu'aucune ligne `A_FAIRE`, `EN_COURS`, `A_VERIFIER` ou `A_ARBITRER` ne subsiste.
 *
 * @returns {boolean}
 */
export default function ifCodeP1Termine() {
  const planPath = path.join(
    process.cwd(),
    "out",
    "generation-code-partie-1",
    "planification.md",
  );
  if (!fs.existsSync(planPath)) {
    return true;
  }

  const content = fs.readFileSync(planPath, "utf8");
  const activeMatch = content.match(/^TACHE_ACTIVE:\s*(.+)$/m);
  const activeTask = activeMatch?.[1]?.trim() ?? "";
  const hasRemaining = /\|\s*(?:A_FAIRE|EN_COURS|A_VERIFIER|A_ARBITRER)\s*\|/i.test(
    content,
  );

  return (!activeTask || activeTask === "AUCUN") && !hasRemaining;
}

