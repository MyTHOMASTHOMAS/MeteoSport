/**
 * CASE-TRAIL-20 — Règle déclenchée : sentier désactivé et règle nommée
 * (SPEC-TRAIL-05 AC-3, cas limites 2, 6, 11 et 12 ; R-02, R-03, R-06).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : dates affichées → TRAIL-18 ; messages panne / non évaluable →
 * TRAIL-21 ; zone/heure prévision → TRAIL-45 ; forçage ouvert + règle →
 * TRAIL-35 ; heure non estimable → TRAIL-69.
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
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Instant du calcul — Données CASE (La Réunion UTC+4). */
const INSTANT_CALCUL = "2027-01-15T07:00:00+04:00";

/** Passages aller / retour — Gherkin. */
const PASSAGE_ALLER_DEBUT = "2027-01-15T09:10:00+04:00";
const PASSAGE_RETOUR_DEBUT = "2027-01-15T13:10:00+04:00";
const HEURE_PREV_ALLER = "2027-01-15T09:00:00+04:00";
const HEURE_PREV_RETOUR = "2027-01-15T13:00:00+04:00";

const DATE_ETAT_A_JOUR = "2027-01-15T06:00:00+04:00";
/** Situation 6 : dernier état ouvert périmé — Données CASE. */
const DATE_ETAT_PERIME = "2027-01-13T06:00:00+04:00";

const AGE_MAX_ETATS_H = 24;
const ID_SENTIER = "S_PANEL";
const ZONE = "Z_PANEL";

const ID_REGLE_PLUIE_FORTE = "regle_pluie_forte";
const ID_REGLE_PLUIES_RECENTES = "regle_pluies_recentes";
const LIBELLE_PLUIE_FORTE = "pluie forte";
const LIBELLE_PLUIES_RECENTES = "pluies récentes";

const SEUIL_PLUIE_FORTE_MM_H = 10;
const SEUIL_PLUIES_RECENTES_MM = 50;

const ISSUE_DECLENCHEE = "declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

const REGLE_PLUIE_FORTE = Object.freeze({
  id: ID_REGLE_PLUIE_FORTE,
  sensibilite: LIBELLE_PLUIE_FORTE,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_PLUIE_FORTE_MM_H,
  unite: "mm/h",
  zoneId: ZONE,
  valideALaRecette: true,
});

const REGLE_PLUIES_RECENTES = Object.freeze({
  id: ID_REGLE_PLUIES_RECENTES,
  sensibilite: LIBELLE_PLUIES_RECENTES,
  donnee: "cumul24h",
  agregation: "cumul_periode",
  operateur: ">",
  seuil: SEUIL_PLUIES_RECENTES_MM,
  unite: "mm",
  periode: Object.freeze({ dureeHeures: 24 }),
  zoneId: ZONE,
  valideALaRecette: true,
});

const REGLES = Object.freeze([REGLE_PLUIE_FORTE, REGLE_PLUIES_RECENTES]);

const PASSAGES = Object.freeze([
  Object.freeze({
    sens: SENS_PASSAGE_ALLER,
    debut: PASSAGE_ALLER_DEBUT,
    fin: "2027-01-15T09:50:00+04:00",
    heurePrevision: HEURE_PREV_ALLER,
  }),
  Object.freeze({
    sens: SENS_PASSAGE_RETOUR,
    debut: PASSAGE_RETOUR_DEBUT,
    fin: "2027-01-15T13:50:00+04:00",
    heurePrevision: HEURE_PREV_RETOUR,
  }),
]);

type EtatRecu =
  | "ouvert"
  | "ferme"
  | "indisponible";

type Situation = {
  readonly n: number;
  readonly etatRecu: EtatRecu;
  readonly pluie09: number | null;
  readonly pluie13: number | null;
  readonly cumul24h: number | "indisponible";
  readonly etatAttendu: "desactive" | "ouvert" | "ferme";
  readonly reglesAttendues: readonly {
    readonly libelle: string;
    readonly passages: readonly ("aller" | "retour")[];
  }[];
  readonly nonEvaluable?: readonly string[];
  readonly desactiveR02: boolean;
};

/**
 * Neuf situations — Gherkin (valeurs brutes, pas d'issues pré-calculées).
 * Opérateur « > » : égalité au seuil = non déclenchée (situation 4).
 */
const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    etatRecu: "ouvert" as const,
    pluie09: 12,
    pluie13: 2,
    cumul24h: 24,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller"] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 2,
    etatRecu: "ouvert" as const,
    pluie09: 2,
    pluie13: 12,
    cumul24h: 24,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["retour"] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 3,
    etatRecu: "ouvert" as const,
    pluie09: 12,
    pluie13: 12,
    cumul24h: 24,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller", "retour"] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 4,
    etatRecu: "ouvert" as const,
    pluie09: 10,
    pluie13: 10,
    cumul24h: 50,
    etatAttendu: "ouvert" as const,
    reglesAttendues: Object.freeze([] as const),
    desactiveR02: false,
  }),
  Object.freeze({
    n: 5,
    etatRecu: "ouvert" as const,
    pluie09: 2,
    pluie13: 2,
    cumul24h: 72,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIES_RECENTES,
        passages: Object.freeze([] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 6,
    etatRecu: "indisponible" as const,
    pluie09: 12,
    pluie13: 2,
    cumul24h: 24,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller"] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 7,
    etatRecu: "ouvert" as const,
    pluie09: 12,
    pluie13: 2,
    cumul24h: "indisponible" as const,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller"] as const),
      }),
    ]),
    nonEvaluable: Object.freeze([LIBELLE_PLUIES_RECENTES]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 8,
    etatRecu: "ferme" as const,
    pluie09: 12,
    pluie13: 2,
    cumul24h: 24,
    etatAttendu: "ferme" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller"] as const),
      }),
    ]),
    desactiveR02: true,
  }),
  Object.freeze({
    n: 9,
    etatRecu: "ouvert" as const,
    pluie09: 12,
    pluie13: 2,
    cumul24h: 72,
    etatAttendu: "desactive" as const,
    reglesAttendues: Object.freeze([
      Object.freeze({
        libelle: LIBELLE_PLUIE_FORTE,
        passages: Object.freeze(["aller"] as const),
      }),
      Object.freeze({
        libelle: LIBELLE_PLUIES_RECENTES,
        passages: Object.freeze([] as const),
      }),
    ]),
    desactiveR02: true,
  }),
]);

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly etat?: string | null;
  readonly alerte?: unknown;
  readonly alertes?: unknown;
  readonly messages?: unknown;
  readonly reglesDeclenchees?: readonly unknown[];
  readonly issuesCriteres?: readonly unknown[];
};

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
  readonly heurePassage?: string | Date;
};

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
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
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function texteAgrege(valeur: unknown): string {
  if (valeur == null) return "";
  if (typeof valeur === "string") return valeur;
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    return String(valeur);
  }
  if (Array.isArray(valeur)) return valeur.map(texteAgrege).join(" ");
  if (typeof valeur === "object") {
    return Object.values(valeur as Record<string, unknown>)
      .map(texteAgrege)
      .join(" ");
  }
  return "";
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

function construireObservations(situation: Situation): Record<string, unknown> {
  const zone: Record<string, unknown> = {
    pluieParHeure: Object.freeze({
      [HEURE_PREV_ALLER]: situation.pluie09,
      [HEURE_PREV_RETOUR]: situation.pluie13,
    }),
    pluiePassageAller: situation.pluie09,
    pluiePassageRetour: situation.pluie13,
  };

  // Situation 7 : cumul manquant — absente, jamais remplacée par 0.
  if (situation.cumul24h === "indisponible") {
    zone.cumul24hComplet = false;
    zone.heureManquanteCumul24h = true;
    // Pas de cumul24h fourni.
  } else {
    zone.cumul24h = situation.cumul24h;
    zone.cumul24hComplet = true;
  }

  return Object.freeze({ [ZONE]: Object.freeze(zone) });
}

function informationsEtat(situation: Situation): readonly unknown[] {
  if (situation.etatRecu === "indisponible") {
    return Object.freeze([
      Object.freeze({
        etat: ETAT_SENTIER_OUVERT,
        date: DATE_ETAT_PERIME,
        dateInfoEtat: DATE_ETAT_PERIME,
        aJour: false,
        sourceDisponible: false,
        sourceEnPanne: true,
      }),
    ]);
  }
  const etat =
    situation.etatRecu === "ferme" ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT;
  return Object.freeze([
    Object.freeze({
      etat,
      date: DATE_ETAT_A_JOUR,
      dateInfoEtat: DATE_ETAT_A_JOUR,
      aJour: true,
      sourceDisponible: true,
    }),
  ]);
}

function evaluerSituation(situation: Situation): {
  readonly resultat: ResultatEtatEtendu;
  readonly issues: readonly IssueLue[];
} {
  const instant = new Date(INSTANT_CALCUL);
  const observations = construireObservations(situation);

  // Évaluation par passage (aller puis retour) — données brutes seulement.
  const issuesParPassage: IssueLue[] = [];
  for (const passage of PASSAGES) {
    const pluie =
      passage.sens === SENS_PASSAGE_ALLER
        ? situation.pluie09
        : situation.pluie13;

    const obsPassage = Object.freeze({
      [ZONE]: Object.freeze({
        ...(observations[ZONE] as Record<string, unknown>),
        pluiePassage: pluie,
      }),
    });

    const evaluation = evaluerRegles(
      Object.freeze({
        criteres: REGLES,
        contexte: Object.freeze({
          sentierId: ID_SENTIER,
          sensPassage: passage.sens,
          heurePassage: new Date(passage.debut),
          heurePrevision: new Date(passage.heurePrevision),
          observations: obsPassage,
          instant,
        }),
      }),
    );

    for (const issue of extraireIssues(evaluation)) {
      issuesParPassage.push(
        Object.freeze({
          ...issue,
          sens: passage.sens,
          sensPassage: passage.sens,
          heurePassage: passage.debut,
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
      sentierId: ID_SENTIER,
      sentier: Object.freeze({
        id: ID_SENTIER,
        dansPanelPilote: true,
        estPanelPilote: true,
        criteres: REGLES,
      }),
      informationsEtat: informationsEtat(situation),
      forcage: null,
      passages: PASSAGES,
      criteresDeclenches,
      issuesCriteres: issues,
      criteres: REGLES,
      observations,
      ageMaxHeures: AGE_MAX_ETATS_H,
      instant,
    }),
  ) as ResultatEtatEtendu;

  return Object.freeze({ resultat, issues });
}

function alertesTexte(resultat: ResultatEtatEtendu): string {
  const bruts: unknown[] = [];
  for (const cle of ["alerte", "alertes", "messages", "reglesDeclenchees"] as const) {
    const v = resultat[cle];
    if (Array.isArray(v)) bruts.push(...(v as readonly unknown[]));
    else if (v != null && v !== false) bruts.push(v);
  }
  return sansAccents(texteAgrege(bruts));
}

function alerteNommeRegle(
  resultat: ResultatEtatEtendu,
  issues: readonly IssueLue[],
  libelle: string,
): boolean {
  const cible = sansAccents(libelle);
  if (alertesTexte(resultat).includes(cible)) return true;
  return issues.some(
    (i) =>
      issueDe(i) === ISSUE_DECLENCHEE &&
      (sansAccents(String(i.sensibilite ?? "")).includes(cible) ||
        sansAccents(String(idIssue(i) ?? "")).includes(
          cible.replace(/ /g, "_"),
        )),
  );
}

function passagesDeclenchesPourRegle(
  issues: readonly IssueLue[],
  idRegle: string,
): readonly string[] {
  const sens: string[] = [];
  for (const i of issues) {
    if (issueDe(i) !== ISSUE_DECLENCHEE) continue;
    if (idIssue(i) !== idRegle) continue;
    const s = sensDe(i);
    if (s.includes("aller") || s === String(SENS_PASSAGE_ALLER).toLowerCase()) {
      sens.push("aller");
    } else if (
      s.includes("retour") ||
      s === String(SENS_PASSAGE_RETOUR).toLowerCase()
    ) {
      sens.push("retour");
    }
  }
  return Object.freeze([...new Set(sens)]);
}

function regleNonEvaluable(
  issues: readonly IssueLue[],
  idRegle: string,
): boolean {
  return issues.some(
    (i) => idIssue(i) === idRegle && issueDe(i) === ISSUE_NON_EVALUABLE,
  );
}

describe("CASE-TRAIL-20 — règle déclenchée, sentier désactivé", () => {
  it("test_CASE_TRAIL_20_regle_declenchee_sentier_desactive", () => {
    expect(SITUATIONS).toHaveLength(9);

    // Préconditions calculées à la main — seuils stricts « > ».
    expect(12).toBeGreaterThan(SEUIL_PLUIE_FORTE_MM_H);
    expect(10).not.toBeGreaterThan(SEUIL_PLUIE_FORTE_MM_H);
    expect(2).not.toBeGreaterThan(SEUIL_PLUIE_FORTE_MM_H);
    expect(72).toBeGreaterThan(SEUIL_PLUIES_RECENTES_MM);
    expect(50).not.toBeGreaterThan(SEUIL_PLUIES_RECENTES_MM);
    expect(24).not.toBeGreaterThan(SEUIL_PLUIES_RECENTES_MM);

    let desactivesR02 = 0;

    for (const situation of SITUATIONS) {
      const { resultat, issues } = evaluerSituation(situation);
      const etiquette = `situation ${situation.n}`;

      // État affiché.
      expect(lireEtat(resultat), etiquette).toBe(situation.etatAttendu);

      // Désactivation R-02 (fermé ou désactivé par règle).
      expect(resultat.estDesactive, etiquette).toBe(situation.desactiveR02);
      if (situation.desactiveR02) desactivesR02 += 1;

      // Situation 4 : aucune règle, ouvert.
      if (situation.n === 4) {
        expect(
          issues.filter((i) => issueDe(i) === ISSUE_DECLENCHEE),
        ).toHaveLength(0);
        expect(resultat.estDesactive).toBe(false);
      }

      // Toutes les règles déclenchées nommées dans l'alerte + passages.
      for (const regle of situation.reglesAttendues) {
        expect(
          alerteNommeRegle(resultat, issues, regle.libelle),
          `${etiquette} : alerte nomme « ${regle.libelle} »`,
        ).toBe(true);

        if (regle.passages.length > 0) {
          const idRegle =
            regle.libelle === LIBELLE_PLUIE_FORTE
              ? ID_REGLE_PLUIE_FORTE
              : ID_REGLE_PLUIES_RECENTES;
          const passages = passagesDeclenchesPourRegle(issues, idRegle);
          for (const p of regle.passages) {
            expect(
              passages,
              `${etiquette} : passage ${p} pour « ${regle.libelle} »`,
            ).toContain(p);
          }
          // L'alerte mentionne aussi l'heure / le sens du passage.
          const texte = alertesTexte(resultat) + texteAgrege(issues);
          for (const p of regle.passages) {
            expect(sansAccents(texte)).toContain(p);
          }
        }
      }

      // Situation 7 : pluies récentes non évaluable (donnée absente ≠ 0).
      if (situation.n === 7) {
        expect(regleNonEvaluable(issues, ID_REGLE_PLUIES_RECENTES)).toBe(true);
        const obs = construireObservations(situation);
        const zone = obs[ZONE] as Record<string, unknown>;
        expect(zone.cumul24h).toBeUndefined();
        expect(zone.cumul24h).not.toBe(0);
      }

      // Situation 6 : pas de valeur inventée pour l'état source.
      if (situation.n === 6) {
        const infos = informationsEtat(situation)[0] as Record<string, unknown>;
        expect(infos.sourceEnPanne).toBe(true);
        expect(infos.aJour).toBe(false);
      }

      // Situation 8 : reste « fermé », règle aussi mentionnée.
      if (situation.n === 8) {
        expect(lireEtat(resultat)).toBe("ferme");
        expect(lireEtat(resultat)).not.toBe("desactive");
        expect(
          alerteNommeRegle(resultat, issues, LIBELLE_PLUIE_FORTE),
        ).toBe(true);
      }

      // Situation 9 : les deux règles nommées.
      if (situation.n === 9) {
        expect(
          alerteNommeRegle(resultat, issues, LIBELLE_PLUIE_FORTE),
        ).toBe(true);
        expect(
          alerteNommeRegle(resultat, issues, LIBELLE_PLUIES_RECENTES),
        ).toBe(true);
      }
    }

    // 8 sur 9 désactivés au sens R-02.
    expect(desactivesR02).toBe(8);
  });
});
