/**
 * CASE-TRAIL-11 — Dénivelé insuffisant : minimum et parcours proche
 * (SPEC-TRAIL-03 AC-1 ; REQ-003 ; équipe : dénivelé minimal nécessaire).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Positions à vol d'oiseau figées
 * (M / N / P → B : 1 / 4 / 4,5 km).
 *
 * Frontière : plusieurs contraintes → TRAIL-38 ; difficulté seule →
 * TRAIL-40 ; aucun parcours proche → TRAIL-13 ; départage même dénivelé →
 * TRAIL-12 ; alertes / états → TRAIL-50 ; affichage → TRAIL-65.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-040 graph-builder, SRV-DOM-042 constrained-path,
 *   SRV-DOM-043 blocking-constraints ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_*`, `TYPE_PARCOURS_PROCHE`, `CONTRAINTE_DENIVELE_ACCEPTE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_RETOUR,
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

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_M = "M";
const ID_N = "N";
const ID_P = "P";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";

const COTATION_FACILE = "facile";

/** Critères — Données / Gherkin. */
const DENIVELE_ACCEPTE_ALLER_M = 1_000;
const DENIVELE_ACCEPTE_AR_M = 2_000;

/** Résultats attendus — calculés à la main dans le CASE. */
const DENIVELE_MIN_ALLER_M = 1_800; // S1+S2 : 900+900 (pas S5 = 2 000)
const DENIVELE_MIN_AR_M = 2_100; // 1 800 + (100+200) ; S5 AR = 2 300
const DENIVELE_PROCHE_ALLER_M = 950; // S3
const DENIVELE_PROCHE_AR_M = 1_300; // S4 AR : 1 100 + 200

/**
 * Distances à vol d'oiseau jusqu'à B (Données) : M=1 km, N=4 km, P=4,5 km.
 * 1° lat ≈ 111 km. Longueurs métier via `longueurM`, pas la géodésie.
 */
const M_PAR_DEG_LAT = 111_000;
const PT_B: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 200 });
const PT_M: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + 1_000 / M_PAR_DEG_LAT,
  alt: 200,
});
const PT_N: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + 4_000 / M_PAR_DEG_LAT,
  alt: 200,
});
const PT_P: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + 4_500 / M_PAR_DEG_LAT,
  alt: 200,
});
const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });

/** Précondition : M plus proche de B que N et P. */
const DIST_M_B_M = 1_000;
const DIST_N_B_M = 4_000;
const DIST_P_B_M = 4_500;

/**
 * Référentiel — tableau Gherkin (dénivelés dans le sens de l'aller).
 * | S1 | A→M | 3 km | +900 / −100 |
 * | S2 | M→B | 4 km | +900 / −200 |
 * | S3 | A→N | 5 km | +950 / −150 |
 * | S4 | A→P | 2 km | +1 100 / −200 |
 * | S5 | A→B | 3 km | +2 000 / −300 |
 */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_M,
  longueurM: 3_000,
  denivelePositifM: 900,
  deniveleNegatifM: 100,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_M]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_M]),
});

const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_M,
  jonctionArriveeId: ID_B,
  longueurM: 4_000,
  denivelePositifM: 900,
  deniveleNegatifM: 200,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_M, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_M, ID_B]),
});

const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_N,
  longueurM: 5_000,
  denivelePositifM: 950,
  deniveleNegatifM: 150,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_N]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_N]),
});

const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_P,
  longueurM: 2_000,
  denivelePositifM: 1_100,
  deniveleNegatifM: 200,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_P]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_P]),
});

const SENTIER_S5: SentierReferentiel = Object.freeze({
  id: ID_S5,
  nom: "S5",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 3_000,
  denivelePositifM: 2_000,
  deniveleNegatifM: 300,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_M, ...PT_M }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_N, ...PT_N }),
  Object.freeze({ id: ID_P, ...PT_P }),
]);

const SENTIERS = Object.freeze([
  SENTIER_S1,
  SENTIER_S2,
  SENTIER_S3,
  SENTIER_S4,
  SENTIER_S5,
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

/** Distance approximative N–S (m) pour vérifier les positions Données. */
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
  expect(graphe, "graphe construit S1..S5").toBeTruthy();
  return graphe;
}

function tenterTrajetChoisi(
  graphe: GrapheSentiers,
  options: { allerRetour: boolean; deniveleAccepteM: number },
): TrajetChoisi | null | undefined {
  return construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_B,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      deniveleAccepteM: options.deniveleAccepteM,
      difficulteMaximale: null,
    }),
  ) as TrajetChoisi | null | undefined;
}

function diagnostiquer(
  graphe: GrapheSentiers,
  options: { allerRetour: boolean; deniveleAccepteM: number },
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_B,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      deniveleAccepteM: options.deniveleAccepteM,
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
): number | null {
  const o = resultat as unknown as Record<string, unknown>;
  if (typeof o.deniveleMinimalNecessaireM === "number") {
    return o.deniveleMinimalNecessaireM;
  }
  if (typeof o.deniveleMinimalNecessaire === "number") {
    return o.deniveleMinimalNecessaire;
  }
  if (typeof o.deniveleMinimalM === "number") return o.deniveleMinimalM;

  const liste = (o.contraintes ??
    o.contraintesBloquantes ??
    []) as Record<string, unknown>[];
  for (const c of liste) {
    if (typeof c?.deniveleMinimalNecessaireM === "number") {
      return c.deniveleMinimalNecessaireM;
    }
    if (typeof c?.deniveleMinimalNecessaire === "number") {
      return c.deniveleMinimalNecessaire;
    }
    if (typeof c?.deniveleMinimalM === "number") return c.deniveleMinimalM;
  }
  return null;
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
  return String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDuParcours(parcours: TrajetChoisi): PassageTrajet[] {
  const o = parcours as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages du parcours proche").toBe(true);
  return passages;
}

function passagesAller(parcours: TrajetChoisi): PassageTrajet[] {
  return passagesDuParcours(parcours).filter((p) => {
    const sens =
      (p as unknown as Record<string, unknown>).sens ??
      (p as unknown as Record<string, unknown>).sensPassage;
    if (sens == null) return true;
    const t = String(sens).toLowerCase();
    return !t.includes("retour");
  });
}

function passagesRetour(parcours: TrajetChoisi): PassageTrajet[] {
  return passagesDuParcours(parcours).filter((p) => {
    const sens =
      (p as unknown as Record<string, unknown>).sens ??
      (p as unknown as Record<string, unknown>).sensPassage;
    if (sens == null) return false;
    return String(sens).toLowerCase().includes("retour");
  });
}

function idsSentiersAller(parcours: TrajetChoisi): string[] {
  return passagesAller(parcours).map(idSentier);
}

function finParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.arriveeId ?? o.finId ?? o.jonctionArriveeId ?? o.extremiteId;
  if (direct != null && String(direct) !== "") return String(direct);

  const aller = passagesAller(parcours);
  expect(aller.length, "au moins un passage aller").toBeGreaterThan(0);
  const dernier = aller[aller.length-1] as unknown as Record<string, unknown>;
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

function typeParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const t = o.type ?? o.typeTrajet ?? o.typeTrace;
  return t == null ? null : String(t);
}

function assertAucunTrajetJusquaB(
  graphe: GrapheSentiers,
  options: { allerRetour: boolean; deniveleAccepteM: number },
  diagnostic: ResultatContraintesBloquantes,
): void {
  const trajet = tenterTrajetChoisi(graphe, options);
  const construitJusquaB =
    trajet != null &&
    typeof trajet === "object" &&
    (finParcoursId(trajet as TrajetChoisi) === ID_B ||
      idsSentiersAller(trajet as TrajetChoisi).includes(ID_S2) ||
      idsSentiersAller(trajet as TrajetChoisi).includes(ID_S5));
  expect(
    construitJusquaB,
    "aucun trajet choisi construit jusqu'à B",
  ).toBe(false);

  const depuisDiagnostic = trajetChoisiDuResultat(diagnostic);
  if (depuisDiagnostic != null && typeof depuisDiagnostic === "object") {
    expect(
      finParcoursId(depuisDiagnostic as TrajetChoisi) === ID_B,
      "le diagnostic ne construit pas non plus un trajet jusqu'à B",
    ).toBe(false);
  }
}

describe("CASE-TRAIL-11 — dénivelé insuffisant avec parcours proche", () => {
  it("test_CASE_TRAIL_11_denivele_insuffisant_avec_parcours_proche", () => {
    // Positions Données (revue) : M=1 km, N=4 km, P=4,5 km de B
    expect(Math.round(distanceLatM(PT_M, PT_B))).toBe(DIST_M_B_M);
    expect(Math.round(distanceLatM(PT_N, PT_B))).toBe(DIST_N_B_M);
    expect(Math.round(distanceLatM(PT_P, PT_B))).toBe(DIST_P_B_M);
    expect(DIST_M_B_M).toBeLessThan(DIST_N_B_M);
    expect(DIST_M_B_M).toBeLessThan(DIST_P_B_M);

    // Préconditions métier (S1+S2 = 1 800 ; S5 = 2 000 ; AR S4 = 1 300)
    expect(
      SENTIER_S1.denivelePositifM! + SENTIER_S2.denivelePositifM!,
    ).toBe(DENIVELE_MIN_ALLER_M);
    expect(SENTIER_S5.denivelePositifM).toBe(2_000);
    expect(DENIVELE_MIN_ALLER_M).toBeLessThan(SENTIER_S5.denivelePositifM!);
    expect(
      DENIVELE_MIN_ALLER_M +
        SENTIER_S1.deniveleNegatifM! +
        SENTIER_S2.deniveleNegatifM!,
    ).toBe(DENIVELE_MIN_AR_M);
    expect(
      SENTIER_S4.denivelePositifM! + SENTIER_S4.deniveleNegatifM!,
    ).toBe(DENIVELE_PROCHE_AR_M);

    const graphe = construireGrapheTest();

    // ------------------------------------------------------------------
    // Aller simple — dénivelé accepté 1 000 m
    // ------------------------------------------------------------------
    const diagAller = diagnostiquer(graphe, {
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_ALLER_M,
    });

    assertAucunTrajetJusquaB(
      graphe,
      { allerRetour: false, deniveleAccepteM: DENIVELE_ACCEPTE_ALLER_M },
      diagAller,
    );

    // Liste complète des contraintes : seule le dénivelé accepté
    expect(
      codesContraintes(diagAller),
      "seule contrainte bloquante = dénivelé accepté",
    ).toEqual([CONTRAINTE_DENIVELE_ACCEPTE]);

    // Minimum exact sur toute la sortie (S1+S2), pas le plus court S5
    const minAller = deniveleMinimalNecessaireM(diagAller);
    expect(minAller, "dénivelé minimal nécessaire exposé").not.toBeNull();
    expect(minAller).toBe(DENIVELE_MIN_ALLER_M);
    expect(minAller).not.toBe(2_000);

    const procheAller = parcoursProcheDuResultat(diagAller);
    const typeAller = typeParcours(procheAller);
    if (typeAller != null) {
      expect(typeAller).toBe(TYPE_PARCOURS_PROCHE);
    }

    // S3 jusqu'à N, 950 m — pas S1 (proximité B avant dénivelé) ni S4 (> limite)
    expect(idsSentiersAller(procheAller)).toEqual([ID_S3]);
    expect(idsSentiersAller(procheAller)).not.toContain(ID_S1);
    expect(idsSentiersAller(procheAller)).not.toContain(ID_S4);
    expect(idsSentiersAller(procheAller)).not.toContain(ID_S5);
    expect(finParcoursId(procheAller)).toBe(ID_N);
    expect(finParcoursId(procheAller)).not.toBe(ID_B);
    expect(finParcoursId(procheAller)).not.toBe(ID_M);

    const dPlusAller = denivelePositifM(procheAller);
    expect(dPlusAller, "dénivelé du parcours proche aller").not.toBeNull();
    expect(dPlusAller).toBe(DENIVELE_PROCHE_ALLER_M);
    expect(dPlusAller!).toBeLessThanOrEqual(DENIVELE_ACCEPTE_ALLER_M);
    // Écart à la limite : S3 à 50 m, S1 à 100 m — S3 gagne malgré M plus proche
    expect(DENIVELE_ACCEPTE_ALLER_M - DENIVELE_PROCHE_ALLER_M).toBe(50);
    expect(DENIVELE_ACCEPTE_ALLER_M - SENTIER_S1.denivelePositifM!).toBe(100);
    expect(SENTIER_S4.denivelePositifM).toBeGreaterThan(
      DENIVELE_ACCEPTE_ALLER_M,
    );

    // ------------------------------------------------------------------
    // Aller-retour — dénivelé accepté 2 000 m
    // ------------------------------------------------------------------
    const diagAr = diagnostiquer(graphe, {
      allerRetour: true,
      deniveleAccepteM: DENIVELE_ACCEPTE_AR_M,
    });

    assertAucunTrajetJusquaB(
      graphe,
      { allerRetour: true, deniveleAccepteM: DENIVELE_ACCEPTE_AR_M },
      diagAr,
    );

    expect(
      codesContraintes(diagAr),
      "AR : seule contrainte = dénivelé accepté",
    ).toEqual([CONTRAINTE_DENIVELE_ACCEPTE]);

    const minAr = deniveleMinimalNecessaireM(diagAr);
    expect(minAr, "dénivelé minimal AR exposé").not.toBeNull();
    expect(minAr).toBe(DENIVELE_MIN_AR_M);
    // Pas 1 800 (D− retour ignoré) ni 2 300 (via S5)
    expect(minAr).not.toBe(1_800);
    expect(minAr).not.toBe(2_300);

    const procheAr = parcoursProcheDuResultat(diagAr);
    const typeAr = typeParcours(procheAr);
    if (typeAr != null) {
      expect(typeAr).toBe(TYPE_PARCOURS_PROCHE);
    }

    // S4 jusqu'à P et retour — dénivelé le plus proche sous 2 000 m
    expect(idsSentiersAller(procheAr)).toEqual([ID_S4]);
    expect(idsSentiersAller(procheAr)).not.toContain(ID_S1);
    expect(idsSentiersAller(procheAr)).not.toContain(ID_S3);
    expect(finParcoursId(procheAr)).toBe(ID_P);
    expect(finParcoursId(procheAr)).not.toBe(ID_B);

    const retours = passagesRetour(procheAr);
    expect(
      retours.length,
      "parcours proche AR : au moins un passage retour",
    ).toBeGreaterThan(0);
    expect(retours.map(idSentier)).toContain(ID_S4);

    const dPlusAr = denivelePositifM(procheAr);
    expect(dPlusAr, "dénivelé du parcours proche AR").not.toBeNull();
    expect(dPlusAr).toBe(DENIVELE_PROCHE_AR_M);
    expect(dPlusAr!).toBeLessThanOrEqual(DENIVELE_ACCEPTE_AR_M);
    // Pas le seul aller (1 100) : le D− aller doit compter au retour
    expect(dPlusAr).not.toBe(SENTIER_S4.denivelePositifM);
  });
});
