/**
 * CASE-REF-03 — Enchaînement de sentiers par point de jonction déclaré et
 * utilisation isolée sans jonction (SPEC-REF-01 AC-3, cas limite 1).
 * Hypothèse de modélisation d'équipe — ne bloque pas REQ-003 / SPEC-TRAIL-02/03.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7 ; ADR-007) : moteur pur
 * `graph-builder.engine` via `domain/trail/index.ts` (`Object.freeze`, zéro I/O).
 * Hors portée : routage sous contraintes / ajustement → `CASE-TRAIL-06`..`10`,
 * `CASE-TRAIL-56`, `SPEC-TRAIL-02` / `03`.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `construireGraphe` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-040 graph-builder.engine, signature-server-domain.md)
 * - types `GrapheSentiers`, nœuds / arêtes ← SRV-DOM-039 trail-graph.types
 *   (via index trail/)
 */
import { describe, expect, it } from "vitest";

import { construireGraphe } from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/**
 * Fixtures en forme « nœuds » du référentiel importé (extrémités
 * `noeudDepartId` / `noeudArriveeId`, jonction avec `position`), forme que
 * `construireGraphe` normalise.
 */
type SentierPourGraphe = {
  readonly id: string;
  readonly noeudDepartId: string;
  readonly noeudArriveeId: string;
  readonly jonctionIds: readonly string[];
  readonly geometrie: readonly (readonly [number, number, number])[];
};
type JonctionDeclaree = {
  readonly id: string;
  readonly noeudId: string;
  readonly position: {
    readonly longitude: number;
    readonly latitude: number;
    readonly altitude: number;
  };
};

/**
 * Vue d'inspection permissive du graphe produit : le CASE ne fixe pas les
 * noms de champs, l'inspection essaie donc les variantes usuelles.
 */
type AreteSentier = {
  readonly sentierId?: string;
  readonly sentier?: { readonly id?: string };
  readonly deNoeudId?: string;
  readonly noeudDepartId?: string;
  readonly departId?: string;
  readonly from?: string;
  readonly source?: string;
  readonly versNoeudId?: string;
  readonly noeudArriveeId?: string;
  readonly arriveeId?: string;
  readonly to?: string;
  readonly target?: string;
};
type NoeudGraphe = { readonly id?: string };
type GrapheSentiers = {
  readonly aretes?: readonly AreteSentier[];
  readonly edges?: readonly AreteSentier[];
  readonly noeuds?: ReadonlyMap<string, NoeudGraphe> | readonly NoeudGraphe[];
  readonly nodes?: ReadonlyMap<string, NoeudGraphe> | readonly NoeudGraphe[];
  readonly jonctionsDeclareesEntre?: (a: string, b: string) => unknown;
  readonly jonctionsPartagees?: (a: string, b: string) => unknown;
  readonly peuventEnchainer?: (a: string, b: string) => unknown;
  readonly sontConnectes?: (a: string, b: string) => unknown;
};

/** Nœuds — Données CASE. */
const N_A = "N_A";
const N_B = "N_B";
const N_C = "N_C";
const N_D = "N_D";
const N_E = "N_E";
const N_X = "N_X";
const N_Y = "N_Y";

/** Jonction déclarée J1 = N_B partagé S1/S2 — Données CASE. */
const J1 = "J1";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/**
 * Géométries WGS 84 + altitude (fixtures minimales).
 * S3 croise géométriquement S1 au milieu sans nœud / jonction communs.
 */
const GEO_S1 = Object.freeze([
  Object.freeze([55.4, -21.0, 100] as const), // N_A
  Object.freeze([55.41, -21.01, 120] as const), // milieu (croisé par S3)
  Object.freeze([55.42, -21.02, 140] as const), // N_B
]);
const GEO_S2 = Object.freeze([
  Object.freeze([55.42, -21.02, 140] as const), // N_B
  Object.freeze([55.43, -21.03, 160] as const), // N_C
]);
/** Croise S1 au point milieu sans déclarer de jonction avec S1. */
const GEO_S3 = Object.freeze([
  Object.freeze([55.405, -21.005, 110] as const), // N_D
  Object.freeze([55.41, -21.01, 120] as const), // croisement géométrique
  Object.freeze([55.415, -21.015, 130] as const), // N_E
]);
const GEO_S4 = Object.freeze([
  Object.freeze([55.5, -21.1, 200] as const), // N_X
  Object.freeze([55.51, -21.11, 220] as const), // N_Y
]);

const SENTIER_S1: SentierPourGraphe = Object.freeze({
  id: ID_S1,
  noeudDepartId: N_A,
  noeudArriveeId: N_B,
  jonctionIds: Object.freeze([J1]),
  geometrie: GEO_S1,
});

const SENTIER_S2: SentierPourGraphe = Object.freeze({
  id: ID_S2,
  noeudDepartId: N_B,
  noeudArriveeId: N_C,
  jonctionIds: Object.freeze([J1]),
  geometrie: GEO_S2,
});

/** Aucune jonction déclarée avec S1 malgré croisement géométrique. */
const SENTIER_S3: SentierPourGraphe = Object.freeze({
  id: ID_S3,
  noeudDepartId: N_D,
  noeudArriveeId: N_E,
  jonctionIds: Object.freeze([] as const),
  geometrie: GEO_S3,
});

/** Isolé — cas limite 1. */
const SENTIER_S4: SentierPourGraphe = Object.freeze({
  id: ID_S4,
  noeudDepartId: N_X,
  noeudArriveeId: N_Y,
  jonctionIds: Object.freeze([] as const),
  geometrie: GEO_S4,
});

const JONCTION_J1: JonctionDeclaree = Object.freeze({
  id: J1,
  noeudId: N_B,
  position: Object.freeze({
    longitude: 55.42,
    latitude: -21.02,
    altitude: 140,
  }),
});

const SENTIERS = Object.freeze([
  SENTIER_S1,
  SENTIER_S2,
  SENTIER_S3,
  SENTIER_S4,
]);

const JONCTIONS = Object.freeze([JONCTION_J1]);

/**
 * Inspection pure du graphe produit (pas de re-implémentation du builder) :
 * nœuds d'extrémité / jonctions portés par une arête de sentier.
 */
function idsNoeudsDuSentier(
  graphe: GrapheSentiers,
  sentierId: string,
): ReadonlySet<string> {
  const ids = new Set<string>();
  const aretes: readonly AreteSentier[] = graphe.aretes ?? graphe.edges ?? [];
  for (const arete of aretes) {
    const id =
      arete.sentierId ?? arete.sentier?.id ?? (arete as { id?: string }).id;
    if (id !== sentierId) {
      continue;
    }
    const depart =
      arete.deNoeudId ??
      arete.noeudDepartId ??
      arete.departId ??
      arete.from ??
      arete.source;
    const arrivee =
      arete.versNoeudId ??
      arete.noeudArriveeId ??
      arete.arriveeId ??
      arete.to ??
      arete.target;
    if (typeof depart === "string") {
      ids.add(depart);
    }
    if (typeof arrivee === "string") {
      ids.add(arrivee);
    }
  }
  return ids;
}

function sentierPresentDansGraphe(
  graphe: GrapheSentiers,
  sentierId: string,
): boolean {
  const aretes: readonly AreteSentier[] = graphe.aretes ?? graphe.edges ?? [];
  return aretes.some((arete) => {
    const id =
      arete.sentierId ?? arete.sentier?.id ?? (arete as { id?: string }).id;
    return id === sentierId;
  });
}

function nombreJonctionsDeclareesPartagees(
  graphe: GrapheSentiers,
  sentierA: string,
  sentierB: string,
): number {
  const noeudsA = idsNoeudsDuSentier(graphe, sentierA);
  const noeudsB = idsNoeudsDuSentier(graphe, sentierB);
  let communs = 0;
  for (const noeud of noeudsA) {
    if (noeudsB.has(noeud)) {
      communs += 1;
    }
  }
  // Si le graphe expose explicitement les jonctions déclarées par paire.
  const jonctions =
    graphe.jonctionsDeclareesEntre?.(sentierA, sentierB) ??
    graphe.jonctionsPartagees?.(sentierA, sentierB);
  if (Array.isArray(jonctions)) {
    return jonctions.length;
  }
  return communs;
}

function peuventEnchainer(
  graphe: GrapheSentiers,
  sentierA: string,
  sentierB: string,
): boolean {
  if (typeof graphe.peuventEnchainer === "function") {
    return graphe.peuventEnchainer(sentierA, sentierB) === true;
  }
  if (typeof graphe.sontConnectes === "function") {
    return graphe.sontConnectes(sentierA, sentierB) === true;
  }
  return nombreJonctionsDeclareesPartagees(graphe, sentierA, sentierB) > 0;
}

describe("CASE-REF-03 — enchaînement par jonction déclarée et sentier isolé", () => {
  it("test_CASE_REF_03_enchainement_par_jonction_declaree_et_sentier_isole", () => {
    // Quand — le constructeur de graphe en mémoire assemble le référentiel.
    const graphe = construireGraphe(
      Object.freeze({
        sentiers: SENTIERS,
        jonctions: JONCTIONS,
      }) as unknown as Parameters<typeof construireGraphe>[0],
    ) as unknown as GrapheSentiers;

    expect(graphe).toBeDefined();

    // Alors — chemin continu S1 -> S2 via J1 (N_B).
    expect(peuventEnchainer(graphe, ID_S1, ID_S2)).toBe(true);
    expect(
      nombreJonctionsDeclareesPartagees(graphe, ID_S1, ID_S2),
    ).toBeGreaterThan(0);
    const noeudsS1 = idsNoeudsDuSentier(graphe, ID_S1);
    const noeudsS2 = idsNoeudsDuSentier(graphe, ID_S2);
    expect(
      noeudsS1.has(N_B) || [...noeudsS1].some((n) => noeudsS2.has(n)),
    ).toBe(true);
    expect(
      noeudsS2.has(N_B) || [...noeudsS1].some((n) => noeudsS2.has(n)),
    ).toBe(true);

    // Et — aucun enchaînement S1 / S3 (0 jonction déclarée malgré croisement).
    expect(peuventEnchainer(graphe, ID_S1, ID_S3)).toBe(false);
    expect(nombreJonctionsDeclareesPartagees(graphe, ID_S1, ID_S3)).toBe(0);

    // Et — S4 exploitable seul (cas limite 1) : présent, N_X → N_Y sans erreur.
    expect(sentierPresentDansGraphe(graphe, ID_S4)).toBe(true);
    const noeudsS4 = idsNoeudsDuSentier(graphe, ID_S4);
    expect(noeudsS4.has(N_X)).toBe(true);
    expect(noeudsS4.has(N_Y)).toBe(true);
    expect(peuventEnchainer(graphe, ID_S4, ID_S1)).toBe(false);
    expect(peuventEnchainer(graphe, ID_S4, ID_S2)).toBe(false);
    expect(peuventEnchainer(graphe, ID_S4, ID_S3)).toBe(false);

    // Nœuds du graphe : jonctions déclarées / extrémités présentes (SRV-DOM-039).
    // Le graphe expose ses nœuds sous forme de Map (id → nœud) ou de tableau.
    const noeudsBruts = graphe.noeuds ?? graphe.nodes ?? [];
    const noeuds: readonly NoeudGraphe[] =
      noeudsBruts instanceof Map
        ? [...noeudsBruts.values()]
        : (noeudsBruts as readonly NoeudGraphe[]);
    const idsNoeuds = new Set(
      noeuds.map(
        (n) => n.id ?? (n as { noeudId?: string }).noeudId ?? enTexte(n),
      ),
    );
    if (noeuds.length > 0) {
      expect(idsNoeuds.has(N_B) || idsNoeuds.has(J1)).toBe(true);
      expect(idsNoeuds.has(N_X)).toBe(true);
      expect(idsNoeuds.has(N_Y)).toBe(true);
    }
  });
});
