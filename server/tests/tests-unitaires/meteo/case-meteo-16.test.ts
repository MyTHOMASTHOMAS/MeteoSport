/**
 * CASE-METEO-16 — Prévision de la zone à l'heure du passage
 * (SPEC-METEO-04 AC-1, cas limites 1, 2 et 5 ; REQ-007, REQ-104, R-03 ;
 * ADR-005, ADR-007, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `passage-weather.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * Créneau commencé ; après minuit ; tronçon sans zone.
 *
 * Frontière : heures de passage → CALC-04 ; zone → METEO-07 ;
 * coupure zones → METEO-39 ; lien zone/météo → METEO-10 ;
 * aller-retour → METEO-17 ; hors période → METEO-18 ;
 * multi-heures → METEO-34 ; message → METEO-30 ; écran → METEO-41 ;
 * heure non estimable → TRAIL-69 / CALC-39.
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
const INSTANT_ISO = "2027-01-15T06:00:00.000+04:00";
const AGE_MAX_HEURES = 6;

const ZONE_MAFATE = "Cirque de Mafate";
const ZONE_POSSESSION = "La Possession";

/** Dates de mise à jour — Données (La Réunion). */
const MAJ_MAFATE = "2027-01-15T05:00:00.000+04:00";
const MAJ_POSSESSION = "2027-01-15T04:30:00.000+04:00";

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
  readonly zoneId: string | null;
  readonly debutIso: string;
  readonly finIso: string;
};

type AttentePassage = {
  readonly n: number;
  readonly zoneNom: string | null;
  readonly previsionDebutIso: string | null;
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
  readonly dateMiseAJour: string | null;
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

/**
 * Prévisions du Gherkin converties en UTC (Données CASE).
 * 00h00 Réunion → 20h00Z veille ; 05h00 → 01h00Z ; 09h00 → 05h00Z ;
 * 10h00 → 06h00Z ; 16/01 00h00 → 15/01 20h00Z.
 */
function previsionsMafateTableau(): readonly PrevisionHoraire[] {
  return Object.freeze([
    gelerProfond({
      debutIso: "2027-01-14T20:00:00.000Z",
      temperatureC: 30,
      pluieMm: 9,
      ventMoyenKmh: 50,
      rafalesKmh: 80,
      ensoleillement: 100,
    }),
    gelerProfond({
      debutIso: "2027-01-15T01:00:00.000Z",
      temperatureC: 12,
      pluieMm: 7,
      ventMoyenKmh: 45,
      rafalesKmh: 70,
      ensoleillement: 105,
    }),
    gelerProfond({
      debutIso: "2027-01-15T05:00:00.000Z",
      temperatureC: 20,
      pluieMm: 1,
      ventMoyenKmh: 10,
      rafalesKmh: 18,
      ensoleillement: 109,
    }),
    gelerProfond({
      debutIso: "2027-01-15T06:00:00.000Z",
      temperatureC: 21,
      pluieMm: 2,
      ventMoyenKmh: 12,
      rafalesKmh: 22,
      ensoleillement: 110,
    }),
    gelerProfond({
      debutIso: "2027-01-15T20:00:00.000Z",
      temperatureC: 14,
      pluieMm: 3,
      ventMoyenKmh: 16,
      rafalesKmh: 28,
      ensoleillement: 200,
    }),
  ]);
}

function previsionsPossessionTableau(): readonly PrevisionHoraire[] {
  return Object.freeze([
    gelerProfond({
      debutIso: "2027-01-15T05:00:00.000Z",
      temperatureC: 27,
      pluieMm: 0,
      ventMoyenKmh: 8,
      rafalesKmh: 14,
      ensoleillement: 309,
    }),
  ]);
}

/**
 * Autres heures des deux zones — Données : valeurs toutes différentes
 * du tableau Gherkin (pour détecter une mauvaise prévision).
 */
function autresHeuresZone(
  zone: "mafate" | "possession",
): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];
  const dejaMafate = new Set([
    "2027-01-14T20:00:00.000Z",
    "2027-01-15T01:00:00.000Z",
    "2027-01-15T05:00:00.000Z",
    "2027-01-15T06:00:00.000Z",
    "2027-01-15T20:00:00.000Z",
  ]);
  const dejaPossession = new Set(["2027-01-15T05:00:00.000Z"]);
  const exclus = zone === "mafate" ? dejaMafate : dejaPossession;
  const base = zone === "mafate" ? 40 : 70;

  // Créneaux UTC couvrant 14/01 20h → 16/01 20h (horizon utile du CASE).
  for (let jourOffset = 0; jourOffset <= 2; jourOffset += 1) {
    const jour = 14 + jourOffset;
    for (let h = 0; h < 24; h += 1) {
      const debutIso = `2027-01-${String(jour).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00.000Z`;
      if (exclus.has(debutIso)) continue;
      heures.push(
        gelerProfond({
          debutIso,
          temperatureC: base + h + jourOffset,
          pluieMm: base + h + 0.5,
          ventMoyenKmh: base + h + 1,
          rafalesKmh: base + h + 2,
          ensoleillement: base * 10 + h + jourOffset,
        }),
      );
    }
  }
  return Object.freeze(heures);
}

function paquetZone(
  zoneId: string,
  dateMiseAJour: string,
  duTableau: readonly PrevisionHoraire[],
  autres: readonly PrevisionHoraire[],
): unknown {
  return gelerProfond({
    zoneId,
    nom: zoneId,
    dateMiseAJour,
    ageMaxHeures: AGE_MAX_HEURES,
    previsionsHoraires: Object.freeze([...duTableau, ...autres]),
  });
}

/** Passages — Gherkin (heures de La Réunion, dates complètes). */
const PASSAGES: readonly PassageEntree[] = Object.freeze([
  Object.freeze({
    n: 1,
    zoneId: ZONE_MAFATE,
    debutIso: "2027-01-15T09:00:00.000+04:00",
    finIso: "2027-01-15T09:15:00.000+04:00",
  }),
  Object.freeze({
    n: 2,
    zoneId: ZONE_MAFATE,
    debutIso: "2027-01-15T09:20:00.000+04:00",
    finIso: "2027-01-15T09:40:00.000+04:00",
  }),
  Object.freeze({
    n: 3,
    zoneId: ZONE_POSSESSION,
    debutIso: "2027-01-15T09:40:00.000+04:00",
    finIso: "2027-01-15T09:59:00.000+04:00",
  }),
  Object.freeze({
    n: 4,
    zoneId: ZONE_MAFATE,
    debutIso: "2027-01-15T10:00:00.000+04:00",
    finIso: "2027-01-15T10:20:00.000+04:00",
  }),
  Object.freeze({
    n: 5,
    zoneId: null,
    debutIso: "2027-01-15T10:20:00.000+04:00",
    finIso: "2027-01-15T10:40:00.000+04:00",
  }),
  Object.freeze({
    n: 6,
    zoneId: ZONE_MAFATE,
    debutIso: "2027-01-16T00:20:00.000+04:00",
    finIso: "2027-01-16T00:40:00.000+04:00",
  }),
]);

/** Résultat attendu, calculé à la main. */
const ATTENTES: readonly AttentePassage[] = Object.freeze([
  Object.freeze({
    n: 1,
    zoneNom: ZONE_MAFATE,
    previsionDebutIso: "2027-01-15T05:00:00.000Z",
    temperatureC: 20,
    pluieMm: 1,
    ventMoyenKmh: 10,
    rafalesKmh: 18,
    ensoleillement: 109,
    dateMiseAJour: MAJ_MAFATE,
  }),
  Object.freeze({
    n: 2,
    zoneNom: ZONE_MAFATE,
    previsionDebutIso: "2027-01-15T05:00:00.000Z",
    temperatureC: 20,
    pluieMm: 1,
    ventMoyenKmh: 10,
    rafalesKmh: 18,
    ensoleillement: 109,
    dateMiseAJour: MAJ_MAFATE,
  }),
  Object.freeze({
    n: 3,
    zoneNom: ZONE_POSSESSION,
    previsionDebutIso: "2027-01-15T05:00:00.000Z",
    temperatureC: 27,
    pluieMm: 0,
    ventMoyenKmh: 8,
    rafalesKmh: 14,
    ensoleillement: 309,
    dateMiseAJour: MAJ_POSSESSION,
  }),
  Object.freeze({
    n: 4,
    zoneNom: ZONE_MAFATE,
    previsionDebutIso: "2027-01-15T06:00:00.000Z",
    temperatureC: 21,
    pluieMm: 2,
    ventMoyenKmh: 12,
    rafalesKmh: 22,
    ensoleillement: 110,
    dateMiseAJour: MAJ_MAFATE,
  }),
  Object.freeze({
    n: 5,
    zoneNom: null,
    previsionDebutIso: null,
    temperatureC: null,
    pluieMm: null,
    ventMoyenKmh: null,
    rafalesKmh: null,
    ensoleillement: null,
    dateMiseAJour: null,
  }),
  Object.freeze({
    n: 6,
    zoneNom: ZONE_MAFATE,
    previsionDebutIso: "2027-01-15T20:00:00.000Z",
    temperatureC: 14,
    pluieMm: 3,
    ventMoyenKmh: 16,
    rafalesKmh: 28,
    ensoleillement: 200,
    dateMiseAJour: MAJ_MAFATE,
  }),
]);

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function texteSerialise(valeur: unknown): string {
  try {
    return JSON.stringify(valeur);
  } catch {
    return String(valeur);
  }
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

function nomZone(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  if (!o) return null;
  const brut = champMesure(o, [
    "nomZone",
    "zoneNom",
    "nom",
    "zone",
    "zoneId",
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
  if (!o) return null;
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
  return (
    statut.includes("indisponible") ||
    statut.includes("sans_zone") ||
    statut.includes("sans-zone") ||
    statut.includes("hors") ||
    statut.includes("aucune")
  );
}

function absenceZoneSignalee(resultat: unknown): boolean {
  const texte = texteSerialise(resultat).toLowerCase();
  if (
    texte.includes("sans zone") ||
    texte.includes("sans_zone") ||
    texte.includes("aucune") ||
    texte.includes("hors des zones") ||
    texte.includes("hors_decoupage") ||
    texte.includes("hors-decoupage")
  ) {
    return true;
  }
  const o = commeObjet(resultat);
  if (!o) return false;
  if (o.indisponible === true && (o.zoneId == null || o.zone == null)) {
    return true;
  }
  return estIndisponible(resultat) && nomZone(resultat) === null;
}

/** Passage 5 : aucune valeur (≠ 0), ni zone, ni date. */
function assertPassageSansMeteo(resultat: unknown): void {
  expect(absenceZoneSignalee(resultat), "absence de zone signalée").toBe(
    true,
  );
  expect(nomZone(resultat), "pas de nom de zone").toBeNull();
  expect(dateMiseAJour(resultat), "pas de date de mise à jour").toBeNull();

  const m = mesures(resultat);
  expect(m.temperatureC, "temp absente (≠ 0)").toBeNull();
  expect(m.pluieMm, "pluie absente (≠ 0)").toBeNull();
  expect(m.ventMoyenKmh, "vent absent (≠ 0)").toBeNull();
  expect(m.rafalesKmh, "rafales absentes (≠ 0)").toBeNull();
  expect(m.ensoleillement, "ensoleillement absent (≠ 0)").toBeNull();

  const texte = texteSerialise(resultat);
  expect(texte.includes(ZONE_MAFATE), "pas Cirque de Mafate").toBe(false);
  expect(texte.includes(ZONE_POSSESSION), "pas La Possession").toBe(false);
  expect(texte.includes("05:00"), "pas MAJ mafate").toBe(false);
  expect(texte.includes("04:30"), "pas MAJ possession").toBe(false);
}

function assertPassageAvecMeteo(
  resultat: unknown,
  attente: AttentePassage,
): void {
  expect(nomZone(resultat), `passage ${attente.n} zone`).toBe(attente.zoneNom);

  const heure = heurePrevision(resultat);
  expect(heure, `passage ${attente.n} heure prévision`).not.toBeNull();
  expect(
    instantEquivalent(heure!, attente.previsionDebutIso!),
    `passage ${attente.n} créneau ${attente.previsionDebutIso}`,
  ).toBe(true);

  const maj = dateMiseAJour(resultat);
  expect(maj, `passage ${attente.n} date MAJ`).not.toBeNull();
  expect(
    instantEquivalent(maj!, attente.dateMiseAJour!),
    `passage ${attente.n} MAJ ${attente.dateMiseAJour}`,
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
}

describe("CASE-METEO-16 — prévision de la zone à l'heure du passage", () => {
  it("test_CASE_METEO_16_prevision_de_la_zone_a_l_heure_du_passage", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const previsionsParZone = gelerProfond({
      [ZONE_MAFATE]: paquetZone(
        ZONE_MAFATE,
        MAJ_MAFATE,
        previsionsMafateTableau(),
        autresHeuresZone("mafate"),
      ),
      [ZONE_POSSESSION]: paquetZone(
        ZONE_POSSESSION,
        MAJ_POSSESSION,
        previsionsPossessionTableau(),
        autresHeuresZone("possession"),
      ),
    });

    // Toutes les prévisions du tableau fournies (revue CASE).
    const mafate = commeObjet(previsionsParZone[ZONE_MAFATE])!;
    const possession = commeObjet(previsionsParZone[ZONE_POSSESSION])!;
    expect(
      Array.isArray(mafate.previsionsHoraires) &&
        (mafate.previsionsHoraires as unknown[]).length > 5,
    ).toBe(true);
    expect(
      Array.isArray(possession.previsionsHoraires) &&
        (possession.previsionsHoraires as unknown[]).length > 1,
    ).toBe(true);

    const resultats: unknown[] = [];

    for (const passage of PASSAGES) {
      const meteo = calculerMeteoAuPassage(
        (gelerProfond({
          zoneId: passage.zoneId,
          previsionsParZone,
          heurePassageDebut: passage.debutIso,
          heurePassageFin: passage.finIso,
          instant: INSTANT_ISO,
          ageMaxHeures: AGE_MAX_HEURES,
          fuseau: FUSEAU_REUNION,
        })) as unknown as Parameters<typeof calculerMeteoAuPassage>[0],
      );
      resultats.push(meteo);
    }

    expect(resultats).toHaveLength(6);

    let avecMeteo = 0;
    for (let i = 0; i < ATTENTES.length; i += 1) {
      const attente = ATTENTES[i]!;
      const resultat = resultats[i]!;

      if (attente.zoneNom === null) {
        assertPassageSansMeteo(resultat);
      } else {
        assertPassageAvecMeteo(resultat, attente);
        avecMeteo += 1;
      }
    }

    // 5 sur 6 avec une météo — Résultat attendu.
    expect(avecMeteo).toBe(5);

    // Passage 2 en UTC = 05h20 : pas la prévision 05h00 Réunion (12 °C).
    const m2 = mesures(resultats[1]);
    expect(m2.temperatureC).not.toBe(12);
    expect(m2.pluieMm).not.toBe(7);

    // Passage 3 : 0 mm est une vraie valeur ; zone ≠ Mafate.
    expect(mesures(resultats[2]).pluieMm).toBe(0);
    expect(nomZone(resultats[2])).toBe(ZONE_POSSESSION);
    expect(nomZone(resultats[2])).not.toBe(ZONE_MAFATE);

    // Passage 4 : nouvelle heure 10h00, pas 09h00.
    expect(mesures(resultats[3]).temperatureC).toBe(21);
    expect(mesures(resultats[3]).temperatureC).not.toBe(20);

    // Passage 6 : jour du 16/01, pas 00h00 du 15/01 (30 °C).
    expect(mesures(resultats[5]).temperatureC).toBe(14);
    expect(mesures(resultats[5]).temperatureC).not.toBe(30);

    // Dates de mise à jour distinctes par zone (revue CASE).
    expect(
      instantEquivalent(dateMiseAJour(resultats[0])!, MAJ_MAFATE),
    ).toBe(true);
    expect(
      instantEquivalent(dateMiseAJour(resultats[2])!, MAJ_POSSESSION),
    ).toBe(true);
    expect(dateMiseAJour(resultats[0])).not.toBe(dateMiseAJour(resultats[2]));

    // Âges ≤ 6 h : 1 h (06h00 − 05h00) et 1 h 30 (06h00 − 04h30).
    const ageMafateMs =
      Date.parse(INSTANT_ISO) - Date.parse(MAJ_MAFATE);
    const agePossessionMs =
      Date.parse(INSTANT_ISO) - Date.parse(MAJ_POSSESSION);
    expect(ageMafateMs).toBe(1 * 3600_000);
    expect(agePossessionMs).toBe(1.5 * 3600_000);
    expect(ageMafateMs).toBeLessThanOrEqual(AGE_MAX_HEURES * 3600_000);
    expect(agePossessionMs).toBeLessThanOrEqual(AGE_MAX_HEURES * 3600_000);

    // Équivalents UTC des passages 2 et 6 (Résultat attendu).
    expect(Date.parse(PASSAGES[1]!.debutIso)).toBe(
      Date.parse("2027-01-15T05:20:00.000Z"),
    );
    expect(Date.parse(PASSAGES[5]!.debutIso)).toBe(
      Date.parse("2027-01-15T20:20:00.000Z"),
    );
  });
});
