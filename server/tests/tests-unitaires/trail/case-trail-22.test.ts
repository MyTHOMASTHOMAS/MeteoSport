/**
 * CASE-TRAIL-22 — Aucune désactivation par une règle hors panel pilote
 * (SPEC-TRAIL-05 AC-5, cas limite 5 ; REQ-023, R-06, R-19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : refus import règles hors panel → REF-23 ; absence référentiel →
 * REF-27 ; verdict hors panel → CALC-24 ; règles panel → TRAIL-20 ;
 * forçage → TRAIL-19 ; message trajet conseillé → TRAIL-29.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator.engine)
 * - `ETAT_SENTIER_*` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, `signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Instant / passage — Données CASE (La Réunion UTC+4). */
const INSTANT_CALCUL = "2027-01-15T07:00:00+04:00";
const HEURE_PASSAGE = "2027-01-15T09:10:00+04:00";
const HEURE_PREVUE = "2027-01-15T09:00:00+04:00";
const DATE_ETAT = "2027-01-15T06:00:00+04:00";

const ZONE = "Z_COMMUNE";
const AGE_MAX_ETATS_H = 24;

const SEUIL_PLUIE_MM_H = 10;
const PLUIE_PREVUE_MM_H = 30;
const SEUIL_TEMP_C = 35;
const RAFALES_KM_H = 90;

const ID_REGLE_PLUIE = "regle_pluie_forte";
const ID_REGLE_TEMP = "regle_temperature";
const LIBELLE_PLUIE = "pluie forte";
const LIBELLE_TEMP = "température";

const ISSUE_DECLENCHEE = "declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

const REGLE_PLUIE_FORTE = Object.freeze({
  id: ID_REGLE_PLUIE,
  sensibilite: LIBELLE_PLUIE,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_PLUIE_MM_H,
  unite: "mm/h",
  zoneId: ZONE,
  valideALaRecette: true,
});

/** Présente volontairement hors panel (données incorrectes — Données CASE). */
const REGLE_TEMPERATURE = Object.freeze({
  id: ID_REGLE_TEMP,
  sensibilite: LIBELLE_TEMP,
  donnee: "temperaturePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_TEMP_C,
  unite: "°C",
  zoneId: ZONE,
  valideALaRecette: true,
});

/** Observations communes — mêmes conditions météo dangereuses. */
const OBSERVATIONS = Object.freeze({
  [ZONE]: Object.freeze({
    pluiePassage: PLUIE_PREVUE_MM_H,
    // Température indisponible pour H4 — absente, jamais 0.
    rafalesKmH: RAFALES_KM_H,
    verdictGrilleGenerale: "a_risque",
  }),
});

type Fiche = {
  readonly id: string;
  readonly panel: boolean;
  readonly etatRecu: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME;
  /** Règles présentes dans les données (même hors panel). */
  readonly regles: readonly (
    | typeof REGLE_PLUIE_FORTE
    | typeof REGLE_TEMPERATURE
  )[];
  readonly etatAttendu: "desactive" | "ouvert" | "ferme";
  readonly desactive: boolean;
  readonly reglesPrisesEnCompte: readonly string[];
  readonly alerteFermetureSeule?: boolean;
  readonly aucuneNonEvaluable?: boolean;
};

/**
 * Cinq sentiers — Gherkin.
 * P1 et H1 : mêmes données météo + même règle ; seul le panel diffère.
 */
const FICHES: readonly Fiche[] = Object.freeze([
  Object.freeze({
    id: "P1",
    panel: true,
    etatRecu: ETAT_SENTIER_OUVERT,
    regles: Object.freeze([REGLE_PLUIE_FORTE] as const),
    etatAttendu: "desactive" as const,
    desactive: true,
    reglesPrisesEnCompte: Object.freeze([LIBELLE_PLUIE]),
  }),
  Object.freeze({
    id: "H1",
    panel: false,
    etatRecu: ETAT_SENTIER_OUVERT,
    regles: Object.freeze([REGLE_PLUIE_FORTE] as const),
    etatAttendu: "ouvert" as const,
    desactive: false,
    reglesPrisesEnCompte: Object.freeze([] as const),
  }),
  Object.freeze({
    id: "H2",
    panel: false,
    etatRecu: ETAT_SENTIER_FERME,
    regles: Object.freeze([REGLE_PLUIE_FORTE] as const),
    etatAttendu: "ferme" as const,
    desactive: true,
    reglesPrisesEnCompte: Object.freeze([] as const),
    alerteFermetureSeule: true,
  }),
  Object.freeze({
    id: "H3",
    panel: false,
    etatRecu: ETAT_SENTIER_OUVERT,
    regles: Object.freeze([] as const),
    etatAttendu: "ouvert" as const,
    desactive: false,
    reglesPrisesEnCompte: Object.freeze([] as const),
  }),
  Object.freeze({
    id: "H4",
    panel: false,
    etatRecu: ETAT_SENTIER_OUVERT,
    regles: Object.freeze([REGLE_TEMPERATURE] as const),
    etatAttendu: "ouvert" as const,
    desactive: false,
    reglesPrisesEnCompte: Object.freeze([] as const),
    aucuneNonEvaluable: true,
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
  readonly reglesPrisesEnCompte?: readonly unknown[];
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
  readonly ignoree?: boolean;
  readonly active?: boolean;
  readonly horsPanel?: boolean;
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

function alertesTexte(resultat: ResultatEtatEtendu): string {
  const bruts: unknown[] = [];
  for (const cle of [
    "alerte",
    "alertes",
    "messages",
    "reglesDeclenchees",
    "reglesPrisesEnCompte",
  ] as const) {
    const v = resultat[cle];
    if (Array.isArray(v)) bruts.push(...(v as readonly unknown[]));
    else if (v != null && v !== false) bruts.push(v);
  }
  return sansAccents(texteAgrege(bruts));
}

function aAlerteFermeture(texte: string): boolean {
  return texte.includes("fermeture") || texte.includes("ferme");
}

function aAlerteRegle(texte: string, libelle: string): boolean {
  return texte.includes(sansAccents(libelle));
}

function aNonEvaluable(texte: string, issues: readonly IssueLue[]): boolean {
  if (texte.includes("non evaluable") || texte.includes("non_evaluable")) {
    return true;
  }
  return issues.some((i) => issueDe(i) === ISSUE_NON_EVALUABLE);
}

function reglesActivesDansResultat(
  resultat: ResultatEtatEtendu,
  issues: readonly IssueLue[],
): readonly string[] {
  const noms: string[] = [];
  const texte = alertesTexte(resultat);
  for (const lib of [LIBELLE_PLUIE, LIBELLE_TEMP]) {
    if (aAlerteRegle(texte, lib)) noms.push(lib);
  }
  for (const i of issues) {
    if (i.ignoree === true || i.active === false || i.horsPanel === true) {
      continue;
    }
    if (issueDe(i) !== ISSUE_DECLENCHEE) continue;
    const sens = String(i.sensibilite ?? idIssue(i) ?? "");
    if (sansAccents(sens).includes("pluie")) noms.push(LIBELLE_PLUIE);
    if (sansAccents(sens).includes("temperature")) noms.push(LIBELLE_TEMP);
  }
  return Object.freeze([...new Set(noms)]);
}

function evaluerFiche(fiche: Fiche): {
  readonly resultat: ResultatEtatEtendu;
  readonly issues: readonly IssueLue[];
} {
  const instant = new Date(INSTANT_CALCUL);

  // Observations : température absente pour H4 (pas de 0 inventé).
  const obsZone: Record<string, unknown> = {
    ...(OBSERVATIONS[ZONE] as Record<string, unknown>),
  };
  if (fiche.id !== "H4") {
    // Pour les autres, température non requise ; pluie présente.
  }

  const observations = Object.freeze({
    [ZONE]: Object.freeze(obsZone),
  });

  // Le moteur reçoit les règles présentes dans les données — y compris hors panel.
  const evaluation =
    fiche.regles.length === 0
      ? Object.freeze([])
      : evaluerRegles(
          (Object.freeze({
            criteres: Object.freeze([...fiche.regles]),
            contexte: Object.freeze({
              sentierId: fiche.id,
              dansPanelPilote: fiche.panel,
              estPanelPilote: fiche.panel,
              heurePassage: new Date(HEURE_PASSAGE),
              heurePrevision: new Date(HEURE_PREVUE),
              observations,
              instant,
            }),
          })) as unknown as Parameters<typeof evaluerRegles>[0],
        );

  const issuesBrutes = extraireIssues(evaluation);

  // Hors panel : les règles ne doivent pas être prises en compte pour la désactivation.
  // On passe quand même les définitions au moteur d'état (revue : données présentes).
  const criteresDeclenches = fiche.panel
    ? Object.freeze(
        issuesBrutes
          .filter((i) => issueDe(i) === ISSUE_DECLENCHEE)
          .map((i) => idIssue(i))
          .filter((id): id is string => typeof id === "string"),
      )
    : Object.freeze([] as const);

  const resultat = evaluerEtatSentier(
    Object.freeze({
      sentierId: fiche.id,
      sentier: Object.freeze({
        id: fiche.id,
        dansPanelPilote: fiche.panel,
        estPanelPilote: fiche.panel,
        // Règles présentes dans les données même hors panel (Données CASE).
        criteres: Object.freeze([...fiche.regles]),
      }),
      informationsEtat: Object.freeze([
        Object.freeze({
          etat: fiche.etatRecu,
          date: DATE_ETAT,
          dateInfoEtat: DATE_ETAT,
          aJour: true,
        }),
      ]),
      forcage: null,
      criteres: Object.freeze([...fiche.regles]),
      criteresDeclenches,
      issuesCriteres: issuesBrutes,
      observations,
      grilleGenerale: Object.freeze({
        rafalesKmH: RAFALES_KM_H,
        verdict: "a_risque",
      }),
      heurePassage: new Date(HEURE_PASSAGE),
      ageMaxHeures: AGE_MAX_ETATS_H,
      instant,
    }),
  ) as ResultatEtatEtendu;

  return Object.freeze({ resultat, issues: issuesBrutes });
}

describe("CASE-TRAIL-22 — aucune désactivation par une règle hors panel", () => {
  it("test_CASE_TRAIL_22_aucune_regle_hors_panel", () => {
    expect(FICHES).toHaveLength(5);
    expect(PLUIE_PREVUE_MM_H).toBeGreaterThan(SEUIL_PLUIE_MM_H);

    // Précondition revue : P1 et H1 ont les mêmes données, seul le panel diffère.
    const p1 = FICHES.find((f) => f.id === "P1")!;
    const h1 = FICHES.find((f) => f.id === "H1")!;
    expect(p1.regles).toEqual(h1.regles);
    expect(p1.etatRecu).toBe(h1.etatRecu);
    expect(p1.panel).toBe(true);
    expect(h1.panel).toBe(false);

    let desactives = 0;
    let horsPanelDesactivesParRegle = 0;

    for (const fiche of FICHES) {
      // Les fiches hors panel avec règle ont bien une règle dans les données.
      if (
        !fiche.panel &&
        (fiche.id === "H1" || fiche.id === "H2" || fiche.id === "H4")
      ) {
        expect(fiche.regles.length).toBeGreaterThan(0);
      }

      const { resultat, issues } = evaluerFiche(fiche);
      const etiquette = fiche.id;

      expect(lireEtat(resultat), `${etiquette} état`).toBe(fiche.etatAttendu);
      expect(resultat.estDesactive, `${etiquette} désactivé`).toBe(
        fiche.desactive,
      );

      if (fiche.desactive) desactives += 1;

      const reglesActives = reglesActivesDansResultat(resultat, issues);
      for (const lib of fiche.reglesPrisesEnCompte) {
        expect(
          reglesActives,
          `${etiquette} règle prise en compte « ${lib} »`,
        ).toContain(lib);
      }
      if (fiche.reglesPrisesEnCompte.length === 0) {
        expect(
          reglesActives.filter((r) =>
            fiche.regles.some((reg) =>
              sansAccents(reg.sensibilite).includes(sansAccents(r)),
            ),
          ),
          `${etiquette} aucune règle prise en compte`,
        ).toHaveLength(0);
      }

      const texte = alertesTexte(resultat) + texteAgrege(issues);

      // H2 : alerte de fermeture seulement (pas la règle).
      if (fiche.alerteFermetureSeule) {
        expect(aAlerteFermeture(texte), "H2 alerte fermeture").toBe(true);
        expect(aAlerteRegle(texte, LIBELLE_PLUIE), "H2 sans règle").toBe(
          false,
        );
      }

      // H4 : aucune règle non évaluable indiquée.
      if (fiche.aucuneNonEvaluable) {
        expect(aNonEvaluable(texte, issues), "H4 sans non évaluable").toBe(
          false,
        );
      }

      // H3 : grille générale « à risque » ne désactive pas.
      if (fiche.id === "H3") {
        expect(lireEtat(resultat)).toBe("ouvert");
        expect(resultat.estDesactive).toBe(false);
      }

      // Compteur hors panel désactivés par une règle (attendu 0).
      if (
        !fiche.panel &&
        fiche.desactive &&
        fiche.reglesPrisesEnCompte.length > 0
      ) {
        horsPanelDesactivesParRegle += 1;
      }
    }

    // Totaux — Résultat attendu.
    expect(desactives).toBe(2);
    expect(horsPanelDesactivesParRegle).toBe(0);

    // P1 prouve que la règle fonctionne (témoin panel).
    const resP1 = evaluerFiche(p1);
    expect(lireEtat(resP1.resultat)).toBe("desactive");
    expect(
      reglesActivesDansResultat(resP1.resultat, resP1.issues),
    ).toContain(LIBELLE_PLUIE);

    // H1 : mêmes conditions, règle ignorée.
    const resH1 = evaluerFiche(h1);
    expect(lireEtat(resH1.resultat)).toBe("ouvert");
    expect(resH1.resultat.estDesactive).toBe(false);
  });
});
