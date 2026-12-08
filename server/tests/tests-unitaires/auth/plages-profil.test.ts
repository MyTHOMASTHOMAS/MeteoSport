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

describe("profil : niveau déduit", () => {
  const paliers = [
    { identifiant: "debutant", libelle: "Débutant", min: 0, max: 11 },
    { identifiant: "confirme", libelle: "Confirmé", min: 11, max: 25 },
  ];
  const lire = (vma: number | null) =>
    creerServiceProfil({
      depotComptes: {
        lireProfilForme: () =>
          Promise.resolve({ age: null, poids: null, taille: null, vma }),
        lireClassementSports: () => Promise.resolve(["trail", "peche"]),
        lireConsentements: () => Promise.resolve([{ retireLe: null }]),
      } as never,
      horloge: { maintenant: () => new Date() },
      plagesPlausibles: PLAGES,
      serviceParametres: {
        lireJeuCourant: () =>
          Promise.resolve({
            "TRAIL.paliers_vma": paliers,
            "CALC.vma_defaut_kmh": 9,
          } as never),
      },
    }).lireProfil("compte");

  it("donne le palier de la VMA saisie", async () => {
    expect((await lire(14)).niveauDeduit).toEqual({
      libelle: "Confirmé",
      vmaParDefaut: false,
    });
  });

  it("signale la VMA par défaut", async () => {
    expect((await lire(null)).niveauDeduit).toEqual({
      libelle: "Débutant",
      vmaParDefaut: true,
    });
  });
});
