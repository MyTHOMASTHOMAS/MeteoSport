/**
 * CASE-TRAIL-77 — Arrivée tardive affichée sans bloquer l'utilisateur
 * (SPEC-TRAIL-01 cas limite 8 interface ; REQ-002, R-18 ; P-18).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * TZ=UTC ; signalements reçus du serveur (pas d'heure de coucher fournie).
 *
 * Frontière : détection → CALC-04 / TRAIL-61 ; verdict → TRAIL-60 ;
 * confirmation validation GPX → GPX-03.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`)
 * - `ItinerarySummary` ← WEB-FT-013 (`signature-web-components.md`)
 * - `trailSearchStore` ← WEB-STO-004 ; `useTrailSearch` ← WEB-HK-007
 *   (`signature-web-etat.md`)
 * - Schémas itinéraire / assessment ← SHD-SCH-006/007
 *   (`signature-shared.md`)
 */
import {
  act,
  cleanup,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const FUSEAU_PROCESSUS = "UTC";
const JOUR = "2027-01-15";
const JOUR_SUIVANT = "2027-01-16";

/** Arrivées ISO en UTC (Données / Résultat attendu). */
const ARRIVEE_1_UTC = "2027-01-15T16:00:00.000Z"; // 20h00 Réunion
const ARRIVEE_2_UTC = "2027-01-15T21:00:00.000Z"; // 01h00 le 16/01 Réunion
const ARRIVEE_3_UTC = "2027-01-15T13:00:00.000Z"; // 17h00 Réunion

const DEPART_ISO = "2027-01-15T13:00:00.000Z"; // pour durée 3 h selon le cas

type Signalement =
  | "apres_coucher_soleil"
  | "apres_minuit"
  | null;

type ReponseServeur = {
  n: number;
  heureArriveeIsoUtc: string;
  signalement: Signalement;
};

const REPONSES: readonly ReponseServeur[] = Object.freeze([
  Object.freeze({
    n: 1,
    heureArriveeIsoUtc: ARRIVEE_1_UTC,
    signalement: "apres_coucher_soleil" as const,
  }),
  Object.freeze({
    n: 2,
    heureArriveeIsoUtc: ARRIVEE_2_UTC,
    signalement: "apres_minuit" as const,
  }),
  Object.freeze({
    n: 3,
    heureArriveeIsoUtc: ARRIVEE_3_UTC,
    signalement: null,
  }),
]);

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

/**
 * Corps de réponse simulée — heures en UTC, signalements du serveur.
 * Pas d'heure de coucher du soleil fournie (revue CASE).
 */
function corpsReponse(r: ReponseServeur): unknown {
  const signalements: unknown[] = [];
  if (r.signalement === "apres_coucher_soleil") {
    signalements.push(
      gelerProfond({
        type: "arrivee_apres_coucher_soleil",
        code: "APRES_COUCHER_SOLEIL",
      }),
    );
  }
  if (r.signalement === "apres_minuit") {
    signalements.push(
      gelerProfond({
        type: "arrivee_apres_minuit",
        code: "APRES_MINUIT_HORS_JOURNEE",
      }),
    );
  }

  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: "trajet-temoin",
      type: "choisi",
      longueurM: 15_000,
      dureeEstimeeMin: 180,
      sentiers: gelerProfond([
        gelerProfond({
          id: "S-plat",
          nom: "Sentier plat 15 km",
          etat: "ouvert",
        }),
      ]),
      heureDepart: DEPART_ISO,
      heureArrivee: r.heureArriveeIsoUtc,
      arriveeEstimee: r.heureArriveeIsoUtc,
    }),
    resultats: gelerProfond({
      verdict: "favorable",
      heureArrivee: r.heureArriveeIsoUtc,
      dureeMin: 180,
      signalements,
      arriveeApresCoucherSoleil: r.signalement === "apres_coucher_soleil",
      arriveeApresMinuit: r.signalement === "apres_minuit",
      horsCadreJournee: r.signalement === "apres_minuit",
    }),
    trajetConseille: null,
    alertes: gelerProfond([]),
    vigilanceMajeure: false,
  });
}

function afficherReponse(corps: unknown): void {
  // Mise à jour du magasin puis (re)montage de la page résultat — sans reload app
  trailSearchStore.definirResultat?.(corps);
  trailSearchStore.mettreAJour?.({ resultat: corps });
  // Si l'API du store est différente, passer aussi en prop
  cleanup();
  render(
    <TrailResultPage
      resultat={corps as never}
      reponse={corps as never}
    />,
  );
}

function texteEcran(): string {
  return (document.body.textContent ?? "").toLowerCase();
}

function arriveeAfficheeContient(heure: string, date?: string): boolean {
  const t = document.body.textContent ?? "";
  const heureOk =
    t.includes(heure) ||
    t.includes(heure.replace("h", ":")) ||
    t.includes(heure.replace("h", " h "));
  if (!date) return heureOk;
  return (
    heureOk &&
    (t.includes(date) ||
      t.includes("16/01/2027") ||
      t.includes("16/01/27") ||
      /16\s*[/.-]\s*01\s*[/.-]\s*2027/.test(t) ||
      /16\s+janvier\s+2027/i.test(t))
  );
}

function messageCoucherPresent(): boolean {
  const t = texteEcran();
  return /coucher\s+du\s+soleil|apr[eè]s\s+le\s+coucher|après\s+le\s+coucher/.test(
    t,
  );
}

function messageMinuitPresent(): boolean {
  const t = texteEcran();
  // Formulation non exacte : présence de « minuit » + idée hors journée / après minuit
  return /apr[eè]s\s+minuit|après\s+minuit/.test(t);
}

function trajetChoisiVisible(): boolean {
  return (
    screen.queryByText(/trajet choisi|itinéraire|sentier plat/i) != null ||
    screen.queryByRole("region", { name: /trajet|itinéraire|résultat/i }) !=
      null ||
    /sentier plat|15\s*km|favorable/i.test(document.body.textContent ?? "")
  );
}

function actionValidationDisponible(): boolean {
  const bouton =
    screen.queryByRole("button", {
      name: /valider|exporter|exporter|garder\s+ce\s+trajet|confirmer\s+le\s+trajet/i,
    }) ??
    screen.queryByRole("link", {
      name: /valider|exporter|exporter\s+le\s+trajet/i,
    });
  return bouton != null && !(bouton as HTMLButtonElement).disabled;
}

function confirmationPourAfficher(): boolean {
  return (
    screen.queryByRole("dialog", {
      name: /confirmer|afficher|continuer/i,
    }) != null ||
    screen.queryByText(/voulez-vous afficher|confirmer pour voir/i) != null
  );
}

describe("CASE-TRAIL-77 — arrivée tardive affichée sans bloquer", () => {
  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    // Vérification manuelle des conversions UTC (Résultat attendu)
    expect(new Date(ARRIVEE_1_UTC).toISOString()).toBe(ARRIVEE_1_UTC);
    expect(new Date(ARRIVEE_2_UTC).toISOString()).toBe(
      "2027-01-15T21:00:00.000Z",
    );
    trailSearchStore.reinitialiser?.();
  });

  afterEach(() => {
    cleanup();
    trailSearchStore.reinitialiser?.();
  });

  it("test_CASE_TRAIL_77_arrivee_tardive_affichee_sans_bloquer", () => {
    expect(REPONSES).toHaveLength(3);

    // ------------------------------------------------------------------
    // Réponse 1 — 20h00, après coucher du soleil
    // ------------------------------------------------------------------
    act(() => {
      afficherReponse(corpsReponse(REPONSES[0]!));
    });

    expect(confirmationPourAfficher(), "pas de confirmation pour afficher").toBe(
      false,
    );
    expect(arriveeAfficheeContient("20h00")).toBe(true);
    expect(messageCoucherPresent(), "message coucher du soleil").toBe(true);
    expect(messageMinuitPresent(), "pas le message minuit").toBe(false);
    expect(trajetChoisiVisible()).toBe(true);
    expect(actionValidationDisponible()).toBe(true);
    expect(/favorable/i.test(document.body.textContent ?? "")).toBe(true);

    // ------------------------------------------------------------------
    // Réponse 2 — 01h00 le 16/01, après minuit (date Réunion ≠ UTC)
    // ------------------------------------------------------------------
    act(() => {
      afficherReponse(corpsReponse(REPONSES[1]!));
    });

    expect(confirmationPourAfficher()).toBe(false);
    expect(
      arriveeAfficheeContient("01h00", JOUR_SUIVANT),
      "01h00 avec date 16/01/2027 (pas la veille UTC)",
    ).toBe(true);
    expect(
      /15\/01\/2027.*01h00|01h00.*15\/01/.test(document.body.textContent ?? "") &&
        !/16\/01/.test(document.body.textContent ?? ""),
      "ne doit pas afficher seulement la date UTC du 15/01 pour 01h00",
    ).toBe(false);
    expect(messageMinuitPresent(), "message après minuit / hors journée").toBe(
      true,
    );
    expect(
      messageCoucherPresent() && !messageMinuitPresent(),
      "ne pas remplacer minuit par le seul message coucher",
    ).toBe(false);
    // Distinction : le texte minuit doit être présent (formulation non exacte)
    expect(texteEcran()).toMatch(/minuit/);
    expect(trajetChoisiVisible()).toBe(true);
    expect(actionValidationDisponible()).toBe(true);

    // ------------------------------------------------------------------
    // Réponse 3 — 17h00, aucun signalement (anciens messages disparus)
    // ------------------------------------------------------------------
    act(() => {
      afficherReponse(corpsReponse(REPONSES[2]!));
    });

    expect(confirmationPourAfficher()).toBe(false);
    expect(arriveeAfficheeContient("17h00")).toBe(true);
    expect(messageCoucherPresent(), "plus de message coucher").toBe(false);
    expect(messageMinuitPresent(), "plus de message minuit").toBe(false);
    expect(trajetChoisiVisible()).toBe(true);
    expect(actionValidationDisponible()).toBe(true);

    // Garde-fou : résultats toujours visibles (verdict favorable)
    const zone =
      screen.queryByRole("main") ??
      screen.queryByRole("region", { name: /résultat|trajet/i }) ??
      document.body;
    expect(within(zone).getByText(/favorable|15\s*km|sentier/i)).toBeTruthy();
  });
});
