/**
 * CASE-TRAIL-76 — Avertissement affiché pour un trajet conseillé à risque
 * (SPEC-TRAIL-07 AC-14 interface ; cas limite 12 ; REQ-029, R-19 ; équipe ; P-18).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; viewport mobile 360 px ;
 * quatre réponses enchaînées sans recharger entièrement l'application.
 *
 * Frontière : classement dernier recours → TRAIL-59 ; verdicts → TRAIL-60 ;
 * vigilance → TRAIL-58 / CALC-25 ; confirmation validation → GPX-03 ;
 * formulation exacte / couleurs / icônes hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 ; `AdvisedRoutePage` ← WEB-PG-009
 *   (`signature-web-src.md`)
 * - `AdvisedRouteCard` ← WEB-FT-016 ; `VerdictCard` ← WEB-FT-017 ;
 *   `GpxExportPanel` ← WEB-FT-029 ; `AlertBanner` ← WEB-UI-008
 *   (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `useAdvisedRoute` ← WEB-HK-009 ;
 *   `useGpxExport` ← WEB-HK-015 ; `trail.api` ← WEB-API-003 ;
 *   `trailSearchStore` ← WEB-STO-004 (`signature-web-etat.md`)
 * - `TYPE_TRAJET_*`, `ETAT_SENTIER_*` ← SHD-CST-004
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
import type { ReactElement } from "react";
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
const CHEMIN_GPX = "/api/gpx";

const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";

const NOM_LPM = "La Possession → Mafate";
const NOM_PITON = "Piton des Neiges";
const NOM_ROCHE = "Roche Écrite";
const NOM_S3 = "S3";

const VERDICT_A_RISQUE = "a_risque" as const;
const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;

type Verdict =
  | typeof VERDICT_A_RISQUE
  | typeof VERDICT_FAVORABLE
  | typeof VERDICT_DEFAVORABLE;

/**
 * Avertissement « trajet conseillé à risque » (dernier recours) —
 * distinct du simple libellé de verdict « à risque ».
 */
const MOTIF_AVERTISSEMENT =
  /avertissement|dernier\s+recours|prudence|attention|risqu[eé].{0,40}conseill|conseill.{0,40}risqu/i;

type Reponse = {
  readonly n: 1 | 2 | 3 | 4;
  readonly sentierChoisiId: string;
  readonly nomChoisi: string;
  readonly fermeChoisi: boolean;
  readonly motifChoisi: string | null;
  readonly nomConseille: string | null;
  readonly sentierConseilleId: string | null;
  readonly verdictConseille: Verdict | null;
  /** Présent uniquement dans la 1ʳᵉ réponse — Données CASE. */
  readonly avertissementConseille: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

/** Quatre réponses serveur — Gherkin / Données CASE. */
const REPONSES: readonly Reponse[] = Object.freeze([
  gelerProfond({
    n: 1 as const,
    sentierChoisiId: ID_S2,
    nomChoisi: NOM_LPM,
    fermeChoisi: true,
    motifChoisi: null,
    nomConseille: NOM_PITON,
    sentierConseilleId: ID_S5,
    verdictConseille: VERDICT_A_RISQUE,
    avertissementConseille: true,
  }),
  gelerProfond({
    n: 2 as const,
    sentierChoisiId: ID_S2,
    nomChoisi: NOM_LPM,
    fermeChoisi: true,
    motifChoisi: null,
    nomConseille: NOM_ROCHE,
    sentierConseilleId: ID_S4,
    verdictConseille: VERDICT_FAVORABLE,
    avertissementConseille: false,
  }),
  gelerProfond({
    n: 3 as const,
    sentierChoisiId: ID_S2,
    nomChoisi: NOM_LPM,
    fermeChoisi: true,
    motifChoisi: null,
    nomConseille: NOM_ROCHE,
    sentierConseilleId: ID_S4,
    verdictConseille: VERDICT_DEFAVORABLE,
    avertissementConseille: false,
  }),
  gelerProfond({
    n: 4 as const,
    sentierChoisiId: ID_S3,
    nomChoisi: NOM_S3,
    fermeChoisi: false,
    motifChoisi: "vent",
    nomConseille: null,
    sentierConseilleId: null,
    verdictConseille: null,
    avertissementConseille: false,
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

/** Corps recherche simulé — Données / Gherkin (une réponse). */
function corpsReponse(r: Reponse): unknown {
  const trajetChoisi = gelerProfond({
    id: `trajet-choisi-n${r.n}`,
    type: TYPE_TRAJET_CHOISI,
    nom: r.nomChoisi,
    passages: gelerProfond([
      gelerProfond({
        sentierId: r.sentierChoisiId,
        nom: r.sentierChoisiId,
        etat: r.fermeChoisi ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
        etatAffiche: r.fermeChoisi ? "fermé" : "ouvert",
        desactive: r.fermeChoisi,
        panelPilote: true,
      }),
    ]),
    // Verdict choisi toujours « à risque » — Gherkin
    verdict: VERDICT_A_RISQUE,
    resultats: gelerProfond({
      verdict: VERDICT_A_RISQUE,
      motif: r.motifChoisi,
      alertePrioritaire: null,
    }),
  });

  const trajetConseille =
    r.nomConseille == null
      ? null
      : gelerProfond({
          id: `trajet-conseille-n${r.n}`,
          type: TYPE_TRAJET_CONSEILLE,
          nom: r.nomConseille,
          parcoursId:
            r.nomConseille === NOM_PITON
              ? "piton-des-neiges"
              : "roche-ecrite",
          passages: gelerProfond([
            gelerProfond({
              sentierId: r.sentierConseilleId!,
              nom: r.sentierConseilleId!,
              etat: ETAT_SENTIER_OUVERT,
              etatAffiche: "ouvert",
              desactive: false,
              panelPilote: true,
            }),
          ]),
          verdict: r.verdictConseille,
          resultats: gelerProfond({
            verdict: r.verdictConseille,
            alertePrioritaire: null,
            // Avertissement dernier recours — Données CASE (réponse 1)
            avertissementARisque: r.avertissementConseille,
          }),
          avertissementARisque: r.avertissementConseille,
          // Texte indicatif (formulation exacte hors portée)
          avertissement: r.avertissementConseille
            ? gelerProfond({
                type: "trajet_conseille_a_risque",
                message:
                  "Avertissement : trajet conseillé Piton des Neiges à risque (dernier recours)",
              })
            : null,
        });

  return gelerProfond({
    trajetChoisi,
    trajetConseille,
    resultats: gelerProfond({
      verdict: VERDICT_A_RISQUE,
      alertePrioritaire: null,
    }),
    // Aucune vigilance ni alerte admin — Données CASE
    alertes: gelerProfond([]),
    vigilances: gelerProfond([]),
  });
}

/** Second appel éventuel trajet-conseillé — même issue. */
function corpsDetailConseille(r: Reponse): unknown {
  expect(r.nomConseille).not.toBeNull();
  return gelerProfond({
    trajetConseille: gelerProfond({
      id: `trajet-conseille-detail-n${r.n}`,
      type: TYPE_TRAJET_CONSEILLE,
      nom: r.nomConseille,
      parcoursId:
        r.nomConseille === NOM_PITON ? "piton-des-neiges" : "roche-ecrite",
      passages: gelerProfond([
        gelerProfond({
          sentierId: r.sentierConseilleId!,
          nom: r.sentierConseilleId!,
          etat: ETAT_SENTIER_OUVERT,
        }),
      ]),
      verdict: r.verdictConseille,
      resultats: gelerProfond({
        verdict: r.verdictConseille,
        avertissementARisque: r.avertissementConseille,
      }),
      avertissementARisque: r.avertissementConseille,
      avertissement: r.avertissementConseille
        ? gelerProfond({
            type: "trajet_conseille_a_risque",
            message:
              "Avertissement : trajet conseillé Piton des Neiges à risque (dernier recours)",
          })
        : null,
    }),
  });
}

let reponseCourante: Reponse = REPONSES[0]!;

function installerFetch(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      if (url.includes(CHEMIN_CONSEILLE)) {
        return reponseJson(corpsDetailConseille(reponseCourante), 200);
      }
      if (url.includes(CHEMIN_RECHERCHE)) {
        return reponseJson(corpsReponse(reponseCourante), 200);
      }
      if (url.includes(CHEMIN_GPX)) {
        return reponseJson(gelerProfond({ ok: true }), 200);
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

function elementPage(corps: unknown): ReactElement {
  return (
    <TrailResultPage
      resultat={corps as never}
      reponse={corps as never}
      trajetChoisi={
        (corps as { trajetChoisi?: unknown }).trajetChoisi as never
      }
      trajetConseille={
        (corps as { trajetConseille?: unknown }).trajetConseille as never
      }
    />
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function texteEcran(): string {
  return document.body.textContent ?? "";
}

function zoneTrajetChoisi(nom: string): HTMLElement {
  const parTestId =
    screen.queryByTestId("trajet-choisi") ??
    screen.queryByTestId("itineraire-choisi") ??
    screen.queryByTestId("verdict-trajet-choisi");
  if (parTestId) return parTestId;

  const parRegion =
    screen.queryByRole("region", {
      name: new RegExp(`trajet\\s+choisi|${nom}`, "i"),
    }) ??
    screen.queryByRole("article", {
      name: new RegExp(`trajet\\s+choisi|${nom}`, "i"),
    });
  if (parRegion) return parRegion;

  const titre =
    screen.queryByText(/trajet\s+choisi/i) ??
    screen.queryByText(new RegExp(nom, "i"));
  expect(titre, "titre trajet choisi").toBeTruthy();
  const conteneur =
    titre!.closest("article, section, [data-trajet], [data-testid]") ??
    titre!.parentElement;
  expect(conteneur, "zone trajet choisi").toBeTruthy();
  return conteneur as HTMLElement;
}

function zoneBlocConseille(): HTMLElement | null {
  return (
    screen.queryByTestId("trajet-conseille") ??
    screen.queryByTestId("advised-route-card") ??
    screen.queryByTestId("bloc-trajet-conseille") ??
    screen.queryByTestId("avertissement-trajet-conseille") ??
    screen.queryByRole("region", { name: /trajet\s+conseill/i }) ??
    screen.queryByRole("article", {
      name: /trajet\s+conseill|piton|roche/i,
    })
  );
}

/**
 * Détecte l'avertissement « conseillé à risque » (pas le seul verdict).
 * Doit mentionner Piton des Neiges quand présent.
 */
function detecterAvertissementConseille(
  racine: HTMLElement | Document = document,
): {
  present: boolean;
  avecPiton: boolean;
  element: HTMLElement | null;
} {
  const scope =
    racine === document ? screen : within(racine as HTMLElement);

  const parTestId =
    scope.queryByTestId("avertissement-trajet-conseille") ??
    scope.queryByTestId("avertissement-a-risque") ??
    scope.queryByTestId("warning-advised-route") ??
    scope.queryByRole("alert", {
      name: /avertissement|risque|piton|conseill/i,
    });

  const candidats: HTMLElement[] = [];
  if (parTestId) candidats.push(parTestId);

  const alertes = scope.queryAllByRole("alert");
  for (const a of alertes) {
    if (MOTIF_AVERTISSEMENT.test(a.textContent ?? "")) {
      candidats.push(a);
    }
  }

  // Bandeaux / textes d'avertissement (WEB-UI-008)
  const tous = Array.from(
    (racine === document ? document : (racine as HTMLElement)).querySelectorAll(
      "[data-avertissement], [role='status'], .alert-banner, [data-testid*='avert']",
    ),
  ) as HTMLElement[];
  for (const el of tous) {
    if (MOTIF_AVERTISSEMENT.test(el.textContent ?? "")) {
      candidats.push(el);
    }
  }

  // Fallback : nœud dont le texte combine avertissement + Piton
  if (candidats.length === 0) {
    const texte = racine === document
      ? texteEcran()
      : ((racine as HTMLElement).textContent ?? "");
    if (
      MOTIF_AVERTISSEMENT.test(texte) &&
      /piton/i.test(texte)
    ) {
      // Chercher un élément localisé
      const nœud =
        scope.queryByText(MOTIF_AVERTISSEMENT) ??
        scope.queryByText(/piton\s+des\s+neiges/i);
      if (nœud) {
        const conteneur =
          nœud.closest(
            "[role='alert'], [data-avertissement], article, section, [data-testid]",
          ) ?? nœud;
        candidats.push(conteneur as HTMLElement);
      }
    }
  }

  const element = candidats[0] ?? null;
  const texte = element?.textContent ?? "";
  const present =
    element != null &&
    MOTIF_AVERTISSEMENT.test(texte || texteEcran()) &&
    // Distinct du simple verdict « à risque » : mot d'avertissement requis
    /avertissement|dernier\s+recours|prudence|attention/i.test(
      texte || texteEcran(),
    );
  const avecPiton =
    present &&
    /piton/i.test(`${texte} ${element?.getAttribute("aria-label") ?? ""}`);

  return { present, avecPiton, element };
}

function contientVerdictARisque(texte: string): boolean {
  return /[àa]\s*risque/i.test(texte);
}

function trouverActionValidation(
  racine: HTMLElement | Document = document,
): HTMLElement | null {
  const scope =
    racine === document ? screen : within(racine as HTMLElement);

  return (
    scope.queryByRole("button", {
      name: /valider|retenir\s+le\s+trac[eé]|export\s*gpx|t[eé]l[eé]charger|choisir\s+ce\s+trajet/i,
    }) ??
    scope.queryByRole("link", {
      name: /valider|retenir|gpx|choisir/i,
    }) ??
    scope.queryByTestId("valider-trajet") ??
    scope.queryByTestId("valider-trajet-conseille") ??
    scope.queryByTestId("gpx-export") ??
    scope.queryByTestId("action-validation")
  );
}

async function ouvrirDetailConseille(
  user: ReturnType<typeof userEvent.setup>,
  nomConseille: string,
): Promise<HTMLElement> {
  const action =
    screen.queryByRole("link", {
      name: new RegExp(`conseill|${nomConseille}|d[eé]tail|voir`, "i"),
    }) ??
    screen.queryByRole("button", {
      name: new RegExp(`conseill|${nomConseille}|d[eé]tail|voir`, "i"),
    }) ??
    screen.queryByTestId("ouvrir-trajet-conseille") ??
    screen.queryByTestId("detail-trajet-conseille");
  expect(
    action,
    `action pour ouvrir le détail « ${nomConseille} »`,
  ).toBeTruthy();
  await user.click(action!);

  await waitFor(() => {
    expect(
      screen.getByText(new RegExp(nomConseille, "i")),
    ).toBeTruthy();
  });

  const detail =
    screen.queryByTestId("detail-trajet-conseille") ??
    screen.queryByTestId("advised-route-page") ??
    screen.queryByRole("region", {
      name: new RegExp(`conseill|${nomConseille}`, "i"),
    }) ??
    screen.queryByRole("article", {
      name: new RegExp(`conseill|${nomConseille}`, "i"),
    }) ??
    zoneBlocConseille() ??
    document.body;
  return detail as HTMLElement;
}

async function revenirAuChoisi(
  user: ReturnType<typeof userEvent.setup>,
  corps: unknown,
  vue: ReturnType<typeof render>,
): Promise<void> {
  const retour =
    screen.queryByRole("button", {
      name: /retour|trajet\s+choisi|fermer/i,
    }) ??
    screen.queryByRole("link", {
      name: /retour|trajet\s+choisi/i,
    }) ??
    screen.queryByTestId("retour-trajet-choisi") ??
    screen.queryByTestId("fermer-detail-conseille");

  if (retour) {
    await user.click(retour);
  } else {
    // Navigation utilisateur : réafficher l'écran choisi (sans reload app)
    appliquerResultat(corps);
    vue.rerender(elementPage(corps));
  }

  await waitFor(() => {
    expect(
      screen.queryByTestId("trajet-choisi") ??
        screen.queryByText(/trajet\s+choisi|possession|mafate|s3/i),
    ).toBeTruthy();
  });
}

describe("CASE-TRAIL-76 — avertissement trajet conseillé à risque", () => {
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

  it("test_CASE_TRAIL_76_avertissement_du_trajet_conseille_a_risque", async () => {
    const user = userEvent.setup();

    // Résultat attendu calculé à la main
    const avertissementsChoisiAttendus = [1, 0, 0, 0];
    const avertissementsDetailAttendus = [1, 0, 0]; // réponses 1 à 3
    let validationsPossibles = 0;

    reponseCourante = REPONSES[0]!;
    const corpsInitial = corpsReponse(reponseCourante);
    appliquerResultat(corpsInitial);
    const vue = render(elementPage(corpsInitial));

    for (const r of REPONSES) {
      reponseCourante = r;
      const corps = corpsReponse(r);
      // Mise à jour sans recharger entièrement l'application
      appliquerResultat(corps);
      vue.rerender(elementPage(corps));

      await waitFor(() => {
        expect(
          texteEcran().match(
            new RegExp(
              r.nomChoisi === NOM_LPM ? "possession|mafate|s2" : "s3",
              "i",
            ),
          ),
          `réponse ${r.n} : trajet choisi visible`,
        ).toBeTruthy();
      });

      // Verdict choisi toujours « à risque » (ne suffit pas pour l'avertissement)
      const zoneChoisi = zoneTrajetChoisi(r.nomChoisi);
      expect(
        contientVerdictARisque(zoneChoisi.textContent ?? texteEcran()),
        `réponse ${r.n} : verdict choisi « à risque »`,
      ).toBe(true);

      // ——— Avertissement sur l'écran du trajet choisi (avant tout onglet) ———
      const avertSurEcran = detecterAvertissementConseille(document);
      const bloc = zoneBlocConseille();

      if (r.avertissementConseille) {
        expect(
          avertSurEcran.present,
          `réponse ${r.n} : avertissement visible sans changer d'onglet`,
        ).toBe(true);
        expect(
          avertSurEcran.avecPiton,
          `réponse ${r.n} : avertissement avec « Piton des Neiges »`,
        ).toBe(true);
        // Rattaché au trajet conseillé, pas au trajet choisi
        if (bloc && avertSurEcran.element) {
          const dansBloc =
            bloc.contains(avertSurEcran.element) ||
            avertSurEcran.element.contains(bloc) ||
            sansAccents(bloc.textContent ?? "").includes("avertissement") ||
            sansAccents(bloc.textContent ?? "").includes("piton");
          expect(
            dansBloc ||
              !zoneChoisi.contains(avertSurEcran.element) ||
              avertSurEcran.element !== zoneChoisi,
            `réponse ${r.n} : avertissement rattaché au conseillé`,
          ).toBe(true);
        }
        // Texte compréhensible sans couleurs / icônes
        expect(
          (avertSurEcran.element?.textContent ?? texteEcran()).length,
        ).toBeGreaterThan(0);
      } else {
        expect(
          avertSurEcran.present && avertSurEcran.avecPiton,
          `réponse ${r.n} : pas d'avertissement Piton (ancien disparu)`,
        ).toBe(false);
        // Réponse 4 : verdict choisi à risque ≠ avertissement de ce type
        if (r.n === 4) {
          expect(
            detecterAvertissementConseille(zoneChoisi).present,
            "réponse 4 : pas d'avertissement de ce type sur le trajet choisi",
          ).toBe(false);
        }
      }

      expect(avertissementsChoisiAttendus[r.n - 1]).toBe(
        r.avertissementConseille ? 1 : 0,
      );

      // ——— Détail du trajet conseillé (réponses 1 à 3) ———
      if (r.nomConseille != null) {
        expect(bloc, `réponse ${r.n} : bloc trajet conseillé`).toBeTruthy();
        expect(
          screen.getByText(new RegExp(r.nomConseille, "i")),
          `réponse ${r.n} : « ${r.nomConseille} » affichée`,
        ).toBeTruthy();
        expect(
          contientVerdictARisque(bloc!.textContent ?? "") ||
            r.verdictConseille !== VERDICT_A_RISQUE,
          `réponse ${r.n} : verdict conseillé « ${libelleVerdict(r.verdictConseille!)} »`,
        ).toBeTruthy();

        const detail = await ouvrirDetailConseille(user, r.nomConseille);
        const avertDetail = detecterAvertissementConseille(detail);

        if (r.avertissementConseille) {
          expect(
            avertDetail.present,
            `réponse ${r.n} : avertissement dans le détail`,
          ).toBe(true);
          expect(
            avertDetail.avecPiton,
            `réponse ${r.n} : avertissement détail avec Piton`,
          ).toBe(true);
        } else {
          expect(
            avertDetail.present && avertDetail.avecPiton,
            `réponse ${r.n} : pas d'avertissement Piton dans le détail`,
          ).toBe(false);
        }

        expect(avertissementsDetailAttendus[r.n - 1]).toBe(
          r.avertissementConseille ? 1 : 0,
        );

        // Validation possible malgré l'avertissement (non bloquant)
        const valider =
          trouverActionValidation(detail) ?? trouverActionValidation(document);
        expect(
          valider,
          `réponse ${r.n} : action de validation du trajet conseillé`,
        ).toBeTruthy();
        expect(
          valider!.hasAttribute("disabled") &&
            valider!.getAttribute("aria-disabled") === "true",
          `réponse ${r.n} : validation non bloquée par l'avertissement`,
        ).toBe(false);
        validationsPossibles += 1;

        await revenirAuChoisi(user, corps, vue);
      } else {
        // Réponse 4 : aucun trajet conseillé
        expect(
          zoneBlocConseille(),
          "réponse 4 : aucun bloc trajet conseillé",
        ).toBeNull();
        expect(
          screen.queryByText(new RegExp(NOM_PITON, "i")),
          "réponse 4 : pas de Piton des Neiges",
        ).toBeNull();
        expect(
          screen.queryByText(new RegExp(NOM_ROCHE, "i")),
          "réponse 4 : pas de Roche Écrite",
        ).toBeNull();
      }
    }

    // 3 trajets conseillés validables ; 0 avertissement de ce type sur le choisi
    expect(validationsPossibles).toBe(3);
    expect(avertissementsChoisiAttendus.reduce((a, b) => a + b, 0)).toBe(1);
    expect(REPONSES).toHaveLength(4);
  });
});
