/**
 * CASE-TRAIL-30 — Sans sentier désactivé : ni trajet conseillé ni message
 * (SPEC-TRAIL-07 AC-5, cas limites 7 et 9 ; REQ-008).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : état inconnu → TRAIL-36 ; déclenchement → TRAIL-26 ;
 * hors panel → TRAIL-29 ; vigilance secteur conseillé → TRAIL-58 ;
 * verdict → CALC-21/25 ; affichage → TRAIL-73.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - Issues SRV-DOM-048 : aucun sentier désactivé → rien (ni trajet,
 *   ni message d'absence)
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
const VERDICT_A_RISQUE = "a_risque" as const;
const DENIVELE_ACCEPTE = 1_000;
const ALERTE_TRAVAUX = "travaux";

type Etat = typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME;

type SentierTrajet = {
  readonly id: string;
  readonly etat: Etat;
  readonly panel: boolean;
};

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly sentiers: readonly SentierTrajet[];
  readonly verdict: typeof VERDICT_FAVORABLE | typeof VERDICT_A_RISQUE;
  readonly motifVerdict: string | null;
  readonly vigilanceMajeure: boolean;
  readonly alerteTravauxSurP1: boolean;
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | null;
};

function iso(h: number, m: number): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`;
}

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

const P1_OUVERT = Object.freeze({
  id: ID_P1,
  etat: ETAT_SENTIER_OUVERT,
  panel: true,
});
const P1_FERME = Object.freeze({
  id: ID_P1,
  etat: ETAT_SENTIER_FERME,
  panel: true,
});
const H1_OUVERT = Object.freeze({
  id: ID_H1,
  etat: ETAT_SENTIER_OUVERT,
  panel: false,
});

const ESSAIS: readonly Essai[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    sentiers: Object.freeze([P1_OUVERT]),
    verdict: VERDICT_FAVORABLE,
    motifVerdict: null,
    vigilanceMajeure: false,
    alerteTravauxSurP1: false,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 2 as const,
    sentiers: Object.freeze([P1_OUVERT]),
    verdict: VERDICT_A_RISQUE,
    motifVerdict: "vent",
    vigilanceMajeure: false,
    alerteTravauxSurP1: false,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 3 as const,
    sentiers: Object.freeze([P1_OUVERT]),
    verdict: VERDICT_A_RISQUE,
    motifVerdict: "vigilance",
    vigilanceMajeure: true,
    alerteTravauxSurP1: false,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 4 as const,
    sentiers: Object.freeze([P1_OUVERT]),
    // Verdict favorable — Données CASE (alerte travaux sans désactivation)
    verdict: VERDICT_FAVORABLE,
    motifVerdict: null,
    vigilanceMajeure: false,
    alerteTravauxSurP1: true,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 5 as const,
    sentiers: Object.freeze([H1_OUVERT]),
    verdict: VERDICT_A_RISQUE,
    motifVerdict: "vent",
    vigilanceMajeure: false,
    alerteTravauxSurP1: false,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 6 as const,
    sentiers: Object.freeze([H1_OUVERT, P1_OUVERT]),
    verdict: VERDICT_FAVORABLE,
    motifVerdict: null,
    vigilanceMajeure: false,
    alerteTravauxSurP1: false,
    parcoursAttendu: null,
  }),
  Object.freeze({
    n: 7 as const,
    sentiers: Object.freeze([P1_FERME]),
    verdict: VERDICT_A_RISQUE,
    motifVerdict: "fermeture",
    vigilanceMajeure: false,
    alerteTravauxSurP1: false,
    parcoursAttendu: ID_PARCOURS_RE,
  }),
]);

const SENTIERS = gelerProfond({
  [ID_H1]: gelerProfond({
    id: ID_H1,
    nom: ID_H1,
    dansPanelPilote: false,
    panelPilote: false,
  }),
  [ID_P1]: gelerProfond({
    id: ID_P1,
    nom: ID_P1,
    dansPanelPilote: true,
    panelPilote: true,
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

function construireTrajetChoisi(essai: Essai): Record<string, unknown> {
  const passages = essai.sentiers.map((s, i) =>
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
    sentierIds: Object.freeze(essai.sentiers.map((s) => s.id)),
    passages: Object.freeze(passages),
    verdict: essai.verdict,
    motifVerdict: essai.motifVerdict,
  });
}

function construireCandidats() {
  // Roche Écrite disponible dans les 7 essais ; Piton fermé ; sans vigilance RE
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
      vigilanceMajeure: false,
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
      disponible: false,
    }),
  ]);
}

function construireAlertes(essai: Essai): readonly Record<string, unknown>[] {
  if (!essai.alerteTravauxSurP1) return Object.freeze([]);
  return Object.freeze([
    gelerProfond({
      id: "alerte-travaux-p1",
      sentierId: ID_P1,
      libelle: ALERTE_TRAVAUX,
      type: ALERTE_TRAVAUX,
      enCours: true,
      // N'altère pas l'état du sentier — revue CASE
      desactiveSentier: false,
    }),
  ]);
}

function construireContexte(essai: Essai) {
  const etatsSources = Object.freeze([
    ...essai.sentiers.map((s) =>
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
    trajetChoisi: construireTrajetChoisi(essai),
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: DENIVELE_ACCEPTE,
      difficulteMaximale: null,
    }),
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    etatsSources,
    forcages: Object.freeze([]),
    // Aucune règle déclenchée — Données CASE (vent = grille générale seule)
    regles: Object.freeze([]),
    criteresDeclenchesSentiers: Object.freeze([]),
    grilleGenerale: gelerProfond({
      ventDepasseSeuil:
        essai.motifVerdict === "vent" || essai.n === 2 || essai.n === 5,
      seuilVentDepasse: essai.motifVerdict === "vent",
    }),
    previsions: gelerProfond({}),
    alertes: construireAlertes(essai),
    vigilance: essai.vigilanceMajeure
      ? gelerProfond({
          majeure: true,
          officielle: true,
          secteurIds: Object.freeze(["secteur-lpm"]),
        })
      : null,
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
  const c = r.trajetConseille ?? r.trajet_conseille ?? r.trajet;
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  const id = String(trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "");
  if (id === ID_PARCOURS_RE) return true;
  const texte = normaliser(texteAgrege(trajet));
  return (
    texte.includes("roche") ||
    texte.includes(ID_R1.toLowerCase()) ||
    texte.includes(normaliser(NOM_ROCHE_ECRITE))
  );
}

/** Les deux messages d'absence possibles (revue CASE). */
function messagesAbsence(resultat: ResultatTrajetConseille): {
  horsPanel: boolean;
  aucunCandidat: boolean;
  quelconque: boolean;
} {
  const r = resultat as Record<string, unknown>;
  const typeMsg = normaliser(
    String(
      r.typeMessage ??
        r.messageType ??
        r.issue ??
        r.codeMessage ??
        (r.message as Record<string, unknown> | undefined)?.type ??
        "",
    ),
  );
  const texte = normaliser(texteAgrege(r.message ?? r.messages ?? r));

  const horsPanel =
    typeMsg.includes("non_disponible_parcours") ||
    typeMsg.includes("hors_panel") ||
    (texte.includes("non disponible") && texte.includes("parcours"));

  const aucunCandidat =
    typeMsg.includes("aucun_trajet_conseille") ||
    texte.includes("aucun trajet conseille disponible") ||
    (texte.includes("aucun trajet conseille") &&
      !texte.includes("pour ce parcours"));

  const quelconque =
    horsPanel ||
    aucunCandidat ||
    typeMsg.includes("message") ||
    (texte.includes("trajet conseille") &&
      (texte.includes("non disponible") || texte.includes("aucun")));

  return { horsPanel, aucunCandidat, quelconque };
}

describe("CASE-TRAIL-30 — sans sentier désactivé, rien à conseiller", () => {
  it("test_CASE_TRAIL_30_sans_sentier_desactive_rien_a_conseiller", () => {
    expect(SENTIERS[ID_P1]!.dansPanelPilote).toBe(true);
    expect(SENTIERS[ID_H1]!.dansPanelPilote).toBe(false);

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai);

      // Verdict / vigilance / alerte fournis ; état inchangé (revue CASE)
      for (const s of essai.sentiers) {
        const etatSource = (
          contexte.etatsSources as readonly Record<string, unknown>[]
        ).find((e) => e.sentierId === s.id);
        expect(etatSource?.etat).toBe(s.etat);
      }
      if (essai.alerteTravauxSurP1) {
        const alerte = (contexte.alertes as readonly Record<string, unknown>[])[0];
        expect(alerte?.desactiveSentier).toBe(false);
        expect(
          (contexte.trajetChoisi as Record<string, unknown>).verdict,
        ).toBe(VERDICT_FAVORABLE);
      }

      const resultat = choisirTrajetConseille(
        contexte,
      ) as ResultatTrajetConseille;

      const conseille = extraireTrajetConseille(resultat);
      const msgs = messagesAbsence(resultat);

      if (essai.parcoursAttendu === null) {
        expect(
          conseille,
          `essai ${essai.n} : aucun trajet conseillé`,
        ).toBeNull();
        // Les deux messages d'absence absents — pas seulement le trajet
        expect(
          msgs.horsPanel,
          `essai ${essai.n} : pas de message hors panel`,
        ).toBe(false);
        expect(
          msgs.aucunCandidat,
          `essai ${essai.n} : pas de message aucun candidat`,
        ).toBe(false);
        expect(
          msgs.quelconque,
          `essai ${essai.n} : aucun message d'absence de trajet conseillé`,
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
      }
    }

    // Essai 5 : hors panel ouvert + à risque → aucun message (revue)
    const essai5 = ESSAIS.find((e) => e.n === 5)!;
    expect(essai5.sentiers.every((s) => !s.panel)).toBe(true);
    expect(essai5.verdict).toBe(VERDICT_A_RISQUE);
    expect(essai5.parcoursAttendu).toBeNull();

    // Essai 7 : P1 panel fermé → Roche Écrite (mêmes données générales)
    const essai7 = ESSAIS.find((e) => e.n === 7)!;
    expect(essai7.sentiers[0]!.etat).toBe(ETAT_SENTIER_FERME);
    expect(essai7.sentiers[0]!.panel).toBe(true);
    expect(essai7.parcoursAttendu).toBe(ID_PARCOURS_RE);
  });
});
