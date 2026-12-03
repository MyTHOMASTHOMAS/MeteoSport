/**
 * CASE-TRAIL-72 — Ajustement possible pour le trajet choisi seulement
 * (SPEC-TRAIL-07 ; décision du 26/11/2026 sur l'ajustement ; REQ-008).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC.
 *
 * Frontière : ajustement choisi → TRAIL-09/63 ; validation → GPX-01 ;
 * verdicts → TRAIL-60 ; mise en page / noms exacts hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 ; `AdvisedRoutePage` ← WEB-PG-009
 *   (`signature-web-src.md`)
 * - `ItinerarySummary` ← WEB-FT-013 ; `AdvisedRouteCard` ← WEB-FT-016 ;
 *   `GpxExportPanel` ← WEB-FT-029 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `useAdvisedRoute` ← WEB-HK-009 ;
 *   `useGpxExport` ← WEB-HK-015 ; `trail.api` ← WEB-API-003 ;
 *   `trailSearchStore` ← WEB-STO-004 (`signature-web-etat.md`)
 * - `TYPE_TRAJET_*`, `ETAT_SENTIER_*` ← SHD-CST-004
 *   (`signature-shared.md`)
 * - `POST /api/trail/recherche|trajet-conseille|ajustement` ← SRV-CTL-004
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
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const FUSEAU_PROCESSUS = "UTC";

const CHEMIN_RECHERCHE = "/api/trail/recherche";
const CHEMIN_CONSEILLE = "/api/trail/trajet-conseille";
const CHEMIN_AJUSTEMENT = "/api/trail/ajustement";
const CHEMIN_GPX = "/api/gpx";

const ID_S2 = "S2";
const ID_S4 = "S4";
/** Remplacements possibles — Données CASE (action pas absente faute de choix). */
const ID_S2_ALT = "S2-alt";
const ID_S4_ALT = "S4-alt";

const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE = "Roche Écrite";

const VERDICT_A_RISQUE = "a_risque";
const VERDICT_FAVORABLE = "favorable";

type AppelHttp = {
  readonly url: string;
  readonly method: string;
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

/** Réponse simulée — Données CASE (deux trajets + remplacements). */
function corpsPrincipal(): unknown {
  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: "trajet-choisi-lpm",
      type: TYPE_TRAJET_CHOISI,
      nom: NOM_LPM,
      parcoursId: "la-possession-mafate",
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S2,
          nom: ID_S2,
          etat: ETAT_SENTIER_FERME,
          etatAffiche: "fermé",
          desactive: true,
          remplacementsPossibles: gelerProfond([
            gelerProfond({ sentierId: ID_S2_ALT, nom: ID_S2_ALT }),
          ]),
        }),
      ]),
      verdict: VERDICT_A_RISQUE,
      resultats: gelerProfond({ verdict: VERDICT_A_RISQUE }),
      ajustable: true,
    }),
    trajetConseille: gelerProfond({
      id: "trajet-conseille-re",
      type: TYPE_TRAJET_CONSEILLE,
      nom: NOM_ROCHE,
      parcoursId: "roche-ecrite",
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S4,
          nom: ID_S4,
          etat: ETAT_SENTIER_OUVERT,
          etatAffiche: "ouvert",
          desactive: false,
          remplacementsPossibles: gelerProfond([
            gelerProfond({ sentierId: ID_S4_ALT, nom: ID_S4_ALT }),
          ]),
        }),
      ]),
      verdict: VERDICT_FAVORABLE,
      resultats: gelerProfond({ verdict: VERDICT_FAVORABLE }),
      // Pas ajustable en v1 — décision équipe
      ajustable: false,
    }),
    remplacementsPossibles: gelerProfond({
      [ID_S2]: gelerProfond([ID_S2_ALT]),
      [ID_S4]: gelerProfond([ID_S4_ALT]),
    }),
    resultats: gelerProfond({ verdict: VERDICT_A_RISQUE }),
    // Aucune validation GPX avant le test — Données CASE
    traceValide: null,
    gpxValide: false,
  });
}

function corpsDetailConseille(): unknown {
  return gelerProfond({
    trajetConseille: gelerProfond({
      id: "trajet-conseille-re-detail",
      type: TYPE_TRAJET_CONSEILLE,
      nom: NOM_ROCHE,
      parcoursId: "roche-ecrite",
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S4,
          nom: ID_S4,
          etat: ETAT_SENTIER_OUVERT,
          remplacementsPossibles: gelerProfond([
            gelerProfond({ sentierId: ID_S4_ALT, nom: ID_S4_ALT }),
          ]),
        }),
      ]),
      verdict: VERDICT_FAVORABLE,
      resultats: gelerProfond({ verdict: VERDICT_FAVORABLE }),
      ajustable: false,
    }),
    remplacementsPossibles: gelerProfond({
      [ID_S4]: gelerProfond([ID_S4_ALT]),
    }),
    resultats: gelerProfond({ verdict: VERDICT_FAVORABLE }),
  });
}

const appels: AppelHttp[] = [];

function installerFetch(): void {
  appels.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL, init?: RequestInit) => {
      const url = urlDepuisEntree(entree);
      const method = (init?.method ?? "GET").toUpperCase();
      appels.push(gelerProfond({ url, method }));

      if (url.includes(CHEMIN_AJUSTEMENT)) {
        // Ne doit jamais être appelé dans ce CASE
        return reponseJson(
          gelerProfond({ accepte: false, message: "ajustement inattendu" }),
          400,
        );
      }
      if (url.includes(CHEMIN_CONSEILLE)) {
        return reponseJson(corpsDetailConseille(), 200);
      }
      if (url.includes(CHEMIN_RECHERCHE)) {
        return reponseJson(corpsPrincipal(), 200);
      }
      if (url.includes(CHEMIN_GPX)) {
        return reponseJson(gelerProfond({ ok: true }), 200);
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

function monterEcranChoisi(corps: unknown = corpsPrincipal()): void {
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
    />,
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

const MOTIF_AJUSTER =
  /ajuster|remplacer|modifier\s+le\s+trajet|ajustement/i;

function trouverActionAjustement(
  racine: HTMLElement | Document = document,
): HTMLElement | null {
  const scope =
    racine === document
      ? screen
      : within(racine as HTMLElement);

  const candidats = [
    scope.queryByRole("button", { name: MOTIF_AJUSTER }),
    scope.queryByRole("menuitem", { name: MOTIF_AJUSTER }),
    scope.queryByRole("link", { name: MOTIF_AJUSTER }),
    scope.queryByLabelText(MOTIF_AJUSTER),
    scope.queryByTestId("ajuster-trajet"),
    scope.queryByTestId("action-ajustement"),
  ];

  for (const c of candidats) {
    if (c) return c;
  }

  // Boutons désactivés / menus (revue CASE)
  const tousBoutons = scope.queryAllByRole("button");
  for (const b of tousBoutons) {
    const nom = sansAccents(
      `${b.textContent ?? ""} ${b.getAttribute("aria-label") ?? ""} ${b.getAttribute("title") ?? ""}`,
    );
    if (
      nom.includes("ajust") ||
      nom.includes("remplac") ||
      nom.includes("modifier le trajet")
    ) {
      return b;
    }
  }

  const menus = scope.queryAllByRole("menuitem");
  for (const m of menus) {
    if (MOTIF_AJUSTER.test(m.textContent ?? "")) return m;
  }

  return null;
}

function trouverActionValidation(
  racine: HTMLElement | Document = document,
): HTMLElement | null {
  const scope =
    racine === document
      ? screen
      : within(racine as HTMLElement);

  return (
    scope.queryByRole("button", {
      name: /valider|exporter\s+le\s+trac[eé]|export\s*gpx|t[eé]l[eé]charger/i,
    }) ??
    scope.queryByRole("link", {
      name: /valider|exporter|gpx/i,
    }) ??
    scope.queryByTestId("valider-trajet") ??
    scope.queryByTestId("gpx-export") ??
    scope.queryByTestId("action-validation")
  );
}

async function ouvrirMenus(
  user: ReturnType<typeof userEvent.setup>,
  racine: HTMLElement,
): Promise<void> {
  const boutonsMenu = within(racine).queryAllByRole("button", {
    name: /menu|plus|actions|options|\.\.\./i,
  });
  for (const b of boutonsMenu) {
    await user.click(b);
  }
}

async function ouvrirDetailConseille(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  const action =
    screen.queryByRole("link", {
      name: /conseill|roche|d[eé]tail|voir/i,
    }) ??
    screen.queryByRole("button", {
      name: /conseill|roche|d[eé]tail|voir/i,
    }) ??
    screen.queryByTestId("ouvrir-trajet-conseille") ??
    screen.queryByTestId("detail-trajet-conseille");
  expect(action, "ouvrir le détail du trajet conseillé").toBeTruthy();
  await user.click(action!);

  await waitFor(() => {
    expect(
      screen.getByText(new RegExp(NOM_ROCHE, "i")) ??
        screen.getByText(new RegExp(ID_S4, "i")),
    ).toBeTruthy();
  });

  const detail =
    screen.queryByTestId("detail-trajet-conseille") ??
    screen.queryByTestId("advised-route-page") ??
    screen.queryByRole("region", { name: /conseill|roche/i }) ??
    screen.queryByRole("article", { name: /conseill|roche/i }) ??
    document.body;
  return detail as HTMLElement;
}

async function revenirAuTrajetChoisi(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const retour =
    screen.queryByRole("button", {
      name: /retour|trajet\s+choisi|possession|mafate|fermer/i,
    }) ??
    screen.queryByRole("link", {
      name: /retour|trajet\s+choisi|possession|mafate/i,
    }) ??
    screen.queryByTestId("retour-trajet-choisi") ??
    screen.queryByTestId("fermer-detail-conseille");

  if (retour) {
    await user.click(retour);
  } else {
    // Re-rendre l'écran du trajet choisi (navigation utilisateur)
    cleanup();
    monterEcranChoisi(corpsPrincipal());
  }

  await waitFor(() => {
    expect(
      screen.getByText(new RegExp(NOM_LPM, "i")) ??
        screen.getByText(new RegExp(ID_S2, "i")),
    ).toBeTruthy();
  });
}

function nombreAppelsAjustement(): number {
  return appels.filter(
    (a) =>
      a.url.includes(CHEMIN_AJUSTEMENT) &&
      (a.method === "POST" || a.method === "PUT" || a.method === "PATCH"),
  ).length;
}

describe("CASE-TRAIL-72 — ajustement du trajet choisi seulement", () => {
  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
    installerFetch();
    trailSearchStore.reinitialiser?.();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_72_ajustement_du_trajet_choisi_seulement", async () => {
    const user = userEvent.setup();
    const corps = corpsPrincipal();

    // Remplacements possibles pour S2 et S4 (revue CASE)
    const remplacements = (corps as {
      remplacementsPossibles: Record<string, unknown>;
    }).remplacementsPossibles;
    expect(remplacements[ID_S2]).toBeTruthy();
    expect(remplacements[ID_S4]).toBeTruthy();

    // ——— Écran 1 : trajet choisi ———
    monterEcranChoisi(corps);
    const ajusterDebut = trouverActionAjustement();
    expect(
      ajusterDebut,
      "écran trajet choisi : action d'ajustement disponible",
    ).toBeTruthy();
    expect(ajusterDebut!.hasAttribute("disabled")).toBe(false);

    // ——— Écran 2 : détail trajet conseillé ———
    const detail = await ouvrirDetailConseille(user);
    await ouvrirMenus(user, detail);

    const ajusterConseille = trouverActionAjustement(detail);
    // Aussi chercher dans tout le document (menus portail)
    const ajusterGlobal = trouverActionAjustement(document);
    const dansDetailConseille =
      ajusterConseille != null ||
      (ajusterGlobal != null &&
        (detail.contains(ajusterGlobal) ||
          sansAccents(ajusterGlobal.textContent ?? "").includes("roche") ||
          sansAccents(
            ajusterGlobal.getAttribute("aria-label") ?? "",
          ).includes("conseill")));

    expect(
      dansDetailConseille ? ajusterConseille ?? ajusterGlobal : null,
      "détail Roche Écrite : aucune action d'ajustement (y compris désactivée / menu)",
    ).toBeNull();

    // Validation disponible pour Roche Écrite
    const valider = trouverActionValidation(detail) ??
      trouverActionValidation(document);
    expect(
      valider,
      "détail Roche Écrite : action de validation disponible",
    ).toBeTruthy();

    const contexteValidation = sansAccents(
      `${valider!.textContent ?? ""} ${document.body.textContent ?? ""}`,
    );
    expect(
      contexteValidation.includes("roche") ||
        contexteValidation.includes(sansAccents(NOM_ROCHE)) ||
        contexteValidation.includes("s4") ||
        contexteValidation.includes("conseill"),
      "validation concerne Roche Écrite",
    ).toBe(true);

    // ——— Écran 3 : retour au trajet choisi ———
    await revenirAuTrajetChoisi(user);
    const ajusterRetour = trouverActionAjustement();
    expect(
      ajusterRetour,
      "retour trajet choisi : action d'ajustement de nouveau disponible",
    ).toBeTruthy();
    expect(ajusterRetour!.hasAttribute("disabled")).toBe(false);

    // Aucune demande d'ajustement envoyée
    expect(
      nombreAppelsAjustement(),
      "aucune demande d'ajustement envoyée",
    ).toBe(0);

    // Compteurs attendus (Résultat attendu)
    // 2 écrans avec ajustement (début + retour) ; 0 sur conseillé ; 1 validation
    expect(ajusterDebut).toBeTruthy();
    expect(ajusterRetour).toBeTruthy();
    expect(valider).toBeTruthy();
  });
});
