/**
 * CASE-TRAIL-29 — Sentier désactivé hors panel : message d'indisponibilité
 * (SPEC-TRAIL-07 AC-4, cas limite 6 ; REQ-008 ; équipe : trajet mixte).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : déclenchement panel → TRAIL-26 ; sans désactivation →
 * TRAIL-30 ; aucun candidat → TRAIL-31 ; alerte fermeture → TRAIL-18 ;
 * affichage message → TRAIL-73 ; formulation exacte hors périmètre.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - Issues : sentier désactivé hors panel → message
 *   « trajet conseillé non disponible pour ce parcours » (SRV-DOM-048)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_SIMPLE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  choisirTrajetConseille,
  type ResultatTrajetConseille,
} from "../../../src/domain/trail/index.js";

const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT = `${JOUR}T07:00:00.000${FUSEAU}`;

const ID_H1 = "H1";
const ID_H2 = "H2";
const ID_P1 = "P1";
const ID_R1 = "R1";
const ID_PN1 = "PN1";

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";
const NOM_LPM = "La Possession → Mafate";

const VERDICT_FAVORABLE = "favorable" as const;
const DENIVELE_ACCEPTE = 1_000;

/** Types de message — distinction revue CASE (pas la formulation exacte). */
const TYPE_MSG_HORS_PANEL = "trajet_conseille_non_disponible_parcours" as const;
const TYPE_MSG_AUCUN_CANDIDAT = "aucun_trajet_conseille_disponible" as const;

type Etat = typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME;

type Essai = {
  readonly n: 1 | 2 | 3 | 4;
  readonly sentiersTrajet: ReadonlyArray<{
    readonly id: string;
    readonly etat: Etat;
    readonly panel: boolean;
  }>;
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | null;
  readonly messageHorsPanel: boolean;
};

function iso(h: number, m: number): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`;
}

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

const ESSAIS: readonly Essai[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    sentiersTrajet: Object.freeze([
      Object.freeze({
        id: ID_H1,
        etat: ETAT_SENTIER_FERME,
        panel: false,
      }),
      Object.freeze({
        id: ID_H2,
        etat: ETAT_SENTIER_OUVERT,
        panel: false,
      }),
    ]),
    parcoursAttendu: null,
    messageHorsPanel: true,
  }),
  Object.freeze({
    n: 2 as const,
    sentiersTrajet: Object.freeze([
      Object.freeze({
        id: ID_H1,
        etat: ETAT_SENTIER_FERME,
        panel: false,
      }),
      Object.freeze({
        id: ID_P1,
        etat: ETAT_SENTIER_OUVERT,
        panel: true,
      }),
    ]),
    parcoursAttendu: null,
    messageHorsPanel: true,
  }),
  Object.freeze({
    n: 3 as const,
    sentiersTrajet: Object.freeze([
      Object.freeze({
        id: ID_H1,
        etat: ETAT_SENTIER_FERME,
        panel: false,
      }),
      Object.freeze({
        id: ID_H2,
        etat: ETAT_SENTIER_FERME,
        panel: false,
      }),
    ]),
    parcoursAttendu: null,
    messageHorsPanel: true,
  }),
  Object.freeze({
    n: 4 as const,
    sentiersTrajet: Object.freeze([
      Object.freeze({
        id: ID_H1,
        etat: ETAT_SENTIER_FERME,
        panel: false,
      }),
      Object.freeze({
        id: ID_P1,
        etat: ETAT_SENTIER_FERME,
        panel: true,
      }),
    ]),
    parcoursAttendu: ID_PARCOURS_RE,
    messageHorsPanel: false,
  }),
]);

const SENTIERS = gelerProfond({
  [ID_H1]: gelerProfond({
    id: ID_H1,
    nom: ID_H1,
    dansPanelPilote: false,
    panelPilote: false,
  }),
  [ID_H2]: gelerProfond({
    id: ID_H2,
    nom: ID_H2,
    dansPanelPilote: false,
    panelPilote: false,
  }),
  [ID_P1]: gelerProfond({
    id: ID_P1,
    nom: ID_P1,
    dansPanelPilote: true,
    panelPilote: true,
    // Sur LPM, pas sur Roche Écrite — Données CASE
    parcoursPiloteIds: Object.freeze([ID_PARCOURS_LPM]),
  }),
  [ID_R1]: gelerProfond({
    id: ID_R1,
    nom: ID_R1,
    dansPanelPilote: true,
    panelPilote: true,
    parcoursPiloteIds: Object.freeze([ID_PARCOURS_RE]),
    denivelePositifM: 500,
    cotation: "facile",
  }),
  [ID_PN1]: gelerProfond({
    id: ID_PN1,
    nom: ID_PN1,
    dansPanelPilote: true,
    panelPilote: true,
    parcoursPiloteIds: Object.freeze([ID_PARCOURS_PN]),
  }),
});

const PARCOURS_PILOTES = Object.freeze([
  gelerProfond({
    id: ID_PARCOURS_LPM,
    nom: NOM_LPM,
    sentierIds: Object.freeze([ID_P1]),
  }),
  gelerProfond({
    id: ID_PARCOURS_RE,
    nom: NOM_ROCHE_ECRITE,
    sentierIds: Object.freeze([ID_R1]),
    denivelePositifM: 500,
  }),
  gelerProfond({
    id: ID_PARCOURS_PN,
    nom: NOM_PN,
    sentierIds: Object.freeze([ID_PN1]),
  }),
]);

function construireTrajetChoisi(
  sentiers: Essai["sentiersTrajet"],
): Record<string, unknown> {
  const passages = sentiers.map((s, i) =>
    gelerProfond({
      sentierId: s.id,
      sens: SENS_PASSAGE_ALLER,
      debut: iso(8 + i, 0),
      fin: iso(8 + i, 50),
      etat: s.etat,
      dansPanelPilote: s.panel,
    }),
  );
  return gelerProfond({
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    sentierIds: Object.freeze(sentiers.map((s) => s.id)),
    passages: Object.freeze(passages),
  });
}

function construireCandidats() {
  // Roche Écrite disponible dans les 4 essais ; Piton fermé
  return Object.freeze([
    gelerProfond({
      parcoursId: ID_PARCOURS_RE,
      nom: NOM_ROCHE_ECRITE,
      sentierIds: Object.freeze([ID_R1]),
      passages: Object.freeze([
        gelerProfond({
          sentierId: ID_R1,
          sens: SENS_PASSAGE_ALLER,
          debut: iso(8, 0),
          fin: iso(9, 0),
          etat: ETAT_SENTIER_OUVERT,
        }),
      ]),
      denivelePositifM: 500,
      deniveleSortieM: 500,
      verdict: VERDICT_FAVORABLE,
      disponible: true,
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_PN,
      nom: NOM_PN,
      sentierIds: Object.freeze([ID_PN1]),
      passages: Object.freeze([
        gelerProfond({
          sentierId: ID_PN1,
          sens: SENS_PASSAGE_ALLER,
          debut: iso(8, 0),
          fin: iso(9, 0),
          etat: ETAT_SENTIER_FERME,
        }),
      ]),
      verdict: VERDICT_FAVORABLE,
      disponible: false,
    }),
  ]);
}

function construireContexte(essai: Essai) {
  const trajetChoisi = construireTrajetChoisi(essai.sentiersTrajet);
  const etatsSources = Object.freeze([
    ...essai.sentiersTrajet.map((s) =>
      gelerProfond({
        sentierId: s.id,
        etat: s.etat,
        aJour: true,
        connu: true,
      }),
    ),
    gelerProfond({
      sentierId: ID_R1,
      etat: ETAT_SENTIER_OUVERT,
      aJour: true,
      connu: true,
    }),
    gelerProfond({
      sentierId: ID_PN1,
      etat: ETAT_SENTIER_FERME,
      aJour: true,
      connu: true,
    }),
  ]);

  return gelerProfond({
    instant: INSTANT,
    trajetChoisi,
    // Copie figée pour détecter une mutation
    trajetChoisiReference: structuredClone(trajetChoisi),
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: DENIVELE_ACCEPTE,
      difficulteMaximale: null,
    }),
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    etatsSources,
    forcages: Object.freeze([]),
    regles: Object.freeze([]),
    previsions: gelerProfond({}),
    alertes: Object.freeze([]),
    vigilance: null,
    candidats: construireCandidats(),
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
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

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function extraireTrajetConseille(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const c =
    r.trajetConseille ??
    r.trajet_conseille ??
    (r.trajet as Record<string, unknown> | undefined);
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  const id = String(
    trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "",
  );
  if (id === ID_PARCOURS_RE) return true;
  const texte = normaliser(texteAgrege(trajet));
  return (
    texte.includes("roche") ||
    texte.includes(ID_R1.toLowerCase()) ||
    texte.includes(normaliser(NOM_ROCHE_ECRITE))
  );
}

/**
 * Type de message hors panel — distinct de « aucun trajet conseillé disponible ».
 * Compare le type / code, pas toute la formulation (revue CASE).
 */
function analyserMessage(resultat: ResultatTrajetConseille): {
  horsPanel: boolean;
  aucunCandidat: boolean;
} {
  const r = resultat as Record<string, unknown>;
  const typeMsg = String(
    r.typeMessage ??
      r.messageType ??
      r.issue ??
      r.codeMessage ??
      (r.message as Record<string, unknown> | undefined)?.type ??
      (r.message as Record<string, unknown> | undefined)?.code ??
      "",
  );
  const typeNorm = normaliser(typeMsg);
  const texte = normaliser(texteAgrege(r.message ?? r.messages ?? r));

  const horsPanelParType =
    typeNorm.includes("non_disponible_parcours") ||
    typeNorm.includes("hors_panel") ||
    typeMsg === TYPE_MSG_HORS_PANEL ||
    typeNorm.includes("trajet_conseille_non_disponible");

  const aucunParType =
    typeMsg === TYPE_MSG_AUCUN_CANDIDAT ||
    typeNorm.includes("aucun_trajet_conseille") ||
    (typeNorm.includes("aucun") && typeNorm.includes("candidat"));

  const horsPanelParTexte =
    (texte.includes("non disponible") && texte.includes("parcours")) ||
    (texte.includes("non disponible pour ce parcours") &&
      texte.includes("trajet conseille"));

  const aucunParTexte =
    texte.includes("aucun trajet conseille disponible") ||
    (texte.includes("aucun trajet conseille") &&
      !texte.includes("pour ce parcours"));

  return {
    horsPanel: horsPanelParType || (horsPanelParTexte && !aucunParType),
    aucunCandidat: aucunParType || (aucunParTexte && !horsPanelParType),
  };
}

function idsSentiersTrajet(trajet: Record<string, unknown>): string[] {
  if (Array.isArray(trajet.sentierIds)) {
    return (trajet.sentierIds as unknown[]).map(String);
  }
  const passages = (trajet.passages ??
    trajet.troncons ??
    trajet.sentiers ??
    []) as Record<string, unknown>[];
  return passages.map((p) =>
    String(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? ""),
  );
}

describe("CASE-TRAIL-29 — sentier désactivé hors panel, message", () => {
  it("test_CASE_TRAIL_29_sentier_desactive_hors_panel_message", () => {
    expect(DENIVELE_ACCEPTE).toBeGreaterThanOrEqual(500);
    expect(SENTIERS[ID_P1]!.dansPanelPilote).toBe(true);
    expect(SENTIERS[ID_H1]!.dansPanelPilote).toBe(false);

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai);
      const idsAvant = [
        ...(contexte.trajetChoisi.sentierIds as readonly string[]),
      ];

      const resultat = choisirTrajetConseille(
        contexte,
      ) as ResultatTrajetConseille;

      const conseille = extraireTrajetConseille(resultat);
      const messages = analyserMessage(resultat);

      if (essai.parcoursAttendu === null) {
        expect(
          conseille,
          `essai ${essai.n} : aucun trajet conseillé`,
        ).toBeNull();
        expect(
          messages.horsPanel,
          `essai ${essai.n} : message « non disponible pour ce parcours »`,
        ).toBe(true);
        // Distinct de l'absence de candidat (Roche Écrite est possible)
        expect(
          messages.aucunCandidat,
          `essai ${essai.n} : pas le message « aucun trajet conseillé disponible »`,
        ).toBe(false);
      } else {
        expect(
          conseille,
          `essai ${essai.n} : trajet conseillé présent`,
        ).toBeTruthy();
        expect(
          estRocheEcrite(conseille!),
          `essai ${essai.n} : trajet conseillé = Roche Écrite`,
        ).toBe(true);
        expect(
          messages.horsPanel,
          `essai ${essai.n} : aucun message d'indisponibilité hors panel`,
        ).toBe(false);
        expect(messages.aucunCandidat).toBe(false);
      }

      // Trajet choisi inchangé (sentiers et ordre)
      const choisiApres =
        ((resultat as Record<string, unknown>).trajetChoisi as
          | Record<string, unknown>
          | undefined) ?? contexte.trajetChoisi;
      expect(
        idsSentiersTrajet(choisiApres as Record<string, unknown>),
        `essai ${essai.n} : trajet choisi non modifié`,
      ).toEqual(idsAvant);

      for (const s of essai.sentiersTrajet) {
        if (s.etat === ETAT_SENTIER_FERME) {
          expect(
            idsSentiersTrajet(choisiApres as Record<string, unknown>),
            `essai ${essai.n} : sentier fermé ${s.id} conservé`,
          ).toContain(s.id);
        }
      }
    }

    // Essai 2 : P1 panel ouvert ne déclenche pas (revue CASE)
    const essai2 = ESSAIS.find((e) => e.n === 2)!;
    expect(
      essai2.sentiersTrajet.some(
        (s) => s.id === ID_P1 && s.etat === ETAT_SENTIER_OUVERT && s.panel,
      ),
    ).toBe(true);
    expect(essai2.messageHorsPanel).toBe(true);

    // Essai 4 : P1 panel fermé → message disparaît
    const essai4 = ESSAIS.find((e) => e.n === 4)!;
    expect(
      essai4.sentiersTrajet.some(
        (s) => s.id === ID_P1 && s.etat === ETAT_SENTIER_FERME && s.panel,
      ),
    ).toBe(true);
    expect(essai4.messageHorsPanel).toBe(false);
    expect(essai4.parcoursAttendu).toBe(ID_PARCOURS_RE);
  });
});
