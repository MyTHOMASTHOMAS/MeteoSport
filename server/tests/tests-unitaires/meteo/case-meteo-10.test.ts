/**
 * CASE-METEO-10 — Aucune météo d'une zone voisine pour un point sans zone
 * (SPEC-METEO-02 AC-4, cas limite 2, REQ-103, R-07 ; ADR-005, ADR-007,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteurs purs
 * `zone-cutting` + `passage-weather` + `forecast-window` via
 * `domain/meteo/index.ts` (`Object.freeze`, horloge en entrée, TZ=UTC).
 * Prévisions de « Voisine » fournies à tous les calculs ; hors zone →
 * jamais empruntées.
 *
 * Frontière : limite ponctuelle → METEO-07 ; zone spot PostGIS → METEO-38 ;
 * coupure tronçon → METEO-39 ; libellé message → METEO-30 ;
 * prévisions manquantes zone connue → METEO-13 / 18.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `trouverZoneDuPoint` ← SRV-DOM-016 → SRV-DOM-010
 *   `zone-cutting.engine.ts` (`signature-server-domain.md`)
 * - `calculerMeteoAuPassage` ← SRV-DOM-016 → SRV-DOM-013
 *   `passage-weather.engine.ts`
 * - `preparerPrevisionsSpot` ← SRV-DOM-016 → SRV-DOM-014
 *   `forecast-window.engine.ts`
 * - `ZoneMeteo`, `PointAvecAltitude` ← SRV-DOM-008
 * - `TYPE_ZONE_*`, motifs indisponibilité ← SHD-CST-005
 *   (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { TYPE_ZONE_SECTEUR_ALTITUDE } from "@meteosport/shared/constants/weather.constants.js";

import {
  calculerMeteoAuPassage,
  preparerPrevisionsSpot,
  trouverZoneDuPoint,
  type PointAvecAltitude,
  type ZoneMeteo,
} from "../../../src/domain/meteo/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Horloge fournie au calcul — Données CASE. */
const INSTANT_ISO = "2027-01-15T08:00:00.000+04:00";
const HEURE_PASSAGE_DEBUT = "2027-01-15T09:00:00.000+04:00";
const HEURE_PASSAGE_FIN = "2027-01-15T09:10:00.000+04:00";
const DATE_MAJ_PREVISIONS = "2027-01-15T07:00:00.000+04:00";
const AGE_MAX_HEURES = 6;

const ID_VOISINE = "Voisine";
const MENTION_HORS_ZONES = "hors des zones météo couvertes";

const TEMP_09H_C = 22;
const PLUIE_09H_MM = 4;

type CoordonneesPolygone = readonly (readonly [number, number])[];

type Portion = {
  readonly n: number;
  readonly longitude: number;
  readonly latitude: number;
  readonly altitude: number;
  readonly zoneIdAttendu: string | null;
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

function empriseRectangulaire(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): {
  readonly type: "Polygon";
  readonly coordinates: readonly [CoordonneesPolygone];
} {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ] as const,
  });
}

/** Unique zone « Voisine » — Gherkin (altitudes < 1 500 m). */
function zoneVoisine(): ZoneMeteo {
  return gelerProfond({
    identifiant: ID_VOISINE,
    nom: ID_VOISINE,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
    altitudeMin: null,
    altitudeMax: 1500,
  }) as unknown as ZoneMeteo;
}

/** Prévisions à jour de Voisine — Données / Gherkin (fournies à tous les calculs). */
function previsionsVoisine(): unknown {
  return gelerProfond({
    zoneId: ID_VOISINE,
    dateMiseAJour: DATE_MAJ_PREVISIONS,
    ageMaxHeures: AGE_MAX_HEURES,
    previsionsHoraires: [
      {
        heure: "09:00",
        temperatureC: TEMP_09H_C,
        pluieMm: PLUIE_09H_MM,
      },
      {
        heure: "10:00",
        temperatureC: 23,
        pluieMm: 1,
      },
    ],
    jours: ["2027-01-15", "2027-01-16", "2027-01-17"],
  });
}

const PORTIONS: readonly Portion[] = Object.freeze([
  Object.freeze({
    n: 1,
    longitude: 55.45,
    latitude: -21.05,
    altitude: 1400,
    zoneIdAttendu: ID_VOISINE,
  }),
  Object.freeze({
    n: 2,
    longitude: 55.501,
    latitude: -21.05,
    altitude: 1400,
    zoneIdAttendu: null,
  }),
  Object.freeze({
    n: 3,
    longitude: 55.45,
    latitude: -21.05,
    altitude: 1600,
    zoneIdAttendu: null,
  }),
]);

function pointPortion(p: Portion): PointAvecAltitude {
  return gelerProfond({
    longitude: p.longitude,
    latitude: p.latitude,
    altitude: p.altitude,
  });
}

function identifiantZone(
  resultat: ReturnType<typeof trouverZoneDuPoint>,
): string | null {
  if (resultat === null || resultat === undefined) {
    return null;
  }
  if (typeof resultat === "string") {
    return resultat;
  }
  if (typeof resultat === "object" && "identifiant" in resultat) {
    return String((resultat as { identifiant: unknown }).identifiant);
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

/** Aucune valeur / date / nom « Voisine » dans un résultat hors zone. */
function assertSansEmpruntVoisine(resultat: unknown, etiquette: string): void {
  const texte = texteSerialise(resultat);
  expect(texte.includes(ID_VOISINE), `${etiquette} ne cite pas Voisine`).toBe(
    false,
  );
  expect(
    texte.includes(DATE_MAJ_PREVISIONS),
    `${etiquette} sans date MAJ`,
  ).toBe(false);
  expect(texte.includes("07:00"), `${etiquette} sans heure MAJ`).toBe(false);

  const parcours = (noeud: unknown): void => {
    if (noeud === null || noeud === undefined) {
      return;
    }
    if (typeof noeud === "number") {
      // Valeur absente ≠ 0 (revue CASE).
      expect(noeud, `${etiquette} pas de 0 de remplacement`).not.toBe(0);
      expect(noeud).not.toBe(TEMP_09H_C);
      expect(noeud).not.toBe(PLUIE_09H_MM);
      return;
    }
    if (typeof noeud === "string") {
      expect(noeud.includes(ID_VOISINE)).toBe(false);
      return;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) parcours(e);
      return;
    }
    if (typeof noeud === "object") {
      for (const [cle, enfant] of Object.entries(
        noeud as Record<string, unknown>,
      )) {
        if (
          /temperature|pluie|tempC|rain|dateMiseAJour|miseAJour|zoneId|zone/i.test(
            cle,
          )
        ) {
          expect(
            enfant === null ||
              enfant === undefined ||
              (typeof enfant === "object" &&
                enfant !== null &&
                "indisponible" in enfant),
            `${etiquette}.${cle} sans valeur empruntée`,
          ).toBe(true);
        }
        parcours(enfant);
      }
    }
  };
  parcours(resultat);
}

function mentionHorsZones(resultat: unknown): boolean {
  const texte = texteSerialise(resultat).toLowerCase();
  if (texte.includes(MENTION_HORS_ZONES)) {
    return true;
  }
  if (texte.includes("hors des zones")) {
    return true;
  }
  const o = resultat as Record<string, unknown> | null;
  if (o && typeof o === "object") {
    const motif = enTexte(
      o.motif ?? o.code ?? o.type ?? o.raison ?? o.statut ?? "",
    ).toLowerCase();
    if (
      motif.includes("hors") ||
      motif.includes("hors_decoupage") ||
      motif.includes("hors-decoupage") ||
      motif.includes("sans_zone") ||
      motif.includes("sans-zone")
    ) {
      return true;
    }
    if (o.indisponible === true && o.zoneId == null && o.zone == null) {
      return true;
    }
  }
  return false;
}

function extraireTempEtPluie09h(resultat: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
} {
  let temperatureC: number | null = null;
  let pluieMm: number | null = null;

  const parcours = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== "object") {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) parcours(e);
      return;
    }
    const o = noeud as Record<string, unknown>;
    const heure = enTexte(o.heure ?? o.heurePassage ?? o.creneau ?? "");
    const est09 =
      heure.includes("09:00") ||
      heure.includes("09h00") ||
      heure.startsWith("09");
    if (est09 || temperatureC === null) {
      const t = o.temperatureC ?? o.temperature ?? o.tempC;
      const p = o.pluieMm ?? o.pluie ?? o.precipitationMm;
      if (typeof t === "number" && (est09 || temperatureC === null)) {
        temperatureC = t;
      }
      if (typeof p === "number" && (est09 || pluieMm === null)) {
        pluieMm = p;
      }
    }
    for (const enfant of Object.values(o)) parcours(enfant);
  };
  parcours(resultat);
  return { temperatureC, pluieMm };
}

function compteJours(resultat: unknown): number {
  const o = resultat as Record<string, unknown>;
  const jours =
    o.jours ?? o.previsionsParJour ?? o.joursPrevisions ?? o.horizon;
  if (Array.isArray(jours)) {
    return jours.length;
  }
  return 0;
}

describe("CASE-METEO-10 — pas de météo d'une zone voisine", () => {
  it("test_CASE_METEO_10_pas_de_meteo_d_une_zone_voisine", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const zones = Object.freeze([zoneVoisine()]);
    const previsions = previsionsVoisine();
    const instant = INSTANT_ISO;

    // --- Portions : zone d'abord, puis météo au passage 09h00 ---
    const resultatsPortions: {
      n: number;
      zoneId: string | null;
      meteo: unknown;
    }[] = [];

    for (const portion of PORTIONS) {
      const zoneId = identifiantZone(
        trouverZoneDuPoint(pointPortion(portion), zones),
      );
      expect(zoneId, `portion ${portion.n} zone`).toBe(portion.zoneIdAttendu);

      const meteo = calculerMeteoAuPassage(
        gelerProfond({
          zoneId,
          previsionsParZone: Object.freeze({ [ID_VOISINE]: previsions }),
          heurePassageDebut: HEURE_PASSAGE_DEBUT,
          heurePassageFin: HEURE_PASSAGE_FIN,
          instant,
          ageMaxHeures: AGE_MAX_HEURES,
        }) as unknown as Parameters<typeof calculerMeteoAuPassage>[0],
      );
      resultatsPortions.push({ n: portion.n, zoneId, meteo });
    }

    // Portion 1 : Voisine, 22 °C et 4 mm.
    const p1 = resultatsPortions[0]!;
    expect(p1.zoneId).toBe(ID_VOISINE);
    const vals1 = extraireTempEtPluie09h(p1.meteo);
    expect(vals1.temperatureC).toBe(TEMP_09H_C);
    expect(vals1.pluieMm).toBe(PLUIE_09H_MM);

    // Portions 2 et 3 : hors zones, pas d'emprunt.
    for (const p of [resultatsPortions[1]!, resultatsPortions[2]!]) {
      expect(p.zoneId).toBeNull();
      expect(
        mentionHorsZones(p.meteo),
        `portion ${p.n} signalée hors zones`,
      ).toBe(true);
      assertSansEmpruntVoisine(p.meteo, `portion ${p.n}`);
      const vals = extraireTempEtPluie09h(p.meteo);
      expect(vals.temperatureC).toBeNull();
      expect(vals.pluieMm).toBeNull();
    }

    // --- Spots : zone fournie au calcul (recherche → METEO-38) ---
    const spotP1 = preparerPrevisionsSpot(
      gelerProfond({
        spotId: "P1",
        zoneId: ID_VOISINE,
        previsionsParZone: Object.freeze({ [ID_VOISINE]: previsions }),
        instant,
        ageMaxHeures: AGE_MAX_HEURES,
      }) as unknown as Parameters<typeof preparerPrevisionsSpot>[0],
    );
    expect(compteJours(spotP1)).toBe(3);
    const valsP1 = extraireTempEtPluie09h(spotP1);
    expect(valsP1.temperatureC).toBe(TEMP_09H_C);
    expect(valsP1.pluieMm).toBe(PLUIE_09H_MM);

    const spotP2 = preparerPrevisionsSpot(
      gelerProfond({
        spotId: "P2",
        zoneId: null,
        previsionsParZone: Object.freeze({ [ID_VOISINE]: previsions }),
        instant,
        ageMaxHeures: AGE_MAX_HEURES,
      }) as unknown as Parameters<typeof preparerPrevisionsSpot>[0],
    );
    expect(mentionHorsZones(spotP2), "P2 signalé hors zones").toBe(true);
    assertSansEmpruntVoisine(spotP2, "P2");
    expect(extraireTempEtPluie09h(spotP2).temperatureC).toBeNull();
    expect(extraireTempEtPluie09h(spotP2).pluieMm).toBeNull();
    expect(compteJours(spotP2)).toBe(0);

    // Bilan : 2 avec météo, 3 hors zones (Résultat attendu).
    const avecMeteo = [p1.meteo, spotP1];
    const horsZones = [
      resultatsPortions[1]!.meteo,
      resultatsPortions[2]!.meteo,
      spotP2,
    ];
    expect(avecMeteo).toHaveLength(2);
    expect(horsZones).toHaveLength(3);
  });
});
