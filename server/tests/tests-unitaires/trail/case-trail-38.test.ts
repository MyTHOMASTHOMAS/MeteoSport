/**
 * CASE-TRAIL-38 — Toutes les contraintes bloquantes indiquées
 * (SPEC-TRAIL-03 AC-4, cas limite 1 ; P-3, P-4, P-5 ; REQ-003).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Quatre réseaux + S9 ; hors référentiel.
 *
 * Frontière : dénivelé seul → TRAIL-11 ; difficulté seule → TRAIL-40 ;
 * non reliés → TRAIL-12 ; un seul point hors réf. → TRAIL-39 ;
 * affichage → TRAIL-65.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`, `rattacherPoint`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → 040/041/042/043 ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_PARCOURS_PROCHE`,
 *   `CONTRAINTE_DENIVELE_ACCEPTE`, `CONTRAINTE_DIFFICULTE_MAXIMALE`,
 *   `CONTRAINTE_DEPART_HORS_REFERENTIEL`, `CONTRAINTE_ARRIVEE_HORS_REFERENTIEL`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  identifierContraintesBloquantes,
  rattacherPoint,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type ResultatContraintesBloquantes,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";

const ID_A = "A";
const ID_B = "B";
const ID_N = "N";
const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S9 = "S9";

const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const DENIVELE_ACCEPTE_M = 1_000;
const DISTANCE_MAX_RATTACHEMENT_M = 200;
const OFFSET_HORS_REF_M = 1_000;
const M_PAR_DEG_LAT = 111_000;

const LONGUEUR_S1_M = 6_000;
const LONGUEUR_S2_M = 8_000;
const LONGUEUR_S9_M = 5_000;

const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.46, lat: -21.1, alt: 200 });
const PT_N: Point3d = Object.freeze({ lon: 55.4, lat: -21.14, alt: 200 });

/** Départ / arrivée hors référentiel : chacun à 1 km du sentier le plus proche. */
const DELTA_LAT_1KM = OFFSET_HORS_REF_M / M_PAR_DEG_LAT;
const DEPART_HORS: Point3d = Object.freeze({
  lon: PT_A.lon,
  lat: PT_A.lat + DELTA_LAT_1KM,
  alt: PT_A.alt,
});
const ARRIVEE_HORS: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat - DELTA_LAT_1KM,
  alt: PT_B.alt,
});

type DefSentier = {
  id: string;
  vers: string;
  longueurM: number;
  denivelePositifM: number;
  cotation: string;
  geometrie: readonly Point3d[];
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function sentier(def: DefSentier): SentierReferentiel {
  return Object.freeze({
    id: def.id,
    nom: def.id,
    jonctionDepartId: ID_A,
    jonctionArriveeId: def.vers,
    longueurM: def.longueurM,
    denivelePositifM: def.denivelePositifM,
    deniveleNegatifM: 0,
    cotation: def.cotation,
    geometrie: Object.freeze([...def.geometrie]),
    jonctionsDeclarees: Object.freeze([ID_A, def.vers]),
  });
}

/** S9 commun aux 4 réseaux : A→N, 900 m, « moyen », 5 km. */
const SENTIER_S9 = sentier({
  id: ID_S9,
  vers: ID_N,
  longueurM: LONGUEUR_S9_M,
  denivelePositifM: 900,
  cotation: COTATION_MOYEN,
  geometrie: [PT_A, PT_N],
});

/**
 * Quatre réseaux (Gherkin) — S1/S2 directs A→B ; S9 ajouté à chacun.
 * | 1 | S1 1800 difficile | S2 absent        |
 * | 2 | S1 800 difficile  | S2 1800 moyen    |
 * | 3 | S1 1800 difficile | S2 2200 moyen    |
 * | 4 | S1 800 difficile  | S2 1800 difficile|
 */
const RESEAUX = Object.freeze([
  Object.freeze({
    n: 1,
    sentiers: Object.freeze([
      sentier({
        id: ID_S1,
        vers: ID_B,
        longueurM: LONGUEUR_S1_M,
        denivelePositifM: 1_800,
        cotation: COTATION_DIFFICILE,
        geometrie: [PT_A, PT_B],
      }),
      SENTIER_S9,
    ]),
    contraintesAttendues: Object.freeze([
      CONTRAINTE_DENIVELE_ACCEPTE,
      CONTRAINTE_DIFFICULTE_MAXIMALE,
    ]),
    deniveleMinimalAttenduM: 1_800 as number | null,
  }),
  Object.freeze({
    n: 2,
    sentiers: Object.freeze([
      sentier({
        id: ID_S1,
        vers: ID_B,
        longueurM: LONGUEUR_S1_M,
        denivelePositifM: 800,
        cotation: COTATION_DIFFICILE,
        geometrie: [PT_A, PT_B],
      }),
      sentier({
        id: ID_S2,
        vers: ID_B,
        longueurM: LONGUEUR_S2_M,
        denivelePositifM: 1_800,
        cotation: COTATION_MOYEN,
        geometrie: [
          PT_A,
          Object.freeze({ lon: 55.43, lat: -21.105, alt: 200 }),
          PT_B,
        ],
      }),
      SENTIER_S9,
    ]),
    contraintesAttendues: Object.freeze([
      CONTRAINTE_DENIVELE_ACCEPTE,
      CONTRAINTE_DIFFICULTE_MAXIMALE,
    ]),
    deniveleMinimalAttenduM: 1_800 as number | null,
  }),
  Object.freeze({
    n: 3,
    sentiers: Object.freeze([
      sentier({
        id: ID_S1,
        vers: ID_B,
        longueurM: LONGUEUR_S1_M,
        denivelePositifM: 1_800,
        cotation: COTATION_DIFFICILE,
        geometrie: [PT_A, PT_B],
      }),
      sentier({
        id: ID_S2,
        vers: ID_B,
        longueurM: LONGUEUR_S2_M,
        denivelePositifM: 2_200,
        cotation: COTATION_MOYEN,
        geometrie: [
          PT_A,
          Object.freeze({ lon: 55.43, lat: -21.105, alt: 200 }),
          PT_B,
        ],
      }),
      SENTIER_S9,
    ]),
    contraintesAttendues: Object.freeze([CONTRAINTE_DENIVELE_ACCEPTE]),
    deniveleMinimalAttenduM: 2_200 as number | null,
  }),
  Object.freeze({
    n: 4,
    sentiers: Object.freeze([
      sentier({
        id: ID_S1,
        vers: ID_B,
        longueurM: LONGUEUR_S1_M,
        denivelePositifM: 800,
        cotation: COTATION_DIFFICILE,
        geometrie: [PT_A, PT_B],
      }),
      sentier({
        id: ID_S2,
        vers: ID_B,
        longueurM: LONGUEUR_S2_M,
        denivelePositifM: 1_800,
        cotation: COTATION_DIFFICILE,
        geometrie: [
          PT_A,
          Object.freeze({ lon: 55.43, lat: -21.105, alt: 200 }),
          PT_B,
        ],
      }),
      SENTIER_S9,
    ]),
    contraintesAttendues: Object.freeze([CONTRAINTE_DIFFICULTE_MAXIMALE]),
    deniveleMinimalAttenduM: null as number | null,
  }),
]);

const JONCTIONS_AB_N = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_N, ...PT_N }),
]);

function construireGrapheReseau(
  sentiers: readonly SentierReferentiel[],
): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...sentiers],
      jonctions: [...JONCTIONS_AB_N],
    }),
  );
  expect(graphe, "graphe construit").toBeTruthy();
  return graphe;
}

function criteresAb(options?: { pointsHors?: boolean }) {
  if (options?.pointsHors) {
    return gelerProfond({
      depart: DEPART_HORS,
      arrivee: ARRIVEE_HORS,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: COTATION_MOYEN,
      distanceMaximaleRattachementM: DISTANCE_MAX_RATTACHEMENT_M,
    });
  }
  return gelerProfond({
    departId: ID_A,
    arriveeId: ID_B,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepteM: DENIVELE_ACCEPTE_M,
    difficulteMaximale: COTATION_MOYEN,
  });
}

function tenterTrajetAb(graphe: GrapheSentiers): TrajetChoisi | null | undefined {
  return construireTrajetChoisi(
    (gelerProfond({ graphe, ...criteresAb() })) as unknown as Parameters<typeof construireTrajetChoisi>[0],
  ) as TrajetChoisi | null | undefined;
}

function diagnostiquerAb(
  graphe: GrapheSentiers,
  options?: { pointsHors?: boolean },
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    (gelerProfond({ graphe, ...criteresAb(options) })) as unknown as Parameters<typeof identifierContraintesBloquantes>[0],
  );
  expect(resultat, "diagnostic contraintes").toBeTruthy();
  return resultat;
}

function codesContraintes(
  resultat: ResultatContraintesBloquantes,
): string[] {
  const o = resultat as unknown as Record<string, unknown>;
  const liste = (o.contraintes ??
    o.contraintesBloquantes ??
    o.blockingConstraints ??
    []) as unknown[];
  expect(Array.isArray(liste), "liste des contraintes").toBe(true);
  return liste.map((c) => {
    if (typeof c === "string") return c;
    const co = c as Record<string, unknown>;
    return String(
      co.code ??
        co.contrainte ??
        co.type ??
        co.enCause ??
        co.contrainteEnCause ??
        "",
    );
  });
}

function deniveleMinimalNecessaireM(
  resultat: ResultatContraintesBloquantes,
): number | null | undefined {
  const o = resultat as unknown as Record<string, unknown>;
  if ("deniveleMinimalNecessaireM" in o) {
    return o.deniveleMinimalNecessaireM as number | null | undefined;
  }
  if ("deniveleMinimalNecessaire" in o) {
    return o.deniveleMinimalNecessaire as number | null | undefined;
  }
  if ("deniveleMinimalM" in o) {
    return o.deniveleMinimalM as number | null | undefined;
  }
  const liste = (o.contraintes ??
    o.contraintesBloquantes ??
    []) as Record<string, unknown>[];
  for (const c of liste) {
    if (c && "deniveleMinimalNecessaireM" in c) {
      return c.deniveleMinimalNecessaireM as number | null | undefined;
    }
    if (c && "deniveleMinimalNecessaire" in c) {
      return c.deniveleMinimalNecessaire as number | null | undefined;
    }
    if (c && "deniveleMinimalM" in c) {
      return c.deniveleMinimalM as number | null | undefined;
    }
  }
  return undefined;
}

function parcoursProcheDuResultat(
  resultat: ResultatContraintesBloquantes,
): TrajetChoisi | null {
  const o = resultat as unknown as Record<string, unknown>;
  const proche =
    o.parcoursProche ??
    o.parcours_proche ??
    o.proche ??
    (o.itineraire as Record<string, unknown> | undefined)?.parcoursProche;
  if (proche == null) return null;
  if (typeof proche !== "object") return null;
  return proche as TrajetChoisi;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiersOrdre(trajet: TrajetChoisi): string[] {
  const o = trajet as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages").toBe(true);
  return passages.map(idSentier);
}

function finParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.arriveeId ?? o.finId ?? o.jonctionArriveeId;
  if (direct != null && String(direct) !== "") return String(direct);
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  if (!Array.isArray(passages) || passages.length === 0) return "";
  const dernier = passages[passages.length-1] as unknown as Record<string, unknown>;
  return String(
    dernier.arriveeId ??
      dernier.jonctionArriveeId ??
      dernier.finId ??
      dernier.versId ??
      "",
  );
}

function denivelePositifM(parcours: TrajetChoisi): number | null {
  const o = parcours as unknown as Record<string, unknown>;
  if (typeof o.denivelePositifM === "number") return o.denivelePositifM;
  if (typeof o.denivelePositif === "number") return o.denivelePositif;
  return null;
}

function cotationParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const c = o.cotation ?? o.difficulte ?? o.difficulteMaximale;
  return c == null ? null : String(c);
}

function typeParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const t = o.type ?? o.typeTrajet ?? o.typeTrace;
  return t == null ? null : String(t);
}

function estHorsReferentiel(rattache: unknown): boolean {
  if (rattache == null || typeof rattache !== "object") return true;
  const o = rattache as Record<string, unknown>;
  return (
    o.horsReferentiel === true ||
    o.contrainte === "hors_referentiel" ||
    String(o.code ?? o.statut ?? "").includes("hors_referentiel")
  );
}

describe("CASE-TRAIL-38 — toutes les contraintes indiquées", () => {
  it("test_CASE_TRAIL_38_toutes_les_contraintes_indiquees", () => {
    // Préconditions P-3 / P-4 (résultat attendu)
    expect(SENTIER_S9.denivelePositifM).toBeLessThanOrEqual(DENIVELE_ACCEPTE_M);
    expect(SENTIER_S9.cotation).toBe(COTATION_MOYEN);
    expect(OFFSET_HORS_REF_M).toBeGreaterThan(DISTANCE_MAX_RATTACHEMENT_M);

    for (const reseau of RESEAUX) {
      const graphe = construireGrapheReseau(reseau.sentiers);

      const trajet = tenterTrajetAb(graphe);
      const jusquaB =
        trajet != null &&
        typeof trajet === "object" &&
        finParcoursId(trajet as TrajetChoisi) === ID_B;
      expect(
        jusquaB,
        `réseau ${reseau.n} : aucun trajet choisi jusqu'à B`,
      ).toBe(false);

      const diag = diagnostiquerAb(graphe);
      const codes = codesContraintes(diag);

      // Comparaison sans dépendre de l'ordre
      expect(
        [...codes].sort(),
        `réseau ${reseau.n} : contraintes bloquantes`,
      ).toEqual([...reseau.contraintesAttendues].sort());

      // Réseaux 3 et 4 : les deux ne sont pas toujours ensemble
      if (reseau.n === 3) {
        expect(codes).toContain(CONTRAINTE_DENIVELE_ACCEPTE);
        expect(codes).not.toContain(CONTRAINTE_DIFFICULTE_MAXIMALE);
      }
      if (reseau.n === 4) {
        expect(codes).toContain(CONTRAINTE_DIFFICULTE_MAXIMALE);
        expect(codes).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);
      }

      const min = deniveleMinimalNecessaireM(diag);
      if (reseau.deniveleMinimalAttenduM == null) {
        expect(
          min == null || Number.isNaN(min as number),
          `réseau ${reseau.n} : aucun dénivelé minimal`,
        ).toBe(true);
      } else {
        expect(min, `réseau ${reseau.n} : dénivelé minimal`).toBe(
          reseau.deniveleMinimalAttenduM,
        );
      }

      // Réseau 3 : minimum = 2 200 (S2), pas 1 800 (S1 trop difficile)
      if (reseau.n === 3) {
        expect(min).toBe(2_200);
        expect(min).not.toBe(1_800);
      }
      // Réseau 1 : minimum sans filtre difficulté = 1 800 (P-4)
      if (reseau.n === 1) {
        expect(min).toBe(1_800);
      }
      // Réseau 2 : minimum avec difficulté saisie = 1 800 via S2 (P-4)
      if (reseau.n === 2) {
        expect(min).toBe(1_800);
        expect(codes).toContain(CONTRAINTE_DENIVELE_ACCEPTE);
        expect(codes).toContain(CONTRAINTE_DIFFICULTE_MAXIMALE);
      }

      const proche = parcoursProcheDuResultat(diag);
      expect(proche, `réseau ${reseau.n} : parcours proche S9`).toBeTruthy();
      expect(idsSentiersOrdre(proche!)).toEqual([ID_S9]);
      expect(finParcoursId(proche!)).toBe(ID_N);
      expect(finParcoursId(proche!)).not.toBe(ID_B);

      const dPlus = denivelePositifM(proche!);
      expect(dPlus).toBe(900);
      expect(dPlus!).toBeLessThanOrEqual(DENIVELE_ACCEPTE_M);

      const cot = cotationParcours(proche!);
      if (cot != null) {
        expect(cot).toBe(COTATION_MOYEN);
      }
      const type = typeParcours(proche!);
      if (type != null) {
        expect(type).toBe(TYPE_PARCOURS_PROCHE);
      }
    }

    // ------------------------------------------------------------------
    // Départ et arrivée hors référentiel (réseau 1, P-5)
    // ------------------------------------------------------------------
    const grapheHors = construireGrapheReseau(RESEAUX[0]!.sentiers);

    const rattacheDepart = rattacherPoint(
      gelerProfond({
        graphe: grapheHors,
        point: DEPART_HORS,
        distanceMaximaleM: DISTANCE_MAX_RATTACHEMENT_M,
      }),
    );
    const rattacheArrivee = rattacherPoint(
      gelerProfond({
        graphe: grapheHors,
        point: ARRIVEE_HORS,
        distanceMaximaleM: DISTANCE_MAX_RATTACHEMENT_M,
      }),
    );
    expect(estHorsReferentiel(rattacheDepart), "départ hors réf.").toBe(true);
    expect(estHorsReferentiel(rattacheArrivee), "arrivée hors réf.").toBe(
      true,
    );

    const diagHors = diagnostiquerAb(grapheHors, { pointsHors: true });
    const codesHors = codesContraintes(diagHors);
    expect([...codesHors].sort()).toEqual(
      [
        CONTRAINTE_DEPART_HORS_REFERENTIEL,
        CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
      ].sort(),
    );

    const procheHors = parcoursProcheDuResultat(diagHors);
    expect(
      procheHors,
      "aucun parcours proche si les deux points sont hors référentiel",
    ).toBeNull();
  });
});
