/**
 * CASE-TRAIL-28 — Trajet conseillé conforme aux filtres de l'utilisateur
 * (SPEC-TRAIL-07 AC-3 ; REQ-008 ; équipe : trois filtres seuls).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : filtres trajet choisi → TRAIL-07 ; disponibilité → TRAIL-27 ;
 * classement complet → TRAIL-59 ; aucun candidat → TRAIL-31 ;
 * plage suggestion → TRAIL-44 ; explication secteur → CALC-29.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - Types résultat / trace ← SRV-DOM-048 (via index)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_*`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  choisirTrajetConseille,
  type ResultatTrajetConseille,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT = `${JOUR}T07:00:00.000${FUSEAU}`;

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const ID_M1 = "M1";
const ID_R1 = "R1";
const ID_P1 = "P1";

/** Secteurs distincts — Données CASE. */
const ID_SECTEUR_LPM = "secteur-lpm";
const ID_SECTEUR_RE = "secteur-roche-ecrite";
const ID_SECTEUR_PN = "secteur-piton-des-neiges";

const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

/** Ordre de cotation de test — pas l'ordre alphabétique (revue CASE). */
const ECHELLE_COTATION = Object.freeze([
  COTATION_FACILE,
  COTATION_MOYEN,
  COTATION_DIFFICILE,
]);

const VERDICT_FAVORABLE = "favorable" as const;

const D_PLUS_RE = 800;
const D_MOINS_RE = 100;
const D_PLUS_PN = 1_200;
const D_MOINS_PN = 200;
const DISTANCE_DEPART_RE_M = 30_000;
const DISTANCE_DEPART_PN_M = 5_000;

type TypeSortie =
  typeof TYPE_SORTIE_ALLER_SIMPLE | typeof TYPE_SORTIE_ALLER_RETOUR;

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly typeSortie: TypeSortie;
  /** `null` = non saisi (suggestion). */
  readonly deniveleAccepte: number | null;
  /** `null` = non saisie. */
  readonly difficulteMaximale: string | null;
  readonly parcoursAttendu:
    typeof ID_PARCOURS_RE | typeof ID_PARCOURS_PN | null;
  readonly deniveleSortieAttendu: number | null;
};

function iso(h: number, m: number): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`;
}

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

const ESSAIS: readonly Essai[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 1_000,
    difficulteMaximale: null,
    parcoursAttendu: ID_PARCOURS_RE,
    deniveleSortieAttendu: D_PLUS_RE,
  }),
  Object.freeze({
    n: 2 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 2_000,
    difficulteMaximale: COTATION_MOYEN,
    parcoursAttendu: ID_PARCOURS_RE,
    deniveleSortieAttendu: D_PLUS_RE,
  }),
  Object.freeze({
    n: 3 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 2_000,
    difficulteMaximale: null,
    parcoursAttendu: ID_PARCOURS_PN,
    deniveleSortieAttendu: D_PLUS_PN,
  }),
  Object.freeze({
    n: 4 as const,
    typeSortie: TYPE_SORTIE_ALLER_RETOUR,
    deniveleAccepte: 900,
    difficulteMaximale: null,
    parcoursAttendu: ID_PARCOURS_RE,
    deniveleSortieAttendu: D_PLUS_RE + D_MOINS_RE,
  }),
  Object.freeze({
    n: 5 as const,
    typeSortie: TYPE_SORTIE_ALLER_RETOUR,
    deniveleAccepte: 899,
    difficulteMaximale: null,
    parcoursAttendu: null,
    deniveleSortieAttendu: null,
  }),
  Object.freeze({
    n: 6 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 800,
    difficulteMaximale: null,
    parcoursAttendu: ID_PARCOURS_RE,
    deniveleSortieAttendu: D_PLUS_RE,
  }),
  Object.freeze({
    n: 7 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: null,
    difficulteMaximale: null,
    parcoursAttendu: ID_PARCOURS_PN,
    deniveleSortieAttendu: D_PLUS_PN,
  }),
  Object.freeze({
    n: 8 as const,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: null,
    difficulteMaximale: COTATION_MOYEN,
    parcoursAttendu: ID_PARCOURS_RE,
    deniveleSortieAttendu: D_PLUS_RE,
  }),
]);

const SENTIERS = gelerProfond({
  [ID_M1]: gelerProfond({
    id: ID_M1,
    nom: ID_M1,
    dansPanelPilote: true,
    panelPilote: true,
    denivelePositifM: 500,
    deniveleNegatifM: 0,
    cotation: COTATION_FACILE,
    secteurId: ID_SECTEUR_LPM,
  }),
  [ID_R1]: gelerProfond({
    id: ID_R1,
    nom: ID_R1,
    dansPanelPilote: true,
    panelPilote: true,
    denivelePositifM: D_PLUS_RE,
    deniveleNegatifM: D_MOINS_RE,
    cotation: COTATION_MOYEN,
    secteurId: ID_SECTEUR_RE,
  }),
  [ID_P1]: gelerProfond({
    id: ID_P1,
    nom: ID_P1,
    dansPanelPilote: true,
    panelPilote: true,
    denivelePositifM: D_PLUS_PN,
    deniveleNegatifM: D_MOINS_PN,
    cotation: COTATION_DIFFICILE,
    secteurId: ID_SECTEUR_PN,
  }),
});

const PARCOURS_PILOTES = Object.freeze([
  gelerProfond({
    id: ID_PARCOURS_LPM,
    nom: NOM_LPM,
    sentierIds: Object.freeze([ID_M1]),
    secteurId: ID_SECTEUR_LPM,
  }),
  gelerProfond({
    id: ID_PARCOURS_RE,
    nom: NOM_ROCHE_ECRITE,
    sentierIds: Object.freeze([ID_R1]),
    secteurId: ID_SECTEUR_RE,
    denivelePositifM: D_PLUS_RE,
    deniveleNegatifM: D_MOINS_RE,
    cotation: COTATION_MOYEN,
    distanceDepartVolOiseauM: DISTANCE_DEPART_RE_M,
  }),
  gelerProfond({
    id: ID_PARCOURS_PN,
    nom: NOM_PN,
    sentierIds: Object.freeze([ID_P1]),
    secteurId: ID_SECTEUR_PN,
    denivelePositifM: D_PLUS_PN,
    deniveleNegatifM: D_MOINS_PN,
    cotation: COTATION_DIFFICILE,
    distanceDepartVolOiseauM: DISTANCE_DEPART_PN_M,
  }),
]);

/** Trajet choisi LPM avec M1 fermé — déclenche le conseillé. */
const TRAJET_CHOISI = gelerProfond({
  parcoursId: ID_PARCOURS_LPM,
  sentierIds: Object.freeze([ID_M1]),
  secteurId: ID_SECTEUR_LPM,
  passages: Object.freeze([
    gelerProfond({
      sentierId: ID_M1,
      sens: SENS_PASSAGE_ALLER,
      debut: iso(8, 0),
      fin: iso(9, 0),
      etat: ETAT_SENTIER_FERME,
    }),
  ]),
});

function passagesCandidat(
  sentierId: string,
  typeSortie: TypeSortie,
): readonly Record<string, unknown>[] {
  const aller = gelerProfond({
    sentierId,
    sens: SENS_PASSAGE_ALLER,
    debut: iso(8, 0),
    fin: iso(10, 0),
    etat: ETAT_SENTIER_OUVERT,
  });
  if (typeSortie === TYPE_SORTIE_ALLER_SIMPLE) {
    return Object.freeze([aller]);
  }
  return Object.freeze([
    aller,
    gelerProfond({
      sentierId,
      sens: SENS_PASSAGE_RETOUR,
      debut: iso(12, 0),
      fin: iso(14, 0),
      etat: ETAT_SENTIER_OUVERT,
    }),
  ]);
}

function deniveleSortieCandidat(
  dPlus: number,
  dMoins: number,
  typeSortie: TypeSortie,
): number {
  return typeSortie === TYPE_SORTIE_ALLER_RETOUR ? dPlus + dMoins : dPlus;
}

function construireCandidats(typeSortie: TypeSortie) {
  return Object.freeze([
    gelerProfond({
      parcoursId: ID_PARCOURS_LPM,
      nom: NOM_LPM,
      sentierIds: Object.freeze([ID_M1]),
      secteurId: ID_SECTEUR_LPM,
      passages: passagesCandidat(ID_M1, typeSortie),
      denivelePositifM: 500,
      deniveleNegatifM: 0,
      deniveleSortieM: deniveleSortieCandidat(500, 0, typeSortie),
      cotation: COTATION_FACILE,
      verdict: VERDICT_FAVORABLE,
      disponible: false,
      distanceDepartVolOiseauM: 0,
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_RE,
      nom: NOM_ROCHE_ECRITE,
      sentierIds: Object.freeze([ID_R1]),
      secteurId: ID_SECTEUR_RE,
      passages: passagesCandidat(ID_R1, typeSortie),
      denivelePositifM: D_PLUS_RE,
      deniveleNegatifM: D_MOINS_RE,
      deniveleSortieM: deniveleSortieCandidat(
        D_PLUS_RE,
        D_MOINS_RE,
        typeSortie,
      ),
      cotation: COTATION_MOYEN,
      verdict: VERDICT_FAVORABLE,
      disponible: true,
      distanceDepartVolOiseauM: DISTANCE_DEPART_RE_M,
      // Départ/arrivée ≠ trajet choisi — Données CASE
      departId: "RE-DEPART",
      arriveeId: "RE-ARRIVEE",
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_PN,
      nom: NOM_PN,
      sentierIds: Object.freeze([ID_P1]),
      secteurId: ID_SECTEUR_PN,
      passages: passagesCandidat(ID_P1, typeSortie),
      denivelePositifM: D_PLUS_PN,
      deniveleNegatifM: D_MOINS_PN,
      deniveleSortieM: deniveleSortieCandidat(
        D_PLUS_PN,
        D_MOINS_PN,
        typeSortie,
      ),
      cotation: COTATION_DIFFICILE,
      verdict: VERDICT_FAVORABLE,
      disponible: true,
      distanceDepartVolOiseauM: DISTANCE_DEPART_PN_M,
      departId: "PN-DEPART",
      arriveeId: "PN-ARRIVEE",
    }),
  ]);
}

function construireContexte(essai: Essai) {
  return gelerProfond({
    instant: INSTANT,
    trajetChoisi: gelerProfond({
      ...TRAJET_CHOISI,
      typeSortie: essai.typeSortie,
      allerRetour: essai.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
    }),
    filtres: gelerProfond({
      typeSortie: essai.typeSortie,
      allerRetour: essai.typeSortie === TYPE_SORTIE_ALLER_RETOUR,
      deniveleAccepte: essai.deniveleAccepte,
      difficulteMaximale: essai.difficulteMaximale,
    }),
    echelleCotation: ECHELLE_COTATION,
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    etatsSources: Object.freeze([
      gelerProfond({
        sentierId: ID_M1,
        etat: ETAT_SENTIER_FERME,
        aJour: true,
      }),
      gelerProfond({
        sentierId: ID_R1,
        etat: ETAT_SENTIER_OUVERT,
        aJour: true,
      }),
      gelerProfond({
        sentierId: ID_P1,
        etat: ETAT_SENTIER_OUVERT,
        aJour: true,
      }),
    ]),
    forcages: Object.freeze([]),
    regles: Object.freeze([]),
    previsions: gelerProfond({}),
    alertes: Object.freeze([]),
    vigilance: null,
    // Disponibles, même verdict — seuls filtres + distance départagent
    candidats: construireCandidats(essai.typeSortie),
    typeSortie: essai.typeSortie,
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

function nomParcours(id: string): string {
  if (id === ID_PARCOURS_RE) return NOM_ROCHE_ECRITE;
  if (id === ID_PARCOURS_PN) return NOM_PN;
  if (id === ID_PARCOURS_LPM) return NOM_LPM;
  return id;
}

function extraireTrajet(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const issue = enTexte(r.issue ?? r.statut ?? r.resultat ?? "");
  if (
    issue.includes("aucun") ||
    r.trajetConseille === null ||
    r.trajet === null
  ) {
    return null;
  }
  const trajet =
    (r.trajetConseille as Record<string, unknown> | undefined) ??
    (r.trajet as Record<string, unknown> | undefined);
  if (trajet == null || typeof trajet !== "object") {
    if (r.parcoursId != null || r.passages != null) {
      return r;
    }
    return null;
  }
  return trajet;
}

function idParcours(
  resultat: ResultatTrajetConseille,
  trajet: Record<string, unknown> | null,
): string | null {
  if (trajet == null) return null;
  const r = resultat as Record<string, unknown>;
  const id = enTexte(
    trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? r.parcoursId ?? "",
  );
  if (
    id === ID_PARCOURS_RE ||
    id === ID_PARCOURS_PN ||
    id === ID_PARCOURS_LPM
  ) {
    return id;
  }
  const texte = texteAgrege(trajet).toLowerCase();
  if (texte.includes("roche") || texte.includes(ID_R1.toLowerCase())) {
    return ID_PARCOURS_RE;
  }
  if (texte.includes("piton") || texte.includes(ID_P1.toLowerCase())) {
    return ID_PARCOURS_PN;
  }
  return id || null;
}

function typeSortieDuTrajet(trajet: Record<string, unknown>): string {
  const brut = enTexte(
    trajet.typeSortie ?? trajet.type ?? trajet.modeSortie ?? "",
  );
  if (
    brut === TYPE_SORTIE_ALLER_RETOUR ||
    brut.toLowerCase().includes("retour")
  ) {
    return TYPE_SORTIE_ALLER_RETOUR;
  }
  if (
    brut === TYPE_SORTIE_ALLER_SIMPLE ||
    brut.toLowerCase().includes("simple")
  ) {
    return TYPE_SORTIE_ALLER_SIMPLE;
  }
  const passages = (trajet.passages ?? []) as Record<string, unknown>[];
  const aRetour = passages.some((p) => {
    const s = enTexte(p.sens ?? p.sensPassage ?? "");
    return s.includes("retour") || s === String(SENS_PASSAGE_RETOUR);
  });
  return aRetour ? TYPE_SORTIE_ALLER_RETOUR : TYPE_SORTIE_ALLER_SIMPLE;
}

function deniveleDuTrajet(trajet: Record<string, unknown>): number | null {
  if (typeof trajet.deniveleSortieM === "number") return trajet.deniveleSortieM;
  if (typeof trajet.denivelePositifCumuleM === "number") {
    return trajet.denivelePositifCumuleM;
  }
  if (typeof trajet.denivelePositifM === "number") {
    return trajet.denivelePositifM;
  }
  if (typeof trajet.deniveleM === "number") return trajet.deniveleM;
  return null;
}

describe("CASE-TRAIL-28 — trajet conseillé conforme aux filtres", () => {
  it("test_CASE_TRAIL_28_trajet_conseille_conforme_aux_filtres", () => {
    // Ordre de cotation ≠ alphabétique (revue CASE)
    expect(ECHELLE_COTATION.indexOf(COTATION_MOYEN)).toBeLessThan(
      ECHELLE_COTATION.indexOf(COTATION_DIFFICILE),
    );
    expect(
      [...ECHELLE_COTATION].sort((a, b) => a.localeCompare(b)),
    ).not.toEqual([...ECHELLE_COTATION]);

    // Calculs à la main (Résultat attendu)
    expect(D_PLUS_RE + D_MOINS_RE).toBe(900);
    expect(D_PLUS_PN + D_MOINS_PN).toBe(1_400);
    expect(DISTANCE_DEPART_PN_M).toBeLessThan(DISTANCE_DEPART_RE_M);

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai);
      const resultat = choisirTrajetConseille(contexte);

      const trajet = extraireTrajet(resultat);

      if (essai.parcoursAttendu === null) {
        expect(trajet, `essai ${essai.n} : aucun trajet conseillé`).toBeNull();
        continue;
      }

      expect(
        trajet,
        `essai ${essai.n} : trajet conseillé présent`,
      ).toBeTruthy();
      const parcoursId = idParcours(resultat, trajet);
      expect(
        parcoursId,
        `essai ${essai.n} : parcours = ${nomParcours(essai.parcoursAttendu)}`,
      ).toBe(essai.parcoursAttendu);

      // Type de sortie demandé
      expect(
        typeSortieDuTrajet(trajet!),
        `essai ${essai.n} : type de sortie = ${essai.typeSortie}`,
      ).toBe(essai.typeSortie);

      // Dénivelé sur toute la sortie
      const denivele = deniveleDuTrajet(trajet!);
      if (denivele != null && essai.deniveleSortieAttendu != null) {
        expect(
          denivele,
          `essai ${essai.n} : dénivelé sortie = ${essai.deniveleSortieAttendu} m`,
        ).toBe(essai.deniveleSortieAttendu);
      }

      // Autre secteur accepté (RE / PN ≠ LPM)
      expect(parcoursId).not.toBe(ID_PARCOURS_LPM);
      const secteur = enTexte(trajet!.secteurId ?? trajet!.secteur ?? "");
      if (secteur.length > 0) {
        expect(secteur).not.toBe(ID_SECTEUR_LPM);
      }
    }

    // Essai 6 : aller simple à 800 m — le retour n'est pas ajouté
    const essai6 = ESSAIS.find((e) => e.n === 6)!;
    expect(essai6.deniveleSortieAttendu).toBe(D_PLUS_RE);
    expect(essai6.deniveleSortieAttendu).not.toBe(D_PLUS_RE + D_MOINS_RE);

    // Essais 4 et 5 : limite à 1 m près (900 vs 899)
    expect(ESSAIS.find((e) => e.n === 4)!.deniveleAccepte).toBe(900);
    expect(ESSAIS.find((e) => e.n === 5)!.deniveleAccepte).toBe(899);
  });
});
