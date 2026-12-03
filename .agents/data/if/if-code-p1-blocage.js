import fs from "node:fs";
import path from "node:path";

/**
 * Script If — Détection d'un blocage irrésoluble après passage du Vérificateur (Partie 1).
 * Priorité à l'état réel de `out/generation-code-partie-1/planification.md` (statut `A_ARBITRER`),
 * complété par la lecture de `VERDICT: BLOQUE` dans le sac d'entrée.
 *
 * @param {Record<string, { blockType: string, value: unknown, power: number }>} sac
 * @returns {boolean} true -> port 0 (Chef Arbitrage), false -> port 1 (Clean & boucle suivante)
 */
export default function ifCodeP1Blocage(sac) {
  const planPath = path.join(
    process.cwd(),
    "out",
    "generation-code-partie-1",
    "planification.md",
  );
  if (fs.existsSync(planPath)) {
    const content = fs.readFileSync(planPath, "utf8");
    if (/\|\s*A_ARBITRER\s*\|/i.test(content)) {
      return true;
    }
  }

  if (!sac || typeof sac !== "object") {
    return false;
  }

  for (const msg of Object.values(sac)) {
    if (!msg || typeof msg !== "object") continue;
    const text =
      typeof msg.value === "string"
        ? msg.value
        : msg.value
          ? JSON.stringify(msg.value)
          : "";
    if (text.includes("VERDICT: BLOQUE")) {
      return true;
    }
  }

  return false;
}

