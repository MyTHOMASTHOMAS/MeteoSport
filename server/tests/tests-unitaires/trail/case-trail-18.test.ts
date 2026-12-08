/**
 * CASE-TRAIL-18 — État, date et alerte de chaque sentier
 * (SPEC-TRAIL-05 AC-1, cas limite 6 ; REQ-004, REQ-104, R-02).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : affichage → TRAIL-68 ; fin de forçage → TRAIL-19 ;
 * multi-règles / aller-retour → TRAIL-20 ; données manquantes → TRAIL-21 ;
 * forçage « ouvert » + règle → TRAIL-35 ; sources contradictoires → REF-37.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator.engine)
 * - `forcageEnVigueur` ← `server/src/domain/admin/index.js`
 *   (SRV-DOM-025 → SRV-DOM-023 forcing.engine)
 * - `ETAT_SENTIER_*` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, `signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { forcageEnVigueur } from "../../../src/domain/admin/index.js";
import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Instant du calcul — Données CASE (La Réunion UTC+4). */
const INSTANT_CALCUL = "2027-01-15T07:00:00+04:00";

/** Passage unique 09h10–09h50 — Données CASE. */
const HEURE_PASSAGE = "2027-01-15T09:10:00+04:00";
const HEURE_PREVUE_PLUIE = "2027-01-15T09:00:00+04:00";

/** Quatre dates distinctes du 15/01/2027 — revue du test. */
const DATE_ETAT_OUVERT = "2027-01-15T06:00:00+04:00";
const DATE_ETAT_FERME = "2027-01-15T05:30:00+04:00";
const DATE_PLUIE_FORTE = "2027-01-15T05:00:00+04:00";
const DATE_PLUIES_RECENTES = "2027-01-15T06:30:00+04:00";

/** Forçage S3 — Données CASE (sans limite, en cours). */
const DATE_FORCAGE_S3 = "2027-01-14T18:00:00+04:00";

/** Âges maximaux — paramètres de test (Données). */
const AGE_MAX_ETATS_H = 24;
const AGE_MAX_PLUIE_H = 6;

/** Observations météo — Données CASE. */
const PLUIE_PREVUE_MM_H = 12;
const SEUIL_PLUIE_FORTE_MM_H = 10;
const CUMUL_24H_MM = 72;
const SEUIL_PLUIES_RECENTES_MM = 50;

const ZONE_SENTIERS = "Z_PANEL";

const IDS = Object.freeze(["S1", "S2", "S3", "S4", "S5", "S6", "S7"] as const);

const ID_REGLE_PLUIE_FORTE = "regle_pluie_forte";
const ID_REGLE_PLUIES_RECENTES = "regle_pluies_recentes";

const LIBELLE_PLUIE_FORTE = "pluie forte";
const LIBELLE_PLUIES_RECENTES = "pluies récentes";

const ISSUE_DECLENCHEE = "declenchee" as const;

/** Critères validés — Données CASE (« Autres règles : aucune »). */
const REGLE_PLUIE_FORTE = Object.freeze({
  id: ID_REGLE_PLUIE_FORTE,
  sensibilite: LIBELLE_PLUIE_FORTE,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_PLUIE_FORTE_MM_H,
  unite: "mm/h",
  zoneId: ZONE_SENTIERS,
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
  zoneId: ZONE_SENTIERS,
  valideALaRecette: true,
});

/** Observations brutes avec dates — pas de déclenchement pré-calculé. */
const OBSERVATIONS = Object.freeze({
  [ZONE_SENTIERS]: Object.freeze({
    pluiePassage: PLUIE_PREVUE_MM_H,
    datePluiePassage: DATE_PLUIE_FORTE,
    dateMiseAJourPluiePassage: DATE_PLUIE_FORTE,
    cumul24h: CUMUL_24H_MM,
    dateCumul24h: DATE_PLUIES_RECENTES,
    dateMiseAJourCumul24h: DATE_PLUIES_RECENTES,
  }),
});

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly etat?: string | null;
  readonly dateInfoEtat?: string | Date | null;
  readonly dateEtat?: string | Date | null;
  readonly dates?: readonly (string | Date)[];
  readonly datesAffichees?: readonly (string | Date)[];
  readonly datesDonnees?: Readonly<Record<string, string | Date>>;
  readonly datesParRegle?: Readonly<Record<string, string | Date>>;
  readonly datesParDonnee?: Readonly<Record<string, string | Date>>;
  readonly alerte?: unknown;
  readonly alertes?: unknown;
  readonly messages?: unknown;
  readonly typesAlerte?: readonly string[];
};

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
  readonly sensibilite?: string;
  readonly dateDonnee?: string | Date | null;
  readonly dateUtilisee?: string | Date | null;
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

function sansAccents(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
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

function lireDatePrincipale(resultat: ResultatEtatEtendu): string | null {
  return normaliserIso(resultat.dateInfoEtat ?? resultat.dateEtat ?? null);
}

function lireToutesDates(resultat: ResultatEtatEtendu): readonly string[] {
  const collectees = new Set<string>();
  const principale = lireDatePrincipale(resultat);
  if (principale) collectees.add(principale);

  for (const liste of [resultat.dates, resultat.datesAffichees]) {
    if (!Array.isArray(liste)) continue;
    for (const d of liste as readonly (string | Date | null | undefined)[]) {
      const iso = normaliserIso(d);
      if (iso) collectees.add(iso);
    }
  }

  for (const mappe of [
    resultat.datesDonnees,
    resultat.datesParRegle,
    resultat.datesParDonnee,
  ]) {
    if (mappe == null || typeof mappe !== "object") continue;
    for (const d of Object.values(mappe)) {
      const iso = normaliserIso(d);
      if (iso) collectees.add(iso);
    }
  }

  return Object.freeze([...collectees]);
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

function lireAlertes(resultat: ResultatEtatEtendu): readonly string[] {
  const bruts: unknown[] = [];
  if (Array.isArray(resultat.typesAlerte)) {
    bruts.push(...(resultat.typesAlerte as readonly unknown[]));
  }
  for (const cle of ["alerte", "alertes", "messages"] as const) {
    const v = resultat[cle];
    if (Array.isArray(v)) bruts.push(...(v as readonly unknown[]));
    else if (v != null && v !== false) bruts.push(v);
  }
  return Object.freeze(
    bruts.map((a) => sansAccents(texteAgrege(a))).filter((t) => t.length > 0),
  );
}

function aAlerteFermeture(alertes: readonly string[]): boolean {
  return alertes.some(
    (t) =>
      t.includes("fermeture") || t.includes("ferme") || t.includes("fermé"),
  );
}

function aAlerteRegle(alertes: readonly string[], libelle: string): boolean {
  const cible = sansAccents(libelle);
  return alertes.some(
    (t) => t.includes(cible) || t.includes(cible.replace(/ /g, "_")),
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

type FicheSentier = {
  readonly id: string;
  readonly etatRecu: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME;
  readonly dateEtatRecu: string;
  readonly forcage: null | {
    readonly etat: typeof ETAT_SENTIER_FERME;
    readonly date: string;
  };
  /** Règles rattachées au sentier (définitions, pas issues). */
  readonly regles: readonly (
    typeof REGLE_PLUIE_FORTE | typeof REGLE_PLUIES_RECENTES
  )[];
};

/**
 * Données d'entrée par sentier — Gherkin « informations pour chaque sentier ».
 * Les colonnes « règles déclenchées » du tableau ne sont PAS fournies en entrée.
 */
const FICHES: readonly FicheSentier[] = Object.freeze([
  Object.freeze({
    id: "S1",
    etatRecu: ETAT_SENTIER_OUVERT,
    dateEtatRecu: DATE_ETAT_OUVERT,
    forcage: null,
    regles: Object.freeze([] as const),
  }),
  Object.freeze({
    id: "S2",
    etatRecu: ETAT_SENTIER_FERME,
    dateEtatRecu: DATE_ETAT_FERME,
    forcage: null,
    regles: Object.freeze([] as const),
  }),
  Object.freeze({
    id: "S3",
    etatRecu: ETAT_SENTIER_OUVERT,
    dateEtatRecu: DATE_ETAT_OUVERT,
    forcage: Object.freeze({
      etat: ETAT_SENTIER_FERME,
      date: DATE_FORCAGE_S3,
    }),
    regles: Object.freeze([] as const),
  }),
  Object.freeze({
    id: "S4",
    etatRecu: ETAT_SENTIER_OUVERT,
    dateEtatRecu: DATE_ETAT_OUVERT,
    forcage: null,
    regles: Object.freeze([REGLE_PLUIE_FORTE] as const),
  }),
  Object.freeze({
    id: "S5",
    etatRecu: ETAT_SENTIER_OUVERT,
    dateEtatRecu: DATE_ETAT_OUVERT,
    forcage: null,
    regles: Object.freeze([REGLE_PLUIES_RECENTES] as const),
  }),
  Object.freeze({
    id: "S6",
    etatRecu: ETAT_SENTIER_OUVERT,
    dateEtatRecu: DATE_ETAT_OUVERT,
    forcage: null,
    regles: Object.freeze([REGLE_PLUIE_FORTE, REGLE_PLUIES_RECENTES] as const),
  }),
  Object.freeze({
    id: "S7",
    etatRecu: ETAT_SENTIER_FERME,
    dateEtatRecu: DATE_ETAT_FERME,
    forcage: null,
    regles: Object.freeze([REGLE_PLUIE_FORTE] as const),
  }),
]);

function evaluerSentier(fiche: FicheSentier): ResultatEtatEtendu {
  const instant = new Date(INSTANT_CALCUL);

  // Évaluation des règles à partir des valeurs et dates — jamais d'issues pré-calculées.
  const evaluation =
    fiche.regles.length === 0
      ? Object.freeze([])
      : evaluerRegles(
          Object.freeze({
            criteres: Object.freeze([...fiche.regles]),
            contexte: Object.freeze({
              sentierId: fiche.id,
              heurePassage: new Date(HEURE_PASSAGE),
              heurePrevision: new Date(HEURE_PREVUE_PLUIE),
              ageMaxPluieHeures: AGE_MAX_PLUIE_H,
              observations: OBSERVATIONS,
              instant,
            }),
          }),
        );

  const issues = extraireIssues(evaluation);
  const criteresDeclenches = Object.freeze(
    issues
      .filter((i) => issueDe(i) === ISSUE_DECLENCHEE)
      .map((i) => idIssue(i))
      .filter((id): id is string => typeof id === "string"),
  );

  const forcageBrut =
    fiche.forcage === null
      ? null
      : Object.freeze({
          etat: fiche.forcage.etat,
          date: fiche.forcage.date,
          creeLe: fiche.forcage.date,
          expireLe: null,
          retireLe: null,
        });

  const forcageActif =
    forcageBrut === null
      ? null
      : forcageEnVigueur(
          Object.freeze({
            forcage: forcageBrut,
            instant,
          }),
        );

  return evaluerEtatSentier(
    Object.freeze({
      sentierId: fiche.id,
      sentier: Object.freeze({
        id: fiche.id,
        dansPanelPilote: true,
        estPanelPilote: true,
        criteres: Object.freeze([...fiche.regles]),
      }),
      informationsEtat: Object.freeze([
        Object.freeze({
          etat: fiche.etatRecu,
          date: fiche.dateEtatRecu,
          dateInfoEtat: fiche.dateEtatRecu,
          aJour: true,
        }),
      ]),
      forcage: forcageActif ?? forcageBrut,
      forcageEnVigueur: forcageActif,
      // Issues issues du moteur de règles — pas une liste inventée à la main.
      criteresDeclenches,
      issuesCriteres: issues,
      criteres: Object.freeze([...fiche.regles]),
      observations: OBSERVATIONS,
      heurePassage: new Date(HEURE_PASSAGE),
      ageMaxHeures: AGE_MAX_ETATS_H,
      ageMaxPluieHeures: AGE_MAX_PLUIE_H,
      instant,
    }),
  ) as ResultatEtatEtendu;
}

describe("CASE-TRAIL-18 — état, date et alerte de chaque sentier", () => {
  it("test_CASE_TRAIL_18_etat_date_et_alerte_de_chaque_sentier", () => {
    // Précondition revue : les quatre horodatages du 15/01 sont distincts.
    const quatreDates = Object.freeze([
      DATE_PLUIE_FORTE,
      DATE_ETAT_FERME,
      DATE_ETAT_OUVERT,
      DATE_PLUIES_RECENTES,
    ]);
    expect(new Set(quatreDates.map((d) => normaliserIso(d))).size).toBe(4);

    // Précondition calculée à la main — déclenchements (12 > 10, 72 > 50).
    expect(PLUIE_PREVUE_MM_H).toBeGreaterThan(SEUIL_PLUIE_FORTE_MM_H);
    expect(CUMUL_24H_MM).toBeGreaterThan(SEUIL_PLUIES_RECENTES_MM);

    expect(FICHES.map((f) => f.id)).toEqual([...IDS]);

    const resultats = Object.freeze(
      Object.fromEntries(
        FICHES.map((f) => [f.id, evaluerSentier(f)]),
      ) as Record<string, ResultatEtatEtendu>,
    );

    // ——— S1 : ouvert, date état reçu 06h00, aucune alerte ———
    const s1 = resultats.S1;
    expect(lireEtat(s1!)).toBe("ouvert");
    expect(lireDatePrincipale(s1!)).toBe(normaliserIso(DATE_ETAT_OUVERT));
    expect(s1!.estDesactive).toBe(false);
    expect(
      lireAlertes(s1!).filter(
        (t) =>
          aAlerteFermeture([t]) ||
          aAlerteRegle([t], LIBELLE_PLUIE_FORTE) ||
          aAlerteRegle([t], LIBELLE_PLUIES_RECENTES),
      ),
    ).toHaveLength(0);

    // ——— S2 : fermé, date 05h30, alerte fermeture ———
    const s2 = resultats.S2;
    expect(lireEtat(s2!)).toBe("ferme");
    expect(lireDatePrincipale(s2!)).toBe(normaliserIso(DATE_ETAT_FERME));
    expect(s2!.estDesactive).toBe(true);
    expect(aAlerteFermeture(lireAlertes(s2!))).toBe(true);

    // ——— S3 : forçage fermé prime sur ouvert reçu ; date du forçage ———
    const s3 = resultats.S3;
    expect(lireEtat(s3!)).toBe("ferme");
    expect(lireDatePrincipale(s3!)).toBe(normaliserIso(DATE_FORCAGE_S3));
    expect(lireDatePrincipale(s3!)).not.toBe(normaliserIso(DATE_ETAT_OUVERT));
    expect(lireDatePrincipale(s3!)).not.toBe(normaliserIso(INSTANT_CALCUL));
    expect(s3!.estDesactive).toBe(true);
    expect(aAlerteFermeture(lireAlertes(s3!))).toBe(true);

    // ——— S4 : désactivé par pluie forte ; date = 05h00 (pas 06h00) ———
    const s4 = resultats.S4;
    expect(lireEtat(s4!)).toBe("desactive");
    expect(s4!.estDesactive).toBe(true);
    expect(lireToutesDates(s4!)).toContain(normaliserIso(DATE_PLUIE_FORTE));
    expect(lireDatePrincipale(s4!)).toBe(normaliserIso(DATE_PLUIE_FORTE));
    expect(lireDatePrincipale(s4!)).not.toBe(normaliserIso(DATE_ETAT_OUVERT));
    expect(aAlerteRegle(lireAlertes(s4!), LIBELLE_PLUIE_FORTE)).toBe(true);
    expect(aAlerteFermeture(lireAlertes(s4!))).toBe(false);

    // ——— S5 : désactivé par pluies récentes ; date = 06h30 ———
    const s5 = resultats.S5;
    expect(lireEtat(s5!)).toBe("desactive");
    expect(s5!.estDesactive).toBe(true);
    expect(lireDatePrincipale(s5!)).toBe(normaliserIso(DATE_PLUIES_RECENTES));
    expect(lireDatePrincipale(s5!)).not.toBe(normaliserIso(DATE_ETAT_OUVERT));
    expect(aAlerteRegle(lireAlertes(s5!), LIBELLE_PLUIES_RECENTES)).toBe(true);

    // ——— S6 : deux règles ; dates 05h00 et 06h30 conservées ———
    const s6 = resultats.S6;
    expect(lireEtat(s6!)).toBe("desactive");
    expect(s6!.estDesactive).toBe(true);
    const datesS6 = lireToutesDates(s6!);
    expect(datesS6).toContain(normaliserIso(DATE_PLUIE_FORTE));
    expect(datesS6).toContain(normaliserIso(DATE_PLUIES_RECENTES));
    expect(datesS6).not.toContain(normaliserIso(DATE_ETAT_OUVERT));
    const alertesS6 = lireAlertes(s6!);
    expect(aAlerteRegle(alertesS6, LIBELLE_PLUIE_FORTE)).toBe(true);
    expect(aAlerteRegle(alertesS6, LIBELLE_PLUIES_RECENTES)).toBe(true);

    // ——— S7 : reste « fermé » malgré règle ; alerte fermeture + pluie forte ———
    const s7 = resultats.S7;
    expect(lireEtat(s7!)).toBe("ferme");
    expect(lireEtat(s7!)).not.toBe("desactive");
    expect(lireDatePrincipale(s7!)).toBe(normaliserIso(DATE_ETAT_FERME));
    expect(s7!.estDesactive).toBe(true);
    const alertesS7 = lireAlertes(s7!);
    expect(aAlerteFermeture(alertesS7)).toBe(true);
    expect(aAlerteRegle(alertesS7, LIBELLE_PLUIE_FORTE)).toBe(true);

    // ——— Totaux — Résultat attendu calculé à la main ———
    const etats = IDS.map((id) => lireEtat(resultats[id]!));
    expect(etats.filter((e) => e === "ouvert")).toHaveLength(1);
    expect(etats.filter((e) => e === "ferme")).toHaveLength(3);
    expect(etats.filter((e) => e === "desactive")).toHaveLength(3);

    const avecAlerte = IDS.filter((id) => {
      const a = lireAlertes(resultats[id]!);
      return (
        aAlerteFermeture(a) ||
        aAlerteRegle(a, LIBELLE_PLUIE_FORTE) ||
        aAlerteRegle(a, LIBELLE_PLUIES_RECENTES)
      );
    });
    expect(avecAlerte).toHaveLength(6);
    expect(avecAlerte).not.toContain("S1");
  });
});
