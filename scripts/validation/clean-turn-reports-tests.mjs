import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.cwd(), "out", "generation-tests");
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Supprime uniquement le rapport temporaire du dev testeur du tour précédent
// (planification.md est conservé intact car il porte l'avancement et les retours du Chef)
const reportsToClean = ["rapport-dev.md"];
for (const file of reportsToClean) {
  const target = path.join(outDir, file);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
    console.log(`[CLEAN-TESTS] Supprimé : ${file}`);
  }
}
console.log(
  "[CLEAN-TESTS] Rapport temporaire réinitialisé pour le nouveau tour.",
);
