/**
 * Rappel `.gpx` hors connexion (`ECR-TRANS-05`) et aides de saisie du profil
 * (`ECR-CPT-04`).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { schemaProfil } from "@meteosport/shared/schemas/profile.schema.js";
import { afterEach, describe, expect, it } from "vitest";

import { OfflineScreen } from "../../../src/components/features/app-shell/offline-screen.js";
import { ProfileForm } from "../../../src/components/features/profile/profile-form.js";

const profil = schemaProfil.parse({
  age: null,
  poids: null,
  taille: null,
  vma: null,
  consentementActif: true,
  defautsAppliques: ["age", "poids", "taille", "vma"],
  classementSports: ["trail", "peche"],
  plages: {
    age: { basse: 15, haute: 100 },
    poids: { basse: 30, haute: 250 },
    taille: { basse: 120, haute: 230 },
    vma: { basse: 6, haute: 25 },
  },
});

afterEach(cleanup);

describe("hors connexion", () => {
  it("rappelle de suivre le fichier .gpx sur le sentier", () => {
    render(<OfflineScreen />);

    expect(
      screen.getByText(/suivez le fichier \.gpx de votre montre/),
    ).toBeInTheDocument();
  });
});

describe("profil facultatif", () => {
  it("affiche la plage acceptée sous chaque champ et l'aide VMA", () => {
    render(<ProfileForm profil={profil} consentementActif />);

    expect(screen.getByLabelText("Âge (ans)")).toHaveAccessibleDescription(
      "De 15 à 100 ans",
    );
    expect(screen.getByLabelText("VMA (km/h)")).toHaveAccessibleDescription(
      /De 6 à 25 km\/h.*Laissez vide/,
    );
  });
});
