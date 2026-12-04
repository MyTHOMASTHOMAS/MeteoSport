/**
 * CASE-REF-37 — Arbitrage d'états externes contradictoires : plus récente
 * (même source), « fermé » entre sources distinctes, priorité R-08 —
 * SPEC-REF-06 AC-7 (cas limite 6).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 6, 7 ; ADR-005, ADR-007, ADR-008) :
 * `trail-status.engine` via `domain/trail/index.ts` (+ forçage admin)
 * (`Object.freeze`, zéro I/O, Horloge en entrée, TZ=UTC).
 * Hors portée : critère pilote vs forçage ouvert (`CASE-TRAIL-18`..`22`) ;
 * source périmée (`CASE-REF-34`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   signature-server-domain.md — fusion AC-7 / CASE-REF-37)
 * - `forcageEnVigueur` ← `server/src/domain/admin/index.js`
 *   (SRV-DOM-025 → SRV-DOM-023 forcing.engine)
 * - `ETAT_SENTIER_*` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { forcageEnVigueur } from "../../../src/domain/admin/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Horloge CASE — 2026-06-15T12:00:00+04:00 (TZ=UTC). */
const INSTANT_HORLOGE = "2026-06-15T12:00:00+04:00";
const AGE_MAX_HEURES = 24;
const ID_S1 = "S1";

/** Horodatages — Données CASE. */
const H_08 = "2026-06-15T08:00:00+04:00";
const H_09 = "2026-06-15T09:00:00+04:00";
const H_10 = "2026-06-15T10:00:00+04:00";
const H_11 = "2026-06-15T11:00:00+04:00";
const H_1130 = "2026-06-15T11:30:00+04:00";

const SRC_A = "srcA";
const SRC_B = "srcB";

type InfoEtat = {
  readonly sourceId: string;
  readonly etat: string;
  readonly date: string;
  readonly aJour?: boolean;
};

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly dateInfoEtat?: string | Date | null;
  readonly dateEtat?: string | Date | null;
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly etat?: string | null;
  readonly estForcage?: boolean;
  readonly estForcageAdmin?: boolean;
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

/** Libellé affiché (CASE : « fermé »), distinct du code `ETAT_SENTIER_FERME`. */
const LIBELLE_FERME = "fermé";

function lireEtat(resultat: ResultatEtatEtendu): string {
  const libelle =
    resultat.etatAffiche ??
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat ??
    resultat.etat;
  return typeof libelle === "string" ? libelle : "";
}

function lireDate(resultat: ResultatEtatEtendu): string | null {
  return normaliserIso(resultat.dateInfoEtat ?? resultat.dateEtat ?? null);
}

function estMarqueForcage(resultat: ResultatEtatEtendu): boolean {
  return resultat.estForcageAdmin === true || resultat.estForcage === true;
}

function info(
  sourceId: string,
  etat: string,
  date: string,
): InfoEtat {
  return Object.freeze({
    sourceId,
    etat,
    date,
    aJour: true,
  });
}

function evaluer(
  informationsEtat: readonly InfoEtat[],
  forcage: unknown = null,
): ResultatEtatEtendu {
  const instant = new Date(INSTANT_HORLOGE);
  const forcageActif =
    forcage === null
      ? null
      : forcageEnVigueur(
          (Object.freeze({
            forcage,
            instant,
          })) as unknown as Parameters<typeof forcageEnVigueur>[0],
        );

  return evaluerEtatSentier(
    Object.freeze({
      sentierId: ID_S1,
      sentier: Object.freeze({ id: ID_S1 }),
      informationsEtat: Object.freeze([...informationsEtat]),
      forcage: forcageActif ?? forcage,
      forcageEnVigueur: forcageActif,
      criteresDeclenches: Object.freeze([] as const),
      ageMaxHeures: AGE_MAX_HEURES,
      instant,
    }),
  ) as ResultatEtatEtendu;
}

describe("CASE-REF-37 — arbitrage états externes contradictoires", () => {
  it("test_CASE_REF_37_arbitrage_etats_externes_contradictoires_meme_source_multi_sources_et_r08", () => {
    // ——— M1 : même source — plus récente (ouvert @ 10:00) ———
    const fluxM1Ordre = Object.freeze([
      info(SRC_A, ETAT_SENTIER_FERME, H_08),
      info(SRC_A, ETAT_SENTIER_OUVERT, H_10),
    ]);
    const fluxM1Inverse = Object.freeze([
      info(SRC_A, ETAT_SENTIER_OUVERT, H_10),
      info(SRC_A, ETAT_SENTIER_FERME, H_08),
    ]);

    const m1 = evaluer(fluxM1Ordre);
    expect(lireEtat(m1)).toBe(ETAT_SENTIER_OUVERT);
    expect(lireDate(m1)).toBe(normaliserIso(H_10));
    expect(m1.estDesactive).toBe(false);

    // Ordre d'entrée inversé → même résultat (plus récente).
    const m1Inverse = evaluer(fluxM1Inverse);
    expect(lireEtat(m1Inverse)).toBe(ETAT_SENTIER_OUVERT);
    expect(lireDate(m1Inverse)).toBe(normaliserIso(H_10));
    expect(m1Inverse.estDesactive).toBe(false);

    // ——— M2 : deux sources distinctes — « fermé » l'emporte ———
    const fluxM2 = Object.freeze([
      info(SRC_A, ETAT_SENTIER_OUVERT, H_11),
      info(SRC_B, ETAT_SENTIER_FERME, H_09),
    ]);
    const fluxM2Inverse = Object.freeze([
      info(SRC_B, ETAT_SENTIER_FERME, H_09),
      info(SRC_A, ETAT_SENTIER_OUVERT, H_11),
    ]);

    const m2 = evaluer(fluxM2);
    expect(lireEtat(m2)).toBe(LIBELLE_FERME);
    expect(lireDate(m2)).toBe(normaliserIso(H_09));
    expect(m2.estDesactive).toBe(true);

    // Invariant à l'ordre du tableau.
    const m2Inverse = evaluer(fluxM2Inverse);
    expect(lireEtat(m2Inverse)).toBe(LIBELLE_FERME);
    expect(lireDate(m2Inverse)).toBe(normaliserIso(H_09));
    expect(m2Inverse.estDesactive).toBe(true);

    // ——— M3 : forçage R-08 « ouvert » prioritaire sur M2 ———
    const forcageOuvert = Object.freeze({
      etat: ETAT_SENTIER_OUVERT,
      date: H_1130,
      creeLe: H_1130,
      expireLe: null,
      retireLe: null,
    });

    const m3 = evaluer(fluxM2, forcageOuvert);
    expect(lireEtat(m3)).toBe(ETAT_SENTIER_OUVERT);
    expect(estMarqueForcage(m3)).toBe(true);
    expect(lireDate(m3)).toBe(normaliserIso(H_1130));
    expect(m3.estDesactive).toBe(false);
  });
});
