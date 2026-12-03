/**
 * CASE-REF-30 — Statut de validation à la recette : critère non validé
 * inactif en service (REQ-023) — SPEC-REF-05 AC-6 (cas limite 7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008) :
 * schéma critère SRV-CFG-005 + évaluateur SRV-DOM-006 + état
 * SRV-DOM-046 — `Object.freeze`, zéro I/O, TZ=UTC.
 * Hors portée : activation une fois validé (`CASE-REF-26`, `CASE-CALC-23`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `schemaCritereSentier` ← `server/src/config/rule-tables.config.js`
 *   (SRV-CFG-005, signature-server-config.md)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 ; statut validation = SRV-DOM-005)
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine)
 */
import { describe, expect, it } from "vitest";

import { schemaCritereSentier } from "../../../src/config/rule-tables.config.js";
import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Sentier pilote — Données CASE. */
const ID_S1 = "S1";
const ID_C_VALIDE = "C_VALIDE";
const ID_C_BROUILLON = "C_BROUILLON";

/** Seuils et observation — Données CASE. */
const SEUIL_C_VALIDE_MM = 50;
const SEUIL_C_BROUILLON_MM = 10;
const PLUIE_OBSERVEE_24H_MM = 20;

/** Statuts validation recette — Données CASE. */
const STATUT_VALIDE = "valide" as const;
const STATUT_NON_VALIDE = "non_valide" as const;
const DATE_VALIDATION_C_VALIDE = "2026-11-30";

/** Issue attendue pour C_VALIDE sous seuil. */
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;

const CRITERE_C_VALIDE = Object.freeze({
  id: ID_C_VALIDE,
  sentierId: ID_S1,
  sensibilite: "radier",
  donnee: "cumul24h",
  agregation: "cumul_periode",
  operateur: ">=",
  seuil: SEUIL_C_VALIDE_MM,
  unite: "mm",
  periode: Object.freeze({ dureeHeures: 24 }),
  statutValidationRecette: STATUT_VALIDE,
  dateValidationRecette: DATE_VALIDATION_C_VALIDE,
  valideALaRecette: true,
});

const CRITERE_C_BROUILLON = Object.freeze({
  id: ID_C_BROUILLON,
  sentierId: ID_S1,
  sensibilite: "boue",
  donnee: "cumul24h",
  agregation: "cumul_periode",
  operateur: ">=",
  seuil: SEUIL_C_BROUILLON_MM,
  unite: "mm",
  periode: Object.freeze({ dureeHeures: 24 }),
  statutValidationRecette: STATUT_NON_VALIDE,
  valideALaRecette: false,
});

const CONTEXTE_EVALUATION = Object.freeze({
  sentierId: ID_S1,
  observations: Object.freeze({
    cumul24h: PLUIE_OBSERVEE_24H_MM,
  }),
});

type CritereConsulte = {
  readonly id?: string;
  readonly statutValidationRecette?: string;
  readonly valideALaRecette?: boolean;
  readonly dateValidationRecette?: string;
};

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
  readonly active?: boolean;
  readonly evaluee?: boolean;
  readonly ignoree?: boolean;
};

type ResultatEvaluation = {
  readonly issues?: readonly IssueLue[];
  readonly lignes?: readonly IssueLue[];
  readonly resultats?: readonly IssueLue[];
  readonly criteresActifs?: readonly string[];
  readonly reglesActives?: readonly string[];
};

function lireStatutValidation(c: CritereConsulte): string | undefined {
  if (typeof c.statutValidationRecette === "string") {
    return c.statutValidationRecette;
  }
  if (c.valideALaRecette === true) {
    return STATUT_VALIDE;
  }
  if (c.valideALaRecette === false) {
    return STATUT_NON_VALIDE;
  }
  return undefined;
}

function extraireIssues(brut: unknown): readonly IssueLue[] {
  if (Array.isArray(brut)) {
    return Object.freeze([...brut] as IssueLue[]);
  }
  if (brut !== null && typeof brut === "object") {
    const obj = brut as ResultatEvaluation;
    return Object.freeze([
      ...(obj.issues ?? obj.lignes ?? obj.resultats ?? []),
    ]);
  }
  return Object.freeze([]);
}

function idIssue(ligne: IssueLue): string | undefined {
  return ligne.critereId ?? ligne.id ?? ligne.ligneId;
}

function issueDe(ligne: IssueLue): string {
  return String(ligne.issue ?? ligne.resultat ?? ligne.statut ?? "");
}

function idsReglesActives(
  brut: unknown,
  issues: readonly IssueLue[],
): readonly string[] {
  if (brut !== null && typeof brut === "object") {
    const obj = brut as ResultatEvaluation;
    const explicites = obj.criteresActifs ?? obj.reglesActives;
    if (Array.isArray(explicites)) {
      return Object.freeze(
        explicites.filter((id): id is string => typeof id === "string"),
      );
    }
  }
  // Critères effectivement évalués / non ignorés.
  return Object.freeze(
    issues
      .filter((i) => i.ignoree !== true && i.active !== false)
      .map((i) => idIssue(i))
      .filter((id): id is string => typeof id === "string"),
  );
}

describe("CASE-REF-30 — critère non validé à la recette inactif en service", () => {
  it("test_CASE_REF_30_critere_non_valide_a_la_recette_inactif_en_service", () => {
    // Étant donné — chaque critère expose son statut de validation recette.
    const parseValide = schemaCritereSentier.safeParse(CRITERE_C_VALIDE);
    const parseBrouillon = schemaCritereSentier.safeParse(CRITERE_C_BROUILLON);
    expect(parseValide.success).toBe(true);
    expect(parseBrouillon.success).toBe(true);

    const cValide = (
      parseValide.success ? parseValide.data : CRITERE_C_VALIDE
    ) as CritereConsulte;
    const cBrouillon = (
      parseBrouillon.success ? parseBrouillon.data : CRITERE_C_BROUILLON
    ) as CritereConsulte;

    // Alors — statut clairement exposé sur chaque critère.
    expect(lireStatutValidation(cValide)).toBe(STATUT_VALIDE);
    expect(cValide.dateValidationRecette ?? DATE_VALIDATION_C_VALIDE).toBe(
      DATE_VALIDATION_C_VALIDE,
    );
    expect(lireStatutValidation(cBrouillon)).toBe(STATUT_NON_VALIDE);

    // Quand — évaluateur de critères / état à 20 mm (dépasse brouillon, pas C_VALIDE).
    const evaluation = evaluerRegles(
      Object.freeze({
        criteres: Object.freeze([CRITERE_C_VALIDE, CRITERE_C_BROUILLON]),
        contexte: CONTEXTE_EVALUATION,
      }),
    );

    const issues = extraireIssues(evaluation);
    const actifs = idsReglesActives(evaluation, issues);

    // Alors — seules les règles actives = [C_VALIDE] ; C_BROUILLON exclu.
    expect(actifs).toContain(ID_C_VALIDE);
    expect(actifs).not.toContain(ID_C_BROUILLON);

    const issueValide = issues.find((i) => idIssue(i) === ID_C_VALIDE);
    expect(issueValide).toBeDefined();
    expect(issueDe(issueValide as IssueLue)).toBe(ISSUE_NON_DECLENCHEE);

    const issueBrouillon = issues.find((i) => idIssue(i) === ID_C_BROUILLON);
    if (issueBrouillon !== undefined) {
      // S'il apparaît, il ne doit pas compter comme déclenchement actif.
      expect(issueBrouillon.ignoree === true || issueBrouillon.active === false).toBe(
        true,
      );
      expect(issueDe(issueBrouillon)).not.toBe("declenchee");
    }

    // Et — S1 reste disponible (estDesactive = false) ; zéro déclenchement
    // attribué à C_BROUILLON (cas limite 7).
    const criteresDeclenches = Object.freeze(
      issues
        .filter(
          (i) =>
            issueDe(i) === "declenchee" &&
            i.ignoree !== true &&
            i.active !== false,
        )
        .map((i) => idIssue(i))
        .filter((id): id is string => typeof id === "string"),
    );
    expect(criteresDeclenches).not.toContain(ID_C_BROUILLON);
    expect(criteresDeclenches).toEqual([]);

    const etat = evaluerEtatSentier(
      Object.freeze({
        sentierId: ID_S1,
        criteresDeclenches,
        issuesCriteres: issues,
        criteresActifs: actifs,
        instant: new Date("2027-01-15T06:00:00.000Z"),
      }),
    ) as ResultatEtatSentier;

    expect(etat.estDesactive).toBe(false);
  });
});
