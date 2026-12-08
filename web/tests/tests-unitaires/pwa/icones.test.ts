/**
 * Icônes de l'application installée (`ECR-TRANS-06`) : chaque fichier cité par
 * le manifeste ou la page existe dans le dossier public.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB = join(process.cwd(), "web");

const cheminsIcones = ["vite.config.ts", "index.html"].flatMap((fichier) =>
  [
    ...readFileSync(join(WEB, fichier), "utf8").matchAll(
      /["'](\/icons\/[^"']+)["']/gu,
    ),
  ].map((resultat) => resultat[1]!),
);

describe("icônes de l'application", () => {
  it("existent toutes dans le dossier public", () => {
    expect(cheminsIcones.length).toBeGreaterThan(0);
    expect(
      cheminsIcones.filter(
        (chemin) => !existsSync(join(WEB, "public", chemin)),
      ),
    ).toEqual([]);
  });
});
