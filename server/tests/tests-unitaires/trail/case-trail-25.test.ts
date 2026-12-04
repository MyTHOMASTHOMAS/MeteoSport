/**
 * CASE-TRAIL-25 — Cotation absente signalée et jamais déduite
 * (SPEC-TRAIL-06 AC-3, cas limites 1 et 2 ; REQ-006 ; équipe : agrégation
 * partielle / « non renseignée »).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteur pur, sans base, réseau ni horloge ;
 * données fournies directement au moteur (import REF hors périmètre) ;
 * entrées figées (`Object.freeze`) ; échelle fournie explicitement.
 *
 * Frontière : agrégation complète → TRAIL-23 ; profil → TRAIL-24 ;
 * affichage → TRAIL-70 ; refus import → REF-16.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `determinerDifficulteParcours` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-047 route-difficulty.engine,
 *   `signature-server-domain.md`)
 * - type `ResultatDifficulteParcours` ← via index trail/
 * - `SENS_PASSAGE_ALLER`, `TYPE_SORTIE_ALLER_SIMPLE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  SENS_PASSAGE_ALLER,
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

const DIFFICULTE_NON_RENSEIGNEE = "non_renseignee";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/**
 * Sentiers — Données CASE.
 * S1, S3 : 3 km, +200 m (cotés)
 * S2, S4 : 15 km, +1 500 m — cotation **absente** (pas « facile »)
 */
const SENTIER_S1 = Object.freeze({
  id: ID_S1,
  cotation: COTATION_MOYEN,
  longueurM: 3000,
  denivelePositifM: 200,
});

/** Cotation volontairement omise — revue : réellement absente. */
const SENTIER_S2 = Object.freeze({
  id: ID_S2,
  // pas de propriété `cotation`
  longueurM: 15000,
  denivelePositifM: 1500,
});

const SENTIER_S3 = Object.freeze({
  id: ID_S3,
  cotation: COTATION_FACILE,
  longueurM: 3000,
  denivelePositifM: 200,
});

const SENTIER_S4 = Object.freeze({
  id: ID_S4,
  // pas de propriété `cotation`
  longueurM: 15000,
  denivelePositifM: 1500,
});

const SENTIERS_PAR_ID = Object.freeze({
  [ID_S1]: SENTIER_S1,
  [ID_S2]: SENTIER_S2,
  [ID_S3]: SENTIER_S3,
  [ID_S4]: SENTIER_S4,
});

type PassageEntree = Readonly<{
  sentierId: string;
  cotation?: string;
  sens: string;
  longueurM: number;
  denivelePositifM: number;
}>;

type ParcoursFiche = Readonly<{
  n: number;
  idsAller: readonly string[];
  difficulteAttendue: string;
  sansCotation: readonly string[];
  calculPartiel: boolean;
  mentionDedduite: boolean;
}>;

/** Cinq parcours — Gherkin CASE. */
const PARCOURS: readonly ParcoursFiche[] = Object.freeze([
  Object.freeze({
    n: 1,
    idsAller: Object.freeze([ID_S1, ID_S2]),
    difficulteAttendue: COTATION_MOYEN,
    sansCotation: Object.freeze([ID_S2]),
    calculPartiel: true,
    mentionDedduite: true,
  }),
  Object.freeze({
    n: 2,
    idsAller: Object.freeze([ID_S2, ID_S3, ID_S4]),
    difficulteAttendue: COTATION_FACILE,
    sansCotation: Object.freeze([ID_S2, ID_S4]),
    calculPartiel: true,
    mentionDedduite: true,
  }),
  Object.freeze({
    n: 3,
    idsAller: Object.freeze([ID_S2, ID_S4]),
    difficulteAttendue: DIFFICULTE_NON_RENSEIGNEE,
    sansCotation: Object.freeze([ID_S2, ID_S4]),
    calculPartiel: false,
    mentionDedduite: false,
  }),
  Object.freeze({
    n: 4,
    idsAller: Object.freeze([ID_S2]),
    difficulteAttendue: DIFFICULTE_NON_RENSEIGNEE,
    sansCotation: Object.freeze([ID_S2]),
    calculPartiel: false,
    mentionDedduite: false,
  }),
  Object.freeze({
    n: 5,
    idsAller: Object.freeze([ID_S1, ID_S3]),
    difficulteAttendue: COTATION_MOYEN,
    sansCotation: Object.freeze([] as string[]),
    calculPartiel: false,
    mentionDedduite: true,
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
): readonly PassageEntree[] {
  return Object.freeze(
    idsAller.map((id) => {
      const s = SENTIERS_PAR_ID[id as keyof typeof SENTIERS_PAR_ID] as {
        id: string;
        cotation?: string;
        longueurM: number;
        denivelePositifM: number;
      };
      const base: PassageEntree = {
        sentierId: id,
        sens: SENS_PASSAGE_ALLER,
        longueurM: s.longueurM,
        denivelePositifM: s.denivelePositifM,
      };
      // Cotation absente : ne pas inventer « facile » ni autre valeur.
      if (typeof s.cotation === "string") {
        return Object.freeze({ ...base, cotation: s.cotation });
      }
      return Object.freeze(base);
    }),
  );
}

function determiner(fiche: ParcoursFiche): ResultatDifficulteParcours {
  return determinerDifficulteParcours(
    gelerProfond({
      passages: passagesDepuisIds(fiche.idsAller),
      echelleCotation: ECHELLE_COTATION,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
    }),
  );
}

function normaliserLibelle(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function estNonRenseignee(valeur: string): boolean {
  const n = normaliserLibelle(valeur);
  return (
    n === "non_renseignee" ||
    n === "cotation_non_renseignee" ||
    n.includes("non_renseign")
  );
}

function difficulteDuResultat(resultat: ResultatDifficulteParcours): string {
  const o = resultat as Record<string, unknown>;
  const d =
    o.difficulte ??
    o.difficulteGlobale ??
    o.difficulteParcours ??
    o.cotationMaximale;
  expect(
    d != null && enTexte(d).length > 0,
    "difficulté du parcours présente",
  ).toBe(true);
  return String(d);
}

function difficulteNormalisee(resultat: ResultatDifficulteParcours): string {
  const brut = difficulteDuResultat(resultat);
  if (estNonRenseignee(brut)) return DIFFICULTE_NON_RENSEIGNEE;
  return brut;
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

function cotationOuSignal(passage: Record<string, unknown>): {
  presente: boolean;
  valeur: string | null;
  nonRenseignee: boolean;
} {
  const c = passage.cotation ?? passage.difficulte;
  if (c == null || c === "") {
    return { presente: false, valeur: null, nonRenseignee: true };
  }
  const texte = enTexte(c);
  if (estNonRenseignee(texte)) {
    return { presente: true, valeur: texte, nonRenseignee: true };
  }
  // Signal alternatif : cotationAbsente / nonRenseignee
  if (
    passage.cotationAbsente === true ||
    passage.cotationNonRenseignee === true ||
    passage.cotationManquante === true
  ) {
    return { presente: true, valeur: texte, nonRenseignee: true };
  }
  return { presente: true, valeur: texte, nonRenseignee: false };
}

function sentiersSignalesSansCotation(
  resultat: ResultatDifficulteParcours,
): string[] {
  const o = resultat as Record<string, unknown>;
  const candidats = [
    o.sentiersSansCotation,
    o.cotationsAbsentes,
    o.sentiersSignalesSansCotation,
    o.manquesCotation,
  ];
  for (const c of candidats) {
    if (Array.isArray(c)) {
      return c.map((e) => {
        if (e != null && typeof e === "object") {
          const x = e as Record<string, unknown>;
          return String(x.sentierId ?? x.id ?? x.sentier ?? e);
        }
        return String(e);
      });
    }
  }

  // Repli : passages marqués non renseignés
  return passagesDuResultat(resultat)
    .filter((p) => cotationOuSignal(p).nonRenseignee)
    .map(idSentierPassage);
}

function estCalculPartiel(resultat: ResultatDifficulteParcours): boolean {
  const o = resultat as Record<string, unknown>;
  if (o.calculPartiel === true) return true;
  if (o.difficultePartielle === true) return true;
  if (o.complet === false) return true;
  if (o.calculComplet === false) return true;

  const signal = o.signalement ?? o.avertissement ?? o.mentionManque;
  if (signal && typeof signal === "object") {
    const s = signal as Record<string, unknown>;
    const t = enTexte(s.type ?? s.code ?? s.texte ?? "").toLowerCase();
    if (
      t.includes("partiel") ||
      t.includes("manque") ||
      t.includes("incomplet")
    ) {
      return true;
    }
  }
  if (typeof signal === "string") {
    const t = signal.toLowerCase();
    if (
      t.includes("partiel") ||
      t.includes("manque") ||
      t.includes("sans tous")
    ) {
      return true;
    }
  }

  const typeMention = enTexte(
    o.typeMention ?? o.mentionType ?? "",
  ).toLowerCase();
  if (typeMention.includes("partiel") || typeMention.includes("incomplet")) {
    return true;
  }

  return false;
}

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
    const t = enTexte(
      m.type ?? m.code ?? m.texte ?? m.libelle ?? "",
    ).toLowerCase();
    if (t.includes("deduit") || t.includes("déduit")) return true;
  }
  if (typeof mention === "string") {
    const t = mention.toLowerCase();
    if (t.includes("deduit") || t.includes("déduit")) return true;
  }
  return false;
}

function trierIds(ids: readonly string[]): string[] {
  return [...ids].sort();
}

describe("CASE-TRAIL-25 — cotation absente jamais déduite", () => {
  it("test_CASE_TRAIL_25_cotation_absente_jamais_deduite", () => {
    // ------------------------------------------------------------------
    // Préconditions Données / revue
    // ------------------------------------------------------------------
    expect("cotation" in SENTIER_S2, "S2 sans cotation en entrée").toBe(false);
    expect("cotation" in SENTIER_S4, "S4 sans cotation en entrée").toBe(false);
    expect(SENTIER_S1.cotation).toBe(COTATION_MOYEN);
    expect(SENTIER_S3.cotation).toBe(COTATION_FACILE);

    // Parcours 2 : absences avant et après le seul sentier coté ;
    // S2/S4 plus longs et plus raides que S3 (ne doivent pas dicter).
    expect(PARCOURS[1]!.idsAller).toEqual([ID_S2, ID_S3, ID_S4]);
    expect(SENTIER_S2.longueurM).toBeGreaterThan(SENTIER_S3.longueurM);
    expect(SENTIER_S4.longueurM).toBeGreaterThan(SENTIER_S3.longueurM);
    expect(SENTIER_S2.denivelePositifM).toBeGreaterThan(
      SENTIER_S3.denivelePositifM,
    );
    expect(SENTIER_S4.denivelePositifM).toBeGreaterThan(
      SENTIER_S3.denivelePositifM,
    );

    // Entrées : cotation absente, jamais remplacée par « facile »
    for (const id of [ID_S2, ID_S4]) {
      const p = passagesDepuisIds([id])[0]!;
      expect(
        "cotation" in p && p.cotation != null,
        `${id} : cotation absente des données`,
      ).toBe(false);
    }

    // ------------------------------------------------------------------
    // Cinq parcours
    // ------------------------------------------------------------------
    for (const fiche of PARCOURS) {
      const resultat = determiner(fiche);
      expect(resultat, `parcours ${fiche.n} : résultat`).toBeTruthy();

      expect(
        difficulteNormalisee(resultat),
        `parcours ${fiche.n} : difficulté`,
      ).toBe(fiche.difficulteAttendue);

      const signales = sentiersSignalesSansCotation(resultat);
      expect(
        trierIds(signales),
        `parcours ${fiche.n} : sentiers signalés sans cotation`,
      ).toEqual(trierIds(fiche.sansCotation));

      // Cotations de chaque sentier
      const passages = passagesDuResultat(resultat);
      for (const id of fiche.idsAller) {
        const p = passages.find((x) => idSentierPassage(x) === id);
        expect(p, `parcours ${fiche.n} : passage ${id}`).toBeTruthy();
        const cot = cotationOuSignal(p!);

        if (id === ID_S2 || id === ID_S4) {
          expect(
            cot.nonRenseignee,
            `parcours ${fiche.n} : ${id} cotation non renseignée`,
          ).toBe(true);
          // Jamais déduite en « facile » (ni autre cotation d'échelle)
          if (cot.valeur != null && !estNonRenseignee(cot.valeur)) {
            expect(
              [COTATION_FACILE, COTATION_MOYEN, COTATION_DIFFICILE].includes(
                cot.valeur,
              ),
              `${id} ne doit pas recevoir une cotation déduite`,
            ).toBe(false);
          }
        }

        if (id === ID_S1) {
          expect(cot.nonRenseignee).toBe(false);
          expect(cot.valeur).toBe(COTATION_MOYEN);
        }
        if (id === ID_S3) {
          expect(cot.nonRenseignee).toBe(false);
          expect(cot.valeur).toBe(COTATION_FACILE);
        }
      }

      // Calcul partiel (1, 2) vs complet (5) vs non renseignée (3, 4)
      if (fiche.calculPartiel) {
        expect(
          estCalculPartiel(resultat),
          `parcours ${fiche.n} : difficulté calculée sans tous les sentiers`,
        ).toBe(true);
      } else if (fiche.difficulteAttendue === DIFFICULTE_NON_RENSEIGNEE) {
        expect(
          difficulteNormalisee(resultat),
          `parcours ${fiche.n} : non renseignée`,
        ).toBe(DIFFICULTE_NON_RENSEIGNEE);
        // Un seul sentier sans cotation ne doit pas être confondu avec
        // « partiel » quand aucun n'est coté — déjà couvert par n°3/4.
      } else if (fiche.n === 5) {
        expect(
          estCalculPartiel(resultat),
          "parcours 5 : aucun manque signalé (calcul complet)",
        ).toBe(false);
        expect(signales).toEqual([]);
      }

      // Mention « difficulté déduite » — résultats 1, 2 et 5 uniquement
      // (hors portée si aucun sentier coté — CASE).
      if (fiche.mentionDedduite) {
        expect(
          aMentionDifficulteDedduite(resultat),
          `parcours ${fiche.n} : mention difficulté déduite`,
        ).toBe(true);
      }
    }

    // Totaux — Résultat attendu
    const avecManque = PARCOURS.filter((p) => p.sansCotation.length > 0);
    expect(avecManque).toHaveLength(4);
  });
});
