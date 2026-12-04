/**
 * CASE-REF-31 — Rattachement d'une information externe multi-sentiers
 * avec conservation de la date exacte (REQ-032, REQ-104) — SPEC-REF-06 AC-1
 * (cas limite 1).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 6, 7 ; ADR-005, ADR-007, ADR-008) :
 * moteur de rattachement pur via `domain/referential/index.ts`
 * (`Object.freeze`, zéro I/O, Horloge injectée en entrée, TZ=UTC).
 * Hors portée : hors référentiel / journaux (`CASE-REF-32`) ;
 * péremption / absence historique (`CASE-REF-34`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `rattacherDonneesExternes` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 point d'entrée ; rattachement SPEC-REF-06 AC-1,
 *   signature-server-domain.md ; données datées cohérentes SRV-DOM-011)
 * - `ETAT_SENTIER_FERME` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { rattacherDonneesExternes } from "../../../src/domain/referential/index.js";

/** Sentiers du référentiel — Données CASE. */
const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";

/** Horodatage source du lot — Données CASE / Résultat attendu. */
const DATE_INFO_ETAT = "2026-06-15T07:30:00+04:00";

/**
 * Horloge CASE — Données : 2026-06-15T08:00:00+04:00 (TZ=UTC).
 * Passée en entrée (domaine pur, ADR-008) ; ne remplace pas la date source.
 */
const INSTANT_HORLOGE = "2026-06-15T08:00:00+04:00";

/** Libellé d'état attendu — Résultat attendu CASE / SHD-CST-004. */
const ETAT_FERME = ETAT_SENTIER_FERME;

const SENTIERS_REFERENTIEL = Object.freeze([
  Object.freeze({ id: ID_S1 }),
  Object.freeze({ id: ID_S2 }),
  Object.freeze({ id: ID_S3 }),
]);

/**
 * Lot d'informations d'état — fermeture commune [S1, S2] (cas limite 1).
 * Aucune information pour S3.
 */
const LOT_INFORMATIONS_ETAT = Object.freeze([
  Object.freeze({
    sentierIds: Object.freeze([ID_S1, ID_S2] as const),
    etat: ETAT_FERME,
    date: DATE_INFO_ETAT,
    libelleSource: "arrêté secteur Sud",
  }),
]);

type RattachementLu = {
  readonly sentierId?: string;
  readonly id?: string;
  readonly etat?: string | null;
  readonly etatRattache?: string | null;
  readonly etatExterne?: string | null;
  readonly dateInfoEtat?: string | Date | null;
  readonly date?: string | Date | null;
};

function normaliserIso(
  valeur: string | Date | null | undefined,
): string | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) {
    return String(valeur);
  }
  return date.toISOString();
}

function extraireRattachements(brut: unknown): readonly RattachementLu[] {
  if (Array.isArray(brut)) {
    return Object.freeze([...(brut as readonly RattachementLu[])]);
  }
  if (brut !== null && typeof brut === "object") {
    const obj = brut as {
      readonly rattachements?: readonly RattachementLu[];
      readonly resultats?: readonly RattachementLu[];
      readonly elements?: readonly RattachementLu[];
      readonly parSentierId?: Readonly<Record<string, RattachementLu>>;
    };
    if (obj.parSentierId !== undefined) {
      return Object.freeze(
        Object.entries(obj.parSentierId).map(([sentierId, valeur]) =>
          Object.freeze({ ...valeur, sentierId }),
        ),
      );
    }
    return Object.freeze([
      ...(obj.rattachements ?? obj.resultats ?? obj.elements ?? []),
    ]);
  }
  return Object.freeze([]);
}

function idSentier(item: RattachementLu): string | undefined {
  return item.sentierId ?? item.id;
}

function etatRattache(item: RattachementLu | undefined): string | null {
  if (item === undefined) {
    return null;
  }
  const brut = item.etatRattache ?? item.etatExterne ?? item.etat;
  if (brut === null || brut === undefined || brut === "") {
    return null;
  }
  return String(brut);
}

function dateInfoEtat(item: RattachementLu | undefined): string | null {
  if (item === undefined) {
    return null;
  }
  return normaliserIso(item.dateInfoEtat ?? item.date ?? null);
}

describe("CASE-REF-31 — rattachement externe multi-sentiers avec date", () => {
  it("test_CASE_REF_31_rattachement_externe_multi_sentiers_avec_date_et_sans_date", () => {
    // Étant donné — S1, S2, S3 ; lot « arrêté secteur Sud » ferme [S1, S2] ;
    // aucune info pour S3 (Données CASE, cas limite 1).
    expect(SENTIERS_REFERENTIEL.map((s) => s.id)).toEqual([
      ID_S1,
      ID_S2,
      ID_S3,
    ]);
    expect(LOT_INFORMATIONS_ETAT[0]?.sentierIds).toEqual([ID_S1, ID_S2]);

    // Quand — moteur de rattachement (Horloge = 08:00+04:00, TZ=UTC).
    const brut = rattacherDonneesExternes(
      Object.freeze({
        elements: SENTIERS_REFERENTIEL,
        sentiers: SENTIERS_REFERENTIEL,
        lotInformations: LOT_INFORMATIONS_ETAT,
        informationsEtat: LOT_INFORMATIONS_ETAT,
        instant: new Date(INSTANT_HORLOGE),
      }),
    );

    const rattachements = extraireRattachements(brut);
    const parId = Object.freeze(
      Object.fromEntries(
        rattachements
          .map((r) => [idSentier(r), r] as const)
          .filter(
            (entree): entree is readonly [string, RattachementLu] =>
              typeof entree[0] === "string",
          ),
      ),
    );

    const rS1 = parId[ID_S1];
    const rS2 = parId[ID_S2];
    const rS3 = parId[ID_S3];

    // Alors — S1 et S2 : état « fermé » + date source exacte (REQ-104).
    expect(rS1).toBeDefined();
    expect(rS2).toBeDefined();
    expect(etatRattache(rS1)).toBe(ETAT_FERME);
    expect(etatRattache(rS2)).toBe(ETAT_FERME);
    expect(dateInfoEtat(rS1)).toBe(normaliserIso(DATE_INFO_ETAT));
    expect(dateInfoEtat(rS2)).toBe(normaliserIso(DATE_INFO_ETAT));
    // La date rattachée est celle de la source, pas l'instant Horloge.
    expect(dateInfoEtat(rS1)).not.toBe(normaliserIso(INSTANT_HORLOGE));
    expect(dateInfoEtat(rS2)).not.toBe(normaliserIso(INSTANT_HORLOGE));

    // Et — S3 : aucun état externe, dateInfoEtat = null.
    expect(dateInfoEtat(rS3)).toBeNull();
    expect(etatRattache(rS3)).toBeNull();
  });
});
