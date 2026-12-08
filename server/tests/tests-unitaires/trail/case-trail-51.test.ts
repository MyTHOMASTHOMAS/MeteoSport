/**
 * CASE-TRAIL-51 — Suggestion par niveau la plus proche du milieu
 * (SPEC-TRAIL-04 AC-8, cas limite 5 ; REQ-010 ; P-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Trois réseaux indépendants ; durées
 * calculées par le moteur (paramètres injectés, pas fournies).
 *
 * Frontière : durée dans plage / VMA / cotation → TRAIL-15 ; aucune
 * trace → TRAIL-17 ; choix par distance → TRAIL-42 ; dénivelé → CALC-02 ;
 * état des sentiers → TRAIL-44.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `suggererTrace` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-044 route-suggestion ; durée via calc
 *   SRV-DOM-033 travel-time — `signature-server-domain.md`)
 * - Types graphe / trace ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_*`, `SENS_PASSAGE_*`, `MODE_RECHERCHE_NIVEAU`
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
const ID_F = "F";
const ID_G = "G";
const ID_H = "H";
const ID_I = "I";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";
const ID_S6 = "S6";
const ID_S7 = "S7";
const ID_S8 = "S8";

/** Échelle de cotation de test (Données). */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_INTERMEDIAIRE = "intermediaire";
const NIVEAU_CONFIRME = "confirme";

/** VMA utilisateur = 10 km/h → palier « débutant » (Données). */
const VMA_UTILISATEUR_KM_H = 10;

/**
 * Paliers VMA de test (Données) : 10 km/h ∈ « débutant ».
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
 * Plages de durée (Données) :
 * - débutant : 1 à 3 h
 * - intermédiaire : 3 à 5 h (niveau demandé)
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

/** Vitesse de test : 5 km/h = 10 km/h × 50 % (Données). */
const POURCENTAGE_ALLURE_VMA = 50;
const VITESSE_TEST_KM_H = 5;

const MILIEU_PLAGE_INTERMEDIAIRE_MIN = 240; // (3 + 5) ÷ 2 = 4 h
const MILIEU_PLAGE_DEBUTANT_MIN = 120; // (1 + 3) ÷ 2 = 2 h — ne doit PAS être utilisé

const NOMBRE_MAXIMAL_CHEMINS_EXPLORES = 100;

const PARAMETRES_SUGGESTION = Object.freeze({
  paliersVma: PALIERS_VMA,
  plagesDureeParNiveau: PLAGES_DUREE_PAR_NIVEAU,
  pourcentageAllureRandonnee: POURCENTAGE_ALLURE_VMA,
  pourcentageAllureTrail: POURCENTAGE_ALLURE_VMA,
});

const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 100 });
const PT_E: Point3d = Object.freeze({ lon: 55.5, lat: -21.1, alt: 100 });
const PT_F: Point3d = Object.freeze({ lon: 55.55, lat: -21.1, alt: 100 });
const PT_G: Point3d = Object.freeze({ lon: 55.6, lat: -21.1, alt: 100 });
const PT_H: Point3d = Object.freeze({ lon: 55.65, lat: -21.1, alt: 100 });
const PT_I: Point3d = Object.freeze({ lon: 55.7, lat: -21.1, alt: 100 });

/** Réseau 1 — S1 16 km facile, S2 19 km difficile, S3 23 km facile. */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 16_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_C,
  longueurM: 19_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_DIFFICILE,
  geometrie: Object.freeze([PT_A, PT_C]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_C]),
});

const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 23_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

/** Réseau 2 — S4 22,5 km, S5 17,5 km (écarts égaux au milieu). */
const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 22_500,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_E]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

const SENTIER_S5: SentierReferentiel = Object.freeze({
  id: ID_S5,
  nom: "S5",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_F,
  longueurM: 17_500,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_F]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_F]),
});

/** Réseau 3 — S6 8 km, S7 10 km, S8 12 km (AR pour entrer dans la plage). */
const SENTIER_S6: SentierReferentiel = Object.freeze({
  id: ID_S6,
  nom: "S6",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_G,
  longueurM: 8_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_G]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_G]),
});

const SENTIER_S7: SentierReferentiel = Object.freeze({
  id: ID_S7,
  nom: "S7",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_H,
  longueurM: 10_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_H]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_H]),
});

const SENTIER_S8: SentierReferentiel = Object.freeze({
  id: ID_S8,
  nom: "S8",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_I,
  longueurM: 12_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_I]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_I]),
});

const JONCTIONS_R1 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
]);

const JONCTIONS_R2 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_E, ...PT_E }),
  Object.freeze({ id: ID_F, ...PT_F }),
]);

const JONCTIONS_R3 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_G, ...PT_G }),
  Object.freeze({ id: ID_H, ...PT_H }),
  Object.freeze({ id: ID_I, ...PT_I }),
]);

/** Durées AS attendues (avant arrondi) — Résultat attendu. */
const DUREE_S1_AS_MIN = 192; // 3 h 12 = 16 / 5
const DUREE_S2_AS_MIN = 228; // 3 h 48 = 19 / 5
const DUREE_S3_AS_MIN = 276; // 4 h 36 = 23 / 5
const DUREE_S4_AS_MIN = 270; // 4 h 30 = 22,5 / 5
const DUREE_S5_AS_MIN = 210; // 3 h 30 = 17,5 / 5
/** Durées AR attendues (total aller + retour). */
const DUREE_S6_AR_MIN = 192; // 3 h 12 = 16 / 5
const DUREE_S7_AR_MIN = 240; // 4 h = 20 / 5
const DUREE_S8_AR_MIN = 288; // 4 h 48 = 24 / 5

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function construireGrapheReseau(
  sentiers: readonly SentierReferentiel[],
  jonctions: readonly { id: string; lon: number; lat: number; alt: number }[],
): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...sentiers],
      jonctions: [...jonctions],
    }),
  );
  expect(graphe, "graphe construit").toBeTruthy();
  return graphe;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDeLaTrace(trace: TraceSuggeree): PassageTrajet[] {
  const o = trace as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages").toBe(true);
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
  if (o.trace != null) {
    expect(
      Array.isArray(o.traces) ? o.traces : [o.trace],
      "une seule trace",
    ).toHaveLength(1);
    return o.trace as TraceSuggeree;
  }
  return resultat as TraceSuggeree;
}

function suggererNiveau(
  graphe: GrapheSentiers,
  options: {
    allerRetour: boolean;
    difficulteMaximale?: string | null;
  },
): TraceSuggeree {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_NIVEAU,
      niveauSouhaite: NIVEAU_INTERMEDIAIRE,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      deniveleAccepteM: null,
      difficulteMaximale:
        options.difficulteMaximale === undefined
          ? null
          : options.difficulteMaximale,
      profil: Object.freeze({ vma: VMA_UTILISATEUR_KM_H }),
      parametres: PARAMETRES_SUGGESTION,
      nombreMaximalCheminsExplores: NOMBRE_MAXIMAL_CHEMINS_EXPLORES,
    }),
  );
  return extraireTraceUnique(resultat);
}

function assertTraceNiveau(
  trace: TraceSuggeree,
  sentierAttendu: string,
  dureeAttendueMin: number,
  libelle: string,
): void {
  expect(idsSentiersAller(trace), `${libelle} : sentier aller`).toEqual([
    sentierAttendu,
  ]);
  const duree = dureeEstimeeMinutes(trace);
  expect(duree, `${libelle} : durée avant arrondi`).toBe(dureeAttendueMin);
  // 3 h 48 (228) ne doit pas devenir 3 h 50 (230)
  expect(duree).not.toBe(230);
  const plage = PLAGES_DUREE_PAR_NIVEAU.find(
    (p) => p.niveau === NIVEAU_INTERMEDIAIRE,
  )!;
  expect(duree).toBeGreaterThanOrEqual(plage.dureeMinMinutes);
  expect(duree).toBeLessThanOrEqual(plage.dureeMaxMinutes);
}

describe("CASE-TRAIL-51 — durée la plus proche du milieu", () => {
  it("test_CASE_TRAIL_51_duree_la_plus_proche_du_milieu", () => {
    // Préconditions calculées à la main (Résultat attendu / Données)
    expect(VITESSE_TEST_KM_H).toBe(
      VMA_UTILISATEUR_KM_H * (POURCENTAGE_ALLURE_VMA / 100),
    );
    expect(MILIEU_PLAGE_INTERMEDIAIRE_MIN).toBe((180 + 300) / 2);
    expect(MILIEU_PLAGE_DEBUTANT_MIN).toBe((60 + 180) / 2);
    // VMA 10 → palier débutant (ne doit pas dicter la plage)
    expect(VMA_UTILISATEUR_KM_H).toBeLessThan(15);

    // Écarts réseau 1 vs milieu 4 h
    expect(Math.abs(DUREE_S1_AS_MIN - MILIEU_PLAGE_INTERMEDIAIRE_MIN)).toBe(48);
    expect(Math.abs(DUREE_S2_AS_MIN - MILIEU_PLAGE_INTERMEDIAIRE_MIN)).toBe(12);
    expect(Math.abs(DUREE_S3_AS_MIN - MILIEU_PLAGE_INTERMEDIAIRE_MIN)).toBe(36);
    // Écarts réseau 2 égaux ; S5 plus court que S4
    expect(Math.abs(DUREE_S4_AS_MIN - MILIEU_PLAGE_INTERMEDIAIRE_MIN)).toBe(30);
    expect(Math.abs(DUREE_S5_AS_MIN - MILIEU_PLAGE_INTERMEDIAIRE_MIN)).toBe(30);
    expect(SENTIER_S5.longueurM).toBeLessThan(SENTIER_S4.longueurM!);
    // Réseau 3 AR : S7 exactement au milieu
    expect(DUREE_S7_AR_MIN).toBe(MILIEU_PLAGE_INTERMEDIAIRE_MIN);

    // Toutes les durées AS réseaux 1–2 dans la plage intermédiaire (avant filtre)
    for (const d of [
      DUREE_S1_AS_MIN,
      DUREE_S2_AS_MIN,
      DUREE_S3_AS_MIN,
      DUREE_S4_AS_MIN,
      DUREE_S5_AS_MIN,
    ]) {
      expect(d).toBeGreaterThanOrEqual(180);
      expect(d).toBeLessThanOrEqual(300);
    }
    // Réseau 3 : seul le total AR entre dans la plage (AS hors plage)
    const dureeAsS6 = (8 / VITESSE_TEST_KM_H) * 60; // 96 min
    const dureeAsS7 = (10 / VITESSE_TEST_KM_H) * 60; // 120 min
    const dureeAsS8 = (12 / VITESSE_TEST_KM_H) * 60; // 144 min
    for (const d of [dureeAsS6, dureeAsS7, dureeAsS8]) {
      expect(d).toBeLessThan(180);
    }
    for (const d of [DUREE_S6_AR_MIN, DUREE_S7_AR_MIN, DUREE_S8_AR_MIN]) {
      expect(d).toBeGreaterThanOrEqual(180);
      expect(d).toBeLessThanOrEqual(300);
    }

    // ------------------------------------------------------------------
    // Demande 1 — réseau 1, AS, sans difficulté max → S2 (3 h 48)
    // ------------------------------------------------------------------
    const graphe1 = construireGrapheReseau(
      [SENTIER_S1, SENTIER_S2, SENTIER_S3],
      JONCTIONS_R1,
    );
    const t1 = suggererNiveau(graphe1, { allerRetour: false });
    assertTraceNiveau(t1, ID_S2, DUREE_S2_AS_MIN, "demande 1");
    // Pas la plus courte (S1) ni la plus longue (S3) ; pas milieu débutant
    expect(idsSentiersAller(t1)).not.toEqual([ID_S1]);
    expect(idsSentiersAller(t1)).not.toEqual([ID_S3]);
    expect(dureeEstimeeMinutes(t1)).not.toBe(DUREE_S1_AS_MIN);
    expect(dureeEstimeeMinutes(t1)).not.toBe(DUREE_S3_AS_MIN);
    expect(dureeEstimeeMinutes(t1)).not.toBe(MILIEU_PLAGE_DEBUTANT_MIN);
    // 3 h 48 exacte, pas arrondie à 3 h 50
    expect(dureeEstimeeMinutes(t1)).toBe(228);
    expect(dureeEstimeeMinutes(t1)).not.toBe(230);

    // ------------------------------------------------------------------
    // Demande 2 — réseau 1, AS, difficulté max « moyen » → S3 (4 h 36)
    // Filtre avant choix : S2 trop difficile ; 36 < 48 → S3 pas S1
    // ------------------------------------------------------------------
    const t2 = suggererNiveau(graphe1, {
      allerRetour: false,
      difficulteMaximale: COTATION_MOYEN,
    });
    assertTraceNiveau(t2, ID_S3, DUREE_S3_AS_MIN, "demande 2");
    expect(idsSentiersAller(t2)).not.toEqual([ID_S2]);
    expect(idsSentiersAller(t2)).not.toEqual([ID_S1]);
    // Choix après filtre : pas S2 même si plus proche du milieu
    expect(dureeEstimeeMinutes(t2)).not.toBe(DUREE_S2_AS_MIN);

    // ------------------------------------------------------------------
    // Demande 3 — réseau 2, AS → S4 (égalité 30 min, P-9 identifiants)
    // ------------------------------------------------------------------
    const graphe2 = construireGrapheReseau(
      [SENTIER_S4, SENTIER_S5],
      JONCTIONS_R2,
    );
    const t3 = suggererNiveau(graphe2, { allerRetour: false });
    assertTraceNiveau(t3, ID_S4, DUREE_S4_AS_MIN, "demande 3");
    // Pas départagé par durée plus courte (S5) ni ordre « plus court »
    expect(idsSentiersAller(t3)).not.toEqual([ID_S5]);
    expect(dureeEstimeeMinutes(t3)).not.toBe(DUREE_S5_AS_MIN);

    // ------------------------------------------------------------------
    // Demande 4 — réseau 3, aller-retour → S7 (4 h, milieu exact)
    // ------------------------------------------------------------------
    const graphe3 = construireGrapheReseau(
      [SENTIER_S6, SENTIER_S7, SENTIER_S8],
      JONCTIONS_R3,
    );
    const t4 = suggererNiveau(graphe3, { allerRetour: true });
    assertTraceNiveau(t4, ID_S7, DUREE_S7_AR_MIN, "demande 4");
    expect(idsSentiersAller(t4)).not.toEqual([ID_S6]);
    expect(idsSentiersAller(t4)).not.toEqual([ID_S8]);
    // Total AR, pas l'aller seul (2 h = milieu débutant)
    expect(dureeEstimeeMinutes(t4)).not.toBe(dureeAsS7);
    expect(dureeEstimeeMinutes(t4)).not.toBe(MILIEU_PLAGE_DEBUTANT_MIN);
    expect(dureeEstimeeMinutes(t4)).toBe(240);

    // ------------------------------------------------------------------
    // Quatre demandes refaites avec sentiers dans l'ordre inverse
    // ------------------------------------------------------------------
    const graphe1Inv = construireGrapheReseau(
      [SENTIER_S3, SENTIER_S2, SENTIER_S1],
      JONCTIONS_R1,
    );
    const graphe2Inv = construireGrapheReseau(
      [SENTIER_S5, SENTIER_S4],
      JONCTIONS_R2,
    );
    const graphe3Inv = construireGrapheReseau(
      [SENTIER_S8, SENTIER_S7, SENTIER_S6],
      JONCTIONS_R3,
    );

    const t1Inv = suggererNiveau(graphe1Inv, { allerRetour: false });
    assertTraceNiveau(t1Inv, ID_S2, DUREE_S2_AS_MIN, "demande 1 inversée");
    expect(idsSentiersAller(t1Inv)).toEqual(idsSentiersAller(t1));

    const t2Inv = suggererNiveau(graphe1Inv, {
      allerRetour: false,
      difficulteMaximale: COTATION_MOYEN,
    });
    assertTraceNiveau(t2Inv, ID_S3, DUREE_S3_AS_MIN, "demande 2 inversée");
    expect(idsSentiersAller(t2Inv)).toEqual(idsSentiersAller(t2));

    const t3Inv = suggererNiveau(graphe2Inv, { allerRetour: false });
    assertTraceNiveau(t3Inv, ID_S4, DUREE_S4_AS_MIN, "demande 3 inversée");
    expect(idsSentiersAller(t3Inv)).toEqual(idsSentiersAller(t3));
    // Ordre inversé ne favorise pas S5 (premier dans l'entrée)
    expect(idsSentiersAller(t3Inv)).not.toEqual([ID_S5]);

    const t4Inv = suggererNiveau(graphe3Inv, { allerRetour: true });
    assertTraceNiveau(t4Inv, ID_S7, DUREE_S7_AR_MIN, "demande 4 inversée");
    expect(idsSentiersAller(t4Inv)).toEqual(idsSentiersAller(t4));
  });
});
