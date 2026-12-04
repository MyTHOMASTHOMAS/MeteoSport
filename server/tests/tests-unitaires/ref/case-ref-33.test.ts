/**
 * CASE-REF-33 — Correspondance externe indépendante du nom affiché
 * (identifiant source / alias) — SPEC-REF-06 AC-3 (cas limite 5).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008) :
 * moteur de rattachement pur via `domain/referential/index.ts`
 * (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : conflits d'alias à l'import (`CASE-REF-22`) ;
 * absence totale de correspondance (`CASE-REF-32`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `rattacherDonneesExternes` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 ; rattachement SPEC-REF-06 AC-3 via alias,
 *   cohérent SRV-DOM-017 unicité alias ; signature-server-domain.md)
 * - `ETAT_SENTIER_FERME` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { rattacherDonneesExternes } from "../../../src/domain/referential/index.js";

/** Élément du référentiel — Données CASE. */
const ID_ROCHE_ECRITE = "roche-ecrite";
const NOM_INTERNE = "Sentier de la Roche Écrite";
const ALIAS_SOURCE = "EXT-RE-974";

/** Information externe reçue — Données CASE (libellé source différent). */
const LIBELLE_SOURCE = "Roche Ecrite (acces Picard)";
const DATE_INFO = "2026-06-15T07:00+04:00";
const ETAT_FERME = ETAT_SENTIER_FERME;

const SENTIER_REFERENTIEL = Object.freeze({
  id: ID_ROCHE_ECRITE,
  nom: NOM_INTERNE,
  aliases: Object.freeze([ALIAS_SOURCE] as const),
});

const INFORMATION_EXTERNE = Object.freeze({
  externalRef: ALIAS_SOURCE,
  libelleSource: LIBELLE_SOURCE,
  etat: ETAT_FERME,
  date: DATE_INFO,
});

type RattachementLu = {
  readonly sentierId?: string;
  readonly id?: string;
  readonly elementId?: string;
  readonly elementResolu?: string;
  readonly etat?: string | null;
  readonly etatRattache?: string | null;
  readonly etatExterne?: string | null;
  readonly dateInfoEtat?: string | Date | null;
  readonly date?: string | Date | null;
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
      readonly sentierId?: string;
      readonly elementResolu?: string;
      readonly etat?: string | null;
      readonly dateInfoEtat?: string | Date | null;
      readonly date?: string | Date | null;
    };
    if (obj.parSentierId !== undefined) {
      return Object.freeze(
        Object.entries(obj.parSentierId).map(([sentierId, valeur]) =>
          Object.freeze({ ...valeur, sentierId }),
        ),
      );
    }
    if (
      obj.rattachements !== undefined ||
      obj.resultats !== undefined ||
      obj.elements !== undefined
    ) {
      return Object.freeze([
        ...(obj.rattachements ?? obj.resultats ?? obj.elements ?? []),
      ]);
    }
    // Résultat unique (un seul élément résolu).
    return Object.freeze([obj as RattachementLu]);
  }
  return Object.freeze([]);
}

function idResolu(item: RattachementLu): string | undefined {
  return item.elementResolu ?? item.sentierId ?? item.elementId ?? item.id;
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

describe("CASE-REF-33 — correspondance externe indépendante du nom affiché", () => {
  it("test_CASE_REF_33_correspondance_externe_independante_du_nom_affiche", () => {
    // Étant donné — sentier interne avec alias EXT-RE-974 (Données CASE).
    expect(SENTIER_REFERENTIEL.id).toBe(ID_ROCHE_ECRITE);
    expect(SENTIER_REFERENTIEL.nom).toBe(NOM_INTERNE);
    expect(SENTIER_REFERENTIEL.aliases).toEqual([ALIAS_SOURCE]);
    // Libellé source volontairement différent du nom interne (cas limite 5).
    expect(LIBELLE_SOURCE).not.toBe(NOM_INTERNE);

    // Quand — source externe transmet « fermé » via alias EXT-RE-974.
    const brut = rattacherDonneesExternes(
      Object.freeze({
        elements: Object.freeze([SENTIER_REFERENTIEL]),
        sentiers: Object.freeze([SENTIER_REFERENTIEL]),
        lotInformations: Object.freeze([INFORMATION_EXTERNE]),
        informationsEtat: Object.freeze([INFORMATION_EXTERNE]),
      }),
    );

    const rattachements = extraireRattachements(brut);
    const resolu = rattachements.find(
      (r) => idResolu(r) === ID_ROCHE_ECRITE,
    );

    // Alors — élément résolu = roche-ecrite (pas rejeté malgré l'écart de nom).
    expect(resolu).toBeDefined();
    expect(idResolu(resolu as RattachementLu)).toBe(ID_ROCHE_ECRITE);

    // Et — état « fermé » + date exacte rattachés.
    expect(etatRattache(resolu)).toBe(ETAT_FERME);
    expect(dateInfoEtat(resolu)).toBe(normaliserIso(DATE_INFO));

    // Indépendance du libellé source : pas de rejet sur le nom affiché.
    expect(
      rattachements.every((r) => idResolu(r) !== LIBELLE_SOURCE),
    ).toBe(true);
  });
});
