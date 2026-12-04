/**
 * CASE-AUTH-78 — Mot de passe masqué par défaut pendant la saisie
 * (SPEC-AUTH-04 AC-6 / décision P-16 du 01/12/2026, REQ-114).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Cinq écrans / six champs 👁 (ECR-CPT-01, 02, 03, 05) :
 * WEB-FT-001/002/004/005 + WEB-FT-009.
 */
import { act, cleanup, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { LoginForm } from "../../../src/components/features/auth/login-form.js";
import { PasswordChangeForm } from "../../../src/components/features/auth/password-change-form.js";
import { PasswordResetForm } from "../../../src/components/features/auth/password-reset-form.js";
import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { AccountDataActions } from "../../../src/components/features/profile/account-data-actions.js";

/** Données CASE-AUTH-78. */
const MOT_DE_PASSE = "Sentier-2026";

const RESULTAT_ATTENDU = Object.freeze({
  ecrans: 5,
  champs: 6,
  masquesApresSaisie: 6,
  affichesParBouton: 1,
});

type RenduEcran = {
  unmount: () => void;
  conteneur: HTMLElement;
};

type DefinitionEcran = {
  nom: string;
  nombreChamps: number;
  ouvrir: () => RenduEcran;
};

function estChampMotDePasse(element: HTMLElement): boolean {
  if (!(element instanceof HTMLInputElement)) {
    return false;
  }
  const type = element.type.toLowerCase();
  if (type === "password") {
    return true;
  }
  // Champ révélé : type text + autocomplete / name / aria liés au mot de passe
  if (type !== "text") {
    return false;
  }
  const indices = [
    element.name,
    element.id,
    element.autocomplete,
    element.getAttribute("aria-label") ?? "",
    element.getAttribute("placeholder") ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return /password|mot[_-]?de[_-]?passe|mdp/.test(indices);
}

function champsMotDePasse(conteneur: HTMLElement = document.body): HTMLInputElement[] {
  return Array.from(
    conteneur.querySelectorAll<HTMLInputElement>("input"),
  ).filter(estChampMotDePasse);
}

function estMasque(champ: HTMLInputElement): boolean {
  return champ.type === "password";
}

function estAffiche(champ: HTMLInputElement): boolean {
  return champ.type === "text" || champ.type === "search";
}

/**
 * Bouton 👁 associé à un champ (libellé, aria, voisinage dans le même fieldset/groupe).
 */
function boutonOeilPourChamp(champ: HTMLInputElement): HTMLElement {
  const groupe =
    champ.closest("fieldset, [role='group'], .field, label, div") ??
    champ.parentElement ??
    document.body;

  const candidats = within(groupe as HTMLElement).queryAllByRole("button");
  const oeil = candidats.find((bouton) => {
    const libelle = [
      bouton.textContent ?? "",
      bouton.getAttribute("aria-label") ?? "",
      bouton.getAttribute("title") ?? "",
    ].join(" ");
    return /👁|afficher|masquer|visibility|password|mot de passe|œil|oeil/i.test(
      libelle,
    );
  });

  if (oeil) {
    return oeil;
  }

  // Repli : bouton adjacent suivant le champ
  const suivant = champ.parentElement?.querySelector("button");
  if (suivant) {
    return suivant as HTMLElement;
  }

  throw new Error("bouton 👁 introuvable pour un champ de mot de passe");
}

const ECRANS: readonly DefinitionEcran[] = Object.freeze([
  Object.freeze({
    nom: "inscription",
    nombreChamps: 1,
    ouvrir: () => {
      const rendu = render(
        <RegistrationForm etapeInitiale="identifiants" />,
      );
      return {
        unmount: rendu.unmount,
        conteneur: rendu.container,
      };
    },
  }),
  Object.freeze({
    nom: "connexion",
    nombreChamps: 1,
    ouvrir: () => {
      const rendu = render(<LoginForm />);
      return { unmount: rendu.unmount, conteneur: rendu.container };
    },
  }),
  Object.freeze({
    nom: "nouveau mot de passe",
    nombreChamps: 1,
    ouvrir: () => {
      const rendu = render(<PasswordResetForm jeton="jeton-test-auth-78" />);
      return { unmount: rendu.unmount, conteneur: rendu.container };
    },
  }),
  Object.freeze({
    nom: "changement depuis le profil",
    nombreChamps: 2,
    ouvrir: () => {
      const rendu = render(<PasswordChangeForm />);
      return { unmount: rendu.unmount, conteneur: rendu.container };
    },
  }),
  Object.freeze({
    nom: "suppression du compte",
    nombreChamps: 1,
    /**
     * WEB-FT-009 n'expose pas de prop `mode` : la confirmation (champ MDP)
     * s'ouvre via l'action « supprimer » (`ECR-CPT-05` / CASE-AUTH-76).
     */
    ouvrir: () => {
      const rendu = render(<AccountDataActions />);
      const boutonOuvrirConfirmation =
        within(rendu.container).queryByRole("button", {
          name: /supprimer|suppression|effacer mon compte|fermer mon compte/i,
        }) ??
        within(rendu.container).queryByRole("link", {
          name: /supprimer|suppression/i,
        });
      if (boutonOuvrirConfirmation) {
        act(() => {
          boutonOuvrirConfirmation.click();
        });
      }
      return { unmount: rendu.unmount, conteneur: rendu.container };
    },
  }),
]);

describe("CASE-AUTH-78 — mot de passe masqué par défaut pendant la saisie", () => {
  afterEach(() => {
    cleanup();
  });

  it("test_CASE_AUTH_78_mot_de_passe_masque_par_defaut", async () => {
    const user = userEvent.setup();

    expect(ECRANS).toHaveLength(RESULTAT_ATTENDU.ecrans);
    expect(
      ECRANS.reduce((somme, ecran) => somme + ecran.nombreChamps, 0),
    ).toBe(RESULTAT_ATTENDU.champs);

    // ——— Après saisie, les six champs sont masqués (aucun 👁 activé) ———
    let totalMasquesApresSaisie = 0;

    for (const ecran of ECRANS) {
      cleanup();
      const { conteneur, unmount } = ecran.ouvrir();
      const champs = champsMotDePasse(conteneur);
      expect(
        champs,
        `écran « ${ecran.nom} » : ${ecran.nombreChamps} champ(s) attendu(s)`,
      ).toHaveLength(ecran.nombreChamps);

      for (const champ of champs) {
        // Masqué à l'ouverture (avant saisie)
        expect(estMasque(champ)).toBe(true);
        await user.clear(champ);
        await user.type(champ, MOT_DE_PASSE);
        expect(champ.value).toBe(MOT_DE_PASSE);
        // Masqué après saisie sans 👁
        expect(estMasque(champ)).toBe(true);
        totalMasquesApresSaisie += 1;
      }
      unmount();
    }
    expect(totalMasquesApresSaisie).toBe(RESULTAT_ATTENDU.masquesApresSaisie);

    // ——— Bouton 👁 de chaque champ, séparément ———
    for (const ecran of ECRANS) {
      cleanup();
      const { conteneur, unmount } = ecran.ouvrir();
      const champs = champsMotDePasse(conteneur);
      expect(champs).toHaveLength(ecran.nombreChamps);

      for (let index = 0; index < champs.length; index += 1) {
        // Recharger l'écran pour un essai isolé par champ
        unmount();
        cleanup();
        const rendu = ecran.ouvrir();
        const champsFrais = champsMotDePasse(rendu.conteneur);
        const cible = champsFrais[index]!;
        await user.clear(cible);
        await user.type(cible, MOT_DE_PASSE);
        expect(estMasque(cible)).toBe(true);

        const oeil = boutonOeilPourChamp(cible);
        await user.click(oeil);

        // Seul ce champ affiche le mot de passe
        const apresAffichage = champsMotDePasse(rendu.conteneur);
        const affiches = apresAffichage.filter(estAffiche);
        expect(affiches).toHaveLength(RESULTAT_ATTENDU.affichesParBouton);
        expect(estAffiche(cible)).toBe(true);
        expect(cible.value).toBe(MOT_DE_PASSE);

        // Sur l'écran à 2 champs : l'autre reste masqué
        if (ecran.nombreChamps === 2) {
          const autre = apresAffichage.find((c) => c !== cible)!;
          expect(estMasque(autre)).toBe(true);
        }

        // Nouvelle activation → masqué, valeur inchangée
        await user.click(oeil);
        expect(estMasque(cible)).toBe(true);
        expect(cible.value).toBe(MOT_DE_PASSE);

        // Afficher de nouveau, quitter l'écran, rouvrir
        await user.click(oeil);
        expect(estAffiche(cible)).toBe(true);
        rendu.unmount();
        cleanup();

        const reouverture = ecran.ouvrir();
        const champsRouverture = champsMotDePasse(reouverture.conteneur);
        expect(champsRouverture).toHaveLength(ecran.nombreChamps);
        for (const champ of champsRouverture) {
          expect(estMasque(champ)).toBe(true);
          expect(champ.value).toBe("");
        }
        reouverture.unmount();
      }
    }

    // Contrôle final : aucun champ affiché en clair à une ouverture fraîche
    for (const ecran of ECRANS) {
      cleanup();
      const { conteneur, unmount } = ecran.ouvrir();
      for (const champ of champsMotDePasse(conteneur)) {
        expect(estMasque(champ)).toBe(true);
        expect(champ.value).toBe("");
      }
      unmount();
    }
  });
});
