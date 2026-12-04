/**
 * CASE-TRAIL-23 — Difficulté du parcours = cotation la plus élevée
 * (SPEC-TRAIL-06 AC-1 ; REQ-006, REQ-032 ; équipe : agrégation parcours).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteur pur, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`) ; échelle fournie explicitement
 * (pas l'ordre alphabétique).
 *
 * Frontière : profil sans effet → TRAIL-24 ; cotation absente → TRAIL-25 ;
 * affichage → TRAIL-70 ; filtre difficulté construction → TRAIL-07 ;
 * cotations officielles → REF-01.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `determinerDifficulteParcours` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-047 route-difficulty.engine,
 *   `signature-server-domain.md`)
 * - type `ResultatDifficulteParcours` ← via index trail/
 * - `SENS_PASSAGE_ALLER`, `SENS_PASSAGE_RETOUR`,
 *   `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  determinerDifficulteParcours,
  type ResultatDifficulteParcours,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Échelle de cotation de test — Données CASE (ordre croissant fourni). */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const ECHELLE_COTATION = Object.freeze([
  COTATION_FACILE,
  COTATION_MOYEN,
  COTATION_DIFFICILE,
]);

/**
 * Type de mention attendu (libellé indicatif non comparé au mot près —
 * sommaire TRAIL / SPEC-TRAIL-06 AC-1).
 */
const TYPE_MENTION_DIFFICULTE_DEDDUITE = "difficulte_deduite";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/**
 * Sentiers — Données CASE.
 * S1 : 2 km, +300 m, « moyen »
 * S2 : 1 km, +100 m, « difficile »
 * S3, S4 : 10 km, +900 m chacun, « facile »
 */
const SENTIER_S1 = Object.freeze({
  id: ID_S1,
  cotation: COTATION_MOYEN,
  longueurM: 2000,
  denivelePositifM: 300,
});

const SENTIER_S2 = Object.freeze({
  id: ID_S2,
  cotation: COTATION_DIFFICILE,
  longueurM: 1000,
  denivelePositifM: 100,
});

const SENTIER_S3 = Object.freeze({
  id: ID_S3,
  cotation: COTATION_FACILE,
  longueurM: 10000,
  denivelePositifM: 900,
});

const SENTIER_S4 = Object.freeze({
  id: ID_S4,
  cotation: COTATION_FACILE,
  longueurM: 10000,
  denivelePositifM: 900,
});

const SENTIERS_PAR_ID = Object.freeze({
  [ID_S1]: SENTIER_S1,
  [ID_S2]: SENTIER_S2,
  [ID_S3]: SENTIER_S3,
  [ID_S4]: SENTIER_S4,
});

type PassageEntree = Readonly<{
  sentierId: string;
  cotation: string;
  sens: string;
  longueurM: number;
  denivelePositifM: number;
}>;

type ParcoursFiche = Readonly<{
  n: number;
  typeSortie: typeof TYPE_SORTIE_ALLER_SIMPLE | typeof TYPE_SORTIE_ALLER_RETOUR;
  idsAller: readonly string[];
  difficulteAttendue: string;
}>;

/** Six parcours — Gherkin CASE (sentiers dans l'ordre). */
const PARCOURS: readonly ParcoursFiche[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    idsAller: Object.freeze([ID_S1, ID_S2]),
    difficulteAttendue: COTATION_DIFFICILE,
  }),
  Object.freeze({
    n: 2,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    idsAller: Object.freeze([ID_S2, ID_S3, ID_S4]),
    difficulteAttendue: COTATION_DIFFICILE,
  }),
  Object.freeze({
    n: 3,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    idsAller: Object.freeze([ID_S3, ID_S1, ID_S4]),
    difficulteAttendue: COTATION_MOYEN,
  }),
  Object.freeze({
    n: 4,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    idsAller: Object.freeze([ID_S3, ID_S4]),
    difficulteAttendue: COTATION_FACILE,
  }),
  Object.freeze({
    n: 5,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    idsAller: Object.freeze([ID_S1]),
    difficulteAttendue: COTATION_MOYEN,
  }),
  Object.freeze({
    n: 6,
    typeSortie: TYPE_SORTIE_ALLER_RETOUR,
    idsAller: Object.freeze([ID_S1, ID_S2]),
    difficulteAttendue: COTATION_DIFFICILE,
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

function passagesDepuisIds(
  idsAller: readonly string[],
  allerRetour: boolean,
): readonly PassageEntree[] {
  const aller: PassageEntree[] = idsAller.map((id) => {
    const s = SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID];
    return Object.freeze({
      sentierId: id,
      cotation: s.cotation,
      sens: SENS_PASSAGE_ALLER,
      longueurM: s.longueurM,
      denivelePositifM: s.denivelePositifM,
    });
  });
  if (!allerRetour) return Object.freeze(aller);

  // Retour = tracé inverse (CASE-TRAIL-05 / SPEC-TRAIL-01).
  const retour: PassageEntree[] = [...idsAller].reverse().map((id) => {
    const s = SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID];
    return Object.freeze({
      sentierId: id,
      cotation: s.cotation,
      sens: SENS_PASSAGE_RETOUR,
      longueurM: s.longueurM,
      denivelePositifM: s.denivelePositifM,
    });
  });
  return Object.freeze([...aller, ...retour]);
}

function determiner(
  fiche: ParcoursFiche,
  idsAller: readonly string[],
): ResultatDifficulteParcours {
  const allerRetour = fiche.typeSortie === TYPE_SORTIE_ALLER_RETOUR;
  return determinerDifficulteParcours(
    gelerProfond({
      passages: passagesDepuisIds(idsAller, allerRetour),
      echelleCotation: ECHELLE_COTATION,
      typeSortie: fiche.typeSortie,
      allerRetour,
    }),
  );
}

function difficulteDuResultat(resultat: ResultatDifficulteParcours): string {
  const o = resultat as Record<string, unknown>;
  const d =
    o.difficulte ??
    o.difficulteGlobale ??
    o.difficulteParcours ??
    o.cotationMaximale;
  expect(typeof d, "difficulté du parcours présente").toBe("string");
  return String(d);
}

function passagesDuResultat(
  resultat: ResultatDifficulteParcours,
): readonly Record<string, unknown>[] {
  const o = resultat as Record<string, unknown>;
  const liste = (o.passages ?? o.troncons ?? o.sentiersEmpruntes ?? []) as
    unknown[] | undefined;
  expect(Array.isArray(liste), "passages / sentiers du résultat").toBe(true);
  return liste as Record<string, unknown>[];
}

function idSentierPassage(passage: Record<string, unknown>): string {
  return enTexte(
    passage.sentierId ??
      passage.sentier ??
      passage.idSentier ??
      passage.id ??
      "",
  );
}

function cotationPassage(passage: Record<string, unknown>): string {
  const c = passage.cotation ?? passage.difficulte;
  expect(typeof c, `cotation du sentier ${idSentierPassage(passage)}`).toBe(
    "string",
  );
  return String(c);
}

function sensPassage(
  passage: Record<string, unknown>,
): "aller" | "retour" | null {
  const sens = passage.sens ?? passage.sensPassage;
  if (sens == null) return null;
  if (sens === SENS_PASSAGE_ALLER || sens === "aller" || sens === "ALLER") {
    return "aller";
  }
  if (sens === SENS_PASSAGE_RETOUR || sens === "retour" || sens === "RETOUR") {
    return "retour";
  }
  const t = enTexte(sens).toLowerCase();
  if (t.includes("retour")) return "retour";
  if (t.includes("aller")) return "aller";
  return null;
}

/**
 * Mention « difficulté déduite » : on vérifie le type, pas la formulation
 * exacte (CASE + sommaire TRAIL ; échelle officielle / libellé hors périmètre).
 */
function aMentionDifficulteDedduite(
  resultat: ResultatDifficulteParcours,
): boolean {
  const o = resultat as Record<string, unknown>;

  if (o.mentionDifficulteDedduite === true) return true;
  if (o.difficulteDedduite === true) return true;

  const typeMention = o.typeMention ?? o.mentionType;
  if (
    typeof typeMention === "string" &&
    typeMention.toLowerCase().includes("deduit")
  ) {
    return true;
  }

  const mention = o.mention ?? o.mentionDifficulte;
  if (mention && typeof mention === "object") {
    const m = mention as Record<string, unknown>;
    const t = enTexte(m.type ?? m.code ?? m.kind ?? "").toLowerCase();
    if (t.includes("deduit") || t === TYPE_MENTION_DIFFICULTE_DEDDUITE) {
      return true;
    }
    const texte = enTexte(
      m.texte ?? m.libelle ?? m.message ?? "",
    ).toLowerCase();
    if (texte.includes("déduit") || texte.includes("deduit")) return true;
  }

  if (typeof mention === "string") {
    const t = mention.toLowerCase();
    if (t.includes("déduit") || t.includes("deduit")) return true;
  }

  return false;
}

function cotationsAttenduesAller(idsAller: readonly string[]): string[] {
  return idsAller.map(
    (id) => SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID].cotation,
  );
}

describe("CASE-TRAIL-23 — cotation la plus élevée du parcours", () => {
  it("test_CASE_TRAIL_23_cotation_la_plus_elevee_du_parcours", () => {
    // ------------------------------------------------------------------
    // Préconditions données (revue) : ordre d'échelle ≠ alphabétique ;
    // parcours 1/2 position du plus difficile ; parcours 2 ≠ fréquence /
    // longueur / dénivelé.
    // ------------------------------------------------------------------
    expect([...ECHELLE_COTATION].sort()).not.toEqual([...ECHELLE_COTATION]);
    expect([...ECHELLE_COTATION].sort().reverse()[0]).toBe(COTATION_MOYEN);

    expect(PARCOURS[0]!.idsAller.at(-1)).toBe(ID_S2);
    expect(SENTIER_S2.cotation).toBe(COTATION_DIFFICILE);
    expect(PARCOURS[1]!.idsAller[0]).toBe(ID_S2);

    expect(SENTIER_S2.longueurM).toBeLessThan(SENTIER_S3.longueurM);
    expect(SENTIER_S2.longueurM).toBeLessThan(SENTIER_S4.longueurM);
    expect(SENTIER_S2.denivelePositifM).toBeLessThan(
      SENTIER_S3.denivelePositifM,
    );
    expect(SENTIER_S2.denivelePositifM).toBeLessThan(
      SENTIER_S4.denivelePositifM,
    );
    const cotationsP2 = cotationsAttenduesAller(PARCOURS[1]!.idsAller);
    expect(cotationsP2.filter((c) => c === COTATION_FACILE)).toHaveLength(2);
    expect(cotationsP2.filter((c) => c === COTATION_DIFFICILE)).toHaveLength(1);

    // ------------------------------------------------------------------
    // Ordre nominal — 6 parcours
    // ------------------------------------------------------------------
    for (const fiche of PARCOURS) {
      const resultat = determiner(fiche, fiche.idsAller);
      expect(resultat, `parcours ${fiche.n} : résultat`).toBeTruthy();

      expect(
        difficulteDuResultat(resultat),
        `parcours ${fiche.n} : difficulté`,
      ).toBe(fiche.difficulteAttendue);

      expect(
        aMentionDifficulteDedduite(resultat),
        `parcours ${fiche.n} : mention difficulté déduite`,
      ).toBe(true);

      const passages = passagesDuResultat(resultat);
      const attendusAller = cotationsAttenduesAller(fiche.idsAller);

      if (fiche.typeSortie === TYPE_SORTIE_ALLER_SIMPLE) {
        expect(
          passages.map(cotationPassage),
          `parcours ${fiche.n} : cotations sentiers inchangées`,
        ).toEqual(attendusAller);
        for (let i = 0; i < fiche.idsAller.length; i++) {
          expect(idSentierPassage(passages[i]!)).toBe(fiche.idsAller[i]);
        }
      } else {
        // Parcours 6 : cotations à l'aller et au retour.
        const aller = passages.filter((p) => sensPassage(p) !== "retour");
        const retour = passages.filter((p) => sensPassage(p) === "retour");
        expect(
          aller.length,
          "parcours 6 : passages aller",
        ).toBeGreaterThanOrEqual(fiche.idsAller.length);
        expect(
          retour.length,
          "parcours 6 : passages retour",
        ).toBeGreaterThanOrEqual(fiche.idsAller.length);

        for (const id of fiche.idsAller) {
          const cotAttendue =
            SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID].cotation;
          const passagesSentier = passages.filter(
            (p) => idSentierPassage(p) === id,
          );
          expect(
            passagesSentier.length,
            `parcours 6 : sentier ${id} à l'aller et au retour`,
          ).toBeGreaterThanOrEqual(2);
          for (const p of passagesSentier) {
            expect(cotationPassage(p), `cotation ${id}`).toBe(cotAttendue);
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // Ordre inverse des sentiers → mêmes difficultés (revue)
    // ------------------------------------------------------------------
    for (const fiche of PARCOURS) {
      const idsInverses = Object.freeze([...fiche.idsAller].reverse());
      const resultat = determiner(fiche, idsInverses);
      expect(
        difficulteDuResultat(resultat),
        `parcours ${fiche.n} inversé : même difficulté`,
      ).toBe(fiche.difficulteAttendue);
      expect(
        aMentionDifficulteDedduite(resultat),
        `parcours ${fiche.n} inversé : mention`,
      ).toBe(true);

      const passages = passagesDuResultat(resultat);
      for (const id of fiche.idsAller) {
        const cotAttendue =
          SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID].cotation;
        const trouves = passages.filter((p) => idSentierPassage(p) === id);
        expect(trouves.length, `sentier ${id} présent`).toBeGreaterThanOrEqual(
          1,
        );
        for (const p of trouves) {
          expect(cotationPassage(p)).toBe(cotAttendue);
        }
      }
    }
  });
});
