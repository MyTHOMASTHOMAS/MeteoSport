/**
 * CASE-TRAIL-43 — Candidat sous alerte accepté, mais moins bien classé
 * (SPEC-TRAIL-07 AC-10, cas limite 10 ; REQ-026, R-02, R-11 ; équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteur pur
 * `choisirTrajetConseille`, sans base, réseau ni horloge réelle ;
 * entrées figées (`Object.freeze`), heure passée en entrée, TZ=UTC.
 *
 * Frontière : classement complet → TRAIL-59 ; alertes terminées /
 * jointes serveur → TRAIL-34 ; affichage → TRAIL-75.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille`
 *   ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048, `signature-server-domain.md`)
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
/** Instant d'affichage fixé à 10h00 (Gherkin). */
const INSTANT = `${JOUR}T10:00:00.000${FUSEAU}`;

const ID_A = "A";
const ID_B = "B";

const ID_M1 = "M1";
const ID_R1 = "R1";
const ID_P1 = "P1";

const ID_PARCOURS_MAFATE = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";

const NOM_MAFATE = "Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

/** Distances à vol d'oiseau depuis A (P-8) — Données CASE. */
const DISTANCE_PN_M = 5_000;
const DISTANCE_RE_M = 30_000;
const DISTANCE_MAFATE_M = 0;

const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;

/** Alerte de référence essais 1 et 6 — seule la date de fin diffère. */
const ALERTE_PN_COMMUNE = Object.freeze({
  id: "alerte-pn-1",
  sentierId: ID_P1,
  libelle: "travaux Piton",
  message: "travaux Piton",
  debut: `${JOUR}T00:00:00.000${FUSEAU}`,
  // Sans limite de durée par défaut (essais 1–5)
  fin: null as string | null,
  // N'écarte pas le candidat (R-02 / R-11)
  desactiveSentier: false,
});

type Verdict = typeof VERDICT_FAVORABLE | typeof VERDICT_DEFAVORABLE;

type ParcoursId =
  | typeof ID_PARCOURS_MAFATE
  | typeof ID_PARCOURS_RE
  | typeof ID_PARCOURS_PN;

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6;
  /** Sentier désactivé du trajet choisi — écarte son parcours. */
  readonly sentierDesactive: string; // ID_M1 ou ID_P1
  readonly rocheFermee: boolean;
  readonly verdictRoche: Verdict;
  readonly verdictPiton: Verdict;
  readonly verdictMafate: Verdict;
  readonly nbAlertesRoche: 0 | 1;
  readonly nbAlertesPiton: 0 | 1 | 3;
  readonly nbAlertesMafate: 0 | 1;
  /** Fin de l'alerte unique du Piton (essai 6 = 09h59). */
  readonly finAlertePiton: string | null;
  readonly parcoursAttendu: ParcoursId;
  readonly nbAlertesJointes: 0 | 1 | 3;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

const ESSAIS = Object.freeze<readonly Essai[]>([
  // 1 — même verdict ; sans alerte préféré malgré 30 km > 5 km
  gelerProfond({
    n: 1 as const,
    sentierDesactive: ID_M1,
    rocheFermee: false,
    verdictRoche: VERDICT_FAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 0 as const,
    nbAlertesPiton: 1 as const,
    nbAlertesMafate: 0 as const,
    finAlertePiton: null,
    parcoursAttendu: ID_PARCOURS_RE,
    nbAlertesJointes: 0 as const,
  }),
  // 2 — les deux ont ≥ 1 alerte ; le nombre ne compte pas ; 5 km < 30 km
  gelerProfond({
    n: 2 as const,
    sentierDesactive: ID_M1,
    rocheFermee: false,
    verdictRoche: VERDICT_FAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 1 as const,
    nbAlertesPiton: 3 as const,
    nbAlertesMafate: 0 as const,
    finAlertePiton: null,
    parcoursAttendu: ID_PARCOURS_PN,
    nbAlertesJointes: 3 as const,
  }),
  // 3 — seul Piton admissible (Roche fermée) ; accepté avec son alerte
  gelerProfond({
    n: 3 as const,
    sentierDesactive: ID_M1,
    rocheFermee: true,
    verdictRoche: VERDICT_FAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 0 as const,
    nbAlertesPiton: 1 as const,
    nbAlertesMafate: 0 as const,
    finAlertePiton: null,
    parcoursAttendu: ID_PARCOURS_PN,
    nbAlertesJointes: 1 as const,
  }),
  // 4 — favorable passe avant défavorable, même avec une alerte
  gelerProfond({
    n: 4 as const,
    sentierDesactive: ID_M1,
    rocheFermee: false,
    verdictRoche: VERDICT_DEFAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 0 as const,
    nbAlertesPiton: 1 as const,
    nbAlertesMafate: 0 as const,
    finAlertePiton: null,
    parcoursAttendu: ID_PARCOURS_PN,
    nbAlertesJointes: 1 as const,
  }),
  // 5 — conservation A→B passe avant l'absence d'alerte
  gelerProfond({
    n: 5 as const,
    sentierDesactive: ID_P1,
    rocheFermee: false,
    verdictRoche: VERDICT_FAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 0 as const,
    nbAlertesPiton: 0 as const,
    nbAlertesMafate: 1 as const,
    finAlertePiton: null,
    parcoursAttendu: ID_PARCOURS_MAFATE,
    nbAlertesJointes: 1 as const,
  }),
  // 6 — comme 1, mais alerte Piton terminée 09h59 < 10h00 → 5 km gagne
  gelerProfond({
    n: 6 as const,
    sentierDesactive: ID_M1,
    rocheFermee: false,
    verdictRoche: VERDICT_FAVORABLE,
    verdictPiton: VERDICT_FAVORABLE,
    verdictMafate: VERDICT_FAVORABLE,
    nbAlertesRoche: 0 as const,
    nbAlertesPiton: 1 as const,
    nbAlertesMafate: 0 as const,
    finAlertePiton: `${JOUR}T09:59:00.000${FUSEAU}`,
    parcoursAttendu: ID_PARCOURS_PN,
    nbAlertesJointes: 0 as const,
  }),
]);

const PARCOURS_PILOTES = Object.freeze([
  gelerProfond({
    id: ID_PARCOURS_MAFATE,
    nom: NOM_MAFATE,
    sentierIds: Object.freeze([ID_M1]),
    departId: ID_A,
    arriveeId: ID_B,
  }),
  gelerProfond({
    id: ID_PARCOURS_RE,
    nom: NOM_ROCHE_ECRITE,
    sentierIds: Object.freeze([ID_R1]),
    departId: "RE-DEPART",
    arriveeId: "RE-ARRIVEE",
    distanceDepartVolOiseauM: DISTANCE_RE_M,
  }),
  gelerProfond({
    id: ID_PARCOURS_PN,
    nom: NOM_PN,
    sentierIds: Object.freeze([ID_P1]),
    departId: "PN-DEPART",
    arriveeId: "PN-ARRIVEE",
    distanceDepartVolOiseauM: DISTANCE_PN_M,
  }),
]);

const SENTIERS = gelerProfond({
  [ID_M1]: gelerProfond({
    id: ID_M1,
    dansPanelPilote: true,
    panelPilote: true,
  }),
  [ID_R1]: gelerProfond({
    id: ID_R1,
    dansPanelPilote: true,
    panelPilote: true,
  }),
  [ID_P1]: gelerProfond({
    id: ID_P1,
    dansPanelPilote: true,
    panelPilote: true,
  }),
});

function passage(
  sentierId: string,
  etat: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
) {
  return gelerProfond({
    sentierId,
    sens: SENS_PASSAGE_ALLER,
    debut: `${JOUR}T10:30:00.000${FUSEAU}`,
    fin: `${JOUR}T12:00:00.000${FUSEAU}`,
    etat,
    aJour: true,
  });
}

function construireAlertes(
  sentierId: string,
  nb: number,
  finUnique: string | null,
): readonly Record<string, unknown>[] {
  if (nb <= 0) return Object.freeze([]);

  const alertes: Record<string, unknown>[] = [];
  for (let i = 1; i <= nb; i += 1) {
    const estAlerteCommunePn =
      sentierId === ID_P1 && nb === 1 && i === 1;
    alertes.push(
      gelerProfond({
        id: estAlerteCommunePn
          ? ALERTE_PN_COMMUNE.id
          : `alerte-${sentierId}-${i}`,
        sentierId,
        libelle: estAlerteCommunePn
          ? ALERTE_PN_COMMUNE.libelle
          : `alerte ${sentierId} #${i}`,
        message: estAlerteCommunePn
          ? ALERTE_PN_COMMUNE.message
          : `alerte ${sentierId} #${i}`,
        debut: ALERTE_PN_COMMUNE.debut,
        // Essais 1 et 6 : même alerte, seule la fin change
        fin: estAlerteCommunePn ? finUnique : null,
        desactiveSentier: false,
      }),
    );
  }
  return Object.freeze(alertes);
}

/**
 * Au plus deux candidats : le parcours du sentier désactivé est écarté
 * (revue CASE). Pas de classement pré-calculé — alertes avec dates.
 */
function construireCandidats(essai: Essai) {
  const candidats: Record<string, unknown>[] = [];

  if (essai.sentierDesactive !== ID_M1) {
    candidats.push(
      gelerProfond({
        parcoursId: ID_PARCOURS_MAFATE,
        nom: NOM_MAFATE,
        sentierIds: Object.freeze([ID_M1]),
        passages: Object.freeze([passage(ID_M1, ETAT_SENTIER_OUVERT)]),
        // Conserve départ A et arrivée B (Données CASE)
        departId: ID_A,
        arriveeId: ID_B,
        distanceDepartVolOiseauM: DISTANCE_MAFATE_M,
        verdict: essai.verdictMafate,
        // Pas de disponibilité / rang pré-calculés
      }),
    );
  }

  if (!essai.rocheFermee) {
    candidats.push(
      gelerProfond({
        parcoursId: ID_PARCOURS_RE,
        nom: NOM_ROCHE_ECRITE,
        sentierIds: Object.freeze([ID_R1]),
        passages: Object.freeze([passage(ID_R1, ETAT_SENTIER_OUVERT)]),
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        distanceDepartVolOiseauM: DISTANCE_RE_M,
        verdict: essai.verdictRoche,
      }),
    );
  }

  if (essai.sentierDesactive !== ID_P1) {
    candidats.push(
      gelerProfond({
        parcoursId: ID_PARCOURS_PN,
        nom: NOM_PN,
        sentierIds: Object.freeze([ID_P1]),
        passages: Object.freeze([
          passage(
            ID_P1,
            (essai.sentierDesactive as unknown) === ID_P1
              ? ETAT_SENTIER_FERME
              : ETAT_SENTIER_OUVERT,
          ),
        ]),
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        distanceDepartVolOiseauM: DISTANCE_PN_M,
        verdict: essai.verdictPiton,
      }),
    );
  }

  return Object.freeze(candidats);
}

function construireAlertesEssai(
  essai: Essai,
): readonly Record<string, unknown>[] {
  return Object.freeze([
    ...construireAlertes(ID_R1, essai.nbAlertesRoche, null),
    ...construireAlertes(ID_P1, essai.nbAlertesPiton, essai.finAlertePiton),
    ...construireAlertes(ID_M1, essai.nbAlertesMafate, null),
  ]);
}

function construireTrajetChoisi(essai: Essai) {
  const sentierDesactive = essai.sentierDesactive;
  const sentiersChoisis =
    sentierDesactive === ID_M1
      ? Object.freeze([ID_M1])
      : Object.freeze([ID_P1, ID_R1]);

  return gelerProfond({
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    departId: ID_A,
    arriveeId: ID_B,
    // Trajet choisi de A à B
    parcoursId:
      sentierDesactive === ID_M1 ? ID_PARCOURS_MAFATE : "trajet-a-b",
    sentierIds: sentiersChoisis,
    passages: Object.freeze(
      sentiersChoisis.map((id) =>
        passage(
          id,
          id === sentierDesactive
            ? ETAT_SENTIER_FERME
            : ETAT_SENTIER_OUVERT,
        ),
      ),
    ),
  });
}

function construireContexte(essai: Essai) {
  const etatM1 =
    essai.sentierDesactive === ID_M1
      ? ETAT_SENTIER_FERME
      : ETAT_SENTIER_OUVERT;
  const etatP1 =
    essai.sentierDesactive === ID_P1
      ? ETAT_SENTIER_FERME
      : ETAT_SENTIER_OUVERT;
  const etatR1 = essai.rocheFermee
    ? ETAT_SENTIER_FERME
    : ETAT_SENTIER_OUVERT;

  return gelerProfond({
    instant: INSTANT,
    trajetChoisi: construireTrajetChoisi(essai),
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 2_500,
      difficulteMaximale: null,
    }),
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    etatsSources: Object.freeze([
      gelerProfond({
        sentierId: ID_M1,
        etat: etatM1,
        aJour: true,
        connu: true,
      }),
      gelerProfond({
        sentierId: ID_R1,
        etat: etatR1,
        aJour: true,
        connu: true,
      }),
      gelerProfond({
        sentierId: ID_P1,
        etat: etatP1,
        aJour: true,
        connu: true,
      }),
    ]),
    forcages: Object.freeze([]),
    regles: Object.freeze([]),
    previsions: gelerProfond({}),
    // Alertes avec dates — pas un classement déjà calculé (revue CASE)
    alertes: construireAlertesEssai(essai),
    vigilance: null,
    candidats: construireCandidats(essai),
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

function extraireTrajet(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const c =
    r.trajetConseille ?? r.trajet_conseille ?? r.trajet ?? r.parcours;
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function idParcoursTrajet(trajet: Record<string, unknown>): string {
  return String(
    trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "",
  );
}

function estParcoursAttendu(
  trajet: Record<string, unknown>,
  attendu: ParcoursId,
): boolean {
  const id = idParcoursTrajet(trajet);
  if (id === attendu) return true;

  const texte = normaliser(texteAgrege(trajet));
  if (attendu === ID_PARCOURS_RE) {
    return (
      texte.includes("roche") ||
      texte.includes(normaliser(NOM_ROCHE_ECRITE))
    );
  }
  if (attendu === ID_PARCOURS_PN) {
    return (
      texte.includes("piton") || texte.includes(normaliser(NOM_PN))
    );
  }
  return (
    texte.includes("mafate") ||
    texte.includes(normaliser(NOM_MAFATE)) ||
    id === ID_PARCOURS_MAFATE
  );
}

/**
 * Liste complète des alertes jointes au trajet conseillé
 * (pas seulement un compteur opaque).
 */
function alertesJointes(
  resultat: ResultatTrajetConseille,
  trajet: Record<string, unknown>,
): unknown[] {
  const r = resultat as Record<string, unknown>;
  const sources: unknown[] = [
    trajet.alertes,
    trajet.alertesEnCours,
    trajet.alertesJointes,
    r.alertesTrajetConseille,
    r.alertesConseille,
  ];

  for (const source of sources) {
    if (Array.isArray(source)) return [...source];
  }

  // Fallback : chercher un tableau d'alertes rattaché au conseillé
  const texteCles = Object.keys(trajet);
  for (const cle of texteCles) {
    if (
      normaliser(cle).includes("alerte") &&
      Array.isArray(trajet[cle])
    ) {
      return [...(trajet[cle] as unknown[])];
    }
  }
  return [];
}

describe("CASE-TRAIL-43 — effet d'une alerte sur le classement", () => {
  it("test_CASE_TRAIL_43_effet_d_une_alerte_sur_le_classement", () => {
    // Essais 1 et 6 ne diffèrent que par la date de fin de l'alerte Piton
    const e1 = ESSAIS.find((e) => e.n === 1)!;
    const e6 = ESSAIS.find((e) => e.n === 6)!;
    expect(e1.nbAlertesPiton).toBe(e6.nbAlertesPiton);
    expect(e1.nbAlertesRoche).toBe(e6.nbAlertesRoche);
    expect(e1.verdictPiton).toBe(e6.verdictPiton);
    expect(e1.verdictRoche).toBe(e6.verdictRoche);
    expect(e1.sentierDesactive).toBe(e6.sentierDesactive);
    expect(e1.finAlertePiton).toBeNull();
    expect(e6.finAlertePiton).toBe(`${JOUR}T09:59:00.000${FUSEAU}`);

    // Essai 2 : nombres d'alertes différents (1 vs 3) — non comparés
    const e2 = ESSAIS.find((e) => e.n === 2)!;
    expect(e2.nbAlertesRoche).toBe(1);
    expect(e2.nbAlertesPiton).toBe(3);
    expect(e2.nbAlertesRoche).not.toBe(e2.nbAlertesPiton);

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai);
      const candidats = contexte.candidats as readonly Record<
        string,
        unknown
      >[];

      // Au plus deux candidats (sentier désactivé écarte son parcours)
      expect(
        candidats.length,
        `essai ${essai.n} : ≤ 2 candidats`,
      ).toBeLessThanOrEqual(2);
      expect(
        candidats.some((c) => {
          const id = String(c.parcoursId ?? "");
          if (essai.sentierDesactive === ID_M1) {
            return id === ID_PARCOURS_MAFATE;
          }
          return id === ID_PARCOURS_PN;
        }),
        `essai ${essai.n} : parcours du sentier désactivé absent`,
      ).toBe(false);

      // Alertes fournies avec dates (pas un rang pré-calculé)
      const alertes = contexte.alertes as readonly Record<
        string,
        unknown
      >[];
      for (const a of alertes) {
        expect(a.debut, `essai ${essai.n} : alerte.debut`).toBeTruthy();
        expect("fin" in a, `essai ${essai.n} : alerte.fin présente`).toBe(
          true,
        );
        expect(a.desactiveSentier).toBe(false);
        expect(
          a.rang ?? a.rangClassement ?? a.scoreAlerte,
          `essai ${essai.n} : pas de classement pré-calculé sur l'alerte`,
        ).toBeUndefined();
      }

      const resultat = choisirTrajetConseille(
        contexte,
      ) as ResultatTrajetConseille;

      const conseille = extraireTrajet(resultat);
      expect(
        conseille,
        `essai ${essai.n} : trajet conseillé présent`,
      ).toBeTruthy();
      expect(
        estParcoursAttendu(conseille!, essai.parcoursAttendu),
        `essai ${essai.n} : trajet conseillé = ${essai.parcoursAttendu}`,
      ).toBe(true);

      // Liste complète des alertes jointes au trajet conseillé
      const jointes = alertesJointes(resultat, conseille!);
      expect(
        jointes.length,
        `essai ${essai.n} : ${essai.nbAlertesJointes} alerte(s) jointe(s)`,
      ).toBe(essai.nbAlertesJointes);

      // Une alerte n'écarte pas le candidat (essais 2, 3, 4, 5)
      if (essai.nbAlertesJointes > 0) {
        expect(
          conseille,
          `essai ${essai.n} : candidat sous alerte accepté`,
        ).toBeTruthy();
      }
    }

    // Essai 4 : verdict avant absence d'alerte
    expect(ESSAIS.find((e) => e.n === 4)!.verdictRoche).toBe(
      VERDICT_DEFAVORABLE,
    );
    expect(ESSAIS.find((e) => e.n === 4)!.nbAlertesPiton).toBe(1);
    expect(ESSAIS.find((e) => e.n === 4)!.parcoursAttendu).toBe(
      ID_PARCOURS_PN,
    );

    // Essai 5 : conservation départ/arrivée avant absence d'alerte
    expect(ESSAIS.find((e) => e.n === 5)!.nbAlertesMafate).toBe(1);
    expect(ESSAIS.find((e) => e.n === 5)!.nbAlertesRoche).toBe(0);
    expect(ESSAIS.find((e) => e.n === 5)!.parcoursAttendu).toBe(
      ID_PARCOURS_MAFATE,
    );
  });
});
