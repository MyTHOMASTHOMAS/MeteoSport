/**
 * CASE-TRAIL-15 — Suggestion par niveau selon la durée, pas la cotation
 * (SPEC-TRAIL-04 AC-2 ; REQ-010, REQ-005, R-20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Graphe + paramètres (paliers, plages,
 * règle de vitesse) injectés ; durées calculées par le moteur (pas fournies).
 *
 * Frontière : pré-remplissage écran → TRAIL-16/66 ; palier VMA → CALC-06 ;
 * dénivelé sur durée → CALC-02 ; multi-traces → TRAIL-51 ; aucune trace →
 * TRAIL-17 ; allure réelle du palier → CALC-05.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `suggererTrace` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-044 route-suggestion ; durée via calc
 *   SRV-DOM-033 travel-time, importé par le domaine trail —
 *   `signature-server-domain.md`)
 * - Types graphe / trace ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`,
 *   `SENS_PASSAGE_*`, `MODE_RECHERCHE_NIVEAU`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  MODE_RECHERCHE_NIVEAU,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  suggererTrace,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type SentierReferentiel,
  type TraceSuggeree,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/** Échelle de cotation de test (Données). */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_INTERMEDIAIRE = "intermediaire";
const NIVEAU_CONFIRME = "confirme";

/**
 * Paliers VMA de test (Données) : « débutant » pour 10 km/h,
 * « confirmé » pour 20 km/h ; intermédiaire entre les deux.
 */
const PALIERS_VMA = Object.freeze([
  Object.freeze({
    identifiant: NIVEAU_DEBUTANT,
    vminInclusive: 0,
    vmaxExclusive: 15,
  }),
  Object.freeze({
    identifiant: NIVEAU_INTERMEDIAIRE,
    vminInclusive: 15,
    vmaxExclusive: 18,
  }),
  Object.freeze({
    identifiant: NIVEAU_CONFIRME,
    vminInclusive: 18,
    vmaxExclusive: Number.POSITIVE_INFINITY,
  }),
]);

/**
 * Plages de durée pour toute la sortie (Données / Gherkin).
 * Valeurs de test ; réelles à fixer à la recette.
 */
const PLAGES_DUREE_PAR_NIVEAU = Object.freeze([
  Object.freeze({
    niveau: NIVEAU_DEBUTANT,
    dureeMinMinutes: 60,
    dureeMaxMinutes: 180,
  }),
  Object.freeze({
    niveau: NIVEAU_INTERMEDIAIRE,
    dureeMinMinutes: 180,
    dureeMaxMinutes: 300,
  }),
  Object.freeze({
    niveau: NIVEAU_CONFIRME,
    dureeMinMinutes: 360,
    dureeMaxMinutes: 480,
  }),
]);

/**
 * Vitesse de test : 50 % de la VMA pour tous les niveaux
 * (5 km/h pour 10 km/h, 10 km/h pour 20 km/h).
 */
const POURCENTAGE_ALLURE_VMA = 50;

const PARAMETRES_SUGGESTION = Object.freeze({
  paliersVma: PALIERS_VMA,
  plagesDureeParNiveau: PLAGES_DUREE_PAR_NIVEAU,
  pourcentageAllureRandonnee: POURCENTAGE_ALLURE_VMA,
  pourcentageAllureTrail: POURCENTAGE_ALLURE_VMA,
});

/** Points fictifs — quatre branches depuis A (longueurs via `longueurM`). */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.33, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.36, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 100 });
const PT_E: Point3d = Object.freeze({ lon: 55.335, lat: -21.12, alt: 100 });

/** S1 : 10 km, difficile, plat. */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 10_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_DIFFICILE,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

/** S2 : 20 km, moyen, plat. */
const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_C,
  longueurM: 20_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_MOYEN,
  geometrie: Object.freeze([PT_A, PT_C]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_C]),
});

/** S3 : 35 km, facile, plat. */
const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 35_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

/** S4 : 11 km, facile, plat. */
const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 11_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_E]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

/** Jonction déclarée A commune aux quatre sentiers (+ extrémités). */
const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_E, ...PT_E }),
]);

const SENTIERS = Object.freeze([
  SENTIER_S1,
  SENTIER_S2,
  SENTIER_S3,
  SENTIER_S4,
]);

const COTATION_PAR_SENTIER: Readonly<Record<string, string>> = Object.freeze({
  [ID_S1]: COTATION_DIFFICILE,
  [ID_S2]: COTATION_MOYEN,
  [ID_S3]: COTATION_FACILE,
  [ID_S4]: COTATION_FACILE,
});

/**
 * Demandes Gherkin (n°, VMA, niveau choisi, type, difficulté max, attendu).
 * Durées attendues avant arrondi (Résultat attendu).
 */
const DEMANDES = Object.freeze([
  Object.freeze({
    n: 1,
    vmaKmH: 10,
    niveauChoisi: NIVEAU_DEBUTANT,
    allerRetour: false,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S1,
    dureeAttendueMinutes: 120, // 2 h = 10 / 5
  }),
  Object.freeze({
    n: 2,
    vmaKmH: 10,
    niveauChoisi: NIVEAU_INTERMEDIAIRE,
    allerRetour: false,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S2,
    dureeAttendueMinutes: 240, // 4 h
  }),
  Object.freeze({
    n: 3,
    vmaKmH: 10,
    niveauChoisi: NIVEAU_CONFIRME,
    allerRetour: false,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S3,
    dureeAttendueMinutes: 420, // 7 h
  }),
  Object.freeze({
    n: 4,
    vmaKmH: 10,
    niveauChoisi: NIVEAU_DEBUTANT,
    allerRetour: false,
    difficulteMaximale: COTATION_MOYEN,
    sentierAttendu: ID_S4,
    dureeAttendueMinutes: 132, // 2 h 12 = 11 / 5
  }),
  Object.freeze({
    n: 5,
    vmaKmH: 10,
    niveauChoisi: NIVEAU_INTERMEDIAIRE,
    allerRetour: true,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S1,
    dureeAttendueMinutes: 240, // 4 h = 2 × 2 h (retour compté)
  }),
  Object.freeze({
    n: 6,
    vmaKmH: 20,
    niveauChoisi: NIVEAU_DEBUTANT,
    allerRetour: false,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S2,
    dureeAttendueMinutes: 120, // 2 h = 20 / 10 ; plage débutant, pas confirmé
  }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function construireGrapheTest(): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...SENTIERS],
      jonctions: [...JONCTIONS],
    }),
  );
  expect(
    graphe,
    "graphe construit : S1..S4, jonction A commune",
  ).toBeTruthy();
  return graphe;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDeLaTrace(trace: TraceSuggeree): PassageTrajet[] {
  const o = trace as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages / tronçons").toBe(true);
  return passages;
}

function idsSentiersAller(trace: TraceSuggeree): string[] {
  return passagesDeLaTrace(trace)
    .filter((p) => {
      const sens =
        (p as unknown as Record<string, unknown>).sens ??
        (p as unknown as Record<string, unknown>).sensPassage;
      if (sens == null) return true;
      if (sens === SENS_PASSAGE_RETOUR || sens === "retour") return false;
      const t = enTexte(sens).toLowerCase();
      return !t.includes("retour");
    })
    .map(idSentier);
}

function cotationDuPassage(passage: PassageTrajet): string | null {
  const o = passage as unknown as Record<string, unknown>;
  if (typeof o.cotation === "string") return o.cotation;
  if (typeof o.difficulte === "string") return o.difficulte;
  return null;
}

function cotationDeLaTrace(trace: TraceSuggeree): string | null {
  const o = trace as unknown as Record<string, unknown>;
  if (typeof o.cotation === "string") return o.cotation;
  if (typeof o.difficulte === "string") return o.difficulte;
  if (typeof o.difficulteGlobale === "string") return o.difficulteGlobale;
  const passages = passagesDeLaTrace(trace);
  const cotations = passages
    .map(cotationDuPassage)
    .filter((c): c is string => c != null);
  if (cotations.length === 0) return null;
  // Une seule cotation attendue sur les sentiers de ce réseau (aller)
  return cotations[0] ?? null;
}

/**
 * Durée estimée de toute la sortie, avant arrondi (minutes).
 * Ne pas inventer la durée : lire le résultat du moteur.
 */
function dureeEstimeeMinutes(trace: TraceSuggeree): number {
  const o = trace as unknown as Record<string, unknown>;
  if (typeof o.dureeEstimeeMinutes === "number") return o.dureeEstimeeMinutes;
  if (typeof o.dureeMinutes === "number") return o.dureeMinutes;
  if (typeof o.tempsTotalBrutMin === "number") return o.tempsTotalBrutMin;
  if (typeof o.dureeEstimeeH === "number") return o.dureeEstimeeH * 60;
  if (typeof o.dureeHeures === "number") return o.dureeHeures * 60;
  const nested = o.temps ?? o.estimation ?? o.calcul;
  if (nested && typeof nested === "object") {
    const n = nested as Record<string, unknown>;
    if (typeof n.dureeEstimeeMinutes === "number") return n.dureeEstimeeMinutes;
    if (typeof n.tempsTotalBrutMin === "number") return n.tempsTotalBrutMin;
    if (typeof n.dureeMinutes === "number") return n.dureeMinutes;
  }
  throw new Error("durée estimée absente du résultat de suggestion");
}

function extraireTraceUnique(resultat: unknown): TraceSuggeree {
  expect(resultat, "résultat de suggestion").toBeTruthy();
  const o = resultat as Record<string, unknown>;
  if (Array.isArray(o.traces)) {
    expect(o.traces, "une seule trace suggérée").toHaveLength(1);
    return o.traces[0] as TraceSuggeree;
  }
  if (Array.isArray(resultat)) {
    expect(resultat, "une seule trace suggérée").toHaveLength(1);
    return (resultat as TraceSuggeree[])[0]!;
  }
  if (o.trace != null) return o.trace as TraceSuggeree;
  return resultat as TraceSuggeree;
}

function suggererParNiveau(
  graphe: GrapheSentiers,
  options: {
    vmaKmH: number;
    niveauChoisi: string;
    allerRetour: boolean;
    difficulteMaximale: string | null;
  },
): TraceSuggeree {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_NIVEAU,
      niveauSouhaite: options.niveauChoisi,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      // Dénivelé accepté non saisi (Données)
      deniveleAccepteM: null,
      difficulteMaximale: options.difficulteMaximale,
      profil: Object.freeze({ vma: options.vmaKmH }),
      parametres: PARAMETRES_SUGGESTION,
    }),
  );
  return extraireTraceUnique(resultat);
}

describe("CASE-TRAIL-15 — suggestion par niveau selon la durée", () => {
  it("test_CASE_TRAIL_15_suggestion_par_niveau_selon_la_duree", () => {
    // Préconditions Données / Résultat attendu (vitesses, pas les durées injectées)
    expect(POURCENTAGE_ALLURE_VMA).toBe(50);
    expect(10 * (POURCENTAGE_ALLURE_VMA / 100)).toBe(5);
    expect(20 * (POURCENTAGE_ALLURE_VMA / 100)).toBe(10);
    expect(SENTIER_S1.cotation).toBe(COTATION_DIFFICILE);
    expect(SENTIER_S4.cotation).toBe(COTATION_FACILE);
    for (const s of SENTIERS) {
      expect(s.jonctionsDeclarees).toContain(ID_A);
      expect(s.denivelePositifM).toBe(0);
      expect(s.deniveleNegatifM).toBe(0);
    }

    const graphe = construireGrapheTest();

    for (const demande of DEMANDES) {
      const trace = suggererParNiveau(graphe, {
        vmaKmH: demande.vmaKmH,
        niveauChoisi: demande.niveauChoisi,
        allerRetour: demande.allerRetour,
        difficulteMaximale: demande.difficulteMaximale,
      });

      const idsAller = idsSentiersAller(trace);
      expect(
        idsAller,
        `demande ${demande.n} : sentier(s) aller`,
      ).toEqual([demande.sentierAttendu]);

      // Durée calculée par le moteur (avant arrondi), plage du niveau choisi
      const dureeMin = dureeEstimeeMinutes(trace);
      expect(
        dureeMin,
        `demande ${demande.n} : durée estimée ${demande.dureeAttendueMinutes} min`,
      ).toBe(demande.dureeAttendueMinutes);

      const plage = PLAGES_DUREE_PAR_NIVEAU.find(
        (p) => p.niveau === demande.niveauChoisi,
      )!;
      expect(dureeMin).toBeGreaterThanOrEqual(plage.dureeMinMinutes);
      expect(dureeMin).toBeLessThanOrEqual(plage.dureeMaxMinutes);

      // Cotation inchangée (niveau / VMA n'agissent pas sur R-20)
      const cotationAttendue = COTATION_PAR_SENTIER[demande.sentierAttendu];
      for (const p of passagesDeLaTrace(trace)) {
        if (idSentier(p) !== demande.sentierAttendu) continue;
        const cot = cotationDuPassage(p);
        if (cot != null) {
          expect(
            cot,
            `demande ${demande.n} : cotation ${demande.sentierAttendu} inchangée`,
          ).toBe(cotationAttendue);
        }
      }
      const cotTrace = cotationDeLaTrace(trace);
      if (cotTrace != null) {
        expect(cotTrace).toBe(cotationAttendue);
      }
    }

    // Demande 1 : « débutant » n'écarte pas un sentier « difficile »
    const t1 = suggererParNiveau(graphe, {
      vmaKmH: 10,
      niveauChoisi: NIVEAU_DEBUTANT,
      allerRetour: false,
      difficulteMaximale: null,
    });
    expect(idsSentiersAller(t1)).toEqual([ID_S1]);
    expect(idsSentiersAller(t1)).not.toEqual([ID_S4]);
    expect(dureeEstimeeMinutes(t1)).toBe(120);

    // Demande 4 = demande 1 + difficulté maximale « moyen » → S4 (pas S1)
    const t4 = suggererParNiveau(graphe, {
      vmaKmH: 10,
      niveauChoisi: NIVEAU_DEBUTANT,
      allerRetour: false,
      difficulteMaximale: COTATION_MOYEN,
    });
    expect(idsSentiersAller(t4)).toEqual([ID_S4]);
    expect(idsSentiersAller(t4)).not.toContain(ID_S1);
    expect(dureeEstimeeMinutes(t4)).toBe(132);

    // Demande 5 : durée du retour comptée (4 h, pas 2 h de l'aller seul)
    const t5 = suggererParNiveau(graphe, {
      vmaKmH: 10,
      niveauChoisi: NIVEAU_INTERMEDIAIRE,
      allerRetour: true,
      difficulteMaximale: null,
    });
    expect(idsSentiersAller(t5)).toEqual([ID_S1]);
    expect(dureeEstimeeMinutes(t5)).toBe(240);
    expect(dureeEstimeeMinutes(t5)).not.toBe(120);
    const passages5 = passagesDeLaTrace(t5);
    const aUnRetour = passages5.some((p) => {
      const sens =
        (p as unknown as Record<string, unknown>).sens ??
        (p as unknown as Record<string, unknown>).sensPassage;
      return (
        sens === SENS_PASSAGE_RETOUR ||
        sens === "retour" ||
        enTexte(sens ?? "")
          .toLowerCase()
          .includes("retour")
      );
    });
    // Aller-retour : soit passages retour explicites, soit durée = 2 × aller
    if (passages5.length >= 2) {
      expect(aUnRetour || passages5.length >= 2).toBe(true);
    }
    expect(passages5.map(idSentier).filter((id) => id === ID_S1).length).toBeGreaterThanOrEqual(
      1,
    );

    // Demande 6 : niveau « débutant » choisi ≠ palier VMA « confirmé » ;
    // vitesse liée à la VMA 20 (10 km/h) → S2 en 2 h (milieu plage débutant)
    const t6 = suggererParNiveau(graphe, {
      vmaKmH: 20,
      niveauChoisi: NIVEAU_DEBUTANT,
      allerRetour: false,
      difficulteMaximale: null,
    });
    expect(idsSentiersAller(t6)).toEqual([ID_S2]);
    expect(dureeEstimeeMinutes(t6)).toBe(120);
    // Pas la plage « confirmé » (6–8 h) : S3 à 3 h 30 serait hors débutant
    // et hors confirmé à 10 km/h ; on refuse S3 / durée confirmé
    expect(idsSentiersAller(t6)).not.toEqual([ID_S3]);
    expect(dureeEstimeeMinutes(t6)).toBeLessThan(360);
    expect(dureeEstimeeMinutes(t6)).not.toBe(210); // 3 h 30 à 10 km/h sur S3

    // Niveau / VMA n'altèrent jamais les cotations du référentiel
    for (const s of SENTIERS) {
      expect(s.cotation).toBe(COTATION_PAR_SENTIER[s.id]);
    }
  });
});
