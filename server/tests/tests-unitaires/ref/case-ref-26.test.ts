/**
 * CASE-REF-26 — Contenu d'un critère pilote (R-06), zone dédiée ou déduite
 * (R-03) et indépendance multiple — SPEC-REF-05 AC-2 (cas limite 1).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007, ADR-008) :
 * schéma critère `SRV-CFG-005` + évaluateur commun `SRV-DOM-006` via
 * `domain/rules/index.ts` + désactivation `evaluerEtatSentier`
 * (`SRV-DOM-046` via `domain/trail/index.ts`) — `Object.freeze`, zéro I/O,
 * TZ=UTC.
 * Hors portée : critère non validé à la recette (`CASE-REF-30`) ;
 * zone disparue (`CASE-REF-29`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `schemaCritereSentier` ← `server/src/config/rule-tables.config.js`
 *   (SRV-CFG-005, signature-server-config.md)
 * - `evaluerRegles`, types `IssueRegle` / `TableRegles` ←
 *   `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator + SRV-DOM-005 types,
 *   signature-server-domain.md)
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine)
 */
import { describe, expect, it } from "vitest";

import { schemaCritereSentier } from "../../../src/config/rule-tables.config.js";
import {
  evaluerRegles,
  type IssueRegle,
} from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Sentier pilote — Données CASE. */
const ID_S1 = "S1";

/** Critères — Données CASE. */
const ID_C1 = "C1";
const ID_C2 = "C2";

const SENSIBILITE_C1 = "radier submersible";
const SENSIBILITE_C2 = "boue";

const ZONE_C1_DEDUITE = "Z_BAS";
const ZONE_C2_DEDIEE = "Z_AMONT";

/** Seuils et observations — Données CASE (R-06, provisoires). */
const SEUIL_CUMUL_24H_MM = 30;
const OBS_CUMUL_24H_MM = 10;
const SEUIL_PLUIE_PASSAGE_MMH = 5;
const OBS_PLUIE_PASSAGE_MMH = 6;

/** Issues attendues — Résultat attendu CASE. */
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;
const ISSUE_DECLENCHEE = "declenchee" as const;

/**
 * C1 — cumul 24 h avec période, zone déduite du tronçon (R-03).
 * Pas de schéma figé à 5 champs : période présente.
 */
const CRITERE_C1 = Object.freeze({
  id: ID_C1,
  sentierId: ID_S1,
  sensibilite: SENSIBILITE_C1,
  donnee: "cumul24h",
  agregation: "cumul_periode",
  operateur: ">=",
  seuil: SEUIL_CUMUL_24H_MM,
  unite: "mm",
  periode: Object.freeze({ dureeHeures: 24 }),
  zoneId: ZONE_C1_DEDUITE,
  zoneDedduiteDuTroncon: true,
  valideALaRecette: true,
});

/**
 * C2 — pluie instantanée à l'heure de passage, sans champ période imposé,
 * zone dédiée explicite (hypothèse d'équipe).
 */
const CRITERE_C2 = Object.freeze({
  id: ID_C2,
  sentierId: ID_S1,
  sensibilite: SENSIBILITE_C2,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">=",
  seuil: SEUIL_PLUIE_PASSAGE_MMH,
  unite: "mm/h",
  zoneId: ZONE_C2_DEDIEE,
  zoneDediee: true,
  valideALaRecette: true,
});

/** Contexte d'observation — Données CASE (C1 sous seuil, C2 au-dessus). */
const CONTEXTE_EVALUATION = Object.freeze({
  sentierId: ID_S1,
  observations: Object.freeze({
    [ZONE_C1_DEDUITE]: Object.freeze({ cumul24h: OBS_CUMUL_24H_MM }),
    [ZONE_C2_DEDIEE]: Object.freeze({ pluiePassage: OBS_PLUIE_PASSAGE_MMH }),
  }),
});

type CritereConsulte = {
  readonly id?: string;
  readonly sensibilite?: string;
  readonly donnee?: string;
  readonly agregation?: string;
  readonly operateur?: string;
  readonly seuil?: number;
  readonly periode?: unknown;
  readonly zoneId?: string;
  readonly zoneMeteoId?: string;
  readonly zoneDedduiteDuTroncon?: boolean;
  readonly zoneDediee?: boolean;
};

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
};

function zoneDuCritere(c: CritereConsulte): string | undefined {
  return c.zoneId ?? c.zoneMeteoId;
}

function issueDe(ligne: IssueLue): string {
  return String(ligne.issue ?? ligne.resultat ?? ligne.statut ?? "");
}

function idIssue(ligne: IssueLue): string | undefined {
  return ligne.critereId ?? ligne.id ?? ligne.ligneId;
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
    const liste = obj.issues ?? obj.lignes ?? obj.resultats ?? [];
    return Object.freeze([...liste]);
  }
  return Object.freeze([]);
}

describe("CASE-REF-26 — contenu critère pilote, zone et indépendance multiple", () => {
  it("test_CASE_REF_26_contenu_critere_pilote_zone_et_independance_multiple", () => {
    // Étant donné — forme acceptée sans schéma rigide à 5 champs :
    // C1 avec période, C2 sans période (instantané).
    const parseC1 = schemaCritereSentier.safeParse(CRITERE_C1);
    const parseC2 = schemaCritereSentier.safeParse(CRITERE_C2);
    expect(parseC1.success).toBe(true);
    expect(parseC2.success).toBe(true);

    // Quand — consultation des critères de S1.
    const c1 = (parseC1.success ? parseC1.data : CRITERE_C1) as CritereConsulte;
    const c2 = (parseC2.success ? parseC2.data : CRITERE_C2) as CritereConsulte;

    // Alors — sensibilité, condition et zone (déduite / dédiée) pour C1 et C2.
    expect(c1.sensibilite).toBe(SENSIBILITE_C1);
    expect(c1.donnee).toBe("cumul24h");
    expect(c1.operateur).toBe(">=");
    expect(c1.seuil).toBe(SEUIL_CUMUL_24H_MM);
    expect(c1.periode).toBeDefined();
    expect(zoneDuCritere(c1)).toBe(ZONE_C1_DEDUITE);
    expect(c1.zoneDedduiteDuTroncon).toBe(true);

    expect(c2.sensibilite).toBe(SENSIBILITE_C2);
    expect(c2.donnee).toBe("pluiePassage");
    expect(c2.operateur).toBe(">=");
    expect(c2.seuil).toBe(SEUIL_PLUIE_PASSAGE_MMH);
    expect(c2.periode).toBeUndefined();
    expect(zoneDuCritere(c2)).toBe(ZONE_C2_DEDIEE);
    expect(c2.zoneDediee).toBe(true);

    // Quand — évaluation (C1 = 10 mm sous seuil, C2 = 6 mm/h au-dessus).
    const evaluation = evaluerRegles(
      Object.freeze({
        criteres: Object.freeze([CRITERE_C1, CRITERE_C2]),
        contexte: CONTEXTE_EVALUATION,
      }),
    ) as readonly IssueRegle[] | { readonly issues?: readonly IssueRegle[] };

    const issues = extraireIssues(evaluation);
    const issueC1 = issues.find((i) => idIssue(i) === ID_C1);
    const issueC2 = issues.find((i) => idIssue(i) === ID_C2);

    expect(issueC1).toBeDefined();
    expect(issueC2).toBeDefined();
    expect(issueDe(issueC1 as IssueLue)).toBe(ISSUE_NON_DECLENCHEE);
    expect(issueDe(issueC2 as IssueLue)).toBe(ISSUE_DECLENCHEE);

    // Et — cas limite 1 : C2 seul déclenché → S1 immédiatement désactivé.
    const criteresDeclenches = Object.freeze(
      issues
        .filter((i) => issueDe(i) === ISSUE_DECLENCHEE)
        .map((i) => idIssue(i))
        .filter((id): id is string => typeof id === "string"),
    );
    expect(criteresDeclenches).toEqual([ID_C2]);

    const etat = evaluerEtatSentier(
      Object.freeze({
        sentierId: ID_S1,
        criteresDeclenches,
        issuesCriteres: issues,
        instant: new Date("2027-01-15T06:00:00.000Z"),
      }),
    ) as ResultatEtatSentier;

    expect(etat.estDesactive).toBe(true);
  });
});
