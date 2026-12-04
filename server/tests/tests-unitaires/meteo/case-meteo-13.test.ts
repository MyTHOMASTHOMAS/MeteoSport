/**
 * CASE-METEO-13 — Heure ou valeur manquante signalée, sans être calculée
 * (SPEC-METEO-03 AC-3, cas limite 1 ; SPEC-METEO-06 cas limite 3 ;
 * REQ-103, R-07 ; P-8 ; ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `forecast-window.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * 5 changements testés séparément depuis un jeu complet ; 72 heures
 * toujours présentes ; synthèse partielle si valeur manquante.
 *
 * Frontière : complètes → METEO-11 ; heures passées → METEO-14 ;
 * passage → METEO-18 ; périmée/panne → METEO-26/27 ; pluies → METEO-21 ;
 * écran → METEO-40 ; formulation messages hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `preparerPrevisions` ← SRV-DOM-016 → SRV-DOM-014
 *   `forecast-window.engine.ts` (`signature-server-domain.md`)
 * - `HORIZON_PREVISIONS_JOURS` ← SHD-CST-005 (`signature-shared.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { HORIZON_PREVISIONS_JOURS } from "@meteosport/shared/constants/weather.constants.js";
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { preparerPrevisions } from "../../../src/domain/meteo/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const INSTANT_ISO = "2027-01-15T00:10:00.000+04:00";
const DATE_MAJ_ISO = "2027-01-15T00:00:00.000+04:00";
const AGE_MAX_HEURES = 6;
const ZONE_ID = "zone-test";

const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";
const JOURS = Object.freeze([JOUR_15, JOUR_16, JOUR_17] as const);

/** Valeurs de base — Gherkin (chaque heure des 3 jours). */
const BASE = Object.freeze({
  temperatureC: 20,
  pluieMm: 0.5,
  ventMoyenKmh: 10,
  rafalesKmh: 20,
});

type Mesure = number | null | undefined;
type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC?: Mesure;
  readonly pluieMm?: Mesure;
  readonly ventMoyenKmh?: Mesure;
  readonly rafalesKmh?: Mesure;
  readonly ensoleillement?: Mesure;
};

type SyntheseAttendue = {
  readonly temperatureMinC: number | "indisponible";
  readonly temperatureMaxC: number | "indisponible";
  readonly pluieTotaleMm: number | "indisponible";
  readonly ventMoyenMaxKmh: number | "indisponible";
  readonly rafalesMaxKmh: number | "indisponible";
  readonly partielle: boolean;
};

type Changement = {
  readonly n: number;
  readonly jourConcerne: string;
  readonly construire: () => readonly PrevisionHoraire[];
  readonly heuresIndisponibles: ReadonlySet<number> | "toutes";
  /** Pour n°3 : seule la pluie de 10h ; pour n°4 : rafales toutes heures. */
  readonly mesureIndisponible?: "pluie" | "rafales";
  readonly heureMesureAbsente?: number;
  readonly synthese: SyntheseAttendue;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function debutCreneau(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${jour}T${hh}:00:00.000+04:00`;
}

/** Jeu complet 72 heures — Données (remis avant chaque changement). */
function previsionsCompletes(
  mutateur?: (
    jour: string,
    heure: number,
    creneau: PrevisionHoraire,
  ) => PrevisionHoraire | null,
): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];
  for (const jour of JOURS) {
    for (let h = 0; h < 24; h += 1) {
      const base: PrevisionHoraire = gelerProfond({
        debutIso: debutCreneau(jour, h),
        temperatureC: BASE.temperatureC,
        pluieMm: BASE.pluieMm,
        ventMoyenKmh: BASE.ventMoyenKmh,
        rafalesKmh: BASE.rafalesKmh,
        ensoleillement: h,
      });
      if (mutateur) {
        const m = mutateur(jour, h, base);
        if (m === null) {
          continue; // heure non couverte = absente des reçues
        }
        heures.push(m);
      } else {
        heures.push(base);
      }
    }
  }
  return Object.freeze(heures);
}

const CHANGEMENTS: readonly Changement[] = Object.freeze([
  Object.freeze({
    n: 1,
    jourConcerne: JOUR_17,
    // 24 °C à 17h, puis aucune prévision 18h–23h
    construire: () =>
      previsionsCompletes((jour, heure, creneau) => {
        if (jour !== JOUR_17) return creneau;
        if (heure >= 18) return null;
        if (heure === 17) {
          return gelerProfond({ ...creneau, temperatureC: 24 });
        }
        return creneau;
      }),
    heuresIndisponibles: Object.freeze(new Set([18, 19, 20, 21, 22, 23])),
    synthese: Object.freeze({
      temperatureMinC: 20,
      temperatureMaxC: 24,
      pluieTotaleMm: 9,
      ventMoyenMaxKmh: 10,
      rafalesMaxKmh: 20,
      partielle: true,
    }),
  }),
  Object.freeze({
    n: 2,
    jourConcerne: JOUR_17,
    construire: () =>
      previsionsCompletes((jour, _heure, creneau) =>
        jour === JOUR_17 ? null : creneau,
      ),
    heuresIndisponibles: "toutes",
    synthese: Object.freeze({
      temperatureMinC: "indisponible" as const,
      temperatureMaxC: "indisponible" as const,
      pluieTotaleMm: "indisponible" as const,
      ventMoyenMaxKmh: "indisponible" as const,
      rafalesMaxKmh: "indisponible" as const,
      partielle: true,
    }),
  }),
  Object.freeze({
    n: 3,
    jourConcerne: JOUR_16,
    construire: () =>
      previsionsCompletes((jour, heure, creneau) => {
        if (jour !== JOUR_16) return creneau;
        if (heure === 9) {
          return gelerProfond({ ...creneau, pluieMm: 2 });
        }
        if (heure === 10) {
          // Heure présente, pluie absente (pas 0).
          return gelerProfond({
            debutIso: creneau.debutIso,
            temperatureC: BASE.temperatureC,
            ventMoyenKmh: BASE.ventMoyenKmh,
            rafalesKmh: BASE.rafalesKmh,
            ensoleillement: 10,
            // pluieMm volontairement omise
          });
        }
        if (heure === 11) {
          return gelerProfond({ ...creneau, pluieMm: 4 });
        }
        return creneau;
      }),
    heuresIndisponibles: Object.freeze(new Set<number>()),
    mesureIndisponible: "pluie",
    heureMesureAbsente: 10,
    synthese: Object.freeze({
      temperatureMinC: 20,
      temperatureMaxC: 20,
      pluieTotaleMm: 16.5,
      ventMoyenMaxKmh: 10,
      rafalesMaxKmh: 20,
      partielle: true,
    }),
  }),
  Object.freeze({
    n: 4,
    jourConcerne: JOUR_16,
    construire: () =>
      previsionsCompletes((jour, heure, creneau) => {
        if (jour !== JOUR_16) return creneau;
        return gelerProfond({
          debutIso: creneau.debutIso,
          temperatureC: BASE.temperatureC,
          pluieMm: BASE.pluieMm,
          ventMoyenKmh: BASE.ventMoyenKmh,
          ensoleillement: heure,
          // rafalesKmh absentes toute la journée
        });
      }),
    heuresIndisponibles: Object.freeze(new Set<number>()),
    mesureIndisponible: "rafales",
    synthese: Object.freeze({
      temperatureMinC: 20,
      temperatureMaxC: 20,
      pluieTotaleMm: 12,
      ventMoyenMaxKmh: 10,
      rafalesMaxKmh: "indisponible" as const,
      partielle: true,
    }),
  }),
  Object.freeze({
    n: 5,
    jourConcerne: JOUR_15,
    construire: () =>
      previsionsCompletes((jour, _heure, creneau) => {
        if (jour !== JOUR_15) return creneau;
        return gelerProfond({ ...creneau, pluieMm: 0 });
      }),
    heuresIndisponibles: Object.freeze(new Set<number>()),
    synthese: Object.freeze({
      temperatureMinC: 20,
      temperatureMaxC: 20,
      pluieTotaleMm: 0,
      ventMoyenMaxKmh: 10,
      rafalesMaxKmh: 20,
      partielle: false,
    }),
  }),
]);

function contexte(previsionsHoraires: readonly PrevisionHoraire[]): unknown {
  return gelerProfond({
    zoneId: ZONE_ID,
    previsionsHoraires,
    instant: INSTANT_ISO,
    dateMiseAJour: DATE_MAJ_ISO,
    ageMaxHeures: AGE_MAX_HEURES,
    fuseau: FUSEAU_REUNION,
    horizonJours: HORIZON_PREVISIONS_JOURS,
  });
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function listeJours(resultat: unknown): unknown[] {
  const o = commeObjet(resultat);
  if (!o) return [];
  const jours =
    o.jours ?? o.previsionsParJour ?? o.joursPrevisions ?? o.horizon;
  return Array.isArray(jours) ? jours : [];
}

function dateJour(jour: unknown): string {
  const o = commeObjet(jour);
  if (!o) return enTexte(jour ?? "");
  const d = o.date ?? o.jour ?? o.dateLocale ?? o.jourLocal;
  return typeof d === "string" ? d.slice(0, 10) : "";
}

function heuresDuJour(jour: unknown): unknown[] {
  const o = commeObjet(jour);
  if (!o) return [];
  const heures =
    o.heures ?? o.previsionsHoraires ?? o.vueHoraire ?? o.creneaux;
  return Array.isArray(heures) ? heures : [];
}

function syntheseDuJour(jour: unknown): Record<string, unknown> | null {
  const o = commeObjet(jour);
  if (!o) return null;
  return commeObjet(o.synthese ?? o.resume ?? o.agregats ?? o.parJour);
}

function estPartielle(synthese: Record<string, unknown> | null): boolean {
  if (!synthese) return true;
  const p =
    synthese.partielle ??
    synthese.incomplete ??
    synthese.estPartielle ??
    synthese.synthesePartielle;
  return p === true;
}

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  return null;
}

function champMesure(
  objet: Record<string, unknown> | null,
  cles: readonly string[],
): unknown {
  if (!objet) return undefined;
  for (const cle of cles) {
    if (cle in objet) return objet[cle];
  }
  return undefined;
}

function estIndisponible(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined) return true;
  if (typeof valeur === "string") {
    const s = valeur.toLowerCase();
    return (
      s.includes("indisponible") ||
      s.includes("manquant") ||
      s.includes("absent") ||
      s === "n/a"
    );
  }
  if (typeof valeur === "object") {
    const o = valeur as Record<string, unknown>;
    if (o.indisponible === true || o.disponible === false) return true;
    if (o.statut === "indisponible" || o.etat === "indisponible") return true;
  }
  return false;
}

/** Indisponible ≠ 0 (revue CASE). */
function assertIndisponiblePasZero(
  valeur: unknown,
  etiquette: string,
): void {
  expect(estIndisponible(valeur), `${etiquette} indisponible`).toBe(true);
  expect(valeur === 0, `${etiquette} ≠ 0`).toBe(false);
  expect(nombre(valeur), `${etiquette} pas un nombre`).toBeNull();
}

function heureLocale(creneau: unknown): number | null {
  const o = commeObjet(creneau);
  if (!o) return null;
  const brut =
    o.heureLocale ?? o.heure ?? o.creneau ?? o.debutIso ?? o.debut;
  if (typeof brut === "number" && brut >= 0 && brut <= 23) return brut;
  if (typeof brut === "string") {
    const m = brut.match(/T(\d{2}):/) ?? brut.match(/^(\d{1,2})(?::|h)/i);
    if (m) {
      const h = Number(m[1]);
      if (brut.includes("+04") || !brut.includes("T") || brut.includes("+04")) {
        return h;
      }
      if (/^\d{4}-\d{2}-\d{2}T/.test(brut) && !brut.includes("+04")) {
        const utc = Date.parse(brut);
        if (Number.isFinite(utc)) {
          return new Date(utc + 4 * 3600_000).getUTCHours();
        }
      }
      return h;
    }
  }
  return null;
}

function mesuresCreneau(creneau: unknown): {
  temperatureC: unknown;
  pluieMm: unknown;
  ventMoyenKmh: unknown;
  rafalesKmh: unknown;
  ensoleillement: unknown;
  creneauEntierIndisponible: boolean;
} {
  const o = commeObjet(creneau);
  const creneauEntierIndisponible =
    o !== null &&
    (o.indisponible === true ||
      o.disponible === false ||
      o.statut === "indisponible" ||
      o.couvert === false);
  return {
    temperatureC: champMesure(o, [
      "temperatureC",
      "temperature",
      "tempC",
    ]),
    pluieMm: champMesure(o, ["pluieMm", "pluie", "precipitationMm"]),
    ventMoyenKmh: champMesure(o, [
      "ventMoyenKmh",
      "ventMoyen",
      "ventKmh",
    ]),
    rafalesKmh: champMesure(o, ["rafalesKmh", "rafales", "rafaleKmh"]),
    ensoleillement: champMesure(o, [
      "ensoleillement",
      "ensoleillementIndex",
      "soleil",
    ]),
    creneauEntierIndisponible,
  };
}

function assertValeurSynthese(
  obtenue: unknown,
  attendue: number | "indisponible",
  etiquette: string,
): void {
  if (attendue === "indisponible") {
    assertIndisponiblePasZero(obtenue, etiquette);
    return;
  }
  expect(nombre(obtenue), etiquette).toBe(attendue);
}

function jourParDate(resultat: unknown, date: string): unknown {
  return listeJours(resultat).find((j) => dateJour(j) === date);
}

function assertJourCompletNonPartiel(
  resultat: unknown,
  date: string,
  pluieAttendueParHeure: number,
): void {
  const jour = jourParDate(resultat, date);
  expect(jour, `jour ${date} présent`).toBeDefined();
  const heures = heuresDuJour(jour);
  expect(heures, `${date} : 24 h`).toHaveLength(24);

  for (let h = 0; h < 24; h += 1) {
    const m = mesuresCreneau(heures[h]);
    expect(m.creneauEntierIndisponible, `${date} ${h}h couvert`).toBe(false);
    expect(nombre(m.temperatureC), `${date} ${h}h temp`).toBe(
      BASE.temperatureC,
    );
    expect(nombre(m.pluieMm), `${date} ${h}h pluie`).toBe(pluieAttendueParHeure);
    expect(nombre(m.ventMoyenKmh), `${date} ${h}h vent`).toBe(
      BASE.ventMoyenKmh,
    );
    expect(nombre(m.rafalesKmh), `${date} ${h}h rafales`).toBe(BASE.rafalesKmh);
  }

  const syn = syntheseDuJour(jour);
  expect(estPartielle(syn), `${date} synthèse non partielle`).toBe(false);
  expect(
    nombre(
      champMesure(syn, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
    ),
  ).toBe(24 * pluieAttendueParHeure);
}

function assertChangement(ch: Changement): void {
  const horaires = ch.construire();
  const resultat = preparerPrevisions((contexte(horaires)) as Parameters<typeof preparerPrevisions>[0]);

  const jours = listeJours(resultat);
  expect(jours, `ch.${ch.n} : 3 jours`).toHaveLength(3);
  expect(jours.map(dateJour)).toEqual([...JOURS]);

  let totalHeures = 0;
  for (const jour of jours) {
    totalHeures += heuresDuJour(jour).length;
  }
  expect(totalHeures, `ch.${ch.n} : 72 heures`).toBe(72);

  const jourConcerne = jourParDate(resultat, ch.jourConcerne);
  expect(jourConcerne).toBeDefined();
  const heures = heuresDuJour(jourConcerne);
  expect(heures).toHaveLength(24);

  for (let h = 0; h < 24; h += 1) {
    const creneau = heures[h]!;
    expect(heureLocale(creneau), `ch.${ch.n} ordre ${h}`).toBe(h);
    const m = mesuresCreneau(creneau);

    const heureNonCouverte =
      ch.heuresIndisponibles === "toutes" ||
      (ch.heuresIndisponibles instanceof Set &&
        ch.heuresIndisponibles.has(h));

    if (heureNonCouverte) {
      // Toutes les mesures indisponibles (n°1 18–23, n°2 00–23).
      assertIndisponiblePasZero(
        m.creneauEntierIndisponible ? true : m.temperatureC,
        `ch.${ch.n} ${h}h temp`,
      );
      if (!m.creneauEntierIndisponible) {
        assertIndisponiblePasZero(m.temperatureC, `ch.${ch.n} ${h}h temp`);
        assertIndisponiblePasZero(m.pluieMm, `ch.${ch.n} ${h}h pluie`);
        assertIndisponiblePasZero(m.ventMoyenKmh, `ch.${ch.n} ${h}h vent`);
        assertIndisponiblePasZero(m.rafalesKmh, `ch.${ch.n} ${h}h rafales`);
        assertIndisponiblePasZero(
          m.ensoleillement,
          `ch.${ch.n} ${h}h soleil`,
        );
      }
      continue;
    }

    if (
      ch.mesureIndisponible === "pluie" &&
      ch.heureMesureAbsente === h
    ) {
      // N°3 : pluie absente à 10h ; autres mesures gardées.
      assertIndisponiblePasZero(m.pluieMm, `ch.${ch.n} 10h pluie`);
      expect(nombre(m.temperatureC)).toBe(BASE.temperatureC);
      expect(nombre(m.ventMoyenKmh)).toBe(BASE.ventMoyenKmh);
      expect(nombre(m.rafalesKmh)).toBe(BASE.rafalesKmh);
      expect(nombre(m.ensoleillement)).toBe(10);
      continue;
    }

    if (ch.mesureIndisponible === "rafales") {
      // N°4 : rafales absentes ; autres mesures gardées.
      assertIndisponiblePasZero(m.rafalesKmh, `ch.${ch.n} ${h}h rafales`);
      expect(nombre(m.temperatureC)).toBe(BASE.temperatureC);
      expect(nombre(m.pluieMm)).toBe(BASE.pluieMm);
      expect(nombre(m.ventMoyenKmh)).toBe(BASE.ventMoyenKmh);
      continue;
    }

    // Heures couvertes normales.
    if (ch.n === 1 && h === 17) {
      expect(nombre(m.temperatureC)).toBe(24);
    } else if (ch.n === 5) {
      expect(nombre(m.pluieMm), `ch.5 ${h}h pluie = 0`).toBe(0);
      expect(nombre(m.temperatureC)).toBe(BASE.temperatureC);
    } else if (ch.n === 3 && (h === 9 || h === 11)) {
      expect(nombre(m.pluieMm)).toBe(h === 9 ? 2 : 4);
      expect(nombre(m.temperatureC)).toBe(BASE.temperatureC);
    } else {
      expect(nombre(m.temperatureC)).toBe(BASE.temperatureC);
      expect(nombre(m.pluieMm)).toBe(BASE.pluieMm);
    }
    if (ch.n !== 4) {
      expect(nombre(m.rafalesKmh)).toBe(BASE.rafalesKmh);
    }
    expect(nombre(m.ventMoyenKmh)).toBe(BASE.ventMoyenKmh);
  }

  const syn = syntheseDuJour(jourConcerne);
  expect(estPartielle(syn), `ch.${ch.n} partielle`).toBe(ch.synthese.partielle);

  assertValeurSynthese(
    champMesure(syn, [
      "temperatureMinC",
      "temperatureMinimale",
      "tempMinC",
    ]),
    ch.synthese.temperatureMinC,
    `ch.${ch.n} temp min`,
  );
  assertValeurSynthese(
    champMesure(syn, [
      "temperatureMaxC",
      "temperatureMaximale",
      "tempMaxC",
    ]),
    ch.synthese.temperatureMaxC,
    `ch.${ch.n} temp max`,
  );
  assertValeurSynthese(
    champMesure(syn, [
      "pluieTotaleMm",
      "pluieTotale",
      "cumulPluieMm",
      "pluieMm",
    ]),
    ch.synthese.pluieTotaleMm,
    `ch.${ch.n} pluie totale`,
  );
  assertValeurSynthese(
    champMesure(syn, [
      "ventMoyenMaxKmh",
      "ventMoyenMaximal",
      "ventMaxKmh",
    ]),
    ch.synthese.ventMoyenMaxKmh,
    `ch.${ch.n} vent max`,
  );
  assertValeurSynthese(
    champMesure(syn, [
      "rafalesMaxKmh",
      "rafalesMaximales",
      "rafalesMax",
    ]),
    ch.synthese.rafalesMaxKmh,
    `ch.${ch.n} rafales max`,
  );

  // Autres jours complets, synthèse non partielle.
  for (const autre of JOURS) {
    if (autre === ch.jourConcerne) continue;
    assertJourCompletNonPartiel(resultat, autre, BASE.pluieMm);
  }
}

describe("CASE-METEO-13 — heure ou valeur manquante", () => {
  it("test_CASE_METEO_13_heure_ou_valeur_manquante", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    let partielles = 0;
    let totalSyntheses = 0;

    for (const ch of CHANGEMENTS) {
      // Remise à l'état complet avant chaque changement (revue CASE).
      const complet = previsionsCompletes();
      expect(complet.length).toBe(72);

      assertChangement(ch);

      totalSyntheses += 3;
      if (ch.synthese.partielle) {
        partielles += 1;
      }
    }

    // 4 partielles sur le jour concerné × 5 changements ; autres jours non.
    expect(partielles).toBe(4);
    expect(totalSyntheses).toBe(15);
  });
});
