/**
 * CASE-TRAIL-45 — Règle évaluée avec la bonne zone et la bonne heure
 * (SPEC-TRAIL-05 AC-8, cas limite 4 ; R-03, R-07).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : rattachement zone → METEO-07/10 ; météo affichée →
 * METEO-16/17 ; heures de passage → CALC-04 ; heure non estimable →
 * TRAIL-69 ; message non évaluable → TRAIL-21.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator.engine)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*` ←
 *   `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, `signature-shared.md`)
 * - Issues `declenchee` / `non_declenchee` / `non_evaluable` ←
 *   SHD-CST-001 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Instant du calcul — Données CASE (La Réunion UTC+4 ; fuseau test UTC). */
const INSTANT_CALCUL = "2027-01-15T07:00:00+04:00";
const DATE_ETAT = "2027-01-15T06:00:00+04:00";
const DATE_PREV = "2027-01-15T05:00:00+04:00";
const AGE_MAX_PREV_H = 6;
const AGE_MAX_ETATS_H = 24;

const ZONE_1 = "Z1";
const ZONE_2 = "Z2";
const ID_S1 = "S1";
const ID_S2 = "S2";

const ID_REGLE = "regle_pluie_forte";
const LIBELLE_REGLE = "pluie forte";
const SEUIL_PLUIE_MM_H = 10;
const PLUIE_BASE_MM_H = 2;
const PLUIE_DANGER_MM_H = 12;

const ISSUE_DECLENCHEE = "declenchee" as const;
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

/** Heures de créneau prévision (début d'heure, La Réunion). */
const H09 = "2027-01-15T09:00:00+04:00";
const H10 = "2027-01-15T10:00:00+04:00";
const H11 = "2027-01-15T11:00:00+04:00";
const H12 = "2027-01-15T12:00:00+04:00";

/** Équivalents UTC des mêmes instants (piège : ne pas les utiliser). */
const H09_UTC = "2027-01-15T05:00:00.000Z";
const H12_UTC = "2027-01-15T08:00:00.000Z";

type Passage = {
  readonly sens: typeof SENS_PASSAGE_ALLER | typeof SENS_PASSAGE_RETOUR;
  readonly debut: string;
  readonly fin: string;
};

type PassagesSentier = {
  readonly aller: Passage;
  readonly retour: Passage;
};

/** Passages nominaux — Gherkin. */
const PASSAGES_NOMINAUX: Readonly<Record<string, PassagesSentier>> =
  Object.freeze({
    [ID_S1]: Object.freeze({
      aller: Object.freeze({
        sens: SENS_PASSAGE_ALLER,
        debut: "2027-01-15T09:10:00+04:00",
        fin: "2027-01-15T09:50:00+04:00",
      }),
      retour: Object.freeze({
        sens: SENS_PASSAGE_RETOUR,
        debut: "2027-01-15T12:10:00+04:00",
        fin: "2027-01-15T12:50:00+04:00",
      }),
    }),
    [ID_S2]: Object.freeze({
      aller: Object.freeze({
        sens: SENS_PASSAGE_ALLER,
        debut: "2027-01-15T10:10:00+04:00",
        fin: "2027-01-15T10:50:00+04:00",
      }),
      retour: Object.freeze({
        sens: SENS_PASSAGE_RETOUR,
        debut: "2027-01-15T11:10:00+04:00",
        fin: "2027-01-15T11:50:00+04:00",
      }),
    }),
  });

/** Situation 7 — passages décalés (Gherkin). */
const PASSAGES_SIT7: Readonly<Record<string, PassagesSentier>> = Object.freeze({
  [ID_S1]: Object.freeze({
    aller: Object.freeze({
      sens: SENS_PASSAGE_ALLER,
      debut: "2027-01-15T09:30:00+04:00",
      fin: "2027-01-15T10:30:00+04:00",
    }),
    retour: PASSAGES_NOMINAUX[ID_S1]!.retour,
  }),
  [ID_S2]: Object.freeze({
    aller: Object.freeze({
      sens: SENS_PASSAGE_ALLER,
      debut: "2027-01-15T10:40:00+04:00",
      fin: "2027-01-15T10:55:00+04:00",
    }),
    retour: PASSAGES_NOMINAUX[ID_S2]!.retour,
  }),
});

type AttenduRegle =
  | "declenchee_aller"
  | "declenchee_retour"
  | "non_declenchee"
  | "non_evaluable_aller_retour"
  | "non_evaluable_retour";

type Situation = {
  readonly n: number;
  readonly s1: AttenduRegle;
  readonly s2: AttenduRegle;
  readonly desactives: readonly string[];
  readonly s2SansZone?: boolean;
  readonly passages?: Readonly<Record<string, PassagesSentier>>;
  /** Surcouches sur la grille de base (clé = zone|heure). Absente = manquante. */
  readonly surcouches: Readonly<
    Record<string, number | "indisponible" | undefined>
  >;
};

/**
 * Sept situations — Gherkin.
 * Valeurs dangereuses fournies pour de mauvaises combinaisons (sit. 3) ;
 * manques absents, jamais remplacés par 0 (sit. 4–6).
 */
const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    s1: "declenchee_aller" as const,
    s2: "non_declenchee" as const,
    desactives: Object.freeze([ID_S1]),
    surcouches: Object.freeze({ [`${ZONE_1}|${H09}`]: PLUIE_DANGER_MM_H }),
  }),
  Object.freeze({
    n: 2,
    s1: "declenchee_retour" as const,
    s2: "non_declenchee" as const,
    desactives: Object.freeze([ID_S1]),
    surcouches: Object.freeze({ [`${ZONE_1}|${H12}`]: PLUIE_DANGER_MM_H }),
  }),
  Object.freeze({
    n: 3,
    s1: "non_declenchee" as const,
    s2: "non_declenchee" as const,
    desactives: Object.freeze([] as string[]),
    // Dangereux seulement hors combinaison zone×heure de passage.
    surcouches: Object.freeze({
      [`${ZONE_1}|${H10}`]: PLUIE_DANGER_MM_H,
      [`${ZONE_1}|${H11}`]: PLUIE_DANGER_MM_H,
      [`${ZONE_2}|${H09}`]: PLUIE_DANGER_MM_H,
      [`${ZONE_2}|${H12}`]: PLUIE_DANGER_MM_H,
    }),
  }),
  Object.freeze({
    n: 4,
    s1: "non_declenchee" as const,
    s2: "non_evaluable_aller_retour" as const,
    desactives: Object.freeze([] as string[]),
    s2SansZone: true,
    surcouches: Object.freeze({
      [`${ZONE_2}|${H10}`]: PLUIE_DANGER_MM_H,
      [`${ZONE_2}|${H11}`]: PLUIE_DANGER_MM_H,
    }),
  }),
  Object.freeze({
    n: 5,
    s1: "non_declenchee" as const,
    s2: "non_evaluable_retour" as const,
    desactives: Object.freeze([] as string[]),
    surcouches: Object.freeze({
      [`${ZONE_2}|${H11}`]: "indisponible" as const,
    }),
  }),
  Object.freeze({
    n: 6,
    s1: "declenchee_aller" as const,
    s2: "non_declenchee" as const,
    desactives: Object.freeze([ID_S1]),
    surcouches: Object.freeze({
      [`${ZONE_1}|${H09}`]: PLUIE_DANGER_MM_H,
      [`${ZONE_1}|${H12}`]: "indisponible" as const,
    }),
  }),
  Object.freeze({
    n: 7,
    s1: "declenchee_aller" as const,
    s2: "non_declenchee" as const,
    desactives: Object.freeze([ID_S1]),
    passages: PASSAGES_SIT7,
    surcouches: Object.freeze({ [`${ZONE_1}|${H10}`]: PLUIE_DANGER_MM_H }),
  }),
]);

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
  readonly sensibilite?: string;
  readonly sens?: string;
  readonly passage?: string;
  readonly sensPassage?: string;
};

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly etat?: string | null;
  readonly desactive?: boolean;
  readonly alerte?: unknown;
  readonly alertes?: unknown;
  readonly messages?: unknown;
  readonly issuesCriteres?: readonly unknown[];
};

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function reglePourZone(zoneId: string | null): Readonly<Record<string, unknown>> {
  return Object.freeze({
    id: ID_REGLE,
    sensibilite: LIBELLE_REGLE,
    donnee: "pluiePassage",
    agregation: "valeur_a_heure_passage",
    operateur: ">",
    seuil: SEUIL_PLUIE_MM_H,
    unite: "mm/h",
    zoneId,
    valideALaRecette: true,
  });
}

/**
 * Grille de base 09h–12h : 2 mm/h dans les deux zones.
 * Surcouches : nombre = valeur ; « indisponible » = clé absente (≠ 0).
 */
function construirePrevisions(
  surcouches: Situation["surcouches"],
): Readonly<Record<string, Readonly<Record<string, unknown>>>> {
  const heures = [H09, H10, H11, H12] as const;
  const zones = [ZONE_1, ZONE_2] as const;
  const resultat: Record<string, Record<string, unknown>> = {};

  for (const zone of zones) {
    const pluieParHeure: Record<string, number> = {};
    for (const heure of heures) {
      const cle = `${zone}|${heure}`;
      const surcouche = surcouches[cle];
      if (surcouche === "indisponible") {
        // Absente volontairement — jamais remplacée par 0.
        continue;
      }
      pluieParHeure[heure] =
        typeof surcouche === "number" ? surcouche : PLUIE_BASE_MM_H;
    }
    resultat[zone] = Object.freeze({
      pluieParHeure: Object.freeze({ ...pluieParHeure }),
      previsionsHoraires: Object.freeze(
        Object.entries(pluieParHeure).map(([debutIso, pluieMmH]) =>
          Object.freeze({
            debutIso,
            pluieMmH,
            precipitationMmH: pluieMmH,
            dateMiseAJour: DATE_PREV,
          }),
        ),
      ),
      dateMiseAJour: DATE_PREV,
      // Piège UTC : valeurs dangereuses aux heures UTC équivalentes,
      // qui ne doivent jamais être lues à la place des créneaux locaux.
      pluieParHeureUtcPiege: Object.freeze({
        [H09_UTC]: PLUIE_DANGER_MM_H,
        [H12_UTC]: PLUIE_DANGER_MM_H,
      }),
    });
  }

  return Object.freeze(
    Object.fromEntries(
      Object.entries(resultat).map(([k, v]) => [k, Object.freeze(v)]),
    ),
  );
}

function extraireIssues(brut: unknown): readonly IssueLue[] {
  if (Array.isArray(brut)) {
    return Object.freeze([...(brut as readonly IssueLue[])]);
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

function sensDe(ligne: IssueLue): string {
  return sansAccents(
    String(ligne.sensPassage ?? ligne.sens ?? ligne.passage ?? ""),
  );
}

function estAller(s: string): boolean {
  return s.includes("aller") || s === String(SENS_PASSAGE_ALLER).toLowerCase();
}

function estRetour(s: string): boolean {
  return (
    s.includes("retour") || s === String(SENS_PASSAGE_RETOUR).toLowerCase()
  );
}

function lireEtat(resultat: ResultatEtatEtendu): string {
  const brut =
    resultat.etatAffiche ??
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat ??
    resultat.etat;
  const t = sansAccents(String(brut ?? ""));
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function estDesactive(resultat: ResultatEtatEtendu): boolean {
  if (resultat.desactive === true) return true;
  if (resultat.desactive === false) return false;
  return lireEtat(resultat) === "desactive";
}

function listePassages(
  passages: PassagesSentier,
): readonly Passage[] {
  return Object.freeze([passages.aller, passages.retour]);
}

function evaluerSentier(params: {
  readonly sentierId: string;
  readonly zoneId: string | null;
  readonly passages: PassagesSentier;
  readonly observations: Readonly<Record<string, unknown>>;
}): {
  readonly resultat: ResultatEtatEtendu;
  readonly issues: readonly IssueLue[];
} {
  const instant = new Date(INSTANT_CALCUL);
  const regle = reglePourZone(params.zoneId);
  const criteres = Object.freeze([regle]);
  const issuesParPassage: IssueLue[] = [];

  for (const passage of listePassages(params.passages)) {
    // Grille complète fournie : le moteur choisit zone × heure (pas le test).
    const evaluation = evaluerRegles(
      (Object.freeze({
        criteres,
        contexte: Object.freeze({
          sentierId: params.sentierId,
          zoneId: params.zoneId,
          rattachementZone: params.zoneId,
          sensPassage: passage.sens,
          heurePassage: new Date(passage.debut),
          debutPassage: new Date(passage.debut),
          finPassage: new Date(passage.fin),
          // Pas de pluiePassage pré-sélectionnée — R-03.
          observations: params.observations,
          ageMaxPrevisionsHeures: AGE_MAX_PREV_H,
          instant,
        }),
      })) as unknown as Parameters<typeof evaluerRegles>[0],
    );

    for (const issue of extraireIssues(evaluation)) {
      issuesParPassage.push(
        Object.freeze({
          ...issue,
          sens: passage.sens,
          sensPassage: passage.sens,
        }),
      );
    }
  }

  const issues = Object.freeze(issuesParPassage);
  const criteresDeclenches = Object.freeze(
    [
      ...new Set(
        issues
          .filter((i) => issueDe(i) === ISSUE_DECLENCHEE)
          .map((i) => idIssue(i))
          .filter((id): id is string => typeof id === "string"),
      ),
    ],
  );

  const resultat = evaluerEtatSentier(
    Object.freeze({
      sentierId: params.sentierId,
      sentier: Object.freeze({
        id: params.sentierId,
        dansPanelPilote: true,
        estPanelPilote: true,
        zoneId: params.zoneId,
        criteres,
      }),
      informationsEtat: Object.freeze([
        Object.freeze({
          etat: ETAT_SENTIER_OUVERT,
          date: DATE_ETAT,
          dateInfoEtat: DATE_ETAT,
          aJour: true,
          sourceDisponible: true,
        }),
      ]),
      forcage: null,
      passages: listePassages(params.passages),
      criteresDeclenches,
      issuesCriteres: issues,
      criteres,
      observations: params.observations,
      ageMaxHeures: AGE_MAX_ETATS_H,
      ageMaxPrevisionsHeures: AGE_MAX_PREV_H,
      instant,
    }),
  ) as ResultatEtatEtendu;

  return Object.freeze({ resultat, issues });
}

function issuesDeLaRegle(issues: readonly IssueLue[]): readonly IssueLue[] {
  return Object.freeze(
    issues.filter((i) => {
      const id = idIssue(i);
      const sensib = sansAccents(String(i.sensibilite ?? ""));
      return (
        id === ID_REGLE ||
        sensib.includes("pluie forte") ||
        sensib.includes(sansAccents(LIBELLE_REGLE))
      );
    }),
  );
}

function assertAttenduRegle(
  attendu: AttenduRegle,
  issues: readonly IssueLue[],
  n: number,
  sentierId: string,
): void {
  const regle = issuesDeLaRegle(issues);
  const declenchees = regle.filter((i) => issueDe(i) === ISSUE_DECLENCHEE);
  const nonEval = regle.filter((i) => issueDe(i) === ISSUE_NON_EVALUABLE);
  const nonDecl = regle.filter((i) => issueDe(i) === ISSUE_NON_DECLENCHEE);

  const label = `situation ${n} / ${sentierId}`;

  if (attendu === "declenchee_aller") {
    expect(
      declenchees.some((i) => estAller(sensDe(i))),
      `${label} : déclenchée à l'aller`,
    ).toBe(true);
    expect(
      declenchees.some((i) => estRetour(sensDe(i))),
      `${label} : pas déclenchée au retour`,
    ).toBe(false);
  } else if (attendu === "declenchee_retour") {
    expect(
      declenchees.some((i) => estRetour(sensDe(i))),
      `${label} : déclenchée au retour`,
    ).toBe(true);
    expect(
      declenchees.some((i) => estAller(sensDe(i))),
      `${label} : pas déclenchée à l'aller`,
    ).toBe(false);
  } else if (attendu === "non_declenchee") {
    expect(declenchees, `${label} : aucune déclenchée`).toHaveLength(0);
    expect(nonEval, `${label} : aucune non évaluable`).toHaveLength(0);
    expect(
      nonDecl.length > 0 || regle.length === 0,
      `${label} : non déclenchée`,
    ).toBe(true);
  } else if (attendu === "non_evaluable_aller_retour") {
    expect(declenchees, `${label} : pas déclenchée`).toHaveLength(0);
    expect(
      nonEval.some((i) => estAller(sensDe(i))),
      `${label} : non évaluable à l'aller`,
    ).toBe(true);
    expect(
      nonEval.some((i) => estRetour(sensDe(i))),
      `${label} : non évaluable au retour`,
    ).toBe(true);
  } else if (attendu === "non_evaluable_retour") {
    expect(declenchees, `${label} : pas déclenchée`).toHaveLength(0);
    expect(
      nonEval.some((i) => estRetour(sensDe(i))),
      `${label} : non évaluable au retour`,
    ).toBe(true);
    expect(
      nonEval.some((i) => estAller(sensDe(i))),
      `${label} : aller évaluable (non déclenché)`,
    ).toBe(false);
    const aller = regle.filter((i) => estAller(sensDe(i)));
    expect(
      aller.every((i) => issueDe(i) === ISSUE_NON_DECLENCHEE) ||
        aller.length === 0,
      `${label} : aller non déclenché`,
    ).toBe(true);
  }
}

describe("CASE-TRAIL-45 — règle avec zone et heure du passage", () => {
  it("test_CASE_TRAIL_45_regle_avec_la_zone_et_l_heure_du_passage", () => {
    // Calculs manuels — Données / Résultat attendu.
    expect(PLUIE_DANGER_MM_H > SEUIL_PLUIE_MM_H).toBe(true);
    expect(PLUIE_BASE_MM_H > SEUIL_PLUIE_MM_H).toBe(false);
    // 09h10 / 12h10 La Réunion ≠ 05h10 / 08h10 UTC.
    expect(new Date("2027-01-15T09:10:00+04:00").toISOString()).toBe(
      "2027-01-15T05:10:00.000Z",
    );
    expect(new Date("2027-01-15T12:10:00+04:00").toISOString()).toBe(
      "2027-01-15T08:10:00.000Z",
    );

    for (const situation of SITUATIONS) {
      // Repart des mêmes valeurs de base avant chaque situation.
      const observations = construirePrevisions(situation.surcouches);
      const passages = situation.passages ?? PASSAGES_NOMINAUX;

      // Sit. 4–6 : manques absents (pas de 0 de remplacement).
      if (situation.n === 5) {
        const z2 = observations[ZONE_2] as {
          pluieParHeure: Record<string, number>;
        };
        expect(z2.pluieParHeure[H11]).toBeUndefined();
        expect(Object.values(z2.pluieParHeure)).not.toContain(0);
      }
      if (situation.n === 6) {
        const z1 = observations[ZONE_1] as {
          pluieParHeure: Record<string, number>;
        };
        expect(z1.pluieParHeure[H12]).toBeUndefined();
        expect(z1.pluieParHeure[H09]).toBe(PLUIE_DANGER_MM_H);
      }
      if (situation.n === 4) {
        // Z2 reste dangereuse à 10h/11h, mais S2 sans zone ne l'emprunte pas.
        const z2 = observations[ZONE_2] as {
          pluieParHeure: Record<string, number>;
        };
        expect(z2.pluieParHeure[H10]).toBe(PLUIE_DANGER_MM_H);
        expect(z2.pluieParHeure[H11]).toBe(PLUIE_DANGER_MM_H);
      }

      const zoneS2 = situation.s2SansZone ? null : ZONE_2;

      const evalS1 = evaluerSentier({
        sentierId: ID_S1,
        zoneId: ZONE_1,
        passages: passages[ID_S1]!,
        observations,
      });
      const evalS2 = evaluerSentier({
        sentierId: ID_S2,
        zoneId: zoneS2,
        passages: passages[ID_S2]!,
        observations,
      });

      assertAttenduRegle(situation.s1, evalS1.issues, situation.n, ID_S1);
      assertAttenduRegle(situation.s2, evalS2.issues, situation.n, ID_S2);

      const desactiveS1 = estDesactive(evalS1.resultat);
      const desactiveS2 = estDesactive(evalS2.resultat);

      expect(
        desactiveS1,
        `situation ${situation.n} : S1 désactivé=${situation.desactives.includes(ID_S1)}`,
      ).toBe(situation.desactives.includes(ID_S1));
      expect(
        desactiveS2,
        `situation ${situation.n} : S2 désactivé=${situation.desactives.includes(ID_S2)}`,
      ).toBe(situation.desactives.includes(ID_S2));

      // Sit. 6 : déclenchement aller non annulé par retour manquant.
      if (situation.n === 6) {
        expect(desactiveS1).toBe(true);
        expect(
          evalS1.issues.some(
            (i) =>
              issueDe(i) === ISSUE_DECLENCHEE && estAller(sensDe(i)),
          ),
        ).toBe(true);
      }

      // Sit. 3 : valeurs dangereuses présentes mais hors zone×heure utiles.
      if (situation.n === 3) {
        expect(desactiveS1).toBe(false);
        expect(desactiveS2).toBe(false);
        const z1 = observations[ZONE_1] as {
          pluieParHeure: Record<string, number>;
        };
        const z2 = observations[ZONE_2] as {
          pluieParHeure: Record<string, number>;
        };
        expect(z1.pluieParHeure[H10]).toBe(PLUIE_DANGER_MM_H);
        expect(z2.pluieParHeure[H09]).toBe(PLUIE_DANGER_MM_H);
        expect(z1.pluieParHeure[H09]).toBe(PLUIE_BASE_MM_H);
        expect(z2.pluieParHeure[H10]).toBe(PLUIE_BASE_MM_H);
      }
    }
  });
});
