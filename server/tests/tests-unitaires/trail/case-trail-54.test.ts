/**
 * CASE-TRAIL-54 — Sélection du trajet conseillé reproductible, sans IA
 * (SPEC-TRAIL-07 AC-12 ; REQ-107, R-05 ; P-9 ; ADR-008, ADR-011 pt 15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7, 15) : jeu de référence JSON +
 * moteur pur `choisirTrajetConseille`, sans base ni horloge réelle ;
 * tout appel réseau fait échouer le test ; TZ=UTC.
 *
 * Frontière : ordre complet des critères → TRAIL-59 ; règles sentier →
 * TRAIL-53 ; autres calculs → CALC ; textes IA → CALC-30/31 ;
 * absence I/O moteurs → ARCH.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille`
 *   ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_SIMPLE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - Aucun client IA (SRV-TYP-011) injecté dans le moteur
 * - Jeu : `server/tests/jeux-reference/trail/trajet-conseille.json`
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  choisirTrajetConseille,
  type ResultatTrajetConseille,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — jeu de référence ADR-011 pt 15. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/trail/trajet-conseille.json",
);

const ID_PILOTE_2 = "pilote-2";
const ID_PILOTE_3 = "pilote-3";
const NOM_ROCHE = "Roche Écrite";

const MSG_AUCUN = "aucun trajet conseillé disponible";

type CandidatJeu = {
  readonly parcoursId: string;
  readonly nom: string;
  readonly sentierIds: readonly string[];
  readonly etatSentier: "ouvert" | "ferme";
  readonly verdict: "favorable" | "defavorable";
  readonly denivelePositifM: number;
  readonly distanceDepartVolOiseauM: number;
  readonly departId: string;
  readonly arriveeId: string;
  readonly alertes: readonly unknown[];
};

type AttenduSituation = {
  readonly type: "trajet" | "message";
  readonly parcoursId: string | null;
  readonly nom: string | null;
  readonly message: string | null;
  readonly candidatsEcartes: readonly {
    readonly parcoursId: string;
    readonly motif: string;
  }[];
};

type TraceAttendue = {
  readonly parcoursRetenu: string | null;
  readonly critereDepartage: string | null;
  readonly ordreCandidats: readonly string[];
  readonly iaAppelee: boolean;
  readonly message?: string;
};

type SituationJeu = {
  readonly n: 1 | 2 | 3;
  readonly description: string;
  readonly candidats: readonly CandidatJeu[];
  readonly attendu: AttenduSituation;
  readonly traceAttendue: TraceAttendue;
};

type JeuReference = {
  readonly instantCalcul: string;
  readonly fuseauTest: string;
  readonly parametres: {
    readonly deniveleAccepteM: number;
    readonly typeSortie: string;
    readonly difficulteMaximale: null;
    readonly ageMaxEtatsHeures: number;
    readonly distanceDepartVolOiseauM: number;
  };
  readonly trajetChoisi: {
    readonly parcoursId: string;
    readonly nom: string;
    readonly departId: string;
    readonly arriveeId: string;
    readonly sentierIds: readonly string[];
    readonly passages: readonly Record<string, unknown>[];
  };
  readonly parcoursPilotes: readonly {
    readonly id: string;
    readonly nom: string;
    readonly sentierIds: readonly string[];
  }[];
  readonly sentiers: readonly {
    readonly id: string;
    readonly dansPanelPilote: boolean;
    readonly zoneId: string;
  }[];
  readonly regles: readonly Record<string, unknown>[];
  readonly previsions: Readonly<Record<string, Record<string, unknown>>>;
  readonly grilleVent: Record<string, unknown>;
  readonly situations: readonly SituationJeu[];
  readonly totauxAttendus: {
    readonly evaluations: number;
    readonly resultatsOuTracesDifferents: number;
    readonly appelsIa: number;
  };
};

type EvaluationSituation = {
  readonly n: number;
  readonly resultat: ResultatTrajetConseille;
  readonly canonique: Record<string, unknown>;
};

type OptionsEval = {
  readonly iaActive: boolean;
  readonly iaIndisponible: boolean;
  /** Condition b : listes dans un autre ordre (pas l'ordre intra-parcours). */
  readonly ordreListesInverse?: boolean;
};

function chargerJeu(): JeuReference {
  const brut = fs.readFileSync(CHEMIN_JEU, "utf8");
  return JSON.parse(brut) as JeuReference;
}

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function snapshotDonnees(jeu: JeuReference): string {
  return JSON.stringify({
    parametres: jeu.parametres,
    trajetChoisi: jeu.trajetChoisi,
    parcoursPilotes: jeu.parcoursPilotes,
    sentiers: jeu.sentiers,
    regles: jeu.regles,
    previsions: jeu.previsions,
    situations: jeu.situations,
  });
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

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function inverserListe<T>(liste: readonly T[]): readonly T[] {
  return Object.freeze([...liste].reverse());
}

function construireCandidats(
  situation: SituationJeu,
  options: OptionsEval,
): readonly Record<string, unknown>[] {
  const source = options.ordreListesInverse
    ? inverserListe(situation.candidats)
    : situation.candidats;

  return Object.freeze(
    source.map((c) =>
      gelerProfond({
        parcoursId: c.parcoursId,
        nom: c.nom,
        // Ordre des sentiers DANS un parcours inchangé (revue CASE)
        sentierIds: Object.freeze([...c.sentierIds]),
        passages: Object.freeze([
          gelerProfond({
            sentierId: c.sentierIds[0],
            sens: SENS_PASSAGE_ALLER,
            etat:
              c.etatSentier === "ferme"
                ? ETAT_SENTIER_FERME
                : ETAT_SENTIER_OUVERT,
            aJour: true,
          }),
        ]),
        etatSentier: c.etatSentier,
        verdict: c.verdict,
        denivelePositifM: c.denivelePositifM,
        deniveleSortieM: c.denivelePositifM,
        distanceDepartVolOiseauM: c.distanceDepartVolOiseauM,
        departId: c.departId,
        arriveeId: c.arriveeId,
        alertes: Object.freeze([...c.alertes]),
      }),
    ),
  );
}

function construireContexte(
  jeu: JeuReference,
  situation: SituationJeu,
  options: OptionsEval,
) {
  const parcours = options.ordreListesInverse
    ? inverserListe(jeu.parcoursPilotes)
    : jeu.parcoursPilotes;
  const sentiersListe = options.ordreListesInverse
    ? inverserListe(jeu.sentiers)
    : jeu.sentiers;
  const regles = options.ordreListesInverse
    ? inverserListe(jeu.regles)
    : jeu.regles;

  const previsionsEntrees = Object.entries(jeu.previsions);
  const previsions = Object.freeze(
    Object.fromEntries(
      options.ordreListesInverse
        ? previsionsEntrees.reverse()
        : previsionsEntrees,
    ),
  );

  const sentiersMap = gelerProfond(
    Object.fromEntries(
      sentiersListe.map((s) => [
        s.id,
        gelerProfond({
          id: s.id,
          dansPanelPilote: s.dansPanelPilote,
          panelPilote: s.dansPanelPilote,
          zoneId: s.zoneId,
        }),
      ]),
    ),
  );

  return gelerProfond({
    instant: jeu.instantCalcul,
    trajetChoisi: gelerProfond({
      ...jeu.trajetChoisi,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      passages: Object.freeze(
        jeu.trajetChoisi.passages.map((p) =>
          gelerProfond({
            ...p,
            sens: SENS_PASSAGE_ALLER,
            etat: ETAT_SENTIER_FERME,
          }),
        ),
      ),
    }),
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: jeu.parametres.deniveleAccepteM,
      difficulteMaximale: jeu.parametres.difficulteMaximale,
    }),
    parcoursPilotes: parcours,
    sentiers: sentiersMap,
    regles,
    previsions,
    etatsSources: Object.freeze(
      situation.candidats.map((c) =>
        gelerProfond({
          sentierId: c.sentierIds[0],
          etat:
            c.etatSentier === "ferme"
              ? ETAT_SENTIER_FERME
              : ETAT_SENTIER_OUVERT,
          aJour: true,
          connu: true,
        }),
      ),
    ),
    forcages: Object.freeze([]),
    alertes: Object.freeze([]),
    vigilance: null,
    candidats: construireCandidats(situation, options),
    grilleVent: jeu.grilleVent,
    // Config IA uniquement — aucun client IA passé au moteur (revue CASE)
    iaActive: options.iaActive,
    iaIndisponible: options.iaIndisponible,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  });
}

function extraireTrajet(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const c =
    r.trajetConseille ?? r.trajet_conseille ?? r.trajet ?? r.parcours;
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function idParcoursTrajet(trajet: Record<string, unknown>): string {
  return enTexte(trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "");
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  if (idParcoursTrajet(trajet) === ID_PILOTE_2) return true;
  const texte = normaliser(texteAgrege(trajet));
  return (
    texte.includes("roche") || texte.includes(normaliser(NOM_ROCHE))
  );
}

function messageAucun(resultat: ResultatTrajetConseille): boolean {
  const r = resultat as Record<string, unknown>;
  const typeMsg = normaliser(
    enTexte(
      r.typeMessage ??
        r.messageType ??
        r.issue ??
        r.codeMessage ??
        (r.message as Record<string, unknown> | undefined)?.type ??
        "",
    ),
  );
  const texte = normaliser(texteAgrege(r.message ?? r.messages ?? r));
  return (
    typeMsg.includes("aucun_trajet_conseille") ||
    texte.includes(normaliser(MSG_AUCUN)) ||
    (texte.includes("aucun trajet conseille") &&
      !texte.includes("pour ce parcours"))
  );
}

function extraireTrace(resultat: ResultatTrajetConseille): unknown {
  const r = resultat as Record<string, unknown>;
  return (
    r.trace ??
    r.traceCalcul ??
    r.traceSelection ??
    (r.trajetConseille as Record<string, unknown> | undefined)?.trace ??
    r
  );
}

function candidatsEcartes(
  resultat: ResultatTrajetConseille,
): unknown[] {
  const r = resultat as Record<string, unknown>;
  const trace = extraireTrace(resultat) as Record<string, unknown>;
  const sources = [
    r.candidatsEcartes,
    r.ecartes,
    trace?.candidatsEcartes,
    trace?.ecartes,
  ];
  for (const s of sources) {
    if (Array.isArray(s)) return [...(s as readonly unknown[])];
  }
  return [];
}

/**
 * Canonise tout le résultat et toute la trace, y compris les candidats
 * écartés — pas seulement le trajet conseillé (revue CASE).
 */
function canoniser(
  resultat: ResultatTrajetConseille,
  situation: SituationJeu,
): Record<string, unknown> {
  const trajet = extraireTrajet(resultat);
  const ecartes = candidatsEcartes(resultat);
  const trace = extraireTrace(resultat);

  return gelerProfond({
    situation: situation.n,
    type:
      trajet != null
        ? "trajet"
        : messageAucun(resultat)
          ? "message"
          : "indetermine",
    parcoursId: trajet != null ? idParcoursTrajet(trajet) : null,
    estRoche: trajet != null ? estRocheEcrite(trajet) : false,
    messageAucun: messageAucun(resultat),
    candidatsEcartes: ecartes,
    trace,
    resultatComplet: resultat,
  });
}

function evaluerSituation(
  jeu: JeuReference,
  situation: SituationJeu,
  options: OptionsEval,
): EvaluationSituation {
  const contexte = construireContexte(jeu, situation, options);
  // Aucun client d'IA dans les arguments du moteur
  const resultat = choisirTrajetConseille(
    (contexte) as unknown as Parameters<typeof choisirTrajetConseille>[0],
  );
  return {
    n: situation.n,
    resultat,
    canonique: canoniser(resultat, situation),
  };
}

function assertCorrespondAttendu(
  evaluation: EvaluationSituation,
  attendu: AttenduSituation,
  label: string,
): void {
  if (attendu.type === "trajet") {
    const trajet = extraireTrajet(evaluation.resultat);
    expect(trajet, `${label} : trajet conseillé présent`).toBeTruthy();
    expect(
      idParcoursTrajet(trajet!) === attendu.parcoursId ||
        estRocheEcrite(trajet!),
      `${label} : parcours = ${attendu.parcoursId}`,
    ).toBe(true);
    expect(messageAucun(evaluation.resultat), `${label} : pas de message`).toBe(
      false,
    );
  } else {
    expect(
      extraireTrajet(evaluation.resultat),
      `${label} : aucun trajet conseillé`,
    ).toBeNull();
    expect(
      messageAucun(evaluation.resultat),
      `${label} : message « ${MSG_AUCUN} »`,
    ).toBe(true);
  }

  // Candidats écartés présents dans le résultat / la trace
  const ecartes = candidatsEcartes(evaluation.resultat);
  expect(
    ecartes.length,
    `${label} : candidats écartés tracés`,
  ).toBeGreaterThanOrEqual(attendu.candidatsEcartes.length);
}

describe("CASE-TRAIL-54 — trajet conseillé reproductible sans IA", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // Tout appel réseau fait échouer le test (revue CASE).
    fetchSpy = vi.fn(() => {
      throw new Error(
        "CASE-TRAIL-54 : appel réseau interdit (moteurs purs, R-05)",
      );
    });
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_54_trajet_conseille_reproductible_sans_ia", () => {
    const jeu = gelerProfond(chargerJeu());
    const donneesAvant = snapshotDonnees(jeu);

    // Préconditions — Données CASE
    expect(jeu.fuseauTest).toBe("UTC");
    expect(jeu.instantCalcul).toBe("2027-01-15T07:00:00+04:00");
    expect(jeu.parametres.deniveleAccepteM).toBe(1_000);
    expect(jeu.parametres.distanceDepartVolOiseauM).toBe(10_000);
    expect(jeu.situations).toHaveLength(3);
    expect(jeu.totauxAttendus.evaluations).toBe(12);
    expect(jeu.totauxAttendus.appelsIa).toBe(0);

    // Situation 2 : distances exactement égales ; seul l'id départage (P-9)
    const sit2 = jeu.situations.find((s) => s.n === 2)!;
    expect(sit2.candidats).toHaveLength(2);
    expect(sit2.candidats[0]!.distanceDepartVolOiseauM).toBe(
      sit2.candidats[1]!.distanceDepartVolOiseauM,
    );
    expect(sit2.candidats[0]!.verdict).toBe(sit2.candidats[1]!.verdict);
    expect(sit2.candidats[0]!.parcoursId).toBe(ID_PILOTE_2);
    expect(sit2.candidats[1]!.parcoursId).toBe(ID_PILOTE_3);
    expect(ID_PILOTE_2 < ID_PILOTE_3).toBe(true);

    // Situation 3 : 1 001 > 1 000
    const sit3 = jeu.situations.find((s) => s.n === 3)!;
    const piton3 = sit3.candidats.find((c) => c.parcoursId === ID_PILOTE_3)!;
    expect(piton3.denivelePositifM).toBe(1_001);
    expect(piton3.denivelePositifM > jeu.parametres.deniveleAccepteM).toBe(
      true,
    );

    const conditions: readonly {
      readonly cle: "a" | "b" | "c" | "d";
      readonly options: OptionsEval;
    }[] = Object.freeze([
      // a — seconde fois, mêmes données
      gelerProfond({
        cle: "a" as const,
        options: gelerProfond({
          iaActive: false,
          iaIndisponible: false,
        }),
      }),
      // b — listes dans un autre ordre (parcours, sentiers, règles, prévisions)
      gelerProfond({
        cle: "b" as const,
        options: gelerProfond({
          iaActive: false,
          iaIndisponible: false,
          ordreListesInverse: true,
        }),
      }),
      // c — IA désactivée
      gelerProfond({
        cle: "c" as const,
        options: gelerProfond({
          iaActive: false,
          iaIndisponible: false,
        }),
      }),
      // d — IA activée mais indisponible
      gelerProfond({
        cle: "d" as const,
        options: gelerProfond({
          iaActive: true,
          iaIndisponible: true,
        }),
      }),
    ]);

    // ——— Évaluation nominale (référence) ———
    const refs: EvaluationSituation[] = [];
    for (const situation of jeu.situations) {
      const e = evaluerSituation(jeu, situation, {
        iaActive: false,
        iaIndisponible: false,
      });
      refs.push(e);
      assertCorrespondAttendu(e, situation.attendu, `sit.${situation.n}`);
      expect(
        extraireTrace(e.resultat),
        `sit.${situation.n} : trace présente`,
      ).toBeTruthy();
      expect(situation.traceAttendue.iaAppelee).toBe(false);
    }
    expect(snapshotDonnees(jeu)).toBe(donneesAvant);

    // ——— 3 situations × 4 conditions = 12 évaluations ———
    let evaluations = 0;
    let differences = 0;

    for (const situation of jeu.situations) {
      const ref = refs.find((r) => r.n === situation.n)!;

      for (const condition of conditions) {
        const e = evaluerSituation(jeu, situation, condition.options);
        evaluations += 1;

        expect(
          e.canonique,
          `sit.${situation.n} cond.${condition.cle} : résultat+trace identiques`,
        ).toEqual(ref.canonique);

        if (JSON.stringify(e.canonique) !== JSON.stringify(ref.canonique)) {
          differences += 1;
        }

        // Données non modifiées après chaque évaluation
        expect(snapshotDonnees(jeu)).toBe(donneesAvant);
      }
    }

    expect(evaluations).toBe(jeu.totauxAttendus.evaluations);
    expect(differences).toBe(
      jeu.totauxAttendus.resultatsOuTracesDifferents,
    );

    // Aucun appel réseau / IA
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(jeu.totauxAttendus.appelsIa).toBe(0);
    expect(snapshotDonnees(jeu)).toBe(donneesAvant);
  });
});
