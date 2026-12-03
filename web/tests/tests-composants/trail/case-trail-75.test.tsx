/**
 * CASE-TRAIL-75 — Alertes de l'administrateur affichées avec les trajets
 * (SPEC-TRAIL-05 AC-6 interface ; SPEC-TRAIL-03 AC-7 ; REQ-026, R-02, R-11 ;
 * P-18).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; enchaînement sans rechargement.
 *
 * Frontière : alertes serveur → TRAIL-34/50 ; fermeture détaillée →
 * TRAIL-68 ; page sentier → TRAIL-74 ; contraintes bloquées → TRAIL-65 ;
 * détail/couleurs/icônes hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 ; `AdvisedRoutePage` ← WEB-PG-009
 *   (`signature-web-src.md`)
 * - `TrailStatusList` ← WEB-FT-014 ; `ActiveAlerts` ← WEB-FT-030 ;
 *   `AdvisedRouteCard` ← WEB-FT-016 ; `BlockingConstraintsPanel` ← WEB-FT-015
 *   (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `useAdvisedRoute` ← WEB-HK-009 ;
 *   `trail.api` ← WEB-API-003 ; `trailSearchStore` ← WEB-STO-004
 *   (`signature-web-etat.md`)
 * - `ETAT_SENTIER_*`, `TYPE_TRAJET_*`, `TYPE_PARCOURS_PROCHE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - `POST /api/trail/recherche|trajet-conseille` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_PARCOURS_PROCHE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const FUSEAU_PROCESSUS = "UTC";
const CHEMIN_RECHERCHE = "/api/trail/recherche";
const CHEMIN_CONSEILLE = "/api/trail/trajet-conseille";

const ALERTE_TRAVAUX = "travaux";
const ALERTE_CHUTE = "chute de pierres";
const ALERTE_EBOULEMENT = "éboulement signalé";
const ALERTE_ARBRE = "arbre tombé";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S4 = "S4";
const ID_S8 = "S8";
const ID_S9 = "S9";
const NOM_ROCHE = "Roche Écrite";

type ControleFetch = {
  mode: "choisi_conseille" | "bloque_proche" | "sans_alerte";
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") return entree;
  if (entree instanceof URL) return entree.href;
  return entree.url;
}

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function alerteAdmin(
  libelle: string,
  sentierId: string,
): Record<string, unknown> {
  return gelerProfond({
    type: "alerte_administrateur",
    source: "administrateur",
    code: "ALERTE_ADMIN",
    libelle,
    message: libelle,
    sentierId,
  });
}

function alerteFermeture(sentierId: string): Record<string, unknown> {
  return gelerProfond({
    type: "fermeture",
    code: "SENTIER_FERME",
    message: "Sentier fermé",
    sentierId,
  });
}

function passage(
  sentierId: string,
  etat: string,
  etatAffiche: string,
  alertesAdmin: readonly Record<string, unknown>[],
  extras: readonly Record<string, unknown>[] = [],
): Record<string, unknown> {
  return gelerProfond({
    sentierId,
    nom: sentierId,
    etat,
    etatAffiche,
    desactive: etat === ETAT_SENTIER_FERME,
    alertesAdministrateur: alertesAdmin,
    alertesAdmin,
    alertes: gelerProfond([...alertesAdmin, ...extras]),
  });
}

/** Première réponse : trajet choisi S1/S2 + conseillé Roche Écrite S4. */
function corpsChoisiEtConseille(): unknown {
  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: "trajet-choisi-1",
      type: TYPE_TRAJET_CHOISI,
      passages: gelerProfond([
        passage(ID_S1, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_TRAVAUX, ID_S1),
          alerteAdmin(ALERTE_CHUTE, ID_S1),
        ]),
        passage(
          ID_S2,
          ETAT_SENTIER_FERME,
          "fermé",
          [],
          [alerteFermeture(ID_S2)],
        ),
      ]),
      etatsSentiers: gelerProfond([
        passage(ID_S1, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_TRAVAUX, ID_S1),
          alerteAdmin(ALERTE_CHUTE, ID_S1),
        ]),
        passage(
          ID_S2,
          ETAT_SENTIER_FERME,
          "fermé",
          [],
          [alerteFermeture(ID_S2)],
        ),
      ]),
    }),
    trajetConseille: gelerProfond({
      id: "roche-ecrite",
      nom: NOM_ROCHE,
      type: TYPE_TRAJET_CONSEILLE,
      passages: gelerProfond([
        passage(ID_S4, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_EBOULEMENT, ID_S4),
        ]),
      ]),
      etatsSentiers: gelerProfond([
        passage(ID_S4, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_EBOULEMENT, ID_S4),
        ]),
      ]),
    }),
    parcoursProche: null,
    contraintes: gelerProfond([]),
  });
}

/** Détail trajet conseillé (éventuel second appel). */
function corpsDetailConseille(): unknown {
  const base = corpsChoisiEtConseille() as {
    trajetConseille: Record<string, unknown>;
  };
  return gelerProfond({
    ...base.trajetConseille,
    detail: true,
  });
}

/** Recherche bloquée + parcours proche S8. */
function corpsBloqueProche(): unknown {
  return gelerProfond({
    trajetChoisi: null,
    contraintes: gelerProfond([
      gelerProfond({ code: "DENIVELE_ACCEPTE", message: "Dénivelé insuffisant" }),
    ]),
    parcoursProche: gelerProfond({
      id: "proche-s8",
      type: TYPE_PARCOURS_PROCHE,
      passages: gelerProfond([
        passage(ID_S8, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_ARBRE, ID_S8),
        ]),
      ]),
      etatsSentiers: gelerProfond([
        passage(ID_S8, ETAT_SENTIER_OUVERT, "ouvert", [
          alerteAdmin(ALERTE_ARBRE, ID_S8),
        ]),
      ]),
    }),
    trajetConseille: null,
  });
}

/** Après « Voir ce parcours » — S8 devient trajet choisi. */
function corpsParcoursProcheCommeChoisi(): unknown {
  const proche = (corpsBloqueProche() as { parcoursProche: Record<string, unknown> })
    .parcoursProche;
  return gelerProfond({
    trajetChoisi: gelerProfond({
      ...proche,
      id: "trajet-choisi-s8",
      type: TYPE_TRAJET_CHOISI,
    }),
    parcoursProche: null,
    contraintes: gelerProfond([]),
    trajetConseille: null,
  });
}

/** Trajet choisi S9 sans alerte admin. */
function corpsSansAlerte(): unknown {
  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: "trajet-choisi-s9",
      type: TYPE_TRAJET_CHOISI,
      passages: gelerProfond([
        passage(ID_S9, ETAT_SENTIER_OUVERT, "ouvert", []),
      ]),
      etatsSentiers: gelerProfond([
        passage(ID_S9, ETAT_SENTIER_OUVERT, "ouvert", []),
      ]),
    }),
    trajetConseille: null,
    parcoursProche: null,
    contraintes: gelerProfond([]),
  });
}

function installerFetch(ctrl: ControleFetch): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      if (url.includes(CHEMIN_CONSEILLE)) {
        return reponseJson(corpsDetailConseille(), 200);
      }
      if (url.includes(CHEMIN_RECHERCHE)) {
        if (ctrl.mode === "bloque_proche") {
          return reponseJson(corpsBloqueProche(), 200);
        }
        if (ctrl.mode === "sans_alerte") {
          return reponseJson(corpsSansAlerte(), 200);
        }
        return reponseJson(corpsChoisiEtConseille(), 200);
      }
      return reponseJson({ ok: true }, 200);
    }),
  );
}

function appliquerResultat(corps: unknown): void {
  trailSearchStore.definirResultat?.(corps);
  trailSearchStore.mettreAJour?.({ resultat: corps });
  trailSearchStore.definirResultat?.(corps);
}

function monterEcran(corps: unknown): void {
  appliquerResultat(corps);
  render(
    <TrailResultPage
      resultat={corps as never}
      reponse={corps as never}
      trajetChoisi={
        (corps as { trajetChoisi?: unknown }).trajetChoisi as never
      }
      trajetConseille={
        (corps as { trajetConseille?: unknown }).trajetConseille as never
      }
      parcoursProche={
        (corps as { parcoursProche?: unknown }).parcoursProche as never
      }
    />,
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function zoneSentier(sentierId: string): HTMLElement {
  const parTestId =
    screen.queryByTestId(`etat-sentier-${sentierId}`) ??
    screen.queryByTestId(`sentier-${sentierId}`) ??
    screen.queryByTestId(`alertes-sentier-${sentierId}`) ??
    screen.queryByTestId(`trail-status-${sentierId}`);
  if (parTestId) return parTestId;

  const parRegion = screen.queryByRole("region", {
    name: new RegExp(sentierId, "i"),
  });
  if (parRegion) return parRegion;

  const parItem = screen.queryByRole("listitem", {
    name: new RegExp(sentierId, "i"),
  });
  if (parItem) return parItem;

  const candidats = screen.getAllByText(new RegExp(`\\b${sentierId}\\b`));
  expect(candidats.length, `zone ${sentierId}`).toBeGreaterThan(0);
  const conteneur =
    candidats[0]!.closest("[data-sentier-id], li, article, section, tr") ??
    candidats[0]!.parentElement;
  expect(conteneur, `conteneur ${sentierId}`).toBeTruthy();
  return conteneur as HTMLElement;
}

function texteZone(zone: HTMLElement): string {
  return zone.textContent ?? "";
}

function aAlerteAdmin(texte: string, libelle: string): boolean {
  return sansAccents(texte).includes(sansAccents(libelle));
}

function aAlerteFermeture(texte: string): boolean {
  const t = sansAccents(texte);
  return t.includes("ferm") || t.includes("fermeture");
}

function estOuvert(texte: string): boolean {
  return sansAccents(texte).includes("ouvert");
}

function estFerme(texte: string): boolean {
  return sansAccents(texte).includes("ferm");
}

async function ouvrirTrajetConseille(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const action =
    screen.queryByRole("link", {
      name: /conseill|roche|d[eé]tail|voir/i,
    }) ??
    screen.queryByRole("button", {
      name: /conseill|roche|d[eé]tail|voir/i,
    }) ??
    screen.queryByTestId("ouvrir-trajet-conseille");
  expect(action, "action pour ouvrir le trajet conseillé").toBeTruthy();
  await user.click(action!);
  await waitFor(() => {
    expect(screen.getByText(new RegExp(ID_S4, "i"))).toBeTruthy();
  });
}

async function voirParcoursProche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const action =
    screen.queryByRole("button", {
      name: /voir ce parcours|parcours proche|afficher/i,
    }) ??
    screen.queryByRole("link", {
      name: /voir ce parcours|parcours proche/i,
    }) ??
    screen.queryByTestId("voir-parcours-proche");
  expect(action, "action « Voir ce parcours »").toBeTruthy();
  await user.click(action!);
  appliquerResultat(corpsParcoursProcheCommeChoisi());
  await waitFor(() => {
    expect(screen.getByText(new RegExp(ID_S8, "i"))).toBeTruthy();
  });
}

describe("CASE-TRAIL-75 — alertes affichées avec les trajets", () => {
  let ctrl: ControleFetch;

  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
    ctrl = { mode: "choisi_conseille" };
    installerFetch(ctrl);
    trailSearchStore.reinitialiser?.();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_75_alertes_affichees_avec_les_trajets", async () => {
    const user = userEvent.setup();

    // ——— Trajet choisi + conseillé ———
    monterEcran(corpsChoisiEtConseille());

    const z1 = zoneSentier(ID_S1);
    const z2 = zoneSentier(ID_S2);
    const t1 = texteZone(z1);
    const t2 = texteZone(z2);

    // S1 : les deux alertes admin, toujours ouvert.
    expect(aAlerteAdmin(t1, ALERTE_TRAVAUX)).toBe(true);
    expect(aAlerteAdmin(t1, ALERTE_CHUTE)).toBe(true);
    expect(estOuvert(t1)).toBe(true);
    expect(estFerme(t1)).toBe(false);

    // S2 : alerte de fermeture, aucune alerte admin.
    expect(aAlerteFermeture(t2)).toBe(true);
    expect(aAlerteAdmin(t2, ALERTE_TRAVAUX)).toBe(false);
    expect(aAlerteAdmin(t2, ALERTE_CHUTE)).toBe(false);
    expect(aAlerteAdmin(t2, ALERTE_EBOULEMENT)).toBe(false);
    expect(aAlerteAdmin(t2, ALERTE_ARBRE)).toBe(false);
    expect(estFerme(t2)).toBe(true);

    // Détail trajet conseillé (action écran ; éventuel second appel).
    await ouvrirTrajetConseille(user);
    const z4 = zoneSentier(ID_S4);
    const t4 = texteZone(z4);
    expect(aAlerteAdmin(t4, ALERTE_EBOULEMENT)).toBe(true);
    expect(estOuvert(t4)).toBe(true);
    expect(estFerme(t4)).toBe(false);

    // ——— Parcours proche (nouvelle recherche bloquée) ———
    ctrl.mode = "bloque_proche";
    cleanup();
    // Pas de rechargement applicatif complet : même store, nouveau rendu.
    monterEcran(corpsBloqueProche());

    // Avant « Voir ce parcours », les alertes S1/S4 ne doivent plus être là.
    expect(screen.queryByText(new RegExp(ALERTE_TRAVAUX, "i"))).toBeNull();
    expect(screen.queryByText(new RegExp(ALERTE_CHUTE, "i"))).toBeNull();
    expect(screen.queryByText(new RegExp(ALERTE_EBOULEMENT, "i"))).toBeNull();

    await voirParcoursProche(user);
    // Remonter après passage en trajet choisi (sans recharger l'app).
    cleanup();
    monterEcran(corpsParcoursProcheCommeChoisi());

    const z8 = zoneSentier(ID_S8);
    const t8 = texteZone(z8);
    expect(aAlerteAdmin(t8, ALERTE_ARBRE)).toBe(true);
    expect(estOuvert(t8)).toBe(true);
    expect(aAlerteAdmin(t8, ALERTE_TRAVAUX)).toBe(false);
    expect(aAlerteAdmin(t8, ALERTE_EBOULEMENT)).toBe(false);
    expect(screen.queryByText(new RegExp(ALERTE_TRAVAUX, "i"))).toBeNull();
    expect(screen.queryByText(new RegExp(ALERTE_CHUTE, "i"))).toBeNull();
    expect(screen.queryByText(new RegExp(ALERTE_EBOULEMENT, "i"))).toBeNull();

    // ——— Trajet sans alerte (S9) ———
    ctrl.mode = "sans_alerte";
    cleanup();
    monterEcran(corpsSansAlerte());

    const z9 = zoneSentier(ID_S9);
    const t9 = texteZone(z9);
    expect(estOuvert(t9)).toBe(true);
    expect(aAlerteAdmin(t9, ALERTE_TRAVAUX)).toBe(false);
    expect(aAlerteAdmin(t9, ALERTE_CHUTE)).toBe(false);
    expect(aAlerteAdmin(t9, ALERTE_EBOULEMENT)).toBe(false);
    expect(aAlerteAdmin(t9, ALERTE_ARBRE)).toBe(false);
    expect(screen.queryByText(new RegExp(ALERTE_ARBRE, "i"))).toBeNull();
    expect(screen.queryByText(new RegExp(ALERTE_TRAVAUX, "i"))).toBeNull();

    // Accessibilité textuelle (sans couleurs ni icônes) — déjà couverte.
    expect(within(z9).getByText(new RegExp(ID_S9, "i"))).toBeTruthy();
  });
});
