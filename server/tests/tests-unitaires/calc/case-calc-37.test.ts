/**
 * CASE-CALC-37 — Température absente ou périmée : eau de base en minimum
 * et message nominatif Zone 2 (SPEC-CALC-03 AC-6, R-07, REQ-103,
 * SPEC-METEO-06, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : monotonie T° dispo → CASE-CALC-10 ;
 * équipement prévision manquante → CASE-CALC-17.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerQuantites` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-034 supplies.engine, signature-server-domain.md)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001) :
 *   instant figé injecté dans le contexte (ADR-011 pt 6 ; domain sans I/O)
 * - `arrondirEauAffichage`, `arrondirEnergieAffichage`
 *   ← `@meteosport/shared/utils/display-rounding.utils.js` (SHD-UTL-002)
 */
import { describe, expect, it } from "vitest";

import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
} from "@meteosport/shared/utils/display-rounding.utils.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerQuantites,
  type ContexteCalcul,
  type ResultatQuantites,
} from "../../../src/domain/calc/index.js";

/** Vue d'inspection permissive de `ResultatQuantites` : variantes de noms de champs tolérées par le CASE. */
type ResultatQuantitesInspecte = ResultatQuantites & {
  readonly quantiteCaloriesKcal?: unknown;
  readonly quantiteEauLitres?: unknown;
};

/** Données CASE — Horloge.maintenant() figée (TZ processus UTC). */
const INSTANT_ISO = "2026-06-15T06:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));

/** Fraîcheur max 360 min (6 h). */
const AGE_MAX_PREVISION_MIN = 360;

/** Cas B — collecte trop ancienne (8 h > 6 h). */
const COLLECTE_PERIMEE_ISO = "2026-06-14T22:00:00.000+04:00";

const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};

const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-37",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseParHeure: 0.5,
  caloriesBaseParHeure: 250,
  coefficientsThermiquesEau: Object.freeze([
    Object.freeze({
      tMinInclusive: null,
      tMaxExclusive: 20,
      coefficient: 1.0,
    }),
    Object.freeze({
      tMinInclusive: 20,
      tMaxExclusive: 25,
      coefficient: 1.2,
    }),
    Object.freeze({
      tMinInclusive: 25,
      tMaxExclusive: null,
      coefficient: 1.4,
    }),
  ]),
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
});

/** Résultat attendu calculé à la main. */
const RESULTAT_ATTENDU = Object.freeze({
  eauBruteL: 1.5,
  eauAfficheeL: 1.5,
  kcalBrute: 750,
  kcalAffichee: 800,
  zoneEnDefaut: "Zone 2",
});

const SOUS_CAS = Object.freeze([
  Object.freeze({
    id: "A_temperature_null",
    zone2: Object.freeze({
      temperaturePrevueC: null,
      dateCollecte: null,
      etatFraicheur: "indisponible" as const,
    }),
  }),
  Object.freeze({
    id: "B_prevision_perimee",
    zone2: Object.freeze({
      /** Valeur brute présente mais périmée — ne doit pas être utilisée. */
      temperaturePrevueC: 28,
      dateCollecte: COLLECTE_PERIMEE_ISO,
      etatFraicheur: "perimee" as const,
    }),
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

function contextePourZone2(zone2: {
  readonly temperaturePrevueC: number | null;
  readonly dateCollecte: string | null;
  readonly etatFraicheur: "indisponible" | "perimee";
}): ContexteCalcul {
  return gelerProfond({
    instant: HORLOGE.maintenant(),
    profil: { poidsKg: 70, vma: 14 },
    trajet: {
      type: "choisi",
      troncons: [
        Object.freeze({
          identifiant: "T1",
          sens: "aller" as const,
          zone: "Zone 1",
          dureeHeures: 1.5,
          temperaturePrevueC: 18,
          dateCollecte: INSTANT_ISO,
          etatFraicheur: "courante" as const,
          altitudes: Object.freeze([800, 900]),
        }),
        Object.freeze({
          identifiant: "T2",
          sens: "aller" as const,
          zone: "Zone 2",
          dureeHeures: 1.5,
          temperaturePrevueC: zone2.temperaturePrevueC,
          dateCollecte: zone2.dateCollecte,
          etatFraicheur: zone2.etatFraicheur,
          altitudes: Object.freeze([900, 1000]),
        }),
      ],
    },
    parametres: {
      ageMaxPrevisionMinutes: AGE_MAX_PREVISION_MIN,
      pasArrondiEauL: 0.25,
      pasArrondiCaloriesKcal: 100,
    },
    tablesRegles: {
      ravitaillement: REGLE_RAVITAILLEMENT,
    },
  });
}

function eauDuResultat(resultat: ResultatQuantitesInspecte): number {
  const eau =
    resultat.eauLitres ??
    resultat.eau ??
    resultat.quantiteEauLitres ??
    resultat.trace?.eauLitres;
  expect(eau, "quantité d'eau absente").toBeDefined();
  expect(eau).not.toBeNull();
  return eau as number;
}

function caloriesDuResultat(resultat: ResultatQuantitesInspecte): number {
  const calories =
    resultat.caloriesKcal ??
    resultat.calories ??
    resultat.nourritureKcal ??
    resultat.quantiteCaloriesKcal ??
    resultat.trace?.caloriesKcal;
  expect(calories, "quantité de nourriture absente").toBeDefined();
  expect(calories).not.toBeNull();
  return calories as number;
}

function estMinimumEau(resultat: ResultatQuantites): boolean {
  return (
    resultat.estMinimumEau === true ||
    resultat.trace?.estMinimumEau === true ||
    (resultat as { eauEstMinimum?: boolean }).eauEstMinimum === true
  );
}

function texteMessages(resultat: ResultatQuantites): string {
  const parties = [
    resultat.message,
    resultat.messageTemperature,
    ...(resultat.avertissements ?? []),
    ...(resultat.signalements ?? []),
    ...(resultat.messages ?? []),
    ...(resultat.trace?.avertissements ?? []),
    ...(resultat.trace?.manques ?? []),
    ...((resultat.trace?.messages as readonly unknown[] | undefined) ?? []),
  ];
  return JSON.stringify(parties).toLowerCase();
}

function temperatureInventeeZone2(resultat: ResultatQuantites): unknown {
  const trace = resultat.trace as
    | {
        temperaturesParZone?: Record<string, unknown>;
        troncons?: readonly {
          zone?: string;
          temperaturePrevueC?: unknown;
          temperatureInventee?: unknown;
        }[];
      }
    | undefined;
  const parZone = trace?.temperaturesParZone?.["Zone 2"];
  const tronconZ2 = trace?.troncons?.find((t) => t.zone === "Zone 2");
  return (
    parZone ??
    tronconZ2?.temperatureInventee ??
    (resultat as { temperatureInventeeZone2?: unknown })
      .temperatureInventeeZone2
  );
}

describe("CASE-CALC-37 — eau minimum si température absente ou périmée", () => {
  it("test_CASE_CALC_37_eau_minimum_et_message_si_temperature_absente_ou_perimee", () => {
    expect(process.env.TZ ?? "UTC").toMatch(/UTC/i);

    for (const sousCas of SOUS_CAS) {
      const resultat = calculerQuantites(contextePourZone2(sousCas.zone2));

      // Aucune température inventée pour Zone 2 (R-07 / REQ-103).
      expect(
        temperatureInventeeZone2(resultat),
        `${sousCas.id} : aucune température inventée pour Zone 2`,
      ).toBeFalsy();

      const eauBrute = eauDuResultat(resultat);
      const kcalBrute = caloriesDuResultat(resultat);

      // Quantité de base sans majoration chaleur (1,50 L) + nourriture 750 → 800.
      expect(eauBrute).toBeCloseTo(RESULTAT_ATTENDU.eauBruteL, 5);
      expect(arrondirEauAffichage(eauBrute)).toBe(
        RESULTAT_ATTENDU.eauAfficheeL,
      );
      expect(kcalBrute).toBeCloseTo(RESULTAT_ATTENDU.kcalBrute, 5);
      expect(arrondirEnergieAffichage(kcalBrute)).toBe(
        RESULTAT_ATTENDU.kcalAffichee,
      );

      // Qualifiée explicitement de minimum.
      expect(
        estMinimumEau(resultat),
        `${sousCas.id} : estMinimumEau doit être true`,
      ).toBe(true);

      // Message SPEC-METEO-06 : nomme Zone 2 + majoration chaleur non appliquée.
      const messages = texteMessages(resultat);
      expect(messages).toContain("zone 2");
      expect(
        messages.includes("chaleur") ||
          messages.includes("majoration") ||
          messages.includes("correction") ||
          messages.includes("température") ||
          messages.includes("temperature"),
        `${sousCas.id} : message sur majoration chaleur / température manquante`,
      ).toBe(true);
      expect(
        messages.includes("pas pu") ||
          messages.includes("non appliqu") ||
          messages.includes("indisponible") ||
          messages.includes("périm") ||
          messages.includes("perim") ||
          messages.includes("absente") ||
          messages.includes("manquante"),
        `${sousCas.id} : message indiquant l'impossibilité d'appliquer la majoration`,
      ).toBe(true);
    }
  });
});
