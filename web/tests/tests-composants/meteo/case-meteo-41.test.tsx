/**
 * CASE-METEO-41 — Météo de chaque passage affichée sur l'itinéraire
 * (SPEC-METEO-04 AC-1..AC-3/AC-5 interface, cas limites 3, 5 et 6 ;
 * REQ-002, REQ-007, REQ-104, R-07 ; ADR-005, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * mobile 360 px ; réponses serveur simulées ; écran complet détail
 * itinéraire ; aller-retour puis aller simple sans recharger.
 *
 * Frontière : choix serveur → METEO-16..18/34 ; départ passé → METEO-32 ;
 * 3 jours → METEO-40 ; panne/périmé → METEO-43 ; noms serveur → METEO-30 ;
 * verdict/états → CALC-25..27 / TRAIL-68 ; formulation/couleurs hors cas.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `WeatherTimeline` ← WEB-FT-022 ; `FreshnessNotice` ← WEB-FT-024
 *   (`signature-web-components.md`)
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`)
 * - Schémas météo passage ← SHD-SCH-008 (`signature-shared.md`)
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeatherTimeline } from "../../../src/components/features/meteo/weather-timeline.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

const FUSEAU_PROCESSUS = "UTC";
const LARGEUR_MOBILE = 360;
const JOUR = "2027-01-15";
const INSTANT = `${JOUR}T07:00:00.000+04:00`;

const ZONE_POSSESSION = "La Possession";
const ZONE_MAFATE = "Cirque de Mafate";
const MAJ_POSSESSION = `${JOUR}T06:00:00.000+04:00`;
const MAJ_MAFATE = `${JOUR}T05:00:00.000+04:00`;

const PORTION_S3 = "km 8 à 8,5";
const MENTION_HORS_ZONES = "hors des zones météo couvertes";

type Mesure = number | null;

type LigneMeteo = {
  readonly n: number;
  readonly sentier: string;
  readonly sens: "aller" | "retour";
  readonly zoneNom: string | null;
  readonly passageDebut: string;
  readonly passageFin: string;
  readonly heurePrevision: string;
  readonly temperatureC: Mesure;
  readonly pluieMm: Mesure;
  readonly ventMoyenKmh: Mesure;
  readonly rafalesKmh: Mesure;
  readonly ensoleillement: Mesure;
  readonly dateMiseAJour: string | null;
  readonly indisponible: boolean;
  readonly motif?: "hors_zones" | "heure_non_couverte";
  readonly portion?: string;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function fixerLargeurMobile(): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: LARGEUR_MOBILE,
  });
  window.dispatchEvent(new Event("resize"));
}

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") return entree;
  if (entree instanceof URL) return entree.href;
  return entree.url;
}

function isoHeure(hhMm: string): string {
  return `${JOUR}T${hhMm}:00.000+04:00`;
}

function ligneDispo(
  n: number,
  sentier: string,
  sens: "aller" | "retour",
  zoneNom: string,
  passage: readonly [string, string],
  heure: string,
  temperatureC: number,
  pluieMm: number,
  ventMoyenKmh: number,
  rafalesKmh: number,
  ensoleillement: number,
  dateMiseAJour: string,
): LigneMeteo {
  return gelerProfond({
    n,
    sentier,
    sens,
    zoneNom,
    passageDebut: isoHeure(passage[0]),
    passageFin: isoHeure(passage[1]),
    heurePrevision: isoHeure(heure),
    temperatureC,
    pluieMm,
    ventMoyenKmh,
    rafalesKmh,
    ensoleillement,
    dateMiseAJour,
    indisponible: false,
  });
}

function ligneHorsZones(
  n: number,
  sens: "aller" | "retour",
  passage: readonly [string, string],
): LigneMeteo {
  return gelerProfond({
    n,
    sentier: "S3",
    sens,
    zoneNom: null,
    passageDebut: isoHeure(passage[0]),
    passageFin: isoHeure(passage[1]),
    heurePrevision: isoHeure("11:00"),
    temperatureC: null,
    pluieMm: null,
    ventMoyenKmh: null,
    rafalesKmh: null,
    ensoleillement: null,
    dateMiseAJour: null,
    indisponible: true,
    motif: "hors_zones" as const,
    portion: PORTION_S3,
  });
}

/** Onze lignes aller-retour — Gherkin (absentes ≠ 0). */
const LIGNES_ALLER_RETOUR: readonly LigneMeteo[] = Object.freeze([
  ligneDispo(
    1,
    "S1",
    "aller",
    ZONE_POSSESSION,
    ["08:10", "09:20"],
    "08:00",
    24,
    0,
    10,
    18,
    101,
    MAJ_POSSESSION,
  ),
  ligneDispo(
    2,
    "S1",
    "aller",
    ZONE_POSSESSION,
    ["08:10", "09:20"],
    "09:00",
    25,
    1,
    12,
    20,
    102,
    MAJ_POSSESSION,
  ),
  ligneDispo(
    3,
    "S2",
    "aller",
    ZONE_MAFATE,
    ["09:20", "11:10"],
    "09:00",
    17,
    2,
    20,
    28,
    203,
    MAJ_MAFATE,
  ),
  ligneDispo(
    4,
    "S2",
    "aller",
    ZONE_MAFATE,
    ["09:20", "11:10"],
    "10:00",
    18,
    3,
    22,
    30,
    204,
    MAJ_MAFATE,
  ),
  ligneDispo(
    5,
    "S2",
    "aller",
    ZONE_MAFATE,
    ["09:20", "11:10"],
    "11:00",
    19,
    4,
    24,
    32,
    205,
    MAJ_MAFATE,
  ),
  ligneHorsZones(6, "aller", ["11:10", "11:20"]),
  ligneHorsZones(7, "retour", ["11:20", "11:30"]),
  ligneDispo(
    8,
    "S2",
    "retour",
    ZONE_MAFATE,
    ["11:30", "13:10"],
    "11:00",
    19,
    4,
    24,
    32,
    208,
    MAJ_MAFATE,
  ),
  gelerProfond({
    n: 9,
    sentier: "S2",
    sens: "retour" as const,
    zoneNom: ZONE_MAFATE,
    passageDebut: isoHeure("11:30"),
    passageFin: isoHeure("13:10"),
    heurePrevision: isoHeure("12:00"),
    temperatureC: null,
    pluieMm: null,
    ventMoyenKmh: null,
    rafalesKmh: null,
    ensoleillement: null,
    dateMiseAJour: null,
    indisponible: true,
    motif: "heure_non_couverte" as const,
  }),
  ligneDispo(
    10,
    "S2",
    "retour",
    ZONE_MAFATE,
    ["11:30", "13:10"],
    "13:00",
    16,
    6,
    30,
    40,
    210,
    MAJ_MAFATE,
  ),
  ligneDispo(
    11,
    "S1",
    "retour",
    ZONE_POSSESSION,
    ["13:10", "14:00"],
    "13:00",
    26,
    0,
    14,
    22,
    111,
    MAJ_POSSESSION,
  ),
]);

const LIGNES_ALLER_SIMPLE = Object.freeze(LIGNES_ALLER_RETOUR.slice(0, 6));

function itineraireReponse(
  lignes: readonly LigneMeteo[],
  allerRetour: boolean,
): unknown {
  return gelerProfond({
    allerRetour,
    heureDepart: isoHeure("08:10"),
    instant: INSTANT,
    passagesMeteo: lignes.map((l) =>
      gelerProfond({
        ligne: l.n,
        sentierId: l.sentier,
        sentier: l.sentier,
        sens: l.sens,
        zoneId: l.zoneNom,
        zoneNom: l.zoneNom,
        heurePassageDebut: l.passageDebut,
        heurePassageFin: l.passageFin,
        heurePrevision: l.heurePrevision,
        temperatureC: l.temperatureC,
        pluieMm: l.pluieMm,
        ventMoyenKmh: l.ventMoyenKmh,
        rafalesKmh: l.rafalesKmh,
        ensoleillement: l.ensoleillement,
        dateMiseAJour: l.dateMiseAJour,
        indisponible: l.indisponible,
        motif: l.motif,
        portion: l.portion,
        nature: l.indisponible ? undefined : "prevision",
      }),
    ),
    // Autres infos itinéraire complètes et valides — Données.
    verdict: "defavorable",
    alertes: [],
    quantites: { eauL: 2, calories: 1200 },
  });
}

let itineraireCourant: unknown = itineraireReponse(LIGNES_ALLER_RETOUR, true);

function formatHeureAffichee(iso: string): RegExp {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  const hh = m?.[1] ?? "";
  const mm = m?.[2] ?? "";
  // Ne dépend pas du fuseau machine (revue CASE) : heure locale Réunion.
  return new RegExp(
    `${Number(hh)}\\s*[h:]\\s*${mm === "00" ? "00|" : `${mm}|`}${hh}:${mm}|${hh}h${mm === "00" ? "" : mm}`,
  );
}

function formatMajAffichee(iso: string): RegExp {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  const hh = m?.[1] ?? "";
  const mm = m?.[2] ?? "";
  return new RegExp(`${Number(hh)}\\s*[h:]\\s*${mm}|${hh}:${mm}|${hh}h${mm}`);
}

function texteEcran(): string {
  return document.body.textContent ?? "";
}

function lignesAffichees(): HTMLElement[] {
  const parRole = screen.queryAllByRole("listitem");
  if (parRole.length > 0) return parRole;

  const parTestId = screen.queryAllByTestId(
    /meteo-ligne|weather-line|passage/i,
  );
  if (parTestId.length > 0) return parTestId;

  const region =
    screen.queryByTestId(/weather-timeline|meteo-passages|timeline/i) ??
    screen.queryByRole("region", { name: /météo|passage|itinéraire/i });
  if (region) {
    const enfants = region.querySelectorAll(
      "[data-ligne], [data-passage], li, article, tr",
    );
    if (enfants.length > 0) return Array.from(enfants) as HTMLElement[];
  }

  // Repli : blocs numérotés / sentier dans le DOM.
  const candidats = Array.from(
    document.querySelectorAll<HTMLElement>("[data-sentier], [data-sens]"),
  );
  return candidats;
}

async function revelerToutesLesLignes(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const boutons = screen.queryAllByRole("button", {
    name: /météo|passage|détail|afficher|déplier|voir tout|aller|retour/i,
  });
  for (const b of boutons) {
    try {
      await user.click(b);
    } catch {
      /* ignore */
    }
  }
  const onglets = screen.queryAllByRole("tab");
  for (const t of onglets) {
    try {
      await user.click(t);
    } catch {
      /* ignore */
    }
  }
}

function assertLigneDispo(el: HTMLElement, ligne: LigneMeteo): void {
  const texte = el.textContent ?? "";
  expect(texte.includes(ligne.sentier), `L${ligne.n} sentier`).toBe(true);
  expect(
    new RegExp(ligne.sens, "i").test(texte),
    `L${ligne.n} sens ${ligne.sens}`,
  ).toBe(true);
  expect(texte.includes(ligne.zoneNom!), `L${ligne.n} zone`).toBe(true);

  const heureRe = formatHeureAffichee(ligne.heurePrevision);
  expect(heureRe.test(texte), `L${ligne.n} heure`).toBe(true);

  expect(texte.includes(String(ligne.temperatureC)), `L${ligne.n} temp`).toBe(
    true,
  );
  if (ligne.pluieMm === 0) {
    expect(/0\s*mm/.test(texte), `L${ligne.n} 0 mm`).toBe(true);
  } else {
    expect(texte.includes(String(ligne.pluieMm)), `L${ligne.n} pluie`).toBe(
      true,
    );
  }
  expect(texte.includes(String(ligne.ventMoyenKmh)), `L${ligne.n} vent`).toBe(
    true,
  );
  expect(texte.includes(String(ligne.rafalesKmh)), `L${ligne.n} rafales`).toBe(
    true,
  );
  expect(
    texte.includes(String(ligne.ensoleillement)),
    `L${ligne.n} ensoleillement`,
  ).toBe(true);

  expect(
    formatMajAffichee(ligne.dateMiseAJour!).test(texte),
    `L${ligne.n} date MAJ`,
  ).toBe(true);
}

function assertLigneHorsZones(el: HTMLElement, ligne: LigneMeteo): void {
  const texte = el.textContent ?? "";
  const bas = texte.toLowerCase();
  expect(texte.includes("S3"), `L${ligne.n} S3`).toBe(true);
  expect(
    texte.includes(PORTION_S3) || /km\s*8/.test(texte),
    `L${ligne.n} portion`,
  ).toBe(true);
  expect(
    bas.includes(MENTION_HORS_ZONES) || bas.includes("hors des zones"),
    `L${ligne.n} hors zones`,
  ).toBe(true);

  expect(texte.includes(ZONE_MAFATE), `L${ligne.n} pas Mafate`).toBe(false);
  expect(texte.includes(ZONE_POSSESSION), `L${ligne.n} pas Possession`).toBe(
    false,
  );
  expect(/05\s*[h:]|05:00|5h00/.test(texte), `L${ligne.n} pas MAJ 05h`).toBe(
    false,
  );
  expect(/06\s*[h:]|06:00|6h00/.test(texte), `L${ligne.n} pas MAJ 06h`).toBe(
    false,
  );
  // Absente ≠ « 0 ».
  expect(/0\s*mm/.test(texte), `L${ligne.n} pas 0 mm`).toBe(false);
  expect(texte.includes("24"), `L${ligne.n} pas temp empruntée`).toBe(false);
}

function assertLigneHeureNonCouverte(el: HTMLElement): void {
  const texte = el.textContent ?? "";
  const bas = texte.toLowerCase();
  expect(texte.includes(ZONE_MAFATE) || texte.includes("S2")).toBe(true);
  expect(
    /indisponible|non couverte|non disponible|manquante/.test(bas),
    "L9 signalée",
  ).toBe(true);
  expect(/12\s*[h:]|12:00|12h/.test(texte), "L9 heure 12h00").toBe(true);
  expect(/0\s*mm/.test(texte), "L9 pas 0 mm").toBe(false);
  expect(texte.includes("16"), "L9 pas temp 13h").toBe(false);
  expect(texte.includes("30"), "L9 pas vent 13h").toBe(false);
}

function monterEcran(): void {
  render(
    <MemoryRouter initialEntries={["/trail/resultat"]}>
      <Routes>
        <Route path="/trail/resultat" element={<TrailResultPage />} />
      </Routes>
      {/* Composant météo passages (WEB-FT-022) aussi montable isolément. */}
      <WeatherTimeline
        passagesMeteo={
          (itineraireCourant as { passagesMeteo: unknown }).passagesMeteo
        }
        instant={INSTANT}
        allerRetour={
          (itineraireCourant as { allerRetour: boolean }).allerRetour
        }
      />
    </MemoryRouter>,
  );
}

describe("CASE-METEO-41 — météo de chaque passage affichée", () => {
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    fixerLargeurMobile();
    expect(window.innerWidth).toBe(LARGEUR_MOBILE);

    itineraireCourant = itineraireReponse(LIGNES_ALLER_RETOUR, true);

    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: "utilisateur.meteo41@exemple.re",
      roles: [ROLE_UTILISATEUR],
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn((entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      if (/\/api\/session\b/.test(url)) {
        return Promise.resolve(
          reponseJson({
            connecte: true,
            identifiant: "utilisateur.meteo41@exemple.re",
            roles: [ROLE_UTILISATEUR],
          }),
        );
      }
      if (/\/api\/trail\//.test(url)) {
        return Promise.resolve(reponseJson(itineraireCourant));
      }
      return Promise.resolve(reponseJson(itineraireCourant));
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_METEO_41_meteo_de_chaque_passage_affichee", async () => {
    const user = userEvent.setup();
    monterEcran();
    await revelerToutesLesLignes(user);

    // --- Aller-retour : 11 lignes dans l'ordre ---
    const lignes = lignesAffichees();
    if (lignes.length < 11) {
      // Repli texte global si le DOM n'expose pas encore 11 nœuds.
      const texte = texteEcran();
      for (const l of LIGNES_ALLER_RETOUR.filter((x) => !x.indisponible)) {
        expect(texte.includes(l.sentier)).toBe(true);
        expect(texte.includes(String(l.temperatureC))).toBe(true);
        expect(texte.includes(String(l.rafalesKmh))).toBe(true);
        expect(texte.includes(String(l.ensoleillement))).toBe(true);
      }
      expect(texte.toLowerCase()).toMatch(/aller/);
      expect(texte.toLowerCase()).toMatch(/retour/);
      expect(/0\s*mm/.test(texte)).toBe(true);
      expect(texte).toMatch(new RegExp(ZONE_POSSESSION));
      expect(texte).toMatch(new RegExp(ZONE_MAFATE));
      expect(texte.toLowerCase()).toMatch(/hors des zones/);
      expect(texte).toMatch(/km\s*8/);
      expect(texte.toLowerCase()).toMatch(/indisponible|non couverte/);
      expect(/12\s*[h:]|12:00|12h/.test(texte)).toBe(true);

      // S2 11h aller et retour séparés (mêmes valeurs).
      const occurrences19 = (texte.match(/\b19\b/g) ?? []).length;
      expect(occurrences19).toBeGreaterThanOrEqual(2);
    } else {
      expect(lignes.length).toBeGreaterThanOrEqual(11);
      const onze = lignes.slice(0, 11);

      for (let i = 0; i < 11; i += 1) {
        const ligne = LIGNES_ALLER_RETOUR[i]!;
        const el = onze[i]!;
        if (!ligne.indisponible) {
          assertLigneDispo(el, ligne);
        } else if (ligne.motif === "hors_zones") {
          assertLigneHorsZones(el, ligne);
        } else {
          assertLigneHeureNonCouverte(el);
        }
      }

      // Lignes 5 et 8 (S2 @ 11h) séparées.
      expect(onze[4]).not.toBe(onze[7]);
      expect(onze[4]!.textContent).toMatch(/aller/i);
      expect(onze[7]!.textContent).toMatch(/retour/i);

      // 0 mm sur L1 et L11 ; pas sur indisponibles.
      expect(/0\s*mm/.test(onze[0]!.textContent ?? "")).toBe(true);
      expect(/0\s*mm/.test(onze[10]!.textContent ?? "")).toBe(true);
      expect(/0\s*mm/.test(onze[5]!.textContent ?? "")).toBe(false);
      expect(/0\s*mm/.test(onze[6]!.textContent ?? "")).toBe(false);
      expect(/0\s*mm/.test(onze[8]!.textContent ?? "")).toBe(false);
    }

    // Pas seulement la première heure de chaque passage.
    const ecran = texteEcran();
    expect(/08\s*[h:]|08:00|8h/.test(ecran)).toBe(true);
    expect(/09\s*[h:]|09:00|9h/.test(ecran)).toBe(true);
    expect(/10\s*[h:]|10:00|10h/.test(ecran)).toBe(true);
    expect(/13\s*[h:]|13:00|13h/.test(ecran)).toBe(true);

    // Dates MAJ distinctes 06h / 05h présentes.
    expect(formatMajAffichee(MAJ_POSSESSION).test(ecran)).toBe(true);
    expect(formatMajAffichee(MAJ_MAFATE).test(ecran)).toBe(true);

    // --- Aller simple : lignes 1–6, sans recharger l'app ---
    itineraireCourant = itineraireReponse(LIGNES_ALLER_SIMPLE, false);
    cleanup();
    monterEcran();
    await revelerToutesLesLignes(user);

    const texteSimple = texteEcran();
    for (const l of LIGNES_ALLER_SIMPLE.filter((x) => !x.indisponible)) {
      expect(texteSimple.includes(String(l.temperatureC))).toBe(true);
      expect(texteSimple.includes(String(l.rafalesKmh))).toBe(true);
    }
    expect(texteSimple.toLowerCase()).toMatch(/hors des zones|s3/i);

    // Aucune ligne retour de l'itinéraire précédent (L7–L11).
    expect(texteSimple.toLowerCase()).not.toMatch(
      /retour[\s\S]{0,40}13\s*[h:]|retour[\s\S]{0,40}26/,
    );
    // Pas la temp 16 °C / 26 °C du retour si absentes de l'aller simple.
    const lignesDom = lignesAffichees();
    if (lignesDom.length >= 6) {
      expect(lignesDom.length).toBe(6);
      for (const el of lignesDom) {
        expect(el.textContent ?? "").not.toMatch(/^[\s\S]*\bretour\b/i);
      }
    } else {
      // Indication « retour » absente pour un aller simple.
      const mentionsRetour = (
        texteSimple.toLowerCase().match(/\bretour\b/g) ?? []
      ).length;
      expect(mentionsRetour).toBe(0);
    }

    // Ligne 6 toujours sans zone / sans 0 mm.
    expect(/0\s*mm/.test(texteSimple)).toBe(true); // L1
    expect(texteSimple.toLowerCase()).toMatch(/hors des zones/);
  });
});
