/**
 * CASE-METEO-14 — Heures passées retirées, heure en cours gardée
 * (SPEC-METEO-03 AC-4, cas limite 2 ; P-7, P-8 ; REQ-031 ;
 * ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `forecast-window.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * Cinq horloges ; synthèse d'aujourd'hui bornée aux heures restantes ;
 * heure passée manquante n'implique pas partielle.
 *
 * Frontière : manquante à venir → METEO-13 ; changement jour → METEO-15 ;
 * départ passé tronçon → METEO-32 ; page spot → PECHE-03 ;
 * affichage heure début synthèse → METEO-40.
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
const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";
const JOURS = Object.freeze([JOUR_15, JOUR_16, JOUR_17] as const);
const AGE_MAX_HEURES = 6;
const ZONE_ID = "zone-test";

/** Demain / après-demain — Données CASE. */
const AUTRE_JOUR = Object.freeze({
  temperatureC: 24,
  pluieMm: 0.5,
  ventMoyenKmh: 12,
  rafalesKmh: 25,
});

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly ensoleillement: number;
};

type AttenteHorloge = {
  readonly horloge: string;
  readonly premiereHeure: number;
  readonly nombreHeures: number;
  readonly temperatureMinC: number;
  readonly temperatureMaxC: number;
  readonly pluieTotaleMm: number;
  readonly ventMoyenMaxKmh: number;
  readonly rafalesMaxKmh: number;
};

const ATTENTES: readonly AttenteHorloge[] = Object.freeze([
  Object.freeze({
    horloge: "00:00",
    premiereHeure: 0,
    nombreHeures: 24,
    temperatureMinC: 15,
    temperatureMaxC: 35,
    pluieTotaleMm: 12,
    ventMoyenMaxKmh: 60,
    rafalesMaxKmh: 90,
  }),
  Object.freeze({
    horloge: "10:40",
    premiereHeure: 10,
    nombreHeures: 14,
    temperatureMinC: 20,
    temperatureMaxC: 30,
    pluieTotaleMm: 4,
    ventMoyenMaxKmh: 40,
    rafalesMaxKmh: 70,
  }),
  Object.freeze({
    horloge: "10:59",
    premiereHeure: 10,
    nombreHeures: 14,
    temperatureMinC: 20,
    temperatureMaxC: 30,
    pluieTotaleMm: 4,
    ventMoyenMaxKmh: 40,
    rafalesMaxKmh: 70,
  }),
  Object.freeze({
    horloge: "11:00",
    premiereHeure: 11,
    nombreHeures: 13,
    temperatureMinC: 20,
    temperatureMaxC: 25,
    pluieTotaleMm: 1,
    ventMoyenMaxKmh: 20,
    rafalesMaxKmh: 30,
  }),
  Object.freeze({
    horloge: "23:59",
    premiereHeure: 23,
    nombreHeures: 1,
    temperatureMinC: 20,
    temperatureMaxC: 20,
    pluieTotaleMm: 1,
    ventMoyenMaxKmh: 20,
    rafalesMaxKmh: 30,
  }),
]);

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

function instantHorloge(hhMm: string): string {
  return `${JOUR_15}T${hhMm}:00.000+04:00`;
}

/** Valeurs du 15/01 — Gherkin. */
function valeursJour15(heure: number): Omit<PrevisionHoraire, "debutIso"> {
  if (heure <= 8) {
    return {
      temperatureC: 15,
      pluieMm: 0,
      ventMoyenKmh: 10,
      rafalesKmh: 15,
      ensoleillement: heure,
    };
  }
  if (heure === 9) {
    return {
      temperatureC: 35,
      pluieMm: 8,
      ventMoyenKmh: 60,
      rafalesKmh: 90,
      ensoleillement: 9,
    };
  }
  if (heure === 10) {
    return {
      temperatureC: 30,
      pluieMm: 3,
      ventMoyenKmh: 40,
      rafalesKmh: 70,
      ensoleillement: 10,
    };
  }
  if (heure >= 11 && heure <= 22) {
    return {
      temperatureC: 25,
      pluieMm: 0,
      ventMoyenKmh: 10,
      rafalesKmh: 15,
      ensoleillement: heure,
    };
  }
  // 23h
  return {
    temperatureC: 20,
    pluieMm: 1,
    ventMoyenKmh: 20,
    rafalesKmh: 30,
    ensoleillement: 23,
  };
}

/**
 * Toutes les heures des 3 jours, y compris passées — revue CASE.
 * `sans09h` : retire seulement 15/01 09h00 (2ᵉ scénario).
 */
function construirePrevisions(options?: {
  sans09h?: boolean;
}): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];
  for (let h = 0; h < 24; h += 1) {
    if (options?.sans09h && h === 9) {
      continue;
    }
    heures.push(
      gelerProfond({
        debutIso: debutCreneau(JOUR_15, h),
        ...valeursJour15(h),
      }),
    );
  }
  for (const jour of [JOUR_16, JOUR_17] as const) {
    for (let h = 0; h < 24; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: debutCreneau(jour, h),
          temperatureC: AUTRE_JOUR.temperatureC,
          pluieMm: AUTRE_JOUR.pluieMm,
          ventMoyenKmh: AUTRE_JOUR.ventMoyenKmh,
          rafalesKmh: AUTRE_JOUR.rafalesKmh,
          ensoleillement: h,
        }),
      );
    }
  }
  return Object.freeze(heures);
}

/** MAJ = dernière heure exacte avant/égale à l'horloge — Données. */
function dateMajPourHorloge(hhMm: string): string {
  const [hStr] = hhMm.split(":");
  const h = Number(hStr);
  return debutCreneau(JOUR_15, h);
}

function contexte(
  instant: string,
  previsionsHoraires: readonly PrevisionHoraire[],
  dateMiseAJour: string,
): unknown {
  return gelerProfond({
    zoneId: ZONE_ID,
    previsionsHoraires,
    instant,
    dateMiseAJour,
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

function heureLocale(creneau: unknown): number | null {
  const o = commeObjet(creneau);
  if (!o) return null;
  const brut =
    o.heureLocale ?? o.heure ?? o.creneau ?? o.debutIso ?? o.debut;
  if (typeof brut === "number" && brut >= 0 && brut <= 23) return brut;
  if (typeof brut === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(brut)) {
      if (brut.includes("+04")) {
        const m = brut.match(/T(\d{2}):/);
        return m ? Number(m[1]) : null;
      }
      const utc = Date.parse(brut);
      if (Number.isFinite(utc)) {
        return new Date(utc + 4 * 3600_000).getUTCHours();
      }
    }
    const m = brut.match(/^(\d{1,2})(?::|h)/i);
    if (m) return Number(m[1]);
  }
  return null;
}

function premiereHeureSynthese(
  synthese: Record<string, unknown> | null,
): number | null {
  if (!synthese) return null;
  const brut = champMesure(synthese, [
    "premiereHeure",
    "heureDebut",
    "debutHeure",
    "heureDebutSynthese",
    "fromHour",
  ]);
  if (typeof brut === "number" && brut >= 0 && brut <= 23) return brut;
  if (typeof brut === "string") {
    const m = brut.match(/(\d{1,2})/);
    if (m) return Number(m[1]);
  }
  return null;
}

function jourParDate(resultat: unknown, date: string): unknown {
  return listeJours(resultat).find((j) => dateJour(j) === date);
}

function assertSynthese(
  syn: Record<string, unknown> | null,
  attendue: AttenteHorloge,
  etiquette: string,
): void {
  expect(estPartielle(syn), `${etiquette} non partielle`).toBe(false);
  expect(
    premiereHeureSynthese(syn),
    `${etiquette} heure début synthèse`,
  ).toBe(attendue.premiereHeure);
  expect(
    nombre(
      champMesure(syn, [
        "temperatureMinC",
        "temperatureMinimale",
        "tempMinC",
      ]),
    ),
    `${etiquette} temp min`,
  ).toBe(attendue.temperatureMinC);
  expect(
    nombre(
      champMesure(syn, [
        "temperatureMaxC",
        "temperatureMaximale",
        "tempMaxC",
      ]),
    ),
    `${etiquette} temp max`,
  ).toBe(attendue.temperatureMaxC);
  expect(
    nombre(
      champMesure(syn, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
    ),
    `${etiquette} pluie`,
  ).toBe(attendue.pluieTotaleMm);
  expect(
    nombre(
      champMesure(syn, [
        "ventMoyenMaxKmh",
        "ventMoyenMaximal",
        "ventMaxKmh",
      ]),
    ),
    `${etiquette} vent`,
  ).toBe(attendue.ventMoyenMaxKmh);
  expect(
    nombre(
      champMesure(syn, [
        "rafalesMaxKmh",
        "rafalesMaximales",
        "rafalesMax",
      ]),
    ),
    `${etiquette} rafales`,
  ).toBe(attendue.rafalesMaxKmh);
}

function assertAujourdhui(
  resultat: unknown,
  attendue: AttenteHorloge,
): void {
  const jour = jourParDate(resultat, JOUR_15);
  expect(jour, "aujourd'hui présent").toBeDefined();
  const heures = heuresDuJour(jour);
  expect(heures, `nb heures @ ${attendue.horloge}`).toHaveLength(
    attendue.nombreHeures,
  );

  // Liste exacte : premiereHeure … 23.
  const attendues = Array.from(
    { length: attendue.nombreHeures },
    (_, i) => attendue.premiereHeure + i,
  );
  const obtenues = heures.map((c) => heureLocale(c));
  expect(obtenues, `heures exactes @ ${attendue.horloge}`).toEqual(attendues);

  // Aucune heure passée.
  for (const h of obtenues) {
    expect(h).not.toBeNull();
    expect(h! >= attendue.premiereHeure).toBe(true);
  }

  assertSynthese(syntheseDuJour(jour), attendue, `@ ${attendue.horloge}`);
}

function assertAutreJourComplet(resultat: unknown, date: string): void {
  const jour = jourParDate(resultat, date);
  expect(jour, `${date} présent`).toBeDefined();
  const heures = heuresDuJour(jour);
  expect(heures, `${date} : 24 h`).toHaveLength(24);
  for (let h = 0; h < 24; h += 1) {
    expect(heureLocale(heures[h])).toBe(h);
  }
  const syn = syntheseDuJour(jour);
  expect(estPartielle(syn), `${date} non partielle`).toBe(false);
  expect(
    nombre(
      champMesure(syn, [
        "temperatureMinC",
        "temperatureMinimale",
        "tempMinC",
      ]),
    ),
  ).toBe(24);
  expect(
    nombre(
      champMesure(syn, [
        "temperatureMaxC",
        "temperatureMaximale",
        "tempMaxC",
      ]),
    ),
  ).toBe(24);
  expect(
    nombre(
      champMesure(syn, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
    ),
  ).toBe(12);
  expect(
    nombre(
      champMesure(syn, [
        "ventMoyenMaxKmh",
        "ventMoyenMaximal",
        "ventMaxKmh",
      ]),
    ),
  ).toBe(12);
  expect(
    nombre(
      champMesure(syn, [
        "rafalesMaxKmh",
        "rafalesMaximales",
        "rafalesMax",
      ]),
    ),
  ).toBe(25);
}

describe("CASE-METEO-14 — heures passées et heure en cours", () => {
  it("test_CASE_METEO_14_heures_passees_et_heure_en_cours", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const previsions = construirePrevisions();
    // Toutes les heures du jour fournies à chaque calcul (revue).
    expect(previsions.filter((p) => p.debutIso.startsWith(JOUR_15))).toHaveLength(
      24,
    );

    for (const attente of ATTENTES) {
      const instant = instantHorloge(attente.horloge);
      const resultat = preparerPrevisions(
        (contexte(instant, previsions, dateMajPourHorloge(attente.horloge))) as Parameters<typeof preparerPrevisions>[0],
      );

      expect(listeJours(resultat).map(dateJour)).toEqual([...JOURS]);
      assertAujourdhui(resultat, attente);
      assertAutreJourComplet(resultat, JOUR_16);
      assertAutreJourComplet(resultat, JOUR_17);
    }

    // --- Heure passée manquante (09h00) à 10h40 ---
    const sans09 = construirePrevisions({ sans09h: true });
    expect(sans09.filter((p) => p.debutIso.startsWith(JOUR_15))).toHaveLength(
      23,
    );
    const attente1040 = ATTENTES.find((a) => a.horloge === "10:40")!;
    const resultatManquant = preparerPrevisions(
      (contexte(
        instantHorloge("10:40"),
        sans09,
        dateMajPourHorloge("10:40"),
      )) as Parameters<typeof preparerPrevisions>[0],
    );
    assertAujourdhui(resultatManquant, attente1040);
    assertAutreJourComplet(resultatManquant, JOUR_16);
    assertAutreJourComplet(resultatManquant, JOUR_17);
  });
});
