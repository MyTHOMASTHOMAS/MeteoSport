/**
 * CASE-TRAIL-60 — Verdicts des deux trajets visibles sur le même écran
 * (SPEC-TRAIL-07 AC-15 ; REQ-008, REQ-029 ; équipe ; P-10).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; viewport mobile 360 px.
 *
 * Frontière : calcul verdict → CALC-21 ; mention indicatif → CALC-24 ;
 * avertissement à risque → TRAIL-76 ; vigilance → TRAIL-58 / CALC-25 ;
 * messages absence → TRAIL-73 ; ajustement → TRAIL-72 ;
 * mise en page/couleurs/icônes hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 ; `AdvisedRoutePage` ← WEB-PG-009
 *   (`signature-web-src.md`)
 * - `AdvisedRouteCard` ← WEB-FT-016 ; `VerdictCard` ← WEB-FT-017 ;
 *   `ItinerarySummary` ← WEB-FT-013 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `useAdvisedRoute` ← WEB-HK-009 ;
 *   `trail.api` ← WEB-API-003 ; `trailSearchStore` ← WEB-STO-004
 *   (`signature-web-etat.md`)
 * - `TYPE_TRAJET_*` ← SHD-CST-004 ; schémas SHD-SCH-006/007
 *   (`signature-shared.md`)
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
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const FUSEAU_PROCESSUS = "UTC";
const LARGEUR_MOBILE_PX = 360;

const CHEMIN_RECHERCHE = "/api/trail/recherche";
const CHEMIN_CONSEILLE = "/api/trail/trajet-conseille";

const ID_S2 = "S2";
const ID_S4 = "S4";
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE = "Roche Écrite";

const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

type Verdict =
  | typeof VERDICT_FAVORABLE
  | typeof VERDICT_DEFAVORABLE
  | typeof VERDICT_A_RISQUE;

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  readonly verdictChoisi: Verdict;
  readonly verdictConseille: Verdict | null;
  readonly sentierDesactive: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

const ESSAIS: readonly Essai[] = Object.freeze([
  gelerProfond({
    n: 1 as const,
    verdictChoisi: VERDICT_A_RISQUE,
    verdictConseille: VERDICT_FAVORABLE,
    sentierDesactive: true,
  }),
  gelerProfond({
    n: 2 as const,
    verdictChoisi: VERDICT_A_RISQUE,
    verdictConseille: VERDICT_DEFAVORABLE,
    sentierDesactive: true,
  }),
  gelerProfond({
    n: 3 as const,
    verdictChoisi: VERDICT_A_RISQUE,
    verdictConseille: VERDICT_A_RISQUE,
    sentierDesactive: true,
  }),
  gelerProfond({
    n: 4 as const,
    verdictChoisi: VERDICT_FAVORABLE,
    verdictConseille: null,
    sentierDesactive: false,
  }),
  gelerProfond({
    n: 5 as const,
    verdictChoisi: VERDICT_DEFAVORABLE,
    verdictConseille: null,
    sentierDesactive: false,
  }),
]);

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

function libelleVerdict(verdict: Verdict): string {
  if (verdict === VERDICT_A_RISQUE) return "à risque";
  if (verdict === VERDICT_DEFAVORABLE) return "défavorable";
  return "favorable";
}

function motifVerdict(verdict: Verdict): RegExp {
  if (verdict === VERDICT_A_RISQUE) {
    return /[àa]\s*risque/i;
  }
  if (verdict === VERDICT_DEFAVORABLE) {
    return /d[eé]favorable/i;
  }
  return /favorable/i;
}

/** Réponse serveur simulée — Données / Gherkin (un essai). */
function corpsEssai(essai: Essai): unknown {
  const trajetChoisi = gelerProfond({
    id: "trajet-choisi-lpm",
    type: TYPE_TRAJET_CHOISI,
    nom: NOM_LPM,
    parcoursId: "la-possession-mafate",
    passages: gelerProfond([
      gelerProfond({
        sentierId: ID_S2,
        nom: ID_S2,
        etat: essai.sentierDesactive
          ? ETAT_SENTIER_FERME
          : ETAT_SENTIER_OUVERT,
        etatAffiche: essai.sentierDesactive ? "fermé" : "ouvert",
        desactive: essai.sentierDesactive,
      }),
    ]),
    verdict: essai.verdictChoisi,
    resultats: gelerProfond({
      verdict: essai.verdictChoisi,
      alertePrioritaire: null,
    }),
  });

  const trajetConseille =
    essai.verdictConseille == null
      ? null
      : gelerProfond({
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
            }),
          ]),
          verdict: essai.verdictConseille,
          resultats: gelerProfond({
            verdict: essai.verdictConseille,
            alertePrioritaire: null,
          }),
        });

  return gelerProfond({
    trajetChoisi,
    trajetConseille,
    resultats: gelerProfond({
      verdict: essai.verdictChoisi,
      alertePrioritaire: null,
    }),
    // Aucune alerte prioritaire — Données CASE
    alertes: gelerProfond([]),
  });
}

/** Détail conseillé (second appel éventuel) — même verdict. */
function corpsDetailConseille(verdict: Verdict): unknown {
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
        }),
      ]),
      verdict,
      resultats: gelerProfond({ verdict, alertePrioritaire: null }),
    }),
    resultats: gelerProfond({ verdict, alertePrioritaire: null }),
  });
}

let essaiCourant: Essai = ESSAIS[0]!;

function installerFetch(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      if (url.includes(CHEMIN_CONSEILLE)) {
        expect(essaiCourant.verdictConseille).not.toBeNull();
        return reponseJson(
          corpsDetailConseille(essaiCourant.verdictConseille!),
          200,
        );
      }
      if (url.includes(CHEMIN_RECHERCHE)) {
        return reponseJson(corpsEssai(essaiCourant), 200);
      }
      return reponseJson({ ok: true }, 200);
    }),
  );
}

function fixerViewportMobile(): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: LARGEUR_MOBILE_PX,
  });
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    get: () => LARGEUR_MOBILE_PX,
  });
  window.dispatchEvent(new Event("resize"));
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
    />,
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Zone propre au trajet choisi (pas le bloc conseillé).
 */
function zoneTrajetChoisi(): HTMLElement {
  const parTestId =
    screen.queryByTestId("trajet-choisi") ??
    screen.queryByTestId("verdict-trajet-choisi") ??
    screen.queryByTestId("itineraire-choisi");
  if (parTestId) return parTestId;

  const parRegion =
    screen.queryByRole("region", {
      name: /trajet\s+choisi|possession|mafate/i,
    }) ??
    screen.queryByRole("article", {
      name: /trajet\s+choisi|possession|mafate/i,
    });
  if (parRegion) return parRegion;

  const titre =
    screen.queryByText(/trajet\s+choisi/i) ??
    screen.queryByText(new RegExp(NOM_LPM, "i"));
  expect(titre, "titre trajet choisi").toBeTruthy();
  const conteneur =
    titre!.closest("article, section, [data-trajet], [data-testid]") ??
    titre!.parentElement;
  expect(conteneur, "zone trajet choisi").toBeTruthy();
  return conteneur as HTMLElement;
}

/**
 * Bloc « Trajet conseillé » sur l'écran du trajet choisi (P-10).
 */
function zoneBlocConseille(): HTMLElement | null {
  const parTestId =
    screen.queryByTestId("trajet-conseille") ??
    screen.queryByTestId("advised-route-card") ??
    screen.queryByTestId("bloc-trajet-conseille") ??
    screen.queryByTestId("verdict-trajet-conseille");
  if (parTestId) return parTestId;

  const parRegion =
    screen.queryByRole("region", { name: /trajet\s+conseill/i }) ??
    screen.queryByRole("article", { name: /trajet\s+conseill|roche/i });
  if (parRegion) return parRegion;

  const titre = screen.queryByText(/trajet\s+conseill/i);
  if (!titre) return null;
  const conteneur =
    titre.closest("article, section, [data-trajet], [data-testid]") ??
    titre.parentElement;
  return (conteneur as HTMLElement) ?? null;
}

function texteZone(zone: HTMLElement): string {
  return zone.textContent ?? "";
}

function contientVerdict(texte: string, verdict: Verdict): boolean {
  const t = sansAccents(texte);
  if (verdict === VERDICT_A_RISQUE) {
    return t.includes("a risque") || t.includes("arisque");
  }
  if (verdict === VERDICT_DEFAVORABLE) {
    return t.includes("defavorable");
  }
  // « favorable » sans être « défavorable »
  return (
    t.includes("favorable") &&
    !t.includes("defavorable") &&
    !t.includes("a risque")
  );
}

function compterOccurrencesVerdict(
  texte: string,
  verdict: Verdict,
): number {
  const t = sansAccents(texte);
  if (verdict === VERDICT_A_RISQUE) {
    const m = t.match(/a\s*risque/g);
    return m?.length ?? 0;
  }
  if (verdict === VERDICT_DEFAVORABLE) {
    const m = t.match(/defavorable/g);
    return m?.length ?? 0;
  }
  // Compter « favorable » hors « défavorable »
  const sansDef = t.replace(/defavorable/g, "");
  const m = sansDef.match(/favorable/g);
  return m?.length ?? 0;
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
  expect(action, "action pour ouvrir le détail du trajet conseillé").toBeTruthy();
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
    screen.queryByRole("region", {
      name: /conseill|roche/i,
    }) ??
    screen.queryByRole("article", {
      name: /conseill|roche/i,
    }) ??
    zoneBlocConseille();
  expect(detail, "écran / zone détail trajet conseillé").toBeTruthy();
  return detail as HTMLElement;
}

describe("CASE-TRAIL-60 — verdicts des deux trajets visibles", () => {
  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
    fixerViewportMobile();
    expect(window.innerWidth).toBe(LARGEUR_MOBILE_PX);
    installerFetch();
    trailSearchStore.reinitialiser?.();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_60_verdicts_des_deux_trajets_visibles", async () => {
    const user = userEvent.setup();

    // Essais 1 et 2 : verdicts différents (repérer une inversion)
    expect(ESSAIS[0]!.verdictConseille).not.toBe(ESSAIS[0]!.verdictChoisi);
    expect(ESSAIS[1]!.verdictConseille).not.toBe(ESSAIS[1]!.verdictChoisi);
    expect(ESSAIS[0]!.verdictConseille).not.toBe(ESSAIS[1]!.verdictConseille);
    // Essai 3 : mêmes verdicts (apparaissent deux fois)
    expect(ESSAIS[2]!.verdictChoisi).toBe(ESSAIS[2]!.verdictConseille);

    const comptesAttendus = [2, 2, 2, 1, 1];

    for (const essai of ESSAIS) {
      essaiCourant = essai;
      cleanup();
      trailSearchStore.reinitialiser?.();

      const corps = corpsEssai(essai);
      monterEcran(corps);

      // ——— Verdict du trajet choisi, dans sa zone ———
      const zoneChoisi = zoneTrajetChoisi();
      const texteChoisi = texteZone(zoneChoisi);
      expect(
        contientVerdict(texteChoisi, essai.verdictChoisi),
        `essai ${essai.n} : verdict choisi « ${libelleVerdict(essai.verdictChoisi)} » (texte)`,
      ).toBe(true);
      // Texte lisible sans couleurs / icônes
      expect(texteChoisi.length).toBeGreaterThan(0);

      if (essai.verdictConseille != null) {
        // Bloc « Trajet conseillé » visible sans changer d'onglet (P-10)
        const bloc = zoneBlocConseille();
        expect(
          bloc,
          `essai ${essai.n} : bloc Trajet conseillé présent`,
        ).toBeTruthy();

        const texteBloc = texteZone(bloc!);
        expect(
          sansAccents(texteBloc).includes("roche") ||
            sansAccents(texteBloc).includes(
              sansAccents(NOM_ROCHE),
            ),
          `essai ${essai.n} : « Roche Écrite » dans le bloc`,
        ).toBe(true);
        expect(
          contientVerdict(texteBloc, essai.verdictConseille),
          `essai ${essai.n} : verdict conseillé « ${libelleVerdict(essai.verdictConseille)} »`,
        ).toBe(true);

        // Les deux verdicts visibles avant tout changement d'onglet
        const texteEcran = document.body.textContent ?? "";
        expect(
          contientVerdict(texteEcran, essai.verdictChoisi),
          `essai ${essai.n} : verdict choisi visible à l'écran`,
        ).toBe(true);
        expect(
          contientVerdict(texteEcran, essai.verdictConseille),
          `essai ${essai.n} : verdict conseillé visible à l'écran`,
        ).toBe(true);

        // Essai 3 : même verdict deux fois (choisi + conseillé)
        if (essai.n === 3) {
          expect(
            compterOccurrencesVerdict(texteEcran, VERDICT_A_RISQUE),
            "essai 3 : « à risque » apparaît deux fois",
          ).toBeGreaterThanOrEqual(2);
        }

        // Essais 1–2 : verdicts différents — chaque zone porte le sien
        if (essai.n === 1 || essai.n === 2) {
          expect(
            contientVerdict(texteChoisi, essai.verdictConseille!),
            `essai ${essai.n} : verdict conseillé absent de la zone choisi`,
          ).toBe(false);
          expect(
            contientVerdict(texteBloc, essai.verdictChoisi),
            `essai ${essai.n} : verdict choisi absent du bloc conseillé`,
          ).toBe(false);
        }

        expect(comptesAttendus[essai.n - 1]).toBe(2);

        // Ouvrir le détail du trajet conseillé (comme l'utilisateur)
        const detail = await ouvrirDetailConseille(user);
        expect(
          contientVerdict(texteZone(detail), essai.verdictConseille),
          `essai ${essai.n} : verdict Roche Écrite dans le détail`,
        ).toBe(true);
        expect(
          within(detail).queryByText(motifVerdict(essai.verdictConseille)) ??
            contientVerdict(texteZone(detail), essai.verdictConseille),
        ).toBeTruthy();
      } else {
        // Essais 4 et 5 : absence du bloc, pas seulement du verdict
        expect(
          zoneBlocConseille(),
          `essai ${essai.n} : aucun bloc Trajet conseillé`,
        ).toBeNull();
        expect(
          screen.queryByText(/trajet\s+conseill/i),
          `essai ${essai.n} : pas de titre Trajet conseillé`,
        ).toBeNull();
        expect(
          screen.queryByText(new RegExp(NOM_ROCHE, "i")),
          `essai ${essai.n} : pas de Roche Écrite`,
        ).toBeNull();
        expect(comptesAttendus[essai.n - 1]).toBe(1);
      }
    }
  });
});
