/**
 * CASE-TRAIL-69 — Heure de passage non estimable : règle non évaluable
 * (SPEC-TRAIL-05 cas limite 13 ; R-07 ; équipe ; SPEC-CALC-01 cas limite 5).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée (ou « non estimable »), TZ=UTC.
 *
 * Frontière : calcul heure non estimable → CALC-01 ; verdict → CALC-39 ;
 * import sans altitude → REF-20 ; zone/prévision manquante → TRAIL-45 ;
 * trajet conseillé → TRAIL-36/37 ; affichage hors portée.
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
} from "@meteosport/shared/constants/trail.constants.js";

import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Instant du calcul — Données CASE (La Réunion UTC+4). */
const INSTANT_CALCUL = "2027-01-15T07:00:00+04:00";
/** Heure de départ (piège : ne doit pas remplacer une heure non estimable). */
const HEURE_DEPART = "2027-01-15T08:00:00+04:00";
const DATE_ETAT = "2027-01-15T06:00:00+04:00";
const DATE_PREV = "2027-01-15T05:00:00+04:00";
const DATE_CUMUL = "2027-01-15T06:30:00+04:00";

const AGE_MAX_ETATS_H = 24;
const AGE_MAX_PREV_H = 6;

const PASSAGE_S1_DEBUT = "2027-01-15T08:10:00+04:00";
const PASSAGE_S1_FIN = "2027-01-15T08:50:00+04:00";
const HEURE_PREV_S1 = "2027-01-15T08:00:00+04:00";

const MOTIF_NON_ESTIMABLE = "troncon_sans_altitude";

const SEUIL_PLUIE_FORTE_MM_H = 10;
const SEUIL_PLUIES_RECENTES_MM = 50;
const PLUIE_TOUTES_HEURES_MM_H = 12;

const ID_REGLE_PLUIE_FORTE = "regle_pluie_forte";
const ID_REGLE_PLUIES_RECENTES = "regle_pluies_recentes";
const LIBELLE_PLUIE_FORTE = "pluie forte";
const LIBELLE_PLUIES_RECENTES = "pluies récentes";

const ISSUE_DECLENCHEE = "declenchee" as const;
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;
const SANS_OBJET = "sans_objet" as const;

type IssueAttendue =
  | typeof ISSUE_DECLENCHEE
  | typeof ISSUE_NON_DECLENCHEE
  | typeof ISSUE_NON_EVALUABLE
  | typeof SANS_OBJET;

type FicheSentier = {
  readonly id: string;
  readonly etatRecu: "ouvert" | "ferme";
  readonly regles: readonly ("pluie_forte" | "pluies_recentes")[];
  readonly cumul24hMm: number;
  readonly heureEstimable: boolean;
  readonly etatAttendu: "desactive" | "ouvert" | "ferme";
  readonly desactive: boolean;
  readonly pluieForte: IssueAttendue;
  readonly pluiesRecentes: IssueAttendue;
  readonly inviteVerifier: boolean;
};

/** Cinq sentiers — Gherkin / Données CASE. */
const SENTIERS: readonly FicheSentier[] = Object.freeze([
  Object.freeze({
    id: "S1",
    etatRecu: "ouvert" as const,
    regles: Object.freeze(["pluie_forte"] as const),
    cumul24hMm: 24,
    heureEstimable: true,
    etatAttendu: "desactive" as const,
    desactive: true,
    pluieForte: ISSUE_DECLENCHEE,
    pluiesRecentes: SANS_OBJET,
    inviteVerifier: false,
  }),
  Object.freeze({
    id: "S2",
    etatRecu: "ouvert" as const,
    regles: Object.freeze(["pluie_forte"] as const),
    cumul24hMm: 24,
    heureEstimable: false,
    etatAttendu: "ouvert" as const,
    desactive: false,
    pluieForte: ISSUE_NON_EVALUABLE,
    pluiesRecentes: SANS_OBJET,
    inviteVerifier: true,
  }),
  Object.freeze({
    id: "S3",
    etatRecu: "ouvert" as const,
    regles: Object.freeze(["pluie_forte", "pluies_recentes"] as const),
    cumul24hMm: 72,
    heureEstimable: false,
    etatAttendu: "desactive" as const,
    desactive: true,
    pluieForte: ISSUE_NON_EVALUABLE,
    pluiesRecentes: ISSUE_DECLENCHEE,
    inviteVerifier: false,
  }),
  Object.freeze({
    id: "S4",
    etatRecu: "ferme" as const,
    regles: Object.freeze(["pluie_forte"] as const),
    cumul24hMm: 24,
    heureEstimable: false,
    etatAttendu: "ferme" as const,
    desactive: true,
    pluieForte: ISSUE_NON_EVALUABLE,
    pluiesRecentes: SANS_OBJET,
    inviteVerifier: false,
  }),
  Object.freeze({
    id: "S5",
    etatRecu: "ouvert" as const,
    regles: Object.freeze(["pluies_recentes"] as const),
    cumul24hMm: 24,
    heureEstimable: false,
    etatAttendu: "ouvert" as const,
    desactive: false,
    pluieForte: SANS_OBJET,
    pluiesRecentes: ISSUE_NON_DECLENCHEE,
    inviteVerifier: false,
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
  readonly motif?: string;
  readonly motifNonEvaluable?: string;
  readonly raison?: string;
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
  readonly heurePassage?: string | Date | null;
  readonly debutPassage?: string | Date | null;
  readonly finPassage?: string | Date | null;
  readonly passages?: readonly unknown[];
  readonly inviteVerifierEtat?: boolean;
  readonly issuesCriteres?: readonly unknown[];
};

const REGLE_PLUIE_FORTE = Object.freeze({
  id: ID_REGLE_PLUIE_FORTE,
  sensibilite: LIBELLE_PLUIE_FORTE,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_PLUIE_FORTE_MM_H,
  unite: "mm/h",
  besoinHeurePassage: true,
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
  besoinHeurePassage: false,
  valideALaRecette: true,
});

function sansAccents(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function extraireIssues(brut: unknown): readonly IssueLue[] {
  if (Array.isArray(brut))
    return Object.freeze([...(brut as readonly IssueLue[])]);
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

function motifNonEvaluable(ligne: IssueLue): string {
  return sansAccents(
    String(ligne.motifNonEvaluable ?? ligne.motif ?? ligne.raison ?? ""),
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
  if (t.includes("desactiv") || t.includes("regle de securite")) {
    return "desactive";
  }
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function estDesactive(resultat: ResultatEtatEtendu): boolean {
  if (resultat.desactive === true) return true;
  if (resultat.desactive === false) return false;
  const e = lireEtat(resultat);
  return e === "desactive" || e === "ferme";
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

function aInviteVerifier(resultat: ResultatEtatEtendu): boolean {
  if (resultat.inviteVerifierEtat === true) return true;
  const texte = sansAccents(
    `${lireEtat(resultat)} ${texteAgrege(resultat.messages)} ${texteAgrege(resultat.alertes)} ${texteAgrege(resultat)}`,
  );
  return (
    (texte.includes("verifie") || texte.includes("verifier")) &&
    (texte.includes("avant de partir") || texte.includes("etat"))
  );
}

/** Prévisions 12 mm/h à toutes les heures du 15/01/2027 — Données CASE. */
function pluieParHeureJournee(): Readonly<Record<string, number>> {
  const heures: Record<string, number> = {};
  for (let h = 0; h < 24; h += 1) {
    const iso = `2027-01-15T${String(h).padStart(2, "0")}:00:00+04:00`;
    heures[iso] = PLUIE_TOUTES_HEURES_MM_H;
  }
  return Object.freeze(heures);
}

function criteresPour(
  regles: readonly ("pluie_forte" | "pluies_recentes")[],
  zoneId: string,
): readonly Record<string, unknown>[] {
  const liste: Record<string, unknown>[] = [];
  for (const r of regles) {
    if (r === "pluie_forte") {
      liste.push(Object.freeze({ ...REGLE_PLUIE_FORTE, zoneId }));
    } else {
      liste.push(Object.freeze({ ...REGLE_PLUIES_RECENTES, zoneId }));
    }
  }
  return Object.freeze(liste);
}

function construireObservations(
  fiche: FicheSentier,
  zoneId: string,
): Readonly<Record<string, unknown>> {
  const zone: Record<string, unknown> = {
    pluieParHeure: pluieParHeureJournee(),
    pluieMmHToutesHeures: PLUIE_TOUTES_HEURES_MM_H,
    cumul24h: fiche.cumul24hMm,
    cumul24hComplet: true,
    dateMiseAJour: DATE_PREV,
    dateCumul24h: DATE_CUMUL,
  };
  // Si l'heure est connue, on peut aussi fournir la valeur au créneau.
  if (fiche.heureEstimable) {
    zone.pluiePassage = PLUIE_TOUTES_HEURES_MM_H;
  }
  // Jamais de pluiePassage pré-choisie quand l'heure est inconnue (revue).
  return Object.freeze({ [zoneId]: Object.freeze(zone) });
}

function heuresInventeesDans(resultat: ResultatEtatEtendu): unknown[] {
  const candidats: unknown[] = [];
  for (const cle of [
    "heurePassage",
    "debutPassage",
    "finPassage",
    "heurePrevision",
  ] as const) {
    const v = (resultat as Partial<Record<typeof cle, unknown>>)[cle];
    if (v != null && v !== "" && v !== false) candidats.push(v);
  }
  if (Array.isArray(resultat.passages)) {
    for (const p of resultat.passages) {
      if (p == null || typeof p !== "object") continue;
      const o = p as Record<string, unknown>;
      for (const cle of ["debut", "fin", "heurePassage", "heurePrevision"]) {
        if (
          o[cle] != null &&
          o[cle] !== "" &&
          o.heurePassageEstimable !== false
        ) {
          // Un passage explicitement non estimable peut porter le flag, pas une heure.
          if (o.heurePassageEstimable === false || o.nonEstimable === true) {
            continue;
          }
          candidats.push(o[cle]);
        }
      }
    }
  }
  return candidats;
}

function evaluerSentier(fiche: FicheSentier): {
  readonly resultat: ResultatEtatEtendu;
  readonly issues: readonly IssueLue[];
} {
  const instant = new Date(INSTANT_CALCUL);
  const zoneId = `Z_${fiche.id}`;
  const criteres = criteresPour(fiche.regles, zoneId);
  const observations = construireObservations(fiche, zoneId);

  const passage = fiche.heureEstimable
    ? Object.freeze({
        sens: SENS_PASSAGE_ALLER,
        debut: PASSAGE_S1_DEBUT,
        fin: PASSAGE_S1_FIN,
        heurePrevision: HEURE_PREV_S1,
        heurePassageEstimable: true,
      })
    : Object.freeze({
        sens: SENS_PASSAGE_ALLER,
        debut: null,
        fin: null,
        heurePrevision: null,
        heurePassageEstimable: false,
        nonEstimable: true,
        motifNonEstimable: MOTIF_NON_ESTIMABLE,
        motif: MOTIF_NON_ESTIMABLE,
      });

  const evaluation = evaluerRegles(
    Object.freeze({
      criteres,
      contexte: Object.freeze({
        sentierId: fiche.id,
        zoneId,
        sensPassage: SENS_PASSAGE_ALLER,
        // Heure non estimable : null + motif — jamais minuit ni heure de départ.
        heurePassage: fiche.heureEstimable ? new Date(PASSAGE_S1_DEBUT) : null,
        heurePassageEstimable: fiche.heureEstimable,
        debutPassage: fiche.heureEstimable ? new Date(PASSAGE_S1_DEBUT) : null,
        finPassage: fiche.heureEstimable ? new Date(PASSAGE_S1_FIN) : null,
        heurePrevision: fiche.heureEstimable ? new Date(HEURE_PREV_S1) : null,
        motifHeureNonEstimable: fiche.heureEstimable
          ? undefined
          : MOTIF_NON_ESTIMABLE,
        // Pièges fournis mais inutilisables comme substitut.
        heureDepart: new Date(HEURE_DEPART),
        instantCalcul: instant,
        observations,
        ageMaxPrevisionsHeures: AGE_MAX_PREV_H,
        instant,
      }),
    }) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  const issues = extraireIssues(evaluation);
  const criteresDeclenches = Object.freeze([
    ...new Set(
      issues
        .filter((i) => issueDe(i) === ISSUE_DECLENCHEE)
        .map((i) => idIssue(i))
        .filter((id): id is string => typeof id === "string"),
    ),
  ]);

  const etatRecu =
    fiche.etatRecu === "ferme" ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT;

  const resultat = evaluerEtatSentier(
    Object.freeze({
      sentierId: fiche.id,
      sentier: Object.freeze({
        id: fiche.id,
        dansPanelPilote: true,
        estPanelPilote: true,
        zoneId,
        criteres,
      }),
      informationsEtat: Object.freeze([
        Object.freeze({
          etat: etatRecu,
          date: DATE_ETAT,
          dateInfoEtat: DATE_ETAT,
          aJour: true,
          sourceDisponible: true,
        }),
      ]),
      forcage: null,
      passages: Object.freeze([passage]),
      criteresDeclenches,
      issuesCriteres: issues,
      criteres,
      observations,
      ageMaxHeures: AGE_MAX_ETATS_H,
      ageMaxPrevisionsHeures: AGE_MAX_PREV_H,
      heureDepart: HEURE_DEPART,
      instant,
    }),
  ) as ResultatEtatEtendu;

  return Object.freeze({ resultat, issues });
}

function issueDeRegle(
  issues: readonly IssueLue[],
  idRegle: string,
  libelle: string,
): string | undefined {
  const ligne = issues.find(
    (i) =>
      idIssue(i) === idRegle ||
      sansAccents(String(i.sensibilite ?? "")).includes(sansAccents(libelle)),
  );
  return ligne ? issueDe(ligne) : undefined;
}

function lignesNonEvaluables(
  issues: readonly IssueLue[],
  idRegle: string,
): readonly IssueLue[] {
  return Object.freeze(
    issues.filter(
      (i) =>
        issueDe(i) === ISSUE_NON_EVALUABLE &&
        (idIssue(i) === idRegle ||
          sansAccents(String(i.sensibilite ?? "")).includes("pluie forte")),
    ),
  );
}

describe("CASE-TRAIL-69 — heure inconnue, règle non évaluable", () => {
  it("test_CASE_TRAIL_69_heure_inconnue_regle_non_evaluable", () => {
    // Calculs manuels — Données / Résultat attendu.
    expect(PLUIE_TOUTES_HEURES_MM_H > SEUIL_PLUIE_FORTE_MM_H).toBe(true);
    expect(72 > SEUIL_PLUIES_RECENTES_MM).toBe(true);
    expect(24 > SEUIL_PLUIES_RECENTES_MM).toBe(false);

    let nonEvaluables = 0;
    let desactives = 0;

    for (const fiche of SENTIERS) {
      const { resultat, issues } = evaluerSentier(fiche);

      expect(lireEtat(resultat), `${fiche.id} : état`).toBe(fiche.etatAttendu);
      expect(estDesactive(resultat), `${fiche.id} : désactivé`).toBe(
        fiche.desactive,
      );

      if (fiche.pluieForte === SANS_OBJET) {
        expect(
          issueDeRegle(issues, ID_REGLE_PLUIE_FORTE, LIBELLE_PLUIE_FORTE),
          `${fiche.id} : pluie forte absente`,
        ).toBeUndefined();
      } else {
        expect(
          issueDeRegle(issues, ID_REGLE_PLUIE_FORTE, LIBELLE_PLUIE_FORTE),
          `${fiche.id} : pluie forte`,
        ).toBe(fiche.pluieForte);
      }

      if (fiche.pluiesRecentes === SANS_OBJET) {
        expect(
          issueDeRegle(
            issues,
            ID_REGLE_PLUIES_RECENTES,
            LIBELLE_PLUIES_RECENTES,
          ),
          `${fiche.id} : pluies récentes absentes`,
        ).toBeUndefined();
      } else {
        expect(
          issueDeRegle(
            issues,
            ID_REGLE_PLUIES_RECENTES,
            LIBELLE_PLUIES_RECENTES,
          ),
          `${fiche.id} : pluies récentes`,
        ).toBe(fiche.pluiesRecentes);
      }

      // Motif des règles non évaluables : heure de passage non estimable.
      if (fiche.pluieForte === ISSUE_NON_EVALUABLE) {
        nonEvaluables += 1;
        const lignes = lignesNonEvaluables(issues, ID_REGLE_PLUIE_FORTE);
        expect(
          lignes.length,
          `${fiche.id} : non évaluable présent`,
        ).toBeGreaterThan(0);
        expect(
          lignes.some((l) => {
            const m = motifNonEvaluable(l);
            return (
              m.includes("heure") &&
              (m.includes("non estimable") ||
                m.includes("non_estimable") ||
                m.includes("estimable") ||
                m.includes(sansAccents(MOTIF_NON_ESTIMABLE)))
            );
          }),
          `${fiche.id} : motif heure non estimable`,
        ).toBe(true);
      }

      // Aucune heure inventée pour S2–S5.
      if (!fiche.heureEstimable) {
        const inventees = heuresInventeesDans(resultat);
        expect(
          inventees,
          `${fiche.id} : aucune heure inventée (pas minuit / départ / calcul)`,
        ).toHaveLength(0);
        // Le résultat ne doit pas coller l'heure de départ ni l'instant de calcul.
        const texte = texteAgrege(resultat);
        expect(texte).not.toContain(HEURE_DEPART);
        expect(texte).not.toContain(PASSAGE_S1_DEBUT);
      }

      expect(
        aInviteVerifier(resultat),
        `${fiche.id} : invite vérifier=${fiche.inviteVerifier}`,
      ).toBe(fiche.inviteVerifier);

      if (fiche.desactive) desactives += 1;
    }

    expect(nonEvaluables).toBe(3); // S2, S3, S4 — pluie forte
    expect(desactives).toBe(3); // S1, S3, S4

    // S1 prouve que la même règle fonctionne quand l'heure est connue.
    const s1 = evaluerSentier(SENTIERS[0]!);
    expect(
      issueDeRegle(s1.issues, ID_REGLE_PLUIE_FORTE, LIBELLE_PLUIE_FORTE),
    ).toBe(ISSUE_DECLENCHEE);

    // S3 / S5 : règle sans besoin d'heure reste évaluable.
    const s3 = evaluerSentier(SENTIERS[2]!);
    expect(
      issueDeRegle(
        s3.issues,
        ID_REGLE_PLUIES_RECENTES,
        LIBELLE_PLUIES_RECENTES,
      ),
    ).toBe(ISSUE_DECLENCHEE);
    const s5 = evaluerSentier(SENTIERS[4]!);
    expect(
      issueDeRegle(
        s5.issues,
        ID_REGLE_PLUIES_RECENTES,
        LIBELLE_PLUIES_RECENTES,
      ),
    ).toBe(ISSUE_NON_DECLENCHEE);
    expect(
      issueDeRegle(s5.issues, ID_REGLE_PLUIE_FORTE, LIBELLE_PLUIE_FORTE),
    ).toBeUndefined();

    // S2 : prévisions dangereuses à toutes les heures mais non utilisées.
    const s2 = evaluerSentier(SENTIERS[1]!);
    expect(lireEtat(s2.resultat)).toBe("ouvert");
    expect(
      issueDeRegle(s2.issues, ID_REGLE_PLUIE_FORTE, LIBELLE_PLUIE_FORTE),
    ).toBe(ISSUE_NON_EVALUABLE);

    // S4 : fermeture conservée malgré règle non évaluable.
    const s4 = evaluerSentier(SENTIERS[3]!);
    expect(lireEtat(s4.resultat)).toBe("ferme");
    expect(estDesactive(s4.resultat)).toBe(true);
  });
});
