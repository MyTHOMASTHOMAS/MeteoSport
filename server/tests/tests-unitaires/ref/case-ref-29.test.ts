/**
 * CASE-REF-29 — Zone météo d'un critère disparue après import : non évaluable
 * sans désactivation automatique (R-07) — SPEC-REF-05 AC-5 (cas limite 6).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-003, ADR-007, ADR-008) :
 * `zone-reference.engine` + `rule-evaluator` + `trail-status.engine`
 * (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : refus import zone inexistante (`CASE-REF-21`) ;
 * verdict incomplet / affichage (`CASE-CALC-27`, `CASE-TRAIL-*`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `listerReferencesZonesAbsentes` ← `server/src/domain/referential/index.js`
 *   (SRV-DOM-019 → SRV-DOM-018 zone-reference.engine)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator.engine)
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine)
 */
import { describe, expect, it } from "vitest";

import { listerReferencesZonesAbsentes } from "../../../src/domain/referential/index.js";
import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Données CASE. */
const ID_S1 = "S1";
const ID_C1 = "C1";
const ZONE_DISPARUE = "Z_DISPARUE";
const ZONE_ACTUELLE = "Z_ACTUELLE";
const ZONES_ACTIVES: readonly string[] = Object.freeze([ZONE_ACTUELLE]);

/** Issue attendue — Résultat attendu CASE. */
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;

/** Critère C1 validé à la recette visant Z_DISPARUE — Données CASE. */
const CRITERE_C1 = Object.freeze({
  id: ID_C1,
  sentierId: ID_S1,
  zoneId: ZONE_DISPARUE,
  sensibilite: "radier",
  valideALaRecette: true,
});

/** Sentier pilote S1 — état externe ouvert à jour, 0 forçage R-08. */
const SENTIER_S1 = Object.freeze({
  id: ID_S1,
  estPanelPilote: true,
  criteres: Object.freeze([CRITERE_C1]),
});

const ETAT_EXTERNE_OUVERT = Object.freeze({
  etat: "ouvert",
  aJour: true,
});

type ReferenceInvalide = {
  readonly sentierId?: string;
  readonly critereId?: string;
  readonly zoneId?: string;
  readonly spotId?: string;
};

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
};

function normaliserReferences(valeur: unknown): readonly ReferenceInvalide[] {
  if (!Array.isArray(valeur)) {
    return Object.freeze([]);
  }
  return Object.freeze(
    valeur.map((item) => {
      if (item !== null && typeof item === "object") {
        const enr = item as Record<string, unknown>;
        return Object.freeze({
          sentierId:
            typeof enr.sentierId === "string"
              ? enr.sentierId
              : typeof enr.elementId === "string"
                ? enr.elementId
                : undefined,
          critereId:
            typeof enr.critereId === "string"
              ? enr.critereId
              : typeof enr.id === "string"
                ? enr.id
                : undefined,
          zoneId:
            typeof enr.zoneId === "string"
              ? enr.zoneId
              : typeof enr.zoneAbsente === "string"
                ? enr.zoneAbsente
                : undefined,
        });
      }
      return Object.freeze({});
    }),
  );
}

function extraireIssues(brut: unknown): readonly IssueLue[] {
  if (Array.isArray(brut)) {
    return Object.freeze([...brut] as IssueLue[]);
  }
  if (brut !== null && typeof brut === "object") {
    const obj = brut as {
      readonly issues?: readonly IssueLue[];
      readonly lignes?: readonly IssueLue[];
      readonly resultats?: readonly IssueLue[];
    };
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

describe("CASE-REF-29 — critère zone disparue non évaluable sans désactivation", () => {
  it("test_CASE_REF_29_critere_zone_disparue_non_evaluable_signale_sans_desactivation", () => {
    // Étant donné — découpage actif sans Z_DISPARUE ; C1 sur S1 y pointe.
    expect(ZONES_ACTIVES).toEqual([ZONE_ACTUELLE]);
    expect(ZONES_ACTIVES.includes(ZONE_DISPARUE)).toBe(false);

    // Quand — vérificateur de références (SRV-DOM-018).
    const referencesBrutes = listerReferencesZonesAbsentes(
      Object.freeze({
        sentiers: Object.freeze([SENTIER_S1]),
        criteres: Object.freeze([CRITERE_C1]),
        zonesActives: ZONES_ACTIVES,
      }),
    );

    // Alors — signalement { S1, C1, Z_DISPARUE }.
    const references = normaliserReferences(referencesBrutes);
    expect(
      references.some(
        (r) =>
          r.sentierId === ID_S1 &&
          (r.critereId === ID_C1 || r.critereId === undefined) &&
          r.zoneId === ZONE_DISPARUE,
      ) ||
        references.some(
          (r) => r.sentierId === ID_S1 && r.zoneId === ZONE_DISPARUE,
        ),
    ).toBe(true);
    expect(
      references.some(
        (r) =>
          (r.critereId === ID_C1 || r.sentierId === ID_S1) &&
          r.zoneId === ZONE_DISPARUE,
      ),
    ).toBe(true);

    // Et — rule-evaluator : C1 → non_evaluable (jamais non_declenchee,
    // aucune valeur météo inventée).
    const evaluation = evaluerRegles(
      Object.freeze({
        criteres: Object.freeze([CRITERE_C1]),
        contexte: Object.freeze({
          sentierId: ID_S1,
          zonesActives: ZONES_ACTIVES,
          // Zone disparue : pas d'observation fournie pour Z_DISPARUE.
          observations: Object.freeze({}),
        }),
      }),
    );

    const issues = extraireIssues(evaluation);
    const issueC1 = issues.find((i) => idIssue(i) === ID_C1);
    expect(issueC1).toBeDefined();
    expect(issueDe(issueC1 as IssueLue)).toBe(ISSUE_NON_EVALUABLE);
    expect(issueDe(issueC1 as IssueLue)).not.toBe(ISSUE_NON_DECLENCHEE);

    // Et — trail-status : pas de désactivation automatique (cas limite 6).
    const etat = evaluerEtatSentier(
      Object.freeze({
        sentierId: ID_S1,
        sentier: SENTIER_S1,
        informationsEtat: Object.freeze([ETAT_EXTERNE_OUVERT]),
        forcage: null,
        criteresDeclenches: Object.freeze([] as const),
        issuesCriteres: issues,
        referencesZonesAbsentes: references,
        instant: new Date("2027-01-15T06:00:00.000Z"),
      }),
    ) as ResultatEtatSentier;

    expect(etat.estDesactive).toBe(false);
  });
});
