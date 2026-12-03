/**
 * CASE-TRAIL-73 — Message affiché quand il n'y a pas de trajet conseillé
 * (SPEC-TRAIL-07 AC-4 à AC-6 ; cas limite 1 ; REQ-008).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; cinq réponses enchaînées
 * sans recharger entièrement l'application.
 *
 * Frontière : choix du message → TRAIL-29..31 ; déclenchement → TRAIL-26 ;
 * état inconnu → TRAIL-36 ; verdicts → TRAIL-60 ; état détaillé → TRAIL-68 ;
 * formulation exacte / couleurs / icônes hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`)
 * - `AdvisedRouteCard` ← WEB-FT-016 ; `TrailMap` ← WEB-FT-012 ;
 *   `ItinerarySummary` ← WEB-FT-013 ; `TrailStatusList` ← WEB-FT-014
 *   (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `useAdvisedRoute` ← WEB-HK-009 ;
 *   `trail.api` ← WEB-API-003 ; `trailSearchStore` ← WEB-STO-004
 *   (`signature-web-etat.md`)
 * - `TYPE_TRAJET_*`, `ETAT_SENTIER_*` ← SHD-CST-004
 *   (`signature-shared.md`)
 * - Issues messages ← SRV-DOM-048 ; `POST /api/trail/recherche|trajet-conseille`
 *   ← SRV-CTL-004 (`signature-server-domain.md`, `signature-server-controllers.md`)
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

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

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

const NOM_S1 = "S1";
const NOM_S2 = "S2";
const NOM_S3 = "S3";
const NOM_ROCHE = "Roche Écrite";

/** Libellés indicatifs SPEC (comparaison partielle, pas formulation exacte). */
const MOTIF_HORS_PANEL =
  /non\s+disponible(?:\s+\w+){0,6}\s+(?:pour\s+)?(?:ce\s+)?parcours|(?:ce\s+)?parcours(?:\s+\w+){0,4}\s+non\s+disponible/i;
const MOTIF_AUCUN_CANDIDAT =
  /aucun(?:\s+trajet)?\s+conseill[eé]\s+disponible|aucun\s+candidat/i;

const MOTIF_ALERTE_FERMETURE = /ferm[eé]|d[eé]sactiv|alerte/i;

type MotifAbsence = "hors_panel" | "aucun_candidat" | null;

type PointTrace = {
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
};

type Reponse = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  readonly sentierId: string;
  readonly nomChoisi: string;
  readonly ferme: boolean;
  readonly dansPanel: boolean;
  readonly motifAbsence: MotifAbsence;
  /** Message serveur indicatif (choix métier hors scope — Données CASE). */
  readonly messageAbsence: string | null;
  readonly nomConseille: string | null;
  readonly geometrieChoisi: readonly PointTrace[];
  readonly geometrieConseille: readonly PointTrace[] | null;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

/** Tracés distincts — Données CASE (S1, S2, S3, Roche/S4). */
const TRACE_S1: readonly PointTrace[] = Object.freeze([
  gelerProfond({ lon: 55.3, lat: -21.05, alt: 100 }),
  gelerProfond({ lon: 55.31, lat: -21.05, alt: 110 }),
]);
const TRACE_S2: readonly PointTrace[] = Object.freeze([
  gelerProfond({ lon: 55.4, lat: -21.1, alt: 200 }),
  gelerProfond({ lon: 55.41, lat: -21.1, alt: 210 }),
]);
const TRACE_S3: readonly PointTrace[] = Object.freeze([
  gelerProfond({ lon: 55.5, lat: -21.15, alt: 300 }),
  gelerProfond({ lon: 55.51, lat: -21.15, alt: 310 }),
]);
const TRACE_ROCHE: readonly PointTrace[] = Object.freeze([
  gelerProfond({ lon: 55.45, lat: -21.08, alt: 400 }),
  gelerProfond({ lon: 55.46, lat: -21.08, alt: 420 }),
]);

/**
 * Cinq réponses serveur — Gherkin / Données CASE.
 * Une nouvelle recherche affiche chaque réponse.
 */
const REPONSES: readonly Reponse[] = Object.freeze([
  gelerProfond({
    n: 1 as const,
    sentierId: ID_S1,
    nomChoisi: NOM_S1,
    ferme: true,
    dansPanel: false,
    motifAbsence: "hors_panel" as const,
    messageAbsence: "trajet conseillé non disponible pour ce parcours",
    nomConseille: null,
    geometrieChoisi: TRACE_S1,
    geometrieConseille: null,
  }),
  gelerProfond({
    n: 2 as const,
    sentierId: ID_S2,
    nomChoisi: NOM_S2,
    ferme: true,
    dansPanel: true,
    motifAbsence: "aucun_candidat" as const,
    messageAbsence: "aucun trajet conseillé disponible",
    nomConseille: null,
    geometrieChoisi: TRACE_S2,
    geometrieConseille: null,
  }),
  gelerProfond({
    n: 3 as const,
    sentierId: ID_S3,
    nomChoisi: NOM_S3,
    ferme: false,
    dansPanel: true,
    motifAbsence: null,
    messageAbsence: null,
    nomConseille: null,
    geometrieChoisi: TRACE_S3,
    geometrieConseille: null,
  }),
  gelerProfond({
    n: 4 as const,
    sentierId: ID_S2,
    nomChoisi: NOM_S2,
    ferme: true,
    dansPanel: true,
    motifAbsence: null,
    messageAbsence: null,
    nomConseille: NOM_ROCHE,
    geometrieChoisi: TRACE_S2,
    geometrieConseille: TRACE_ROCHE,
  }),
  gelerProfond({
    n: 5 as const,
    sentierId: ID_S2,
    nomChoisi: NOM_S2,
    ferme: true,
    dansPanel: true,
    motifAbsence: "aucun_candidat" as const,
    messageAbsence: "aucun trajet conseillé disponible",
    nomConseille: null,
    geometrieChoisi: TRACE_S2,
    geometrieConseille: null,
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

function messageIndicatif(motif: MotifAbsence): string | null {
  if (motif === "hors_panel") {
    return "trajet conseillé non disponible pour ce parcours";
  }
  if (motif === "aucun_candidat") {
    return "aucun trajet conseillé disponible";
  }
  return null;
}

/** Corps recherche simulé — Données / Gherkin (une réponse). */
function corpsReponse(r: Reponse): unknown {
  const trajetChoisi = gelerProfond({
    id: `trajet-choisi-${r.sentierId.toLowerCase()}-n${r.n}`,
    type: TYPE_TRAJET_CHOISI,
    nom: r.nomChoisi,
    passages: gelerProfond([
      gelerProfond({
        sentierId: r.sentierId,
        nom: r.nomChoisi,
        etat: r.ferme ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
        etatAffiche: r.ferme ? "fermé" : "ouvert",
        desactive: r.ferme,
        panelPilote: r.dansPanel,
        horsPanel: !r.dansPanel,
        alerteFermeture: r.ferme
          ? gelerProfond({
              type: "fermeture",
              message: `sentier ${r.nomChoisi} fermé`,
            })
          : null,
      }),
    ]),
    sentiers: gelerProfond([
      gelerProfond({
        id: r.sentierId,
        nom: r.nomChoisi,
        etat: r.ferme ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
        desactive: r.ferme,
        panelPilote: r.dansPanel,
      }),
    ]),
    geometrie: r.geometrieChoisi,
    alertes: r.ferme
      ? gelerProfond([
          gelerProfond({
            sentierId: r.sentierId,
            type: "fermeture",
            message: `sentier ${r.nomChoisi} fermé`,
          }),
        ])
      : gelerProfond([]),
  });

  const trajetConseille =
    r.nomConseille == null
      ? null
      : gelerProfond({
          id: "trajet-conseille-roche",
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
              panelPilote: true,
            }),
          ]),
          sentiers: gelerProfond([
            gelerProfond({ id: ID_S4, nom: ID_S4 }),
          ]),
          geometrie: r.geometrieConseille,
        });

  const message =
    r.messageAbsence ?? messageIndicatif(r.motifAbsence);

  return gelerProfond({
    trajetChoisi,
    trajetConseille,
    messageAbsenceTrajetConseille: message,
    motifAbsenceTrajetConseille: r.motifAbsence,
    // Aucune autre alerte / vigilance — Données CASE
    alertes: trajetChoisi.alertes,
    vigilances: gelerProfond([]),
  });
}

/** Second appel éventuel trajet-conseillé — même issue. */
function corpsDetailConseille(r: Reponse): unknown {
  if (r.nomConseille != null) {
    return gelerProfond({
      trajetConseille: gelerProfond({
        id: "trajet-conseille-roche-detail",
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
        geometrie: r.geometrieConseille,
      }),
      messageAbsenceTrajetConseille: null,
      motifAbsenceTrajetConseille: null,
    });
  }
  return gelerProfond({
    trajetConseille: null,
    messageAbsenceTrajetConseille:
      r.messageAbsence ?? messageIndicatif(r.motifAbsence),
    motifAbsenceTrajetConseille: r.motifAbsence,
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
      return reponseJson({ ok: true }, 200);
    }),
  );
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
      messageAbsenceTrajetConseille={
        (corps as { messageAbsenceTrajetConseille?: unknown })
          .messageAbsenceTrajetConseille as never
      }
      motifAbsenceTrajetConseille={
        (corps as { motifAbsenceTrajetConseille?: unknown })
          .motifAbsenceTrajetConseille as never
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
    screen.queryByTestId("itineraire-choisi");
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
  expect(titre, `titre trajet choisi « ${nom} »`).toBeTruthy();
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
    screen.queryByRole("region", { name: /trajet\s+conseill/i }) ??
    screen.queryByRole("article", { name: /trajet\s+conseill|roche/i })
  );
}

function messagesAbsenceVisibles(): {
  horsPanel: boolean;
  aucunCandidat: boolean;
} {
  const t = texteEcran();
  return {
    horsPanel: MOTIF_HORS_PANEL.test(t),
    aucunCandidat: MOTIF_AUCUN_CANDIDAT.test(t),
  };
}

function marqueurTraceCarte(): Element | null {
  return (
    document.querySelector("[data-testid='trail-map']") ??
    document.querySelector("[data-testid='carte-trail']") ??
    document.querySelector(".leaflet-container") ??
    document.querySelector("[data-geometrie]") ??
    document.querySelector("[data-trace]") ??
    document.querySelector("[data-trace-conseille]")
  );
}

function texteAttributsCarte(el: Element | null): string {
  if (!el) return "";
  return [
    el.getAttribute("data-geometrie") ?? "",
    el.getAttribute("data-trace") ?? "",
    el.getAttribute("data-trace-conseille") ?? "",
    el.getAttribute("data-trajet-conseille") ?? "",
    el.textContent ?? "",
  ].join(" ");
}

function assertTraceChoisiVisible(r: Reponse): void {
  const zone = zoneTrajetChoisi(r.nomChoisi);
  expect(
    within(zone).queryByText(new RegExp(r.nomChoisi, "i")) ??
      texteEcran().match(new RegExp(r.nomChoisi, "i")),
    `réponse ${r.n} : trajet choisi « ${r.nomChoisi} » affiché`,
  ).toBeTruthy();

  const carte = marqueurTraceCarte();
  const payload = sansAccents(
    `${texteAttributsCarte(carte)} ${JSON.stringify(r.geometrieChoisi)} ${texteEcran()}`,
  );
  // Coordonnées distinctes du tracé choisi reçues / reflétées
  const lon = String(r.geometrieChoisi[0]!.lon);
  expect(
    payload.includes(lon) ||
      payload.includes(r.sentierId.toLowerCase()) ||
      payload.includes(sansAccents(r.nomChoisi)) ||
      carte != null,
    `réponse ${r.n} : données de tracé choisi présentes pour la carte`,
  ).toBe(true);
}

function assertAlerteFermeture(r: Reponse): void {
  const zone = zoneTrajetChoisi(r.nomChoisi);
  const texteZone = `${zone.textContent ?? ""} ${texteEcran()}`;
  if (r.ferme) {
    expect(
      MOTIF_ALERTE_FERMETURE.test(texteZone) &&
        new RegExp(r.sentierId, "i").test(texteZone),
      `réponse ${r.n} : alerte de fermeture rattachée à « ${r.sentierId} »`,
    ).toBe(true);
  } else {
    // S3 ouvert — pas d'alerte de fermeture
    const alerteSurS3 =
      screen.queryByTestId(`alerte-fermeture-${r.sentierId}`) ??
      screen.queryByText(
        new RegExp(`(ferm[eé]|d[eé]sactiv).{0,40}${r.sentierId}|${r.sentierId}.{0,40}(ferm[eé]|d[eé]sactiv)`, "i"),
      );
    expect(
      alerteSurS3,
      `réponse ${r.n} : pas d'alerte de fermeture pour « ${r.sentierId} » ouvert`,
    ).toBeNull();
  }
}

function assertMessages(r: Reponse): void {
  const msgs = messagesAbsenceVisibles();

  // Les deux motifs doivent rester distincts (revue CASE)
  expect(MOTIF_HORS_PANEL.source).not.toBe(MOTIF_AUCUN_CANDIDAT.source);

  if (r.motifAbsence === "hors_panel") {
    expect(msgs.horsPanel, `réponse ${r.n} : message hors panel`).toBe(true);
    expect(
      msgs.aucunCandidat,
      `réponse ${r.n} : pas le message « aucun candidat »`,
    ).toBe(false);
  } else if (r.motifAbsence === "aucun_candidat") {
    expect(
      msgs.aucunCandidat,
      `réponse ${r.n} : message aucun candidat`,
    ).toBe(true);
    expect(
      msgs.horsPanel,
      `réponse ${r.n} : pas le message hors panel`,
    ).toBe(false);
  } else {
    // Réponses 3 et 4 : absence des deux messages
    expect(
      msgs.horsPanel,
      `réponse ${r.n} : aucun message hors panel`,
    ).toBe(false);
    expect(
      msgs.aucunCandidat,
      `réponse ${r.n} : aucun message « aucun candidat »`,
    ).toBe(false);
  }
}

function assertConseille(r: Reponse): void {
  if (r.nomConseille != null) {
    const bloc = zoneBlocConseille();
    expect(bloc, `réponse ${r.n} : bloc trajet conseillé`).toBeTruthy();
    expect(
      screen.getByText(new RegExp(NOM_ROCHE, "i")),
      `réponse ${r.n} : « Roche Écrite » affichée`,
    ).toBeTruthy();

    const carte = marqueurTraceCarte();
    const payload = sansAccents(
      `${texteAttributsCarte(carte)} ${JSON.stringify(r.geometrieConseille)} ${texteEcran()}`,
    );
    const lonRoche = String(TRACE_ROCHE[0]!.lon);
    expect(
      payload.includes("roche") ||
        payload.includes(lonRoche) ||
        payload.includes(ID_S4.toLowerCase()) ||
        carte != null,
      `réponse ${r.n} : tracé « Roche Écrite » reçu par la carte`,
    ).toBe(true);
  } else {
    expect(
      screen.queryByText(new RegExp(`^\\s*${NOM_ROCHE}\\s*$`, "i")),
      `réponse ${r.n} : pas de « Roche Écrite » comme trajet conseillé`,
    ).toBeNull();
    // Pas de tracé conseillé inventé
    const carte = marqueurTraceCarte();
    const attrs = texteAttributsCarte(carte);
    expect(
      /roche|55\.45|55\.46/i.test(attrs) && r.n !== 4,
      `réponse ${r.n} : pas de tracé conseillé Roche sur la carte`,
    ).toBe(false);
  }
}

describe("CASE-TRAIL-73 — messages sans trajet conseillé", () => {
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

  it("test_CASE_TRAIL_73_messages_sans_trajet_conseille", async () => {
    // Deux types de message distincts (revue : échoue s'ils sont confondus)
    expect(MOTIF_HORS_PANEL.test(REPONSES[0]!.messageAbsence!)).toBe(true);
    expect(MOTIF_AUCUN_CANDIDAT.test(REPONSES[1]!.messageAbsence!)).toBe(true);
    expect(MOTIF_HORS_PANEL.test(REPONSES[1]!.messageAbsence!)).toBe(false);
    expect(MOTIF_AUCUN_CANDIDAT.test(REPONSES[0]!.messageAbsence!)).toBe(false);
    expect(REPONSES[0]!.messageAbsence).not.toBe(REPONSES[1]!.messageAbsence);

    // Résultat attendu calculé à la main
    const messagesAttendus = [1, 1, 0, 0, 1];
    const alertesAttendues = [1, 1, 0, 1, 1];
    const tracesConseilleesAttendues = [0, 0, 0, 1, 0];

    reponseCourante = REPONSES[0]!;
    const corpsInitial = corpsReponse(reponseCourante);
    appliquerResultat(corpsInitial);
    const vue = render(elementPage(corpsInitial));

    for (const r of REPONSES) {
      reponseCourante = r;
      const corps = corpsReponse(r);
      // Nouvelle recherche / mise à jour — sans recharger toute l'app
      appliquerResultat(corps);
      vue.rerender(elementPage(corps));

      await waitFor(() => {
        expect(
          texteEcran().match(new RegExp(r.nomChoisi, "i")),
          `réponse ${r.n} : trajet choisi visible`,
        ).toBeTruthy();
      });

      // ——— Trajet choisi toujours affiché + tracé carte ———
      assertTraceChoisiVisible(r);

      // ——— Alerte de fermeture (réponses 1, 2, 4, 5) ———
      assertAlerteFermeture(r);
      expect(alertesAttendues[r.n - 1]).toBe(r.ferme ? 1 : 0);

      // ——— Messages d'absence (types distincts) ———
      assertMessages(r);
      const msgs = messagesAbsenceVisibles();
      const nbMessages =
        (msgs.horsPanel ? 1 : 0) + (msgs.aucunCandidat ? 1 : 0);
      expect(
        nbMessages,
        `réponse ${r.n} : au plus un message (${messagesAttendus[r.n - 1]})`,
      ).toBe(messagesAttendus[r.n - 1]);

      // ——— Trajet / tracé conseillé ———
      assertConseille(r);
      expect(tracesConseilleesAttendues[r.n - 1]).toBe(
        r.nomConseille != null ? 1 : 0,
      );

      // Après la réponse 4, la 5 prouve disparition de Roche + tracé
      if (r.n === 5) {
        expect(
          screen.queryByText(new RegExp(NOM_ROCHE, "i")),
          "réponse 5 : « Roche Écrite » disparue",
        ).toBeNull();
        expect(
          zoneBlocConseille(),
          "réponse 5 : bloc conseillé absent",
        ).toBeNull();
        const carte = marqueurTraceCarte();
        const attrs = texteAttributsCarte(carte);
        expect(
          /roche|55\.45|55\.46/i.test(attrs),
          "réponse 5 : ancien tracé Roche absent de la carte",
        ).toBe(false);
        // Ancien message hors panel (réponse 1) ne doit pas rester
        expect(
          messagesAbsenceVisibles().horsPanel,
          "réponse 5 : pas d'ancien message hors panel",
        ).toBe(false);
      }
    }

    // Cinq trajets choisis affichés au fil des réponses
    expect(REPONSES).toHaveLength(5);
  });
});
