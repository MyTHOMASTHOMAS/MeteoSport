/**
 * Repères de saisie trail (`ECR-TRAIL-01`, `ECR-TRAIL-02`, audit D5) : points
 * de départ et d'arrivée connus, parcours pilotes et leur cotation officielle.
 */
import { describe, expect, it } from "vitest";

import { resoudrePointNommeSurGraphe } from "../../../src/services/trail/trail-point-name.service.js";
import { creerServicePageSentier } from "../../../src/services/trail/trail-page.service.js";

type Deps = Parameters<typeof creerServicePageSentier>[0];

function sentier(id: string, nom: string, cotationOfficielle: string) {
  return { id, nom, cotationOfficielle };
}

function service(
  sentiers: readonly ReturnType<typeof sentier>[],
  parcours: readonly { id: string; nom: string; sentierIds: string[] }[],
) {
  return creerServicePageSentier({
    depotReferentiel: {
      listerSentiers: () => Promise.resolve(sentiers),
      listerParcoursPilotes: () => Promise.resolve(parcours),
    },
  } as unknown as Deps);
}

describe("repères de saisie trail", () => {
  it("propose les extrémités des sentiers nommés « A - B » ou « A → B », sans doublon", async () => {
    const reperes = await service(
      [
        sentier("s1", "Cilaos - Piton Des Neiges", "Difficile"),
        sentier("s2", "La Possession → Mafate", "Difficile"),
        sentier("s3", "Sentier Augustave", "Facile"),
        sentier("s4", "Piton Des Neiges - Cilaos", "Difficile"),
      ],
      [],
    ).obtenirReperes();

    expect(reperes.pointsAcces).toEqual([
      "Cilaos",
      "La Possession",
      "Mafate",
      "Piton Des Neiges",
      "Sentier Augustave",
    ]);
  });

  it("décrit chaque parcours pilote : cotation, départ du premier sentier, arrivée du dernier", async () => {
    const reperes = await service(
      [
        sentier("s1", "Cilaos - Gîte", "Difficile"),
        sentier("s2", "Gîte - Piton Des Neiges", "Très difficile"),
        sentier("s3", "La Roche Ecrite depuis Mamode Camp", "Moyen"),
      ],
      [
        { id: "p1", nom: "Piton des Neiges", sentierIds: ["s1", "s2"] },
        { id: "p2", nom: "Roche Écrite", sentierIds: ["s3"] },
      ],
    ).obtenirReperes();

    expect(reperes.parcoursPilotes).toEqual([
      {
        id: "p1",
        nom: "Piton des Neiges",
        cotation: "Difficile, Très difficile",
        depart: "Cilaos",
        arrivee: "Piton Des Neiges",
      },
      {
        id: "p2",
        nom: "Roche Écrite",
        cotation: "Moyen",
        depart: "La Roche Ecrite depuis Mamode Camp",
        arrivee: null,
      },
    ]);
  });
});

describe("résolution d'un point nommé « A - B »", () => {
  const graphe = {
    sentiers: new Map([
      [
        "s1",
        {
          id: "s1",
          nom: "Cilaos - Piton Des Neiges",
          jonctionDepartId: "bas",
          jonctionArriveeId: "haut",
          geometrie: [],
        },
      ],
    ]),
    noeuds: new Map(),
  } as unknown as Parameters<typeof resoudrePointNommeSurGraphe>[0];

  it("reconnaît chaque extrémité", () => {
    expect(
      resoudrePointNommeSurGraphe(graphe, "cilaos", "depart")?.noeudId,
    ).toBe("bas");
    expect(
      resoudrePointNommeSurGraphe(graphe, "Piton des Neiges", "arrivee")
        ?.noeudId,
    ).toBe("haut");
  });

  it("reconnaît toujours le nom entier", () => {
    expect(
      resoudrePointNommeSurGraphe(
        graphe,
        "Cilaos - Piton Des Neiges",
        "arrivee",
      )?.noeudId,
    ).toBe("haut");
  });
});
