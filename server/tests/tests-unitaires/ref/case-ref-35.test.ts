/**
 * CASE-REF-35 — Données marines des spots : rattachement avec date ou
 * indisponibilité sans valeur inventée (R-07, REQ-104) — SPEC-REF-06 AC-5
 * (cas limite 7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 6, 7, 9, 10 ; ADR-003, ADR-005,
 * ADR-008) : rattachement référentiel + `freshness.engine`
 * (`Object.freeze`, zéro I/O, Horloge en entrée, TZ=UTC).
 * Hors portée : classement pêche (`CASE-PECHE-02`) ;
 * prévisions fiche spot (`CASE-PECHE-03`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `rattacherDonneesExternes` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 ; rattachement marine SPEC-REF-06 AC-5,
 *   signature-server-domain.md)
 * - `evaluerFraicheur` ← `server/src/domain/meteo/index.js`
 *   (SRV-DOM-016 → SRV-DOM-011 freshness.engine,
 *   signature-server-domain.md)
 * - `ETAT_FRAICHEUR_*` ← `@meteosport/shared/constants/weather.constants.js`
 *   (SHD-CST-005, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
} from "@meteosport/shared/constants/weather.constants.js";

import { evaluerFraicheur } from "../../../src/domain/meteo/index.js";
import { rattacherDonneesExternes } from "../../../src/domain/referential/index.js";

/** Âge maximal fraîcheur marine — Données CASE. */
const AGE_MAX_HEURES = 6;

/** Horloge CASE — 2026-06-15T12:00:00+04:00 (TZ=UTC). */
const INSTANT_HORLOGE = "2026-06-15T12:00:00+04:00";

/** Spots — Données CASE. */
const ID_SP_FRAIS = "SP_FRAIS";
const ID_SP_PERIME = "SP_PERIME";
const ID_SP_AUCUNE = "SP_AUCUNE";

/** Position précise SP_FRAIS — Données CASE (lat, lon). */
const POSITION_SP_FRAIS = Object.freeze({
  latitude: -21.028,
  longitude: 55.222,
});

/** Dates MAJ — Données / Résultat attendu. */
const DATE_MAJ_FRAIS = "2026-06-15T10:00:00+04:00";
const DATE_MAJ_PERIME = "2026-06-15T04:00:00+04:00";

/** Houle reçue (SourceSimulee) — Données CASE. */
const HOULE_FRAIS_M = 1.1;
const HOULE_PERIME_M = 0.7;

const SPOTS = Object.freeze([
  Object.freeze({
    id: ID_SP_FRAIS,
    position: POSITION_SP_FRAIS,
  }),
  Object.freeze({
    id: ID_SP_PERIME,
  }),
  Object.freeze({
    id: ID_SP_AUCUNE,
  }),
]);

/**
 * Lot marine — rattachement position (SP_FRAIS) et spotId (SP_PERIME).
 * Aucune donnée pour SP_AUCUNE (cas limite 7).
 */
const LOT_DONNEES_MARINES = Object.freeze([
  Object.freeze({
    cleRattachement: "position",
    position: POSITION_SP_FRAIS,
    houleM: HOULE_FRAIS_M,
    dateMiseAJour: DATE_MAJ_FRAIS,
  }),
  Object.freeze({
    cleRattachement: "spotId",
    spotId: ID_SP_PERIME,
    houleM: HOULE_PERIME_M,
    dateMiseAJour: DATE_MAJ_PERIME,
  }),
]);

type RattachementMarineLu = {
  readonly spotId?: string;
  readonly id?: string;
  readonly houleM?: number | null;
  readonly houle?: number | null;
  readonly valeurMarine?: number | null;
  readonly dateMiseAJour?: string | Date | null;
  readonly dateMiseAJourSource?: string | Date | null;
  readonly etatFraicheur?: string;
  readonly statutFraicheur?: string;
  readonly etat?: string;
};

function normaliserIso(valeur: string | Date | null | undefined): string | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) {
    return String(valeur);
  }
  return date.toISOString();
}

function extraireRattachements(brut: unknown): readonly RattachementMarineLu[] {
  if (Array.isArray(brut)) {
    return Object.freeze([...(brut as readonly RattachementMarineLu[])]);
  }
  if (brut !== null && typeof brut === "object") {
    const obj = brut as {
      readonly rattachements?: readonly RattachementMarineLu[];
      readonly resultats?: readonly RattachementMarineLu[];
      readonly spots?: readonly RattachementMarineLu[];
      readonly parSpotId?: Readonly<Record<string, RattachementMarineLu>>;
    };
    if (obj.parSpotId !== undefined) {
      return Object.freeze(
        Object.entries(obj.parSpotId).map(([spotId, valeur]) =>
          Object.freeze({ ...valeur, spotId }),
        ),
      );
    }
    return Object.freeze([
      ...(obj.rattachements ?? obj.resultats ?? obj.spots ?? []),
    ]);
  }
  return Object.freeze([]);
}

function idSpot(item: RattachementMarineLu): string | undefined {
  return item.spotId ?? item.id;
}

function lireHoule(item: RattachementMarineLu | undefined): number | null {
  if (item === undefined) {
    return null;
  }
  const brut = item.houleM ?? item.houle ?? item.valeurMarine;
  if (brut === null || brut === undefined) {
    return null;
  }
  return Number(brut);
}

function lireDateMaj(item: RattachementMarineLu | undefined): string | null {
  if (item === undefined) {
    return null;
  }
  return normaliserIso(item.dateMiseAJour ?? item.dateMiseAJourSource ?? null);
}

function lireEtatFraicheur(brut: unknown): string {
  if (typeof brut === "string") {
    return brut;
  }
  if (brut !== null && typeof brut === "object") {
    const obj = brut as {
      readonly etat?: string;
      readonly statut?: string;
      readonly etatFraicheur?: string;
      readonly statutFraicheur?: string;
    };
    return String(
      obj.etatFraicheur ??
        obj.statutFraicheur ??
        obj.etat ??
        obj.statut ??
        "",
    );
  }
  return "";
}

function estCourante(etat: string): boolean {
  return etat === ETAT_FRAICHEUR_COURANTE || etat === "courante";
}

function estPerimee(etat: string): boolean {
  return etat === ETAT_FRAICHEUR_PERIMEE || etat === "perimee";
}

function estIndisponible(etat: string): boolean {
  return etat === ETAT_FRAICHEUR_INDISPONIBLE || etat === "indisponible";
}

describe("CASE-REF-35 — données marines rattachement date et repli indisponible", () => {
  it("test_CASE_REF_35_donnees_marines_rattachement_date_et_repli_indisponible", () => {
    const instant = new Date(INSTANT_HORLOGE);

    // Quand — rattachement des données marines aux trois spots.
    const brut = rattacherDonneesExternes(
      Object.freeze({
        elements: SPOTS,
        spots: SPOTS,
        lotInformations: LOT_DONNEES_MARINES,
        donneesMarines: LOT_DONNEES_MARINES,
        typeDonnee: "marine",
        instant,
        ageMaxHeures: AGE_MAX_HEURES,
      }),
    );

    const rattachements = extraireRattachements(brut);
    const parId = Object.freeze(
      Object.fromEntries(
        rattachements
          .map((r) => [idSpot(r), r] as const)
          .filter((e): e is readonly [string, RattachementMarineLu] =>
            typeof e[0] === "string",
          ),
      ),
    );

    // ——— SP_FRAIS : position précise, courante, houle 1,1 m ———
    const frais = parId[ID_SP_FRAIS];
    expect(frais).toBeDefined();

    const fraicheurFrais = lireEtatFraicheur(
      evaluerFraicheur(
        Object.freeze({
          dateMiseAJourSource: DATE_MAJ_FRAIS,
          ageMaxHeures: AGE_MAX_HEURES,
          maintenant: instant,
          sourceDisponible: true,
        }),
      ),
    );
    const etatFrais =
      lireEtatFraicheur(frais) || fraicheurFrais;
    expect(estCourante(etatFrais)).toBe(true);
    expect(lireHoule(frais)).toBe(HOULE_FRAIS_M);
    expect(lireDateMaj(frais)).toBe(normaliserIso(DATE_MAJ_FRAIS));

    // ——— SP_PERIME : spotId, périmée, aucune houle exploitée ———
    const perime = parId[ID_SP_PERIME];
    expect(perime).toBeDefined();

    const fraicheurPerime = lireEtatFraicheur(
      evaluerFraicheur(
        Object.freeze({
          dateMiseAJourSource: DATE_MAJ_PERIME,
          ageMaxHeures: AGE_MAX_HEURES,
          maintenant: instant,
          sourceDisponible: true,
        }),
      ),
    );
    const etatPerime = lireEtatFraicheur(perime) || fraicheurPerime;
    expect(estPerimee(etatPerime) || estIndisponible(etatPerime)).toBe(true);
    expect(lireHoule(perime)).toBeNull();
    expect(lireDateMaj(perime)).toBe(normaliserIso(DATE_MAJ_PERIME));
    // Aucune réutilisation de la houle périmée 0,7 m.
    expect(lireHoule(perime)).not.toBe(HOULE_PERIME_M);

    // ——— SP_AUCUNE : indisponible, zéro valeur / date inventée (cas limite 7) ———
    const aucune = parId[ID_SP_AUCUNE];
    const fraicheurAucune = lireEtatFraicheur(
      evaluerFraicheur(
        Object.freeze({
          dateMiseAJourSource: null,
          ageMaxHeures: AGE_MAX_HEURES,
          maintenant: instant,
          sourceDisponible: false,
        }),
      ),
    );
    const etatAucune =
      (aucune !== undefined ? lireEtatFraicheur(aucune) : "") ||
      fraicheurAucune;
    expect(estIndisponible(etatAucune)).toBe(true);
    expect(lireHoule(aucune)).toBeNull();
    expect(lireDateMaj(aucune)).toBeNull();
  });
});
