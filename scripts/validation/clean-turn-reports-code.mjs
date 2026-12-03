import fs from "node:fs";
import path from "node:path";

const argPart = process.argv.find((a) => a.startsWith("--part="));
const part = argPart ? argPart.split("=")[1]?.trim() : "";

if (part !== "1" && part !== "2") {
  console.error("[CLEAN-CODE] Paramètre requis : --part=1 ou --part=2");
  process.exit(1);
}

const outDir = path.resolve(
  process.cwd(),
  "out",
  `generation-code-partie-${part}`,
);
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Nettoie les rapports éphémères du tour ; préserve planification.md, arbitrages.md et last-spec.txt
const reportsToClean = ["rapport-dev.md", "rapport-verificateur.md"];
for (const file of reportsToClean) {
  const target = path.join(outDir, file);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
    console.log(`[CLEAN-CODE-P${part}] Supprimé : ${file}`);
  }
}

console.log(
  `[CLEAN-CODE-P${part}] Rapports du tour nettoyés ; planification.md, arbitrages.md et last-spec.txt conservés.`,
);
