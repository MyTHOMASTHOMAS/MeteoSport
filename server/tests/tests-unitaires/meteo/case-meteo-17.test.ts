/**
 * CASE-METEO-17 — Une prévision distincte à l'aller et au retour
 * (SPEC-METEO-04 AC-2 ; REQ-002, REQ-007, REQ-104, R-03 ;
 * ADR-005, ADR-007, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `passage-weather.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * Aller-retour : 6 passages ; prévision absente au retour ; aller simple.
 *
 * Frontière : construction passages → TRAIL-05 ; heures → CALC-04 ;
 * un seul passage → METEO-16 ; hors période → METEO-18 ;
 * multi-heures → METEO-34 ; règle sécurité → TRAIL-45 ;
 * affichage → METEO-41 ; boucle hors CDC.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerMeteoAuPassage` ← SRV-DOM-016 → SRV-DOM-013
 *   `passage-weather.engine.ts` (`signature-server-domain.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { calculerMeteoAuPassage } from "../../../src/domain/meteo/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Horloge injectée — Données CASE (La Réunion UTC+4). */
const INSTANT_ISO = "2027-01-15T07:00:00.000+04:00";
const AGE_MAX_HEURES = 6;
const JOUR = "2027-01-15";

const ZONE_Z1 = "Z1";
const ZONE_Z2 = "Z2";

/** Dates de mise à jour — Données. */
const MAJ_Z1 = "2027-01-15T05:00:00.000+04:00";
const MAJ_Z2 = "2027-01-15T05:30:00.000+04:00";

const SENS_ALLER = "aller";
const SENS_RETOUR = "retour";

/** Autres heures — Données : 40 °C et 99 mm. */
const AUTRE_TEMP = 40;
const AUTRE_PLUIE = 99;

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly ensoleillement: number;
};

type PassageEntree = {
  readonly n: number;
  readonly tronconId: string;
  readonly sens: string;
  readonly zoneId: string;
  readonly debutIso: string;
  readonly finIso: string;
};

type AttentePassage = {
  readonly n: number;
  readonly tronconId: string;
  readonly sens: string;
  readonly zoneId: string;
  readonly previsionDebutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly ensoleillement: number;
  readonly dateMiseAJour: string;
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

function creneau(heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${JOUR}T${hh}:00:00.000+04:00`;
}

function instant(hhMm: string): string {
  return `${JOUR}T${hhMm}:00.000+04:00`;
}

/** Mesures du tableau Gherkin + autres mesures distinctes (Données). */
function previsionTableau(
  heure: number,
  temperatureC: number,
  pluieMm: number,
  ventMoyenKmh: number,
  rafalesKmh: number,
  ensoleillement: number,
): PrevisionHoraire {
  return gelerProfond({
    debutIso: creneau(heure),
    temperatureC,
    pluieMm,
    ventMoyenKmh,
    rafalesKmh,
    ensoleillement,
  });
}

function autresHeures(
  heuresExclues: readonly number[],
): readonly PrevisionHoraire[] {
  const exclus = new Set(heuresExclues);
  const heures: PrevisionHoraire[] = [];
  for (let h = 0; h < 24; h += 1) {
    if (exclus.has(h)) continue;
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        temperatureC: AUTRE_TEMP,
        pluieMm: AUTRE_PLUIE,
        ventMoyenKmh: 90 + h,
        rafalesKmh: 95 + h,
        ensoleillement: 900 + h,
      }),
    );
  }
  return Object.freeze(heures);
}

function paquetZone(
  zoneId: string,
  dateMiseAJour: string,
  duTableau: readonly PrevisionHoraire[],
  heuresExclues: readonly number[],
): unknown {
  return gelerProfond({
    zoneId,
    nom: zoneId,
    dateMiseAJour,
    ageMaxHeures: AGE_MAX_HEURES,
    previsionsHoraires: Object.freeze([
      ...duTableau,
      ...autresHeures(heuresExclues),
    ]),
  });
}

/** Prévisions Z1 — Gherkin (08h / 14h) + mesures distinctes. */
function previsionsZ1Completes(): unknown {
  return paquetZone(
    ZONE_Z1,
    MAJ_Z1,
    Object.freeze([
      previsionTableau(8, 22, 0, 11, 21, 108),
      previsionTableau(14, 25, 12, 14, 24, 114),
    ]),
    [8, 14],
  );
}

/** Prévisions Z1 sans 14h00 — scénario « prévision absente au retour ». */
function previsionsZ1Sans14h(): unknown {
  return paquetZone(
    ZONE_Z1,
    MAJ_Z1,
    Object.freeze([previsionTableau(8, 22, 0, 11, 21, 108)]),
    [8, 14],
  );
}

function previsionsZ2Completes(): unknown {
  return paquetZone(
    ZONE_Z2,
    MAJ_Z2,
    Object.freeze([
      previsionTableau(9, 16, 1, 19, 29, 209),
      previsionTableau(10, 17, 3, 20, 30, 210),
      previsionTableau(13, 19, 6, 23, 33, 213),
    ]),
    [9, 10, 13],
  );
}

/** Six passages aller-retour — Gherkin / Données (fournis au calcul). */
const PASSAGES_ALLER_RETOUR: readonly PassageEntree[] = Object.freeze([
  Object.freeze({
    n: 1,
    tronconId: "T1",
    sens: SENS_ALLER,
    zoneId: ZONE_Z1,
    debutIso: instant("08:10"),
    finIso: instant("08:40"),
  }),
  Object.freeze({
    n: 2,
    tronconId: "T2",
    sens: SENS_ALLER,
    zoneId: ZONE_Z2,
    debutIso: instant("09:10"),
    finIso: instant("09:40"),
  }),
  Object.freeze({
    n: 3,
    tronconId: "T3",
    sens: SENS_ALLER,
    zoneId: ZONE_Z2,
    debutIso: instant("10:05"),
    finIso: instant("10:15"),
  }),
  Object.freeze({
    n: 4,
    tronconId: "T3",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z2,
    debutIso: instant("10:15"),
    finIso: instant("10:25"),
  }),
  Object.freeze({
    n: 5,
    tronconId: "T2",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z2,
    debutIso: instant("13:10"),
    finIso: instant("13:40"),
  }),
  Object.freeze({
    n: 6,
    tronconId: "T1",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z1,
    debutIso: instant("14:10"),
    finIso: instant("14:40"),
  }),
]);

const ATTENTES: readonly AttentePassage[] = Object.freeze([
  Object.freeze({
    n: 1,
    tronconId: "T1",
    sens: SENS_ALLER,
    zoneId: ZONE_Z1,
    previsionDebutIso: creneau(8),
    temperatureC: 22,
    pluieMm: 0,
    ventMoyenKmh: 11,
    rafalesKmh: 21,
    ensoleillement: 108,
    dateMiseAJour: MAJ_Z1,
  }),
  Object.freeze({
    n: 2,
    tronconId: "T2",
    sens: SENS_ALLER,
    zoneId: ZONE_Z2,
    previsionDebutIso: creneau(9),
    temperatureC: 16,
    pluieMm: 1,
    ventMoyenKmh: 19,
    rafalesKmh: 29,
    ensoleillement: 209,
    dateMiseAJour: MAJ_Z2,
  }),
  Object.freeze({
    n: 3,
    tronconId: "T3",
    sens: SENS_ALLER,
    zoneId: ZONE_Z2,
    previsionDebutIso: creneau(10),
    temperatureC: 17,
    pluieMm: 3,
    ventMoyenKmh: 20,
    rafalesKmh: 30,
    ensoleillement: 210,
    dateMiseAJour: MAJ_Z2,
  }),
  Object.freeze({
    n: 4,
    tronconId: "T3",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z2,
    previsionDebutIso: creneau(10),
    temperatureC: 17,
    pluieMm: 3,
    ventMoyenKmh: 20,
    rafalesKmh: 30,
    ensoleillement: 210,
    dateMiseAJour: MAJ_Z2,
  }),
  Object.freeze({
    n: 5,
    tronconId: "T2",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z2,
    previsionDebutIso: creneau(13),
    temperatureC: 19,
    pluieMm: 6,
    ventMoyenKmh: 23,
    rafalesKmh: 33,
    ensoleillement: 213,
    dateMiseAJour: MAJ_Z2,
  }),
  Object.freeze({
    n: 6,
    tronconId: "T1",
    sens: SENS_RETOUR,
    zoneId: ZONE_Z1,
    previsionDebutIso: creneau(14),
    temperatureC: 25,
    pluieMm: 12,
    ventMoyenKmh: 14,
    rafalesKmh: 24,
    ensoleillement: 114,
    dateMiseAJour: MAJ_Z1,
  }),
]);

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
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

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  return null;
}

function chaine(valeur: unknown): string | null {
  if (typeof valeur === "string" && valeur.length > 0) return valeur;
  return null;
}

function instantEquivalent(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
}

function tronconId(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  return chaine(
    champMesure(o, ["tronconId", "troncon", "idTroncon", "segmentId"]),
  );
}

function sensPassage(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  return chaine(champMesure(o, ["sens", "direction", "sensPassage"]));
}

function nomZone(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  if (!o) return null;
  const brut = champMesure(o, [
    "zoneId",
    "nomZone",
    "zoneNom",
    "nom",
    "zone",
  ]);
  if (typeof brut === "string") return brut;
  const nested = commeObjet(brut);
  if (nested) {
    return chaine(
      champMesure(nested, ["nom", "identifiant", "zoneId", "id"]),
    );
  }
  return null;
}

function heurePrevision(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  if (!o) return null;
  const brut = champMesure(o, [
    "heurePrevision",
    "debutPrevision",
    "debutIso",
    "creneau",
    "heure",
    "previsionUtilisee",
  ]);
  if (typeof brut === "string") return brut;
  const nested = commeObjet(brut);
  if (nested) {
    return chaine(
      champMesure(nested, ["debutIso", "heure", "creneau", "debut"]),
    );
  }
  return null;
}

function dateMiseAJour(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  return chaine(
    champMesure(o, [
      "dateMiseAJour",
      "miseAJour",
      "updatedAt",
      "dateMaj",
    ]),
  );
}

function mesures(resultat: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
  ensoleillement: number | null;
} {
  const o = commeObjet(resultat);
  const source =
    commeObjet(
      champMesure(o, ["mesures", "prevision", "meteo", "valeurs"]),
    ) ?? o;
  return {
    temperatureC: nombre(
      champMesure(source, ["temperatureC", "temperature", "tempC"]),
    ),
    pluieMm: nombre(
      champMesure(source, ["pluieMm", "pluie", "precipitationMm"]),
    ),
    ventMoyenKmh: nombre(
      champMesure(source, ["ventMoyenKmh", "ventMoyen", "vent"]),
    ),
    rafalesKmh: nombre(
      champMesure(source, ["rafalesKmh", "rafales", "rafale"]),
    ),
    ensoleillement: nombre(
      champMesure(source, [
        "ensoleillement",
        "ensoleillementIndex",
        "radiation",
        "soleil",
      ]),
    ),
  };
}

function estIndisponible(resultat: unknown): boolean {
  const o = commeObjet(resultat);
  if (!o) return true;
  if (o.indisponible === true) return true;
  const statut = enTexte(
    o.statut ?? o.motif ?? o.code ?? o.raison ?? o.type ?? "",
  ).toLowerCase();
  if (
    statut.includes("indisponible") ||
    statut.includes("absente") ||
    statut.includes("manquant") ||
    statut.includes("hors")
  ) {
    return true;
  }
  const m = mesures(resultat);
  return (
    m.temperatureC === null &&
    m.pluieMm === null &&
    m.ventMoyenKmh === null
  );
}

function etablirMeteoPassages(
  passages: readonly PassageEntree[],
  previsionsParZone: unknown,
): unknown[] {
  const resultats: unknown[] = [];
  for (const passage of passages) {
    resultats.push(
      calculerMeteoAuPassage(
        (gelerProfond({
          tronconId: passage.tronconId,
          sens: passage.sens,
          zoneId: passage.zoneId,
          previsionsParZone,
          heurePassageDebut: passage.debutIso,
          heurePassageFin: passage.finIso,
          instant: INSTANT_ISO,
          ageMaxHeures: AGE_MAX_HEURES,
          fuseau: FUSEAU_REUNION,
        })) as unknown as Parameters<typeof calculerMeteoAuPassage>[0],
      ),
    );
  }
  return resultats;
}

function assertPassageAvecMeteo(
  resultat: unknown,
  attente: AttentePassage,
): void {
  expect(tronconId(resultat), `passage ${attente.n} tronçon`).toBe(
    attente.tronconId,
  );
  expect(sensPassage(resultat), `passage ${attente.n} sens`).toBe(
    attente.sens,
  );
  expect(nomZone(resultat), `passage ${attente.n} zone`).toBe(attente.zoneId);

  const heure = heurePrevision(resultat);
  expect(heure, `passage ${attente.n} heure prévision`).not.toBeNull();
  expect(
    instantEquivalent(heure!, attente.previsionDebutIso),
    `passage ${attente.n} créneau`,
  ).toBe(true);

  const maj = dateMiseAJour(resultat);
  expect(maj, `passage ${attente.n} date MAJ`).not.toBeNull();
  expect(
    instantEquivalent(maj!, attente.dateMiseAJour),
    `passage ${attente.n} MAJ`,
  ).toBe(true);

  const m = mesures(resultat);
  expect(m.temperatureC, `passage ${attente.n} temp`).toBe(
    attente.temperatureC,
  );
  expect(m.pluieMm, `passage ${attente.n} pluie`).toBe(attente.pluieMm);
  expect(m.ventMoyenKmh, `passage ${attente.n} vent`).toBe(
    attente.ventMoyenKmh,
  );
  expect(m.rafalesKmh, `passage ${attente.n} rafales`).toBe(
    attente.rafalesKmh,
  );
  expect(m.ensoleillement, `passage ${attente.n} ensoleillement`).toBe(
    attente.ensoleillement,
  );

  // Pas les valeurs « autres heures » (40 °C / 99 mm).
  expect(m.temperatureC).not.toBe(AUTRE_TEMP);
  expect(m.pluieMm).not.toBe(AUTRE_PLUIE);
}

describe("CASE-METEO-17 — prévision distincte aller et retour", () => {
  it("test_CASE_METEO_17_prevision_distincte_aller_et_retour", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const previsionsCompletes = gelerProfond({
      [ZONE_Z1]: previsionsZ1Completes(),
      [ZONE_Z2]: previsionsZ2Completes(),
    });

    // --- Aller-retour : 6 passages dans l'ordre ---
    const allerRetour = etablirMeteoPassages(
      PASSAGES_ALLER_RETOUR,
      previsionsCompletes,
    );
    expect(allerRetour, "6 passages aller-retour").toHaveLength(6);

    for (let i = 0; i < ATTENTES.length; i += 1) {
      assertPassageAvecMeteo(allerRetour[i], ATTENTES[i]!);
    }

    // Passages 3 et 4 séparés, même prévision (revue CASE).
    expect(allerRetour[2]).not.toBe(allerRetour[3]);
    expect(sensPassage(allerRetour[2])).toBe(SENS_ALLER);
    expect(sensPassage(allerRetour[3])).toBe(SENS_RETOUR);
    expect(tronconId(allerRetour[2])).toBe("T3");
    expect(tronconId(allerRetour[3])).toBe("T3");
    expect(mesures(allerRetour[2]).temperatureC).toBe(
      mesures(allerRetour[3]).temperatureC,
    );

    // T1 : pluie aller 0 mm ≠ retour 12 mm (pas de reprise aller→retour).
    expect(mesures(allerRetour[0]).pluieMm).toBe(0);
    expect(mesures(allerRetour[5]).pluieMm).toBe(12);
    expect(mesures(allerRetour[5]).pluieMm).not.toBe(
      mesures(allerRetour[0]).pluieMm,
    );

    // T2 : 09h aller ≠ 13h retour.
    expect(mesures(allerRetour[1]).temperatureC).toBe(16);
    expect(mesures(allerRetour[4]).temperatureC).toBe(19);

    // Dates MAJ distinctes par zone (revue CASE).
    expect(
      instantEquivalent(dateMiseAJour(allerRetour[0])!, MAJ_Z1),
    ).toBe(true);
    expect(
      instantEquivalent(dateMiseAJour(allerRetour[1])!, MAJ_Z2),
    ).toBe(true);
    expect(dateMiseAJour(allerRetour[0])).not.toBe(
      dateMiseAJour(allerRetour[1]),
    );

    // Âges ≤ 6 h : 2 h et 1 h 30.
    expect(Date.parse(INSTANT_ISO) - Date.parse(MAJ_Z1)).toBe(2 * 3600_000);
    expect(Date.parse(INSTANT_ISO) - Date.parse(MAJ_Z2)).toBe(1.5 * 3600_000);

    // --- Prévision absente au retour (nouvelle copie, sans 14h Z1) ---
    const previsionsSans14h = gelerProfond({
      [ZONE_Z1]: previsionsZ1Sans14h(),
      [ZONE_Z2]: previsionsZ2Completes(),
    });
    const sans14h = etablirMeteoPassages(
      PASSAGES_ALLER_RETOUR,
      previsionsSans14h,
    );
    expect(sans14h).toHaveLength(6);

    for (let i = 0; i < 5; i += 1) {
      assertPassageAvecMeteo(sans14h[i], ATTENTES[i]!);
    }

    // Seul le passage 6 sans météo ; pas de reprise de l'aller (22 °C / 0 mm).
    expect(estIndisponible(sans14h[5]), "passage 6 indisponible").toBe(true);
    const m6 = mesures(sans14h[5]);
    expect(m6.temperatureC, "pas la temp de l'aller").not.toBe(22);
    expect(m6.pluieMm, "pas la pluie de l'aller").not.toBe(0);
    expect(m6.temperatureC, "pas 25 °C inventée").not.toBe(25);
    expect(m6.pluieMm, "pas 12 mm inventés").not.toBe(12);
    expect(m6.temperatureC).toBeNull();
    expect(m6.pluieMm).toBeNull();

    const avecMeteoSans14h = sans14h.filter((r) => !estIndisponible(r));
    expect(avecMeteoSans14h, "5 passages avec météo").toHaveLength(5);

    // --- Aller simple : passages 1 à 3 seulement ---
    const allerSimple = etablirMeteoPassages(
      PASSAGES_ALLER_RETOUR.slice(0, 3),
      previsionsCompletes,
    );
    expect(allerSimple, "3 passages aller simple").toHaveLength(3);
    for (let i = 0; i < 3; i += 1) {
      assertPassageAvecMeteo(allerSimple[i], ATTENTES[i]!);
      expect(sensPassage(allerSimple[i])).toBe(SENS_ALLER);
      expect(sensPassage(allerSimple[i])).not.toBe(SENS_RETOUR);
    }
    // Aucun passage retour ajouté.
    expect(
      allerSimple.every((r) => sensPassage(r) === SENS_ALLER),
    ).toBe(true);
  });
});
