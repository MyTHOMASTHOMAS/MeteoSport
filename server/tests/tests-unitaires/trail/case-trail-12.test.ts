/**
 * CASE-TRAIL-12 — Départ et arrivée non reliés : parcours proche
 * (SPEC-TRAIL-03 AC-2 ; REQ-003, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Deux réseaux disjoints ; distances à
 * vol d'oiseau D/E/F → C : 4 / 1 / 0,5 km.
 *
 * Frontière : point hors référentiel → TRAIL-39 ; aucun parcours proche →
 * TRAIL-13 ; croisement sans jonction → TRAIL-06 ; parcours proche
 * désactivé → TRAIL-50 ; affichage → TRAIL-65 ; dénivelé seul → TRAIL-11.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-040 graph-builder, SRV-DOM-042 constrained-path,
 *   SRV-DOM-043 blocking-constraints ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_PARCOURS_PROCHE`,
 *   `CONTRAINTE_POINTS_NON_RELIES`, `CONTRAINTE_DENIVELE_ACCEPTE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_POINTS_NON_RELIES,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  identifierContraintesBloquantes,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type ResultatContraintesBloquantes,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";
const ID_F = "F";
const ID_G = "G";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

const COTATION_FACILE = "facile";
const DENIVELE_ACCEPTE_M = 500;

/**
 * Distances à vol d'oiseau jusqu'à C (Données) : D=4 km, E=1 km, F=500 m.
 * 1° lat ≈ 111 km. Longueurs métier via `longueurM`.
 */
const M_PAR_DEG_LAT = 111_000;
const PT_C: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 200 });
const PT_D: Point3d = Object.freeze({
  lon: PT_C.lon,
  lat: PT_C.lat + 4_000 / M_PAR_DEG_LAT,
  alt: 200,
});
const PT_E: Point3d = Object.freeze({
  lon: PT_C.lon,
  lat: PT_C.lat + 1_000 / M_PAR_DEG_LAT,
  alt: 200,
});
const PT_F: Point3d = Object.freeze({
  lon: PT_C.lon,
  lat: PT_C.lat + 500 / M_PAR_DEG_LAT,
  alt: 200,
});
/** A sur le premier réseau (S1/S2/S3) ; G extrémité de S4. */
const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_G: Point3d = Object.freeze({
  lon: PT_C.lon + 0.01,
  lat: PT_C.lat,
  alt: 200,
});

const DIST_D_C_M = 4_000;
const DIST_E_C_M = 1_000;
const DIST_F_C_M = 500;

/**
 * Référentiel — tableau Gherkin (D− = 0 pour tous).
 * | S1 | A→D | 3 km | +400 |
 * | S2 | A→E | 3 km | +400 |
 * | S3 | A→F | 2 km | +300 |
 * | S4 | C→G | 2 km | +100 | — aucune jonction avec S1..S3
 */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 3_000,
  denivelePositifM: 400,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 3_000,
  denivelePositifM: 400,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_E]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_F,
  longueurM: 2_000,
  denivelePositifM: 300,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_F]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_F]),
});

const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_C,
  jonctionArriveeId: ID_G,
  longueurM: 2_000,
  denivelePositifM: 100,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_C, PT_G]),
  jonctionsDeclarees: Object.freeze([ID_C, ID_G]),
});

/** Jonction A commune à S1/S2/S3 ; C/G sur S4 seul — réseaux disjoints. */
const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_E, ...PT_E }),
  Object.freeze({ id: ID_F, ...PT_F }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_G, ...PT_G }),
]);

const SENTIERS = Object.freeze([
  SENTIER_S1,
  SENTIER_S2,
  SENTIER_S3,
  SENTIER_S4,
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function distanceLatM(a: Point3d, b: Point3d): number {
  return Math.abs(a.lat - b.lat) * M_PAR_DEG_LAT;
}

function construireGrapheTest(): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...SENTIERS],
      jonctions: [...JONCTIONS],
    }),
  );
  expect(graphe, "graphe construit S1..S4 (deux réseaux)").toBeTruthy();
  return graphe;
}

function tenterTrajetChoisi(
  graphe: GrapheSentiers,
): TrajetChoisi | null | undefined {
  return construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_C,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: null,
    }),
  );
}

function diagnostiquer(
  graphe: GrapheSentiers,
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_C,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: null,
    }),
  );
  expect(resultat, "diagnostic contraintes bloquantes").toBeTruthy();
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
    return enTexte(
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
): TrajetChoisi {
  const o = resultat as unknown as Record<string, unknown>;
  const proche =
    o.parcoursProche ??
    o.parcours_proche ??
    o.proche ??
    (o.itineraire as Record<string, unknown> | undefined)?.parcoursProche;
  expect(
    proche !== null && typeof proche === "object",
    "parcours proche présent",
  ).toBe(true);
  return proche as TrajetChoisi;
}

function trajetChoisiDuResultat(
  resultat: ResultatContraintesBloquantes,
): unknown {
  const o = resultat as unknown as Record<string, unknown>;
  return o.trajetChoisi ?? o.trajet_choisi ?? o.itineraireChoisi ?? null;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDuParcours(parcours: TrajetChoisi): PassageTrajet[] {
  const o = parcours as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages du parcours proche").toBe(true);
  return passages;
}

function idsSentiersOrdre(parcours: TrajetChoisi): string[] {
  return passagesDuParcours(parcours).map(idSentier);
}

function debutParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.departId ?? o.debutId ?? o.jonctionDepartId;
  if (direct != null && enTexte(direct) !== "") return enTexte(direct);

  const passages = passagesDuParcours(parcours);
  expect(passages.length, "au moins un passage").toBeGreaterThan(0);
  const premier = passages[0] as unknown as Record<string, unknown>;
  return enTexte(
    premier.departId ??
      premier.jonctionDepartId ??
      premier.debutId ??
      premier.deId ??
      "",
  );
}

function finParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.arriveeId ?? o.finId ?? o.jonctionArriveeId ?? o.extremiteId;
  if (direct != null && enTexte(direct) !== "") return enTexte(direct);

  const passages = passagesDuParcours(parcours);
  expect(passages.length, "au moins un passage").toBeGreaterThan(0);
  const dernier = passages[passages.length-1] as unknown as Record<string, unknown>;
  return enTexte(
    dernier.arriveeId ??
      dernier.jonctionArriveeId ??
      dernier.finId ??
      dernier.versId ??
      "",
  );
}

function typeParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const t = o.type ?? o.typeTrajet ?? o.typeTrace;
  return t == null ? null : enTexte(t);
}

function estHorsReferentiel(code: string): boolean {
  const t = code.toLowerCase();
  return t.includes("hors_referentiel") || t.includes("hors-referentiel");
}

describe("CASE-TRAIL-12 — points non reliés avec parcours proche", () => {
  it("test_CASE_TRAIL_12_points_non_relies_avec_parcours_proche", () => {
    // Positions Données (revue) : D=4 km, E=1 km, F=500 m de C
    expect(Math.round(distanceLatM(PT_D, PT_C))).toBe(DIST_D_C_M);
    expect(Math.round(distanceLatM(PT_E, PT_C))).toBe(DIST_E_C_M);
    expect(Math.round(distanceLatM(PT_F, PT_C))).toBe(DIST_F_C_M);
    // F le plus proche de C, puis E, puis D
    expect(DIST_F_C_M).toBeLessThan(DIST_E_C_M);
    expect(DIST_E_C_M).toBeLessThan(DIST_D_C_M);

    // S1 et S2 : même dénivelé 400 ; ordre des id donnerait S1
    expect(SENTIER_S1.denivelePositifM).toBe(SENTIER_S2.denivelePositifM);
    expect(SENTIER_S1.denivelePositifM).toBe(400);
    expect(ID_S1 < ID_S2).toBe(true);
    // S3 : dénivelé plus éloigné de la limite (écart 200 > 100)
    expect(DENIVELE_ACCEPTE_M - SENTIER_S3.denivelePositifM!).toBe(200);
    expect(DENIVELE_ACCEPTE_M - SENTIER_S1.denivelePositifM!).toBe(100);
    expect(DENIVELE_ACCEPTE_M - SENTIER_S2.denivelePositifM!).toBe(100);

    // A et C sur des sentiers (pas hors référentiel)
    expect(SENTIER_S1.jonctionsDeclarees).toContain(ID_A);
    expect(SENTIER_S4.jonctionsDeclarees).toContain(ID_C);
    // Aucune jonction commune entre S4 et S1..S3
    const jonctionsReseauA = new Set([ID_A, ID_D, ID_E, ID_F]);
    expect(jonctionsReseauA.has(ID_C)).toBe(false);
    expect(jonctionsReseauA.has(ID_G)).toBe(false);

    const graphe = construireGrapheTest();

    const trajet = tenterTrajetChoisi(graphe);
    const construitJusquaC =
      trajet != null &&
      typeof trajet === "object" &&
      (finParcoursId(trajet) === ID_C ||
        idsSentiersOrdre(trajet).includes(ID_S4));
    expect(
      construitJusquaC,
      "aucun trajet choisi construit jusqu'à C",
    ).toBe(false);

    const diagnostic = diagnostiquer(graphe);

    const depuisDiagnostic = trajetChoisiDuResultat(diagnostic);
    if (depuisDiagnostic != null && typeof depuisDiagnostic === "object") {
      expect(
        finParcoursId(depuisDiagnostic as TrajetChoisi) === ID_C,
        "le diagnostic ne construit pas un trajet jusqu'à C",
      ).toBe(false);
      // Pas de passage inventé entre les deux réseaux
      const ids = idsSentiersOrdre(depuisDiagnostic as TrajetChoisi);
      expect(ids.includes(ID_S4) && ids.some((id) => id !== ID_S4)).toBe(
        false,
      );
    }

    // Liste : seulement « non reliés » — pas le dénivelé, pas hors référentiel
    const codes = codesContraintes(diagnostic);
    expect(codes, "seule contrainte = points non reliés").toEqual([
      CONTRAINTE_POINTS_NON_RELIES,
    ]);
    expect(codes).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);
    expect(codes.some(estHorsReferentiel)).toBe(false);

    // Aucun dénivelé minimal (aucun dénivelé ne relierait A et C)
    const min = deniveleMinimalNecessaireM(diagnostic);
    expect(
      min == null || Number.isNaN(min),
      "aucun dénivelé minimal nécessaire indiqué",
    ).toBe(true);

    const proche = parcoursProcheDuResultat(diagnostic);
    const type = typeParcours(proche);
    if (type != null) {
      expect(type).toBe(TYPE_PARCOURS_PROCHE);
    }

    // Seulement S2, de A à E (pas S1 malgré id plus petit ; pas S3 malgré F plus proche)
    expect(idsSentiersOrdre(proche)).toEqual([ID_S2]);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S1);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S3);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S4);
    expect(debutParcoursId(proche)).toBe(ID_A);
    expect(debutParcoursId(proche)).not.toBe(ID_C);
    expect(finParcoursId(proche)).toBe(ID_E);
    expect(finParcoursId(proche)).not.toBe(ID_C);
    expect(finParcoursId(proche)).not.toBe(ID_D);
    expect(finParcoursId(proche)).not.toBe(ID_F);
  });
});
