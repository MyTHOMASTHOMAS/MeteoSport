import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.cwd(), "out", "generation-tests");
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Supprime le rapport de lot après revue du Chef (planification.md et last-spec.txt sont conservés)
const reportsToClean = ["rapport-batch.md", "rapport-dev.md"];
for (const file of reportsToClean) {
  const target = path.join(outDir, file);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
    console.log(`[CLEAN-TESTS] Supprimé : ${file}`);
  }
}
console.log("[CLEAN-TESTS] Lot réinitialisé pour les 10 prochains tests.");
