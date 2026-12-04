/**
 * CASE-METEO-40 — Écran des prévisions sur 3 jours
 * (SPEC-METEO-03 AC-1/AC-3 interface, cas limite 1 ; REQ-031, REQ-104,
 * R-07, P-8 ; ADR-005, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * mobile 360 px ; réponses serveur simulées (jamais recalculées) ;
 * actions écran zone / jour / vue.
 *
 * Frontière : préparation → METEO-11/13 ; heures → METEO-14/15 ;
 * zones → METEO-12 ; passages → METEO-41 ; panne → METEO-43 ;
 * marines/vigilances → PECHE-03 ; formulation/couleurs hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `ForecastDays` ← WEB-FT-023 (`signature-web-components.md`)
 * - `SpotForecast` ← WEB-FT-027 ; `FreshnessNotice` ← WEB-FT-024
 * - `TrailResultPage` ← WEB-PG-008 ; `SpotPage` ← WEB-PG-012
 *   (`signature-web-src.md`)
 * - `useZoneForecast` ← WEB-HK-011 ; `weather.api` ← WEB-API-004
 *   (`signature-web-etat.md`)
 * - Schémas prévisions ← SHD-SCH-008 (`signature-shared.md`)
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ForecastDays } from "../../../src/components/features/meteo/forecast-days.js";
import { SpotForecast } from "../../../src/components/features/peche/spot-forecast.js";
import { SpotPage } from "../../../src/pages/spot-page.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";
import {
  creerPrevisionsSpot,
  creerPrevisionsZone,
} from "../../helpers/meteo.fixture.js";

const FUSEAU_PROCESSUS = "UTC";
const LARGEUR_MOBILE = 360;
const INSTANT = "2027-01-15T22:10:00.000+04:00";

const ZONE_MAFATE = "Cirque de Mafate";
const ZONE_POSSESSION = "La Possession";
const ID_MAFATE = "cirque-de-mafate";
const ID_POSSESSION = "la-possession";
const ID_SPOT = "spot-mafate";

const MAJ_MAFATE = "2027-01-15T20:00:00.000+04:00";
const MAJ_POSSESSION = "2027-01-15T21:00:00.000+04:00";

const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";

type Mesure = number | null;

type Creneau = {
  readonly heure: number;
  readonly temperatureC: Mesure;
  readonly pluieMm: Mesure;
  readonly ventMoyenKmh: Mesure;
  readonly rafalesKmh: Mesure;
  readonly ensoleillement: Mesure;
  readonly indisponible: boolean;
};

type Synthese = {
  readonly temperatureMinC: number;
  readonly temperatureMaxC: number;
  readonly pluieTotaleMm: number;
  readonly ventMoyenMaxKmh: number;
  readonly rafalesMaxKmh: number;
  readonly premiereHeure: number;
  readonly partielle: boolean;
};

type JourPrevisions = {
  readonly date: string;
  readonly libelle: "aujourd'hui" | "demain" | "après-demain";
  readonly heures: readonly Creneau[];
  readonly synthese: Synthese;
};

type ZonePrevisions = {
  readonly zoneId: string;
  readonly nom: string;
  readonly dateMiseAJour: string;
  readonly jours: readonly JourPrevisions[];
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

/** Valeurs horaires distinctes par zone/jour/heure — Données CASE. */
function valeurBase(
  zoneCode: number,
  jourIndex: number,
  heure: number,
  mesure: "temp" | "pluie" | "vent" | "rafales" | "soleil",
): number {
  if (mesure === "soleil") return heure;
  if (mesure === "pluie") return 0; // pluies fournies à 0 mm sauf exceptions
  const seed = zoneCode * 100 + jourIndex * 30 + heure;
  if (mesure === "temp") return 15 + (seed % 12);
  if (mesure === "vent") return 5 + (seed % 20);
  return 10 + (seed % 40);
}

function creneau(
  zoneCode: number,
  jourIndex: number,
  heure: number,
  options?: {
    indisponibleTotal?: boolean;
    pluieAbsente?: boolean;
    pluieMm?: number;
    temperatureC?: number;
    ventMoyenKmh?: number;
    rafalesKmh?: number;
  },
): Creneau {
  if (options?.indisponibleTotal) {
    return gelerProfond({
      heure,
      temperatureC: null,
      pluieMm: null,
      ventMoyenKmh: null,
      rafalesKmh: null,
      ensoleillement: null,
      indisponible: true,
    });
  }
  return gelerProfond({
    heure,
    temperatureC:
      options?.temperatureC ?? valeurBase(zoneCode, jourIndex, heure, "temp"),
    pluieMm: options?.pluieAbsente
      ? null
      : (options?.pluieMm ?? valeurBase(zoneCode, jourIndex, heure, "pluie")),
    ventMoyenKmh:
      options?.ventMoyenKmh ?? valeurBase(zoneCode, jourIndex, heure, "vent"),
    rafalesKmh:
      options?.rafalesKmh ?? valeurBase(zoneCode, jourIndex, heure, "rafales"),
    ensoleillement: valeurBase(zoneCode, jourIndex, heure, "soleil"),
    indisponible: false,
  });
}

function heuresPlage(
  zoneCode: number,
  jourIndex: number,
  debut: number,
  fin: number,
  mutateur?: (h: number, c: Creneau) => Creneau,
): Creneau[] {
  const liste: Creneau[] = [];
  for (let h = debut; h <= fin; h += 1) {
    const base = creneau(zoneCode, jourIndex, h);
    liste.push(mutateur ? mutateur(h, base) : base);
  }
  return liste;
}

function previsionsMafate(): ZonePrevisions {
  const code = 1;
  return gelerProfond({
    zoneId: ID_MAFATE,
    nom: ZONE_MAFATE,
    dateMiseAJour: MAJ_MAFATE,
    jours: [
      {
        date: JOUR_15,
        libelle: "aujourd'hui" as const,
        heures: heuresPlage(code, 0, 22, 23, (h) =>
          creneau(code, 0, h, {
            temperatureC: h === 22 ? 20 : 21,
            pluieMm: 0,
            ventMoyenKmh: 10,
            rafalesKmh: 20,
          }),
        ),
        synthese: {
          temperatureMinC: 20,
          temperatureMaxC: 21,
          pluieTotaleMm: 0,
          ventMoyenMaxKmh: 10,
          rafalesMaxKmh: 20,
          premiereHeure: 22,
          partielle: false,
        },
      },
      {
        date: JOUR_16,
        libelle: "demain" as const,
        heures: heuresPlage(code, 1, 0, 23, (h, c) =>
          h === 10
            ? creneau(code, 1, h, { pluieAbsente: true })
            : gelerProfond({ ...c, pluieMm: h === 9 ? 2 : h === 11 ? 4 : 0 }),
        ),
        // Synthèse serveur volontairement distincte d'un recalcul local.
        synthese: {
          temperatureMinC: 18,
          temperatureMaxC: 27,
          pluieTotaleMm: 6,
          ventMoyenMaxKmh: 30,
          rafalesMaxKmh: 50,
          premiereHeure: 0,
          partielle: true,
        },
      },
      {
        date: JOUR_17,
        libelle: "après-demain" as const,
        heures: heuresPlage(code, 2, 0, 23, (h, c) =>
          h >= 18
            ? creneau(code, 2, h, { indisponibleTotal: true })
            : gelerProfond({ ...c, pluieMm: 0.5 }),
        ),
        synthese: {
          temperatureMinC: 17,
          temperatureMaxC: 24,
          pluieTotaleMm: 9,
          ventMoyenMaxKmh: 10,
          rafalesMaxKmh: 20,
          premiereHeure: 0,
          partielle: true,
        },
      },
    ],
  });
}

function previsionsPossession(): ZonePrevisions {
  const code = 2;
  return gelerProfond({
    zoneId: ID_POSSESSION,
    nom: ZONE_POSSESSION,
    dateMiseAJour: MAJ_POSSESSION,
    jours: [
      {
        date: JOUR_15,
        libelle: "aujourd'hui" as const,
        heures: heuresPlage(code, 0, 22, 23, (h) =>
          creneau(code, 0, h, {
            temperatureC: h === 22 ? 24 : 25,
            pluieMm: 0,
            ventMoyenKmh: 8,
            rafalesKmh: 15,
          }),
        ),
        synthese: {
          temperatureMinC: 24,
          temperatureMaxC: 25,
          pluieTotaleMm: 0,
          ventMoyenMaxKmh: 8,
          rafalesMaxKmh: 15,
          premiereHeure: 22,
          partielle: false,
        },
      },
      {
        date: JOUR_16,
        libelle: "demain" as const,
        heures: heuresPlage(code, 1, 0, 23, (_h, c) =>
          gelerProfond({ ...c, pluieMm: 0 }),
        ),
        synthese: {
          temperatureMinC: 22,
          temperatureMaxC: 30,
          pluieTotaleMm: 2,
          ventMoyenMaxKmh: 20,
          rafalesMaxKmh: 35,
          premiereHeure: 0,
          partielle: false,
        },
      },
      {
        date: JOUR_17,
        libelle: "après-demain" as const,
        heures: heuresPlage(code, 2, 0, 23, (_h, c) =>
          gelerProfond({ ...c, pluieMm: 0 }),
        ),
        synthese: {
          temperatureMinC: 22,
          temperatureMaxC: 29,
          pluieTotaleMm: 0,
          ventMoyenMaxKmh: 15,
          rafalesMaxKmh: 25,
          premiereHeure: 0,
          partielle: false,
        },
      },
    ],
  });
}

const MAFATE = previsionsMafate();
const POSSESSION = previsionsPossession();
const ZONES_ITINERAIRE = Object.freeze([MAFATE, POSSESSION]);

/** Prévisions de zone au format du contrat `shared` (SHD-SCH-008). */
function versContrat(zone: ZonePrevisions): unknown {
  return creerPrevisionsZone({
    zoneId: zone.zoneId,
    nomZone: zone.nom,
    dateDonnee: zone.dateMiseAJour,
    jours: zone.jours,
  });
}

/** Prévisions du spot rattaché à la zone, au format du contrat. */
function spotContrat(zone: ZonePrevisions): unknown {
  return creerPrevisionsSpot({ spotId: ID_SPOT, meteo: versContrat(zone) });
}

function compterHeures(zone: ZonePrevisions): number {
  return zone.jours.reduce((n, j) => n + j.heures.length, 0);
}

function compterIndisponibles(zone: ZonePrevisions): number {
  let n = 0;
  for (const jour of zone.jours) {
    for (const c of jour.heures) {
      if (c.indisponible) {
        n += 5; // 5 mesures
      } else {
        if (c.pluieMm === null) n += 1;
        if (c.temperatureC === null) n += 1;
        if (c.ventMoyenKmh === null) n += 1;
        if (c.rafalesKmh === null) n += 1;
        if (c.ensoleillement === null) n += 1;
      }
    }
  }
  return n;
}

function formatHeure(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

function formatMajAffichee(iso: string): RegExp {
  // 15/01 à 20h00 ou 21h00 — heure Réunion, indépendante du fuseau machine.
  if (iso.includes("T20:00")) {
    return /15\/01.*20\s*h|20:00|20h00/i;
  }
  return /15\/01.*21\s*h|21:00|21h00/i;
}

async function selectionner(
  user: ReturnType<typeof userEvent.setup>,
  nom: RegExp | string,
): Promise<void> {
  const el =
    screen.queryByRole("tab", { name: nom }) ??
    screen.queryByRole("button", { name: nom }) ??
    screen.queryByRole("radio", { name: nom }) ??
    screen.getByText(nom);
  await user.click(el);
}

async function afficherVueHoraire(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await selectionner(user, /heure par heure|horaire|par heure/i);
}

async function afficherVueJour(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await selectionner(user, /par jour|synthèse|journalier/i);
}

function zoneCourante(): HTMLElement {
  const region =
    screen.queryByRole("region", { name: /prévisions|météo|zone/i }) ??
    screen.queryByTestId("forecast-days") ??
    document.body;
  return region;
}

function texteZone(): string {
  return zoneCourante().textContent ?? "";
}

function assertNomEtDate(
  nom: string,
  majIso: string,
  autreNom: string,
  autreMaj: string,
): void {
  const texte = texteZone();
  expect(texte.includes(nom), `nom ${nom}`).toBe(true);
  expect(formatMajAffichee(majIso).test(texte), `date MAJ ${nom}`).toBe(true);
  // Pas le nom/date de l'autre zone.
  expect(texte.includes(autreNom), `pas ${autreNom}`).toBe(false);
  expect(formatMajAffichee(autreMaj).test(texte), `pas MAJ autre`).toBe(false);
}

function assertIndisponibleAffiche(contexte: string): void {
  const texte = texteZone().toLowerCase();
  expect(
    /indisponible|non disponible|manquant|—|n\/a|absente/.test(texte),
    `${contexte} : signalement indisponible`,
  ).toBe(true);
  // Pas un faux « 0 » pour une valeur absente au même endroit critique.
}

function assertPluieZero(): void {
  expect(/0\s*mm/.test(texteZone()), "pluie 0 mm affichée « 0 mm »").toBe(true);
}

function assertSynthese(zone: ZonePrevisions, jourIndex: number): void {
  const jour = zone.jours[jourIndex]!;
  const syn = jour.synthese;
  const texte = texteZone();

  expect(texte.includes(String(syn.temperatureMinC))).toBe(true);
  expect(texte.includes(String(syn.temperatureMaxC))).toBe(true);
  expect(
    texte.includes(`${syn.pluieTotaleMm} mm`) ||
      texte.includes(String(syn.pluieTotaleMm)),
  ).toBe(true);
  expect(texte.includes(String(syn.ventMoyenMaxKmh))).toBe(true);
  expect(texte.includes(String(syn.rafalesMaxKmh))).toBe(true);

  if (syn.partielle) {
    expect(/partielle|incomplète/i.test(texte), "mention partielle").toBe(true);
  } else {
    expect(/partielle|incomplète/i.test(texte), "pas partielle").toBe(false);
  }

  if (jour.libelle === "aujourd'hui") {
    expect(
      /22\s*h|22:00|à partir de 22/i.test(texte),
      "début synthèse 22h00",
    ).toBe(true);
  }
}

function assertCreneauHoraire(c: Creneau, etiquette: string): void {
  const texte = texteZone();
  const hh = formatHeure(c.heure);
  expect(
    texte.includes(hh) || texte.includes(`${c.heure}h`),
    `${etiquette} heure ${hh}`,
  ).toBe(true);

  if (c.indisponible) {
    assertIndisponibleAffiche(`${etiquette} ${hh} total`);
    return;
  }

  if (c.temperatureC !== null) {
    expect(texte.includes(String(c.temperatureC))).toBe(true);
  }
  if (c.pluieMm === null) {
    assertIndisponibleAffiche(`${etiquette} ${hh} pluie`);
    // Les autres mesures de 10h demain restent.
  } else if (c.pluieMm === 0) {
    assertPluieZero();
  } else {
    expect(texte.includes(String(c.pluieMm))).toBe(true);
  }
  if (c.ventMoyenKmh !== null) {
    expect(texte.includes(String(c.ventMoyenKmh))).toBe(true);
  }
  if (c.rafalesKmh !== null) {
    expect(texte.includes(String(c.rafalesKmh))).toBe(true);
  }
  if (c.ensoleillement !== null) {
    expect(texte.includes(String(c.ensoleillement))).toBe(true);
  }
}

function monterForecastDays(zones: readonly ZonePrevisions[]): void {
  render(
    <ForecastDays
      zones={zones.map(versContrat) as never}
      instant={INSTANT}
      vueInitiale="horaire"
    />,
  );
}

function monterSpotForecast(zone: ZonePrevisions): void {
  render(
    <MemoryRouter>
      <SpotForecast previsions={spotContrat(zone) as never} />
    </MemoryRouter>,
  );
}

describe("CASE-METEO-40 — écran des prévisions sur 3 jours", () => {
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    fixerLargeurMobile();
    expect(window.innerWidth).toBe(LARGEUR_MOBILE);

    // Contrôles de cohérence des jeux (Résultat attendu).
    expect(compterHeures(MAFATE)).toBe(50);
    expect(compterHeures(POSSESSION)).toBe(50);
    expect(compterIndisponibles(MAFATE)).toBe(31);
    expect(compterIndisponibles(POSSESSION)).toBe(0);

    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: "utilisateur.meteo40@exemple.re",
      roles: [ROLE_UTILISATEUR],
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn((entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      if (/\/api\/session\b/.test(url)) {
        return Promise.resolve(
          reponseJson({
            connecte: true,
            identifiant: "utilisateur.meteo40@exemple.re",
            roles: [ROLE_UTILISATEUR],
          }),
        );
      }
      if (/\/api\/meteo\/zones\/.*mafate.*\/previsions/i.test(url)) {
        return Promise.resolve(reponseJson(versContrat(MAFATE)));
      }
      if (/\/api\/meteo\/zones\/.*possession.*\/previsions/i.test(url)) {
        return Promise.resolve(reponseJson(versContrat(POSSESSION)));
      }
      if (/\/api\/spots\//.test(url)) {
        return Promise.resolve(reponseJson(spotContrat(MAFATE)));
      }
      if (/\/api\/trail\//.test(url)) {
        return Promise.resolve(
          reponseJson(
            creerReponseItineraire({
              trajetChoisi: creerTrajet({
                sentiers: [{ id: "s-mafate", nom: "Sentier Mafate" }],
                zones: [{ zoneId: ID_MAFATE, nomZone: ZONE_MAFATE }],
              }),
            }),
          ),
        );
      }
      return Promise.resolve(reponseJson({}));
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_METEO_40_ecran_des_previsions_sur_trois_jours", async () => {
    const user = userEvent.setup();

    // --- Itinéraire : ForecastDays (WEB-FT-023) ---
    monterForecastDays(ZONES_ITINERAIRE);

    let totalHeuresItineraire = 0;
    let synthesesPartielles = 0;
    let synthesesAvecDebut22 = 0;

    for (const zone of ZONES_ITINERAIRE) {
      await selectionner(user, new RegExp(zone.nom, "i"));
      const autre = zone.zoneId === ID_MAFATE ? POSSESSION : MAFATE;
      assertNomEtDate(
        zone.nom,
        zone.dateMiseAJour,
        autre.nom,
        autre.dateMiseAJour,
      );

      for (let j = 0; j < zone.jours.length; j += 1) {
        const jour = zone.jours[j]!;
        await selectionner(
          user,
          new RegExp(`^${jour.libelle.replace("'", "['’]?")}$`, "i"),
        );

        // Vue heure par heure
        await afficherVueHoraire(user);
        totalHeuresItineraire += jour.heures.length;
        expect(jour.heures.length).toBeGreaterThan(0);

        for (const c of jour.heures) {
          assertCreneauHoraire(c, `${zone.nom} ${jour.libelle}`);
        }

        // Cas particulier : 10h demain Mafate — pluie absente, autres gardées.
        if (zone.zoneId === ID_MAFATE && jour.date === JOUR_16) {
          const c10 = jour.heures.find((h) => h.heure === 10)!;
          expect(c10.pluieMm).toBeNull();
          expect(c10.temperatureC).not.toBeNull();
          expect(c10.ventMoyenKmh).not.toBeNull();
          expect(c10.rafalesKmh).not.toBeNull();
        }

        // Vue par jour — synthèse serveur (pas recalculée).
        await afficherVueJour(user);
        assertSynthese(zone, j);
        assertNomEtDate(
          zone.nom,
          zone.dateMiseAJour,
          autre.nom,
          autre.dateMiseAJour,
        );

        if (jour.synthese.partielle) synthesesPartielles += 1;
        if (jour.libelle === "aujourd'hui") synthesesAvecDebut22 += 1;
      }
    }

    expect(totalHeuresItineraire).toBe(100);
    expect(synthesesPartielles).toBe(2);
    expect(synthesesAvecDebut22).toBe(2);

    // --- Spot : mêmes infos que Cirque de Mafate ---
    cleanup();
    monterSpotForecast(MAFATE);

    let heuresSpot = 0;
    let partiellesSpot = 0;
    let debut22Spot = 0;

    for (let j = 0; j < MAFATE.jours.length; j += 1) {
      const jour = MAFATE.jours[j]!;
      await selectionner(
        user,
        new RegExp(`^${jour.libelle.replace("'", "['’]?")}$`, "i"),
      );

      await afficherVueHoraire(user);
      heuresSpot += jour.heures.length;
      for (const c of jour.heures) {
        assertCreneauHoraire(c, `spot ${jour.libelle}`);
      }

      await afficherVueJour(user);
      assertSynthese(MAFATE, j);
      expect(texteZone().includes(ZONE_MAFATE)).toBe(true);
      expect(formatMajAffichee(MAJ_MAFATE).test(texteZone())).toBe(true);

      if (jour.synthese.partielle) partiellesSpot += 1;
      if (jour.libelle === "aujourd'hui") debut22Spot += 1;
    }

    expect(heuresSpot).toBe(50);
    expect(partiellesSpot).toBe(2);
    expect(debut22Spot).toBe(1);

    // Les deux vues existent aussi via les pages (WEB-PG-008 / 012).
    cleanup();
    render(
      <MemoryRouter initialEntries={["/trail/resultat"]}>
        <Routes>
          <Route
            path="/trail/resultat"
            element={
              <TrailResultPage
                resultat={
                  creerReponseItineraire({
                    trajetChoisi: creerTrajet({
                      sentiers: [{ id: "s-mafate", nom: "Sentier Mafate" }],
                      zones: [{ zoneId: ID_MAFATE, nomZone: ZONE_MAFATE }],
                    }),
                  }) as never
                }
              />
            }
          />
          <Route path="/spots/:id" element={<SpotPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      screen.queryByText(/heure par heure|par jour|prévisions/i) ??
        screen.queryByTestId("forecast-days"),
    ).toBeTruthy();
  });
});
