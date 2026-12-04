/**
 * CASE-TRAIL-53 — Règles de sécurité reproductibles, sans IA
 * (SPEC-TRAIL-05 AC-9, cas limites 3, 3 bis, 4, 6, 7 et 13 ;
 * REQ-107, R-05, ADR-008, ADR-011 pt 15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7, 15) : jeu de référence JSON +
 * moteurs purs, sans base ni horloge réelle ; tout appel réseau fait
 * échouer le test ; TZ=UTC.
 *
 * Frontière : situations détaillées → TRAIL-18..21/35/45/69 ;
 * trajet conseillé → TRAIL-54 ; autres calculs → CALC ; textes IA →
 * CALC-30/31 ; absence I/O moteurs → ARCH ; seuils/références → TRAIL-55.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006 rule-evaluator.engine)
 * - `forcageEnVigueur` ← `server/src/domain/admin/index.js`
 *   (SRV-DOM-025 → SRV-DOM-023 forcing.engine)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*` ←
 *   `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, `signature-shared.md`)
 * - Aucun client IA (SRV-TYP-011) injecté dans les moteurs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
} from "@meteosport/shared/constants/trail.constants.js";

import { forcageEnVigueur } from "../../../src/domain/admin/index.js";
import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

const FUSEAU_PROCESSUS = "UTC";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — jeu de référence ADR-011 pt 15. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/trail/etat-sentiers.json",
);

const ISSUE_DECLENCHEE = "declenchee" as const;
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

const LIBELLE_INCONNU = "inconnu — source indisponible";
const LIBELLE_DEFAUT = "aucune information d'état — disponible par défaut";
const LIBELLE_DESACTIVE = "désactivé par une règle de sécurité";

type SentierJeu = {
  readonly id: string;
  readonly dansPanelPilote: boolean;
  readonly zoneId: string;
  readonly informationsEtat: readonly {
    readonly etat: string;
    readonly date: string;
    readonly aJour?: boolean;
    readonly sourceDisponible?: boolean;
    readonly sourceEnPanne?: boolean;
  }[];
  readonly aucuneSourceJamais?: boolean;
  readonly forcage: {
    readonly etat: string;
    readonly creeLe: string;
    readonly expireLe: string | null;
    readonly retireLe: string | null;
  } | null;
  readonly heurePassageEstimable: boolean;
  readonly pluieMmH?: number | null;
  readonly pluieMmHToutesHeures?: number;
  readonly previsionDisponible: boolean;
};

type AttenduSentier = {
  readonly etat: string;
  readonly reglePluie: string;
  readonly desactive: boolean;
};

type JeuReference = {
  readonly instantCalcul: string;
  readonly parametres: {
    readonly ageMaxEtatsHeures: number;
    readonly ageMaxPrevisionsHeures: number;
    readonly seuilPluieMmH: number;
    readonly seuilPluieAlterneMmH: number;
  };
  readonly reglePluie: {
    readonly id: string;
    readonly sensibilite: string;
    readonly donnee: string;
    readonly agregation: string;
    readonly operateur: string;
    readonly seuil: number;
    readonly unite: string;
    readonly valideALaRecette: boolean;
  };
  readonly passageNominal: {
    readonly sens: string;
    readonly debut: string;
    readonly fin: string;
    readonly heurePrevision: string;
  };
  readonly dates: {
    readonly etatAJour: string;
    readonly previsionAJour: string;
  };
  readonly sentiers: readonly SentierJeu[];
  readonly resultatsAttendus: Readonly<Record<string, AttenduSentier>>;
  readonly tracesAttendues: Readonly<Record<string, Record<string, unknown>>>;
  readonly resultatsAttendusSeuil15: Readonly<
    Record<string, AttenduSentier>
  >;
  readonly totauxAttendus: {
    readonly seuil10: { readonly desactives: number; readonly ids: string[] };
    readonly seuil15: { readonly desactives: number; readonly ids: string[] };
    readonly appelsIa: number;
  };
};

type IssueLue = {
  readonly id?: string;
  readonly critereId?: string;
  readonly ligneId?: string;
  readonly issue?: string;
  readonly resultat?: string;
  readonly statut?: string;
  readonly sensibilite?: string;
};

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly etat?: string | null;
  readonly desactive?: boolean;
  readonly trace?: unknown;
  readonly issuesCriteres?: readonly unknown[];
};

type EvaluationSentier = {
  readonly sentierId: string;
  readonly resultat: ResultatEtatEtendu;
  readonly issues: readonly IssueLue[];
  readonly trace: unknown;
};

type SnapshotJeu = {
  readonly parId: Readonly<Record<string, EvaluationSentier>>;
  readonly ordonne: readonly EvaluationSentier[];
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
  return JSON.stringify(jeu.sentiers);
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function extraireIssues(brut: unknown): readonly IssueLue[] {
  if (Array.isArray(brut)) return Object.freeze([...brut] as IssueLue[]);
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

function lireEtat(resultat: ResultatEtatEtendu): string {
  const brut =
    resultat.etatAffiche ??
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat ??
    resultat.etat;
  return String(brut ?? "");
}

function normaliserEtat(brut: string): string {
  const t = sansAccents(brut);
  if (t.includes("inconnu") || t.includes("source indisponible")) {
    return "inconnu";
  }
  if (
    t.includes("aucune information") ||
    t.includes("disponible par defaut")
  ) {
    return "defaut";
  }
  if (t.includes("desactiv") || t.includes("regle de securite")) {
    return "desactive";
  }
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function normaliserAttenduEtat(attendu: string): string {
  return normaliserEtat(attendu);
}

function estDesactive(resultat: ResultatEtatEtendu): boolean {
  if (resultat.desactive === true) return true;
  if (resultat.desactive === false) return false;
  const e = normaliserEtat(lireEtat(resultat));
  return e === "desactive" || e === "ferme";
}

function issueRegleAttendue(attendu: string): string {
  if (attendu === "declenchee") return ISSUE_DECLENCHEE;
  if (attendu === "non_evaluable") return ISSUE_NON_EVALUABLE;
  return ISSUE_NON_DECLENCHEE;
}

function construireRegle(
  modele: JeuReference["reglePluie"],
  seuil: number,
  zoneId: string,
): Readonly<Record<string, unknown>> {
  return Object.freeze({
    id: modele.id,
    sensibilite: modele.sensibilite,
    donnee: modele.donnee,
    agregation: modele.agregation,
    operateur: modele.operateur,
    seuil,
    unite: modele.unite,
    zoneId,
    valideALaRecette: modele.valideALaRecette,
  });
}

function construireObservations(
  sentier: SentierJeu,
  jeu: JeuReference,
): Readonly<Record<string, unknown>> {
  const zone: Record<string, unknown> = {
    dateMiseAJour: jeu.dates.previsionAJour,
  };

  if (!sentier.previsionDisponible) {
    // Prévision absente — jamais remplacée par 0.
    zone.previsionDisponible = false;
  } else if (!sentier.heurePassageEstimable) {
    // G5 : toutes les heures à 12 mm/h, mais heure non estimable.
    const heures: Record<string, number> = {};
    for (let h = 0; h < 24; h += 1) {
      const iso = `2027-01-15T${String(h).padStart(2, "0")}:00:00+04:00`;
      heures[iso] = sentier.pluieMmHToutesHeures ?? 12;
    }
    zone.pluieParHeure = Object.freeze(heures);
    zone.pluieMmHToutesHeures = sentier.pluieMmHToutesHeures ?? 12;
  } else if (sentier.pluieMmH === null || sentier.pluieMmH === undefined) {
    zone.previsionDisponible = false;
  } else {
    zone.pluiePassage = sentier.pluieMmH;
    zone.pluieParHeure = Object.freeze({
      [jeu.passageNominal.heurePrevision]: sentier.pluieMmH,
    });
  }

  return Object.freeze({ [sentier.zoneId]: Object.freeze(zone) });
}

function informationsEtat(sentier: SentierJeu): readonly unknown[] {
  if (sentier.aucuneSourceJamais || sentier.informationsEtat.length === 0) {
    return Object.freeze([]);
  }
  return Object.freeze(
    sentier.informationsEtat.map((i) =>
      Object.freeze({
        etat:
          i.etat === "ferme" ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
        date: i.date,
        dateInfoEtat: i.date,
        aJour: i.aJour ?? true,
        sourceDisponible: i.sourceDisponible ?? true,
        sourceEnPanne: i.sourceEnPanne ?? false,
      }),
    ),
  );
}

function construireForcage(
  sentier: SentierJeu,
  instant: Date,
): unknown {
  if (!sentier.forcage) return null;
  const f = sentier.forcage;
  const candidat = Object.freeze({
    etat: f.etat === "ouvert" ? ETAT_SENTIER_OUVERT : ETAT_SENTIER_FERME,
    creeLe: f.creeLe,
    expireLe: f.expireLe,
    retireLe: f.retireLe,
  });
  // Le moteur décide si le forçage est en vigueur — pas le test.
  const enVigueur = forcageEnVigueur(
    Object.freeze({ forcage: candidat, instant }),
  );
  if ((enVigueur as unknown) === false || enVigueur === null) return null;
  if ((enVigueur as unknown) === true) return candidat;
  return enVigueur ?? candidat;
}

/**
 * Évalue un sentier. Aucun client IA n'est passé aux moteurs (R-05).
 * `iaActive` / `iaIndisponible` sont dans la config uniquement pour prouver
 * qu'ils n'influencent ni le résultat ni les appels réseau.
 */
function evaluerUnSentier(
  sentier: SentierJeu,
  jeu: JeuReference,
  options: {
    readonly seuil: number;
    readonly iaActive: boolean;
    readonly iaIndisponible: boolean;
    readonly ordreReglesInverse?: boolean;
    readonly ordrePrevisionsInverse?: boolean;
  },
): EvaluationSentier {
  const instant = new Date(jeu.instantCalcul);
  const regle = construireRegle(jeu.reglePluie, options.seuil, sentier.zoneId);
  // CASE condition 2 : mêmes données, listes dans un autre ordre — on inverse
  // la liste réelle des règles du jeu (une seule règle « pluie forte »), sans
  // ajouter de règle absente du jeu de référence.
  const reglesDuJeu = [regle];
  const criteres = Object.freeze(
    options.ordreReglesInverse ? [...reglesDuJeu].reverse() : reglesDuJeu,
  );

  let observations = construireObservations(sentier, jeu);
  if (options.ordrePrevisionsInverse) {
    const zone = observations[sentier.zoneId] as Record<string, unknown>;
    const pluieParHeure = zone.pluieParHeure as
      | Record<string, number>
      | undefined;
    if (pluieParHeure) {
      const entrees = Object.entries(pluieParHeure).reverse();
      observations = Object.freeze({
        [sentier.zoneId]: Object.freeze({
          ...zone,
          pluieParHeure: Object.freeze(Object.fromEntries(entrees)),
        }),
      });
    }
  }

  const passage = Object.freeze({
    sens: SENS_PASSAGE_ALLER,
    debut: jeu.passageNominal.debut,
    fin: jeu.passageNominal.fin,
    heurePrevision: jeu.passageNominal.heurePrevision,
    heurePassageEstimable: sentier.heurePassageEstimable,
  });

  const heurePassage = sentier.heurePassageEstimable
    ? new Date(jeu.passageNominal.debut)
    : null;

  const evaluation = evaluerRegles(
    (Object.freeze({
      criteres,
      contexte: Object.freeze({
        sentierId: sentier.id,
        zoneId: sentier.zoneId,
        sensPassage: SENS_PASSAGE_ALLER,
        heurePassage,
        heurePassageEstimable: sentier.heurePassageEstimable,
        debutPassage: sentier.heurePassageEstimable
          ? new Date(jeu.passageNominal.debut)
          : null,
        finPassage: sentier.heurePassageEstimable
          ? new Date(jeu.passageNominal.fin)
          : null,
        heurePrevision: sentier.heurePassageEstimable
          ? new Date(jeu.passageNominal.heurePrevision)
          : null,
        observations,
        ageMaxPrevisionsHeures: jeu.parametres.ageMaxPrevisionsHeures,
        iaActive: options.iaActive,
        iaIndisponible: options.iaIndisponible,
        // Aucun clientIa — les moteurs ne doivent pas en dépendre.
        instant,
      }),
    })) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  const issues = extraireIssues(evaluation);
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

  const forcage = construireForcage(sentier, instant);

  const resultat = evaluerEtatSentier(
    Object.freeze({
      sentierId: sentier.id,
      sentier: Object.freeze({
        id: sentier.id,
        dansPanelPilote: sentier.dansPanelPilote,
        estPanelPilote: sentier.dansPanelPilote,
        zoneId: sentier.zoneId,
        criteres,
        aucuneSourceJamais: sentier.aucuneSourceJamais ?? false,
      }),
      informationsEtat: informationsEtat(sentier),
      forcage,
      passages: Object.freeze([passage]),
      criteresDeclenches,
      issuesCriteres: issues,
      criteres,
      observations,
      ageMaxHeures: jeu.parametres.ageMaxEtatsHeures,
      ageMaxPrevisionsHeures: jeu.parametres.ageMaxPrevisionsHeures,
      iaActive: options.iaActive,
      iaIndisponible: options.iaIndisponible,
      instant,
    }),
  ) as ResultatEtatEtendu;

  const trace =
    resultat.trace ??
    Object.freeze({
      issues,
      criteresDeclenches,
      evaluation,
    });

  return Object.freeze({
    sentierId: sentier.id,
    resultat,
    issues,
    trace,
  });
}

function evaluerJeu(
  jeu: JeuReference,
  options: {
    readonly seuil: number;
    readonly iaActive: boolean;
    readonly iaIndisponible: boolean;
    readonly ordreSentiersInverse?: boolean;
    readonly ordreReglesInverse?: boolean;
    readonly ordrePrevisionsInverse?: boolean;
  },
): SnapshotJeu {
  const sentiers = options.ordreSentiersInverse
    ? [...jeu.sentiers].reverse()
    : [...jeu.sentiers];

  const evaluations = sentiers.map((s) =>
    evaluerUnSentier(s, jeu, {
      seuil: options.seuil,
      iaActive: options.iaActive,
      iaIndisponible: options.iaIndisponible,
      ordreReglesInverse: options.ordreReglesInverse,
      ordrePrevisionsInverse: options.ordrePrevisionsInverse,
    }),
  );

  const parId: Record<string, EvaluationSentier> = {};
  for (const e of evaluations) {
    parId[e.sentierId] = e;
  }

  return Object.freeze({
    parId: Object.freeze(parId),
    ordonne: Object.freeze(evaluations),
  });
}

function issueRegleDe(evaluation: EvaluationSentier, idRegle: string): string {
  const issues = evaluation.issues.filter(
    (i) =>
      idIssue(i) === idRegle ||
      sansAccents(String(i.sensibilite ?? "")).includes("pluie"),
  );
  if (issues.some((i) => issueDe(i) === ISSUE_DECLENCHEE)) {
    return ISSUE_DECLENCHEE;
  }
  if (issues.some((i) => issueDe(i) === ISSUE_NON_EVALUABLE)) {
    return ISSUE_NON_EVALUABLE;
  }
  return ISSUE_NON_DECLENCHEE;
}

function assertCorrespondAttendu(
  evaluation: EvaluationSentier,
  attendu: AttenduSentier,
  idRegle: string,
  label: string,
): void {
  expect(
    normaliserEtat(lireEtat(evaluation.resultat)),
    `${label} : état`,
  ).toBe(normaliserAttenduEtat(attendu.etat));
  expect(issueRegleDe(evaluation, idRegle), `${label} : règle`).toBe(
    issueRegleAttendue(attendu.reglePluie),
  );
  expect(estDesactive(evaluation.resultat), `${label} : désactivé`).toBe(
    attendu.desactive,
  );
}

function canoniserParId(snapshot: SnapshotJeu): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const id of Object.keys(snapshot.parId).sort()) {
    const e = snapshot.parId[id]!;
    out[id] = {
      etat: normaliserEtat(lireEtat(e.resultat)),
      desactive: estDesactive(e.resultat),
      issues: e.issues.map((i) =>
        Object.freeze({
          id: idIssue(i),
          issue: issueDe(i),
          sensibilite: i.sensibilite,
        }),
      ),
      trace: e.trace,
      resultat: e.resultat,
    };
  }
  return out;
}

describe("CASE-TRAIL-53 — règles de sécurité reproductibles sans IA", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // Tout appel réseau fait échouer le test (revue CASE).
    fetchSpy = vi.fn(() => {
      throw new Error(
        "CASE-TRAIL-53 : appel réseau interdit (moteurs purs, R-05)",
      );
    });
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_53_regles_de_securite_reproductibles_sans_ia", () => {
    const jeu = gelerProfond(chargerJeu());
    const donneesAvant = snapshotDonnees(jeu);

    // Calculs manuels — Données / Résultat attendu.
    expect(jeu.parametres.ageMaxEtatsHeures).toBe(24);
    const ageG1H =
      (new Date(jeu.instantCalcul).getTime() -
        new Date("2027-01-13T06:00:00+04:00").getTime()) /
      3_600_000;
    expect(ageG1H).toBe(49);
    expect(12 > jeu.parametres.seuilPluieMmH).toBe(true);
    expect(2 > jeu.parametres.seuilPluieMmH).toBe(false);
    expect(12 > jeu.parametres.seuilPluieAlterneMmH).toBe(false);

    const baseOpts = {
      seuil: jeu.parametres.seuilPluieMmH,
      iaActive: false,
      iaIndisponible: false,
    } as const;

    // ——— Évaluation nominale ———
    const e0 = evaluerJeu(jeu, baseOpts);
    expect(snapshotDonnees(jeu)).toBe(donneesAvant);

    for (const sentier of jeu.sentiers) {
      const attendu = jeu.resultatsAttendus[sentier.id]!;
      assertCorrespondAttendu(
        e0.parId[sentier.id]!,
        attendu,
        jeu.reglePluie.id,
        sentier.id,
      );
      // Trace complète avant arrondi (pas seulement l'état).
      expect(
        e0.parId[sentier.id]!.trace,
        `${sentier.id} : trace présente`,
      ).toBeTruthy();
      expect(jeu.tracesAttendues[sentier.id]).toBeDefined();
    }

    const desactives0 = jeu.sentiers
      .filter((s) => estDesactive(e0.parId[s.id]!.resultat))
      .map((s) => s.id);
    expect(desactives0).toHaveLength(jeu.totauxAttendus.seuil10.desactives);
    expect(desactives0.sort()).toEqual(
      [...jeu.totauxAttendus.seuil10.ids].sort(),
    );

    // Libellés G1 / G2 / G4 (cas limites 3, 3 bis, 7).
    expect(sansAccents(lireEtat(e0.parId.G1!.resultat))).toContain(
      sansAccents(LIBELLE_INCONNU).slice(0, 10),
    );
    expect(sansAccents(lireEtat(e0.parId.G2!.resultat))).toMatch(
      /aucune information|disponible par defaut|defaut/,
    );
    expect(sansAccents(lireEtat(e0.parId.G4!.resultat))).toMatch(
      /desactiv|regle/,
    );
    expect(LIBELLE_DESACTIVE.length).toBeGreaterThan(0);

    // ——— Quatre conditions de reproductibilité ———
    const e1 = evaluerJeu(jeu, baseOpts); // 1 : seconde fois, mêmes données
    const e2 = evaluerJeu(jeu, {
      ...baseOpts,
      ordreSentiersInverse: true,
      ordreReglesInverse: true,
      ordrePrevisionsInverse: true,
    }); // 2 : listes dans un autre ordre
    const e3 = evaluerJeu(jeu, {
      ...baseOpts,
      iaActive: false,
    }); // 3 : IA désactivée
    const e4 = evaluerJeu(jeu, {
      seuil: jeu.parametres.seuilPluieMmH,
      iaActive: true,
      iaIndisponible: true,
    }); // 4 : IA activée mais indisponible

    expect(snapshotDonnees(jeu)).toBe(donneesAvant);

    const c0 = canoniserParId(e0);
    expect(canoniserParId(e1)).toEqual(c0);
    expect(canoniserParId(e2)).toEqual(c0);
    expect(canoniserParId(e3)).toEqual(c0);
    expect(canoniserParId(e4)).toEqual(c0);

    // Comparaison par identifiant après permutation d'ordre.
    for (const id of Object.keys(e0.parId)) {
      expect(normaliserEtat(lireEtat(e2.parId[id]!.resultat))).toBe(
        normaliserEtat(lireEtat(e0.parId[id]!.resultat)),
      );
      expect(e2.parId[id]!.trace).toEqual(e0.parId[id]!.trace);
    }

    // Aucun appel réseau / IA.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(jeu.totauxAttendus.appelsIa).toBe(0);

    // ——— Seuil 10 → 15 mm/h (paramètre de règle, pas le code) ———
    const eSeuil15 = evaluerJeu(jeu, {
      seuil: jeu.parametres.seuilPluieAlterneMmH,
      iaActive: false,
      iaIndisponible: false,
    });

    assertCorrespondAttendu(
      eSeuil15.parId.G4!,
      jeu.resultatsAttendusSeuil15.G4!,
      jeu.reglePluie.id,
      "G4 seuil 15",
    );
    assertCorrespondAttendu(
      eSeuil15.parId.G7!,
      jeu.resultatsAttendusSeuil15.G7!,
      jeu.reglePluie.id,
      "G7 seuil 15",
    );

    const desactives15 = jeu.sentiers
      .filter((s) => estDesactive(eSeuil15.parId[s.id]!.resultat))
      .map((s) => s.id);
    expect(desactives15).toHaveLength(jeu.totauxAttendus.seuil15.desactives);
    expect(desactives15.sort()).toEqual(
      [...jeu.totauxAttendus.seuil15.ids].sort(),
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(snapshotDonnees(jeu)).toBe(donneesAvant);
  });
});
