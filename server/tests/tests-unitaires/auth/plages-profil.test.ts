/**
 * Le profil renvoie les plages plausibles réglées, pour que l'écran les affiche
 * sans les recopier (`ECR-CPT-04`, `SPEC-AUTH-06`).
 */
import { describe, expect, it } from "vitest";

import { creerServiceProfil } from "../../../src/services/auth/profile.service.js";

const PLAGES = {
  age: { basse: 15, haute: 100 },
  poids: { basse: 30, haute: 250 },
  taille: { basse: 120, haute: 230 },
  vma: { basse: 6, haute: 25 },
};

describe("profil", () => {
  it("porte les plages acceptées", async () => {
    const depotComptes = {
      lireProfilForme: () => Promise.resolve(null),
      lireClassementSports: () => Promise.resolve(["trail", "peche"]),
      lireConsentements: () => Promise.resolve([]),
    };
    const service = creerServiceProfil({
      depotComptes: depotComptes as never,
      horloge: { maintenant: () => new Date() },
      plagesPlausibles: PLAGES,
    });

    expect((await service.lireProfil("compte")).plages).toEqual(PLAGES);
  });
});
