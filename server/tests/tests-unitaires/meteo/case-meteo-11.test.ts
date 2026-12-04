/**
 * CASE-METEO-11 — Prévisions sur 3 jours, heure par heure et par jour
 * (SPEC-METEO-03 AC-1, REQ-031, R-18 ; contenu synthèse P-8 ;
 * ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `forecast-window.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * 74 heures reçues (dont 2 marqueurs hors fenêtre) → 72 affichées ;
 * synthèse min/max/cumul/max vent/max rafales ; ordre inverse identique.
 *
 * Frontière : zones/dates → METEO-12 ; manquantes → METEO-13 ;
 * heures passées → METEO-14 ; changement de jour → METEO-15 ;
 * écran → METEO-40 ; page spot/marines → PECHE-03 ;
 * unité/synthèse ensoleillement hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `preparerPrevisions` ← SRV-DOM-016 → SRV-DOM-014
 *   `forecast-window.engine.ts` (`signature-server-domain.md`)
 * - `HORIZON_PREVISIONS_JOURS` ← SHD-CST-005
 *   `weather.constants.ts` (`signature-shared.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007
 *   `territory.constants.ts` (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { HORIZON_PREVISIONS_JOURS } from "@meteosport/shared/constants/weather.constants.js";
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { preparerPrevisions } from "../../../src/domain/meteo/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Horloge injectée — Données CASE (La Réunion UTC+4). */
const INSTANT_ISO = "2027-01-15T00:10:00.000+04:00";
const DATE_MAJ_ISO = "2027-01-15T00:00:00.000+04:00";
const AGE_MAX_HEURES = 6;

const ZONE_ID = "zone-test";

/** Jours affichés attendus (Réunion) — Gherkin / Résultat attendu. */
const JOUR_AUJOURDHUI = "2027-01-15";
const JOUR_DEMAIN = "2027-01-16";
const JOUR_APRES_DEMAIN = "2027-01-17";
const JOURS_ATTENDUS = Object.freeze([
  JOUR_AUJOURDHUI,
  JOUR_DEMAIN,
  JOUR_APRES_DEMAIN,
] as const);

/** Marqueurs hors fenêtre (14/01 23h et 18/01 00h) — Gherkin. */
const MARQUEUR = Object.freeze({
  temperatureC: 50,
  pluieMm: 100,
  ventMoyenKmh: 200,
  rafalesKmh: 300,
});

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly ensoleillement: number;
};

type SyntheseAttendue = {
  readonly jour: string;
  readonly temperatureMinC: number;
  readonly temperatureMaxC: number;
  readonly pluieTotaleMm: number;
  readonly ventMoyenMaxKmh: number;
  readonly rafalesMaxKmh: number;
};

const SYNTHESES_ATTENDUES: readonly SyntheseAttendue[] = Object.freeze([
  Object.freeze({
    jour: JOUR_AUJOURDHUI,
    temperatureMinC: 19,
    temperatureMaxC: 28,
    pluieTotaleMm: 3.5,
    ventMoyenMaxKmh: 25,
    rafalesMaxKmh: 45,
  }),
  Object.freeze({
    jour: JOUR_DEMAIN,
    temperatureMinC: 17,
    temperatureMaxC: 27,
    pluieTotaleMm: 0,
    ventMoyenMaxKmh: 30,
    rafalesMaxKmh: 50,
  }),
  Object.freeze({
    jour: JOUR_APRES_DEMAIN,
    temperatureMinC: 18,
    temperatureMaxC: 26,
    pluieTotaleMm: 12,
    ventMoyenMaxKmh: 5,
    rafalesMaxKmh: 12,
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

/** Instant ISO en heure de La Réunion (UTC+4) pour un créneau. */
function debutCreneauReunion(
  annee: number,
  mois: number,
  jour: number,
  heure: number,
): string {
  const hh = String(heure).padStart(2, "0");
  const jj = String(jour).padStart(2, "0");
  const mm = String(mois).padStart(2, "0");
  return `${annee}-${mm}-${jj}T${hh}:00:00.000+04:00`;
}

/**
 * Valeurs horaires d'un jour — tableau Gherkin.
 * Ensoleillement = heure locale (0..23), unité hors portée.
 */
function valeursJour(
  jour: string,
  heure: number,
): Omit<PrevisionHoraire, "debutIso"> {
  if (jour === JOUR_AUJOURDHUI) {
    const temperatureC =
      heure === 0 ? 19 : heure === 23 ? 28 : 22;
    const pluieMm = heure === 0 ? 1 : heure === 23 ? 2.5 : 0;
    const ventMoyenKmh =
      heure === 0 ? 25 : heure === 23 ? 10 : 10;
    const rafalesKmh =
      heure === 0 || heure === 23 ? 20 : heure === 16 ? 45 : 20;
    return {
      temperatureC,
      pluieMm,
      ventMoyenKmh,
      rafalesKmh,
      ensoleillement: heure,
    };
  }
  if (jour === JOUR_DEMAIN) {
    const temperatureC =
      heure === 0 ? 17 : heure === 23 ? 27 : 21;
    const ventMoyenKmh =
      heure === 0 ? 15 : heure === 23 ? 30 : 15;
    const rafalesKmh =
      heure === 0 || heure === 23 ? 30 : heure === 10 ? 50 : 30;
    return {
      temperatureC,
      pluieMm: 0,
      ventMoyenKmh,
      rafalesKmh,
      ensoleillement: heure,
    };
  }
  // 17/01
  const temperatureC = heure === 0 ? 18 : heure === 23 ? 26 : 20;
  return {
    temperatureC,
    pluieMm: 0.5,
    ventMoyenKmh: 5,
    rafalesKmh: 12,
    ensoleillement: heure,
  };
}

/**
 * 74 prévisions horaires datées (Réunion → ISO avec offset) :
 * 14/01 23h (marqueur) + 15..17 (72 h) + 18/01 00h (marqueur).
 */
function construirePrevisionsHoraires(
  ordre: "chrono" | "inverse",
): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];

  heures.push(
    gelerProfond({
      debutIso: debutCreneauReunion(2027, 1, 14, 23),
      ...MARQUEUR,
      ensoleillement: 23,
    }) as PrevisionHoraire,
  );

  for (const jour of JOURS_ATTENDUS) {
    const jourNum = Number(jour.slice(-2));
    for (let h = 0; h < 24; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: debutCreneauReunion(2027, 1, jourNum, h),
          ...valeursJour(jour, h),
        }) as PrevisionHoraire,
      );
    }
  }

  heures.push(
    gelerProfond({
      debutIso: debutCreneauReunion(2027, 1, 18, 0),
      ...MARQUEUR,
      ensoleillement: 0,
    }) as PrevisionHoraire,
  );

  expect(heures).toHaveLength(74);

  if (ordre === "inverse") {
    return Object.freeze([...heures].reverse());
  }
  return Object.freeze(heures);
}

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
  if (!o) {
    return [];
  }
  const jours =
    o.jours ??
    o.previsionsParJour ??
    o.joursPrevisions ??
    o.horizon ??
    o.vuesParJour;
  return Array.isArray(jours) ? jours : [];
}

function dateJour(jour: unknown): string {
  const o = commeObjet(jour);
  if (!o) {
    return String(jour ?? "");
  }
  const d = o.date ?? o.jour ?? o.dateLocale ?? o.jourLocal;
  if (typeof d === "string") {
    return d.slice(0, 10);
  }
  return "";
}

function heuresDuJour(jour: unknown): unknown[] {
  const o = commeObjet(jour);
  if (!o) {
    return [];
  }
  const heures =
    o.heures ?? o.previsionsHoraires ?? o.vueHoraire ?? o.creneaux;
  return Array.isArray(heures) ? heures : [];
}

function syntheseDuJour(jour: unknown): Record<string, unknown> | null {
  const o = commeObjet(jour);
  if (!o) {
    return null;
  }
  const s = o.synthese ?? o.resume ?? o.agregats ?? o.parJour;
  return commeObjet(s);
}

function estPartielle(synthese: Record<string, unknown> | null): boolean {
  if (!synthese) {
    return true;
  }
  const p =
    synthese.partielle ??
    synthese.incomplete ??
    synthese.estPartielle ??
    synthese.synthesePartielle;
  return p === true;
}

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim() !== "") {
    const n = Number(valeur.replace(",", ".").replace(/[^\d.+-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function champMesure(
  objet: Record<string, unknown> | null,
  cles: readonly string[],
): number | null {
  if (!objet) {
    return null;
  }
  for (const cle of cles) {
    if (cle in objet) {
      const n = nombre(objet[cle]);
      if (n !== null) {
        return n;
      }
    }
  }
  return null;
}

function heureLocale(creneau: unknown): number | null {
  const o = commeObjet(creneau);
  if (!o) {
    return null;
  }
  const brut =
    o.heureLocale ??
    o.heure ??
    o.creneau ??
    o.debutIso ??
    o.debut ??
    o.instant;
  if (typeof brut === "number" && brut >= 0 && brut <= 23) {
    return brut;
  }
  if (typeof brut === "string") {
    const matchOffset = brut.match(/T(\d{2}):/);
    if (matchOffset && (brut.includes("+04") || brut.includes("Reunion"))) {
      return Number(matchOffset[1]);
    }
    const matchH = brut.match(/^(\d{1,2})(?::|h)/i);
    if (matchH) {
      return Number(matchH[1]);
    }
    // ISO UTC → heure Réunion (+4) pour assertion locale.
    if (/^\d{4}-\d{2}-\d{2}T/.test(brut)) {
      const utc = Date.parse(brut);
      if (Number.isFinite(utc)) {
        return new Date(utc + 4 * 3600_000).getUTCHours();
      }
    }
  }
  return null;
}

function mesuresCreneau(creneau: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
  ensoleillement: number | null;
} {
  const o = commeObjet(creneau);
  return {
    temperatureC: champMesure(o, [
      "temperatureC",
      "temperature",
      "tempC",
      "temperatureAirC",
    ]),
    pluieMm: champMesure(o, [
      "pluieMm",
      "pluie",
      "precipitationMm",
      "precipitationsMm",
    ]),
    ventMoyenKmh: champMesure(o, [
      "ventMoyenKmh",
      "ventMoyen",
      "ventKmh",
      "vitesseVentKmh",
    ]),
    rafalesKmh: champMesure(o, [
      "rafalesKmh",
      "rafales",
      "rafaleKmh",
      "ventRafalesKmh",
    ]),
    ensoleillement: champMesure(o, [
      "ensoleillement",
      "ensoleillementIndex",
      "radiation",
      "soleil",
    ]),
  };
}

function assertVuesIdentiques(a: unknown, b: unknown): void {
  const joursA = listeJours(a);
  const joursB = listeJours(b);
  expect(joursA).toHaveLength(joursB.length);

  for (let i = 0; i < joursA.length; i += 1) {
    expect(dateJour(joursA[i])).toBe(dateJour(joursB[i]));

    const heuresA = heuresDuJour(joursA[i]);
    const heuresB = heuresDuJour(joursB[i]);
    expect(heuresA).toHaveLength(heuresB.length);

    for (let h = 0; h < heuresA.length; h += 1) {
      expect(heureLocale(heuresA[h])).toBe(heureLocale(heuresB[h]));
      expect(mesuresCreneau(heuresA[h])).toEqual(mesuresCreneau(heuresB[h]));
    }

    const synA = syntheseDuJour(joursA[i]);
    const synB = syntheseDuJour(joursB[i]);
    expect(estPartielle(synA)).toBe(estPartielle(synB));
    expect(
      champMesure(synA, [
        "temperatureMinC",
        "temperatureMinimale",
        "tempMinC",
        "minTemperatureC",
      ]),
    ).toBe(
      champMesure(synB, [
        "temperatureMinC",
        "temperatureMinimale",
        "tempMinC",
        "minTemperatureC",
      ]),
    );
    expect(
      champMesure(synA, [
        "temperatureMaxC",
        "temperatureMaximale",
        "tempMaxC",
        "maxTemperatureC",
      ]),
    ).toBe(
      champMesure(synB, [
        "temperatureMaxC",
        "temperatureMaximale",
        "tempMaxC",
        "maxTemperatureC",
      ]),
    );
    expect(
      champMesure(synA, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
    ).toBe(
      champMesure(synB, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
    );
    expect(
      champMesure(synA, [
        "ventMoyenMaxKmh",
        "ventMoyenMaximal",
        "ventMaxKmh",
        "maxVentMoyenKmh",
      ]),
    ).toBe(
      champMesure(synB, [
        "ventMoyenMaxKmh",
        "ventMoyenMaximal",
        "ventMaxKmh",
        "maxVentMoyenKmh",
      ]),
    );
    expect(
      champMesure(synA, [
        "rafalesMaxKmh",
        "rafalesMaximales",
        "rafalesMax",
        "maxRafalesKmh",
      ]),
    ).toBe(
      champMesure(synB, [
        "rafalesMaxKmh",
        "rafalesMaximales",
        "rafalesMax",
        "maxRafalesKmh",
      ]),
    );
  }
}

function assertPrevisionsCompletes(resultat: unknown): void {
  const jours = listeJours(resultat);
  expect(jours, "exactement 3 jours").toHaveLength(3);
  expect(typeof HORIZON_PREVISIONS_JOURS === "number"
    ? HORIZON_PREVISIONS_JOURS
    : 3).toBe(3);

  const dates = jours.map(dateJour);
  expect(dates).toEqual([...JOURS_ATTENDUS]);

  // Aucun jour hors fenêtre (14/01, 18/01).
  expect(dates.includes("2027-01-14")).toBe(false);
  expect(dates.includes("2027-01-18")).toBe(false);

  let totalHeures = 0;

  for (let i = 0; i < jours.length; i += 1) {
    const jour = jours[i]!;
    const date = dates[i]!;
    const heures = heuresDuJour(jour);
    expect(heures, `${date} : 24 heures`).toHaveLength(24);
    totalHeures += heures.length;

    // Ordre 00h → 23h.
    for (let h = 0; h < 24; h += 1) {
      const creneau = heures[h]!;
      expect(heureLocale(creneau), `${date} créneau ${h}`).toBe(h);

      const attendu = valeursJour(date, h);
      const obtenu = mesuresCreneau(creneau);

      expect(obtenu.temperatureC, `${date} ${h}h temp`).toBe(
        attendu.temperatureC,
      );
      expect(obtenu.pluieMm, `${date} ${h}h pluie`).toBe(attendu.pluieMm);
      expect(obtenu.ventMoyenKmh, `${date} ${h}h vent`).toBe(
        attendu.ventMoyenKmh,
      );
      expect(obtenu.rafalesKmh, `${date} ${h}h rafales`).toBe(
        attendu.rafalesKmh,
      );
      expect(obtenu.ensoleillement, `${date} ${h}h soleil`).toBe(
        attendu.ensoleillement,
      );

      // Marqueurs hors fenêtre jamais repris.
      expect(obtenu.temperatureC).not.toBe(MARQUEUR.temperatureC);
      expect(obtenu.pluieMm).not.toBe(MARQUEUR.pluieMm);
      expect(obtenu.ventMoyenKmh).not.toBe(MARQUEUR.ventMoyenKmh);
      expect(obtenu.rafalesKmh).not.toBe(MARQUEUR.rafalesKmh);
    }

    const synthese = syntheseDuJour(jour);
    const attendue = SYNTHESES_ATTENDUES[i]!;
    expect(estPartielle(synthese), `${date} non partielle`).toBe(false);

    expect(
      champMesure(synthese, [
        "temperatureMinC",
        "temperatureMinimale",
        "tempMinC",
        "minTemperatureC",
      ]),
      `${date} temp min`,
    ).toBe(attendue.temperatureMinC);
    expect(
      champMesure(synthese, [
        "temperatureMaxC",
        "temperatureMaximale",
        "tempMaxC",
        "maxTemperatureC",
      ]),
      `${date} temp max`,
    ).toBe(attendue.temperatureMaxC);
    expect(
      champMesure(synthese, [
        "pluieTotaleMm",
        "pluieTotale",
        "cumulPluieMm",
        "pluieMm",
      ]),
      `${date} pluie totale`,
    ).toBe(attendue.pluieTotaleMm);
    expect(
      champMesure(synthese, [
        "ventMoyenMaxKmh",
        "ventMoyenMaximal",
        "ventMaxKmh",
        "maxVentMoyenKmh",
      ]),
      `${date} vent max`,
    ).toBe(attendue.ventMoyenMaxKmh);
    expect(
      champMesure(synthese, [
        "rafalesMaxKmh",
        "rafalesMaximales",
        "rafalesMax",
        "maxRafalesKmh",
      ]),
      `${date} rafales max`,
    ).toBe(attendue.rafalesMaxKmh);
  }

  expect(totalHeures, "72 heures affichées").toBe(72);

  // Pluie 0 mm du 16/01 présente dans les deux vues (vraie valeur).
  const jour16 = jours[1]!;
  const pluie00h = mesuresCreneau(heuresDuJour(jour16)[0]!).pluieMm;
  expect(pluie00h, "16/01 00h pluie = 0 mm").toBe(0);
  expect(
    champMesure(syntheseDuJour(jour16), [
      "pluieTotaleMm",
      "pluieTotale",
      "cumulPluieMm",
      "pluieMm",
    ]),
    "16/01 synthèse pluie = 0 mm",
  ).toBe(0);
}

describe("CASE-METEO-11 — prévisions 3 jours par heure et par jour", () => {
  it("test_CASE_METEO_11_previsions_trois_jours_par_heure_et_par_jour", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const horairesChrono = construirePrevisionsHoraires("chrono");
    const resultatChrono = preparerPrevisions((contexte(horairesChrono)) as unknown as Parameters<typeof preparerPrevisions>[0]);
    assertPrevisionsCompletes(resultatChrono);

    // Ordre inverse : même vues, sans réutiliser le premier résultat.
    const horairesInverse = construirePrevisionsHoraires("inverse");
    const resultatInverse = preparerPrevisions((contexte(horairesInverse)) as unknown as Parameters<typeof preparerPrevisions>[0]);
    assertPrevisionsCompletes(resultatInverse);
    assertVuesIdentiques(resultatChrono, resultatInverse);
  });
});
