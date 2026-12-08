/**
 * Données de la carte plein écran (`ECR-TRAIL-04`) : départ, arrivée, état de
 * chaque sentier.
 */
import { describe, expect, it } from "vitest";

import {
  extremitesTrajet,
  reperesEtat,
  tracesParEtat,
} from "../../../src/utils/itinerary-map.utils.js";
import { creerTrajet } from "../../helpers/itineraire.fixture.js";

const arrondir = (position: readonly number[] | null): number[] =>
  (position ?? []).map((valeur) => Math.round(valeur * 1000) / 1000);

const trajet = creerTrajet({
  sentiers: [
    { id: "S1", nom: "Départ ouvert", etat: "ouvert" },
    { id: "S2", nom: "Radier", etat: "desactive" },
  ],
});

describe("carte de l'itinéraire", () => {
  it("place D au début du premier tronçon et A à la fin de l'aller", () => {
    const { depart, arrivee } = extremitesTrajet(trajet);

    expect(arrondir(depart)).toEqual([-21, 55.4]);
    expect(arrondir(arrivee)).toEqual([-21.01, 55.42]);
  });

  it("ignore le retour pour placer l'arrivée", () => {
    const [premier] = trajet.troncons;
    const retour = {
      ...premier!,
      ordre: 9,
      sens: "retour" as const,
      trace: {
        type: "LineString" as const,
        coordinates: [...premier!.trace.coordinates].reverse(),
      },
    };

    const { arrivee } = extremitesTrajet({
      ...trajet,
      troncons: [...trajet.troncons, retour],
    });

    expect(arrondir(arrivee)).toEqual([-21.01, 55.42]);
  });

  it("donne à chaque tronçon l'état de son sentier", () => {
    expect(tracesParEtat(trajet).map((t) => [t.nom, t.etat])).toEqual([
      ["Départ ouvert", "ouvert"],
      ["Radier", "desactive"],
    ]);
  });

  it("repère les seuls sentiers qui ne sont pas ouverts", () => {
    expect(reperesEtat(trajet).map((r) => [r.nom, r.etat])).toEqual([
      ["Radier", "desactive"],
    ]);
  });
});
