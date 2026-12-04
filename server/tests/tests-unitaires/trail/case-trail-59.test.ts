/**
 * CASE-TRAIL-59 — Classement des candidats au trajet conseillé
 * (SPEC-TRAIL-07 AC-14, cas limite 12 ; REQ-029, R-19 ; P-8, P-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteur pur
 * `choisirTrajetConseille`, sans base, réseau ni horloge réelle ;
 * entrées figées (`Object.freeze`), heure passée en entrée, TZ=UTC.
 *
 * Frontière : alerte classement → TRAIL-43 ; filtres → TRAIL-27/28 ;
 * aucun candidat → TRAIL-31 ; verdict → CALC-21 ; vigilance → TRAIL-58 ;
 * reproductibilité → TRAIL-54 ; affichage avertissement → TRAIL-76.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille`
 *   ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048, `signature-server-domain.md`)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_SIMPLE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - Distances vol d'oiseau calculées par le moteur (geo via services /
 *   SRV-DOM-001..004) à partir des positions fournies — pas pré-calculées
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
const INSTANT = `${JOUR}T08:00:00.000${FUSEAU}`;

const ID_A = "A";
const ID_B = "B";
const ID_C = "C";

const ID_M1 = "M1";
const ID_R1 = "R1";
const ID_P1 = "P1";

/** Identifiants — Données CASE. */
const ID_PILOTE_1 = "pilote-1";
const ID_PILOTE_2 = "pilote-2";
const ID_PILOTE_3 = "pilote-3";

const NOM_MAFATE = "Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

type Verdict =
  | typeof VERDICT_FAVORABLE
  | typeof VERDICT_DEFAVORABLE
  | typeof VERDICT_A_RISQUE;

/** ID_PILOTE_1, ID_PILOTE_2 ou ID_PILOTE_3 (élargi par `gelerProfond`). */
type ParcoursId = string;

/** Positions — le moteur calcule les distances (revue CASE). */
type Position = { readonly lat: number; readonly lon: number };

/**
 * A fixé ; décalages est ≈ km à ~21°S (1° lat ≈ 111 km).
 * 5 km ≈ 0.045°, 10 km ≈ 0.09°, 30 km ≈ 0.27°, 1 km ≈ 0.009°.
 */
const POS_A: Position = Object.freeze({ lat: -21.1, lon: 55.3 });
const POS_B: Position = Object.freeze({ lat: -21.1, lon: 55.35 });
const POS_C: Position = Object.freeze({ lat: -21.1, lon: 55.4 });

const POS_RE_DEPART_30KM: Position = Object.freeze({
  lat: -21.1,
  lon: 55.3 + 0.27,
});
const POS_RE_DEPART_10KM: Position = Object.freeze({
  lat: -21.1,
  lon: 55.3 + 0.09,
});
const POS_RE_ARRIVEE_1KM: Position = Object.freeze({
  lat: -21.1,
  lon: 55.3 + 0.009,
});
const POS_RE_ARRIVEE_LOIN: Position = Object.freeze({
  lat: -21.15,
  lon: 55.3 + 0.3,
});

const POS_PN_DEPART_5KM: Position = Object.freeze({
  lat: -21.1,
  lon: 55.3 + 0.045,
});
const POS_PN_DEPART_10KM: Position = Object.freeze({
  lat: -21.05,
  lon: 55.3 + 0.09,
});
const POS_PN_ARRIVEE: Position = Object.freeze({
  lat: -21.2,
  lon: 55.3 + 0.1,
});

type CandidatSpec = {
  readonly parcoursId: ParcoursId;
  readonly nom: string;
  readonly sentierId: string;
  readonly verdict: Verdict;
  readonly departId: string;
  readonly arriveeId: string;
  readonly posDepart: Position;
  readonly posArrivee: Position;
  readonly avecAlerte: boolean;
  readonly ferme?: boolean;
};

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  /** Sentier désactivé du trajet choisi — écarte son parcours. */
  readonly sentierDesactive: string; // ID_M1 ou ID_P1
  readonly candidats: readonly CandidatSpec[];
  readonly parcoursAttendu: ParcoursId;
  readonly avertissementARisque: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

const ALERTE_MAFATE = gelerProfond({
  id: "alerte-mafate-1",
  sentierId: ID_M1,
  libelle: "travaux Mafate",
  message: "travaux Mafate",
  debut: `${JOUR}T00:00:00.000${FUSEAU}`,
  fin: null,
  desactiveSentier: false,
});

const ESSAIS = Object.freeze<readonly Essai[]>([
  // 1 — favorable > à risque malgré 30 km vs 5 km
  gelerProfond({
    n: 1 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_3,
        nom: NOM_PN,
        sentierId: ID_P1,
        verdict: VERDICT_A_RISQUE,
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        posDepart: POS_PN_DEPART_5KM,
        posArrivee: POS_PN_ARRIVEE,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: false,
  }),
  // 2 — défavorable > à risque
  gelerProfond({
    n: 2 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_DEFAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_3,
        nom: NOM_PN,
        sentierId: ID_P1,
        verdict: VERDICT_A_RISQUE,
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        posDepart: POS_PN_DEPART_5KM,
        posArrivee: POS_PN_ARRIVEE,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: false,
  }),
  // 3 — verdict avant conservation A→B
  gelerProfond({
    n: 3 as const,
    sentierDesactive: ID_P1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_1,
        nom: NOM_MAFATE,
        sentierId: ID_M1,
        verdict: VERDICT_A_RISQUE,
        departId: ID_A,
        arriveeId: ID_B,
        posDepart: POS_A,
        posArrivee: POS_B,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: false,
  }),
  // 4 — même verdict ; conservation A→B avant absence d'alerte
  gelerProfond({
    n: 4 as const,
    sentierDesactive: ID_P1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_1,
        nom: NOM_MAFATE,
        sentierId: ID_M1,
        verdict: VERDICT_FAVORABLE,
        departId: ID_A,
        arriveeId: ID_B,
        posDepart: POS_A,
        posArrivee: POS_B,
        avecAlerte: true,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_1,
    avertissementARisque: false,
  }),
  // 5 — comme 4 mais arrivée C (pas B) : seul le départ ne compte pas (P-8)
  gelerProfond({
    n: 5 as const,
    sentierDesactive: ID_P1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_1,
        nom: NOM_MAFATE,
        sentierId: ID_M1,
        verdict: VERDICT_FAVORABLE,
        departId: ID_A,
        arriveeId: ID_C,
        posDepart: POS_A,
        posArrivee: POS_C,
        avecAlerte: true,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: false,
  }),
  // 6 — proximité des départs (5 < 30) ; arrivée RE à 1 km ne compte pas
  gelerProfond({
    n: 6 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_1KM,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_3,
        nom: NOM_PN,
        sentierId: ID_P1,
        verdict: VERDICT_FAVORABLE,
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        posDepart: POS_PN_DEPART_5KM,
        posArrivee: POS_PN_ARRIVEE,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_3,
    avertissementARisque: false,
  }),
  // 7 — distances égales ; P-9 pilote-2 < pilote-3
  gelerProfond({
    n: 7 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_FAVORABLE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_10KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_3,
        nom: NOM_PN,
        sentierId: ID_P1,
        verdict: VERDICT_FAVORABLE,
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        posDepart: POS_PN_DEPART_10KM,
        posArrivee: POS_PN_ARRIVEE,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: false,
  }),
  // 8 — deux à risque → plus proche + avertissement
  gelerProfond({
    n: 8 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_A_RISQUE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
      gelerProfond({
        parcoursId: ID_PILOTE_3,
        nom: NOM_PN,
        sentierId: ID_P1,
        verdict: VERDICT_A_RISQUE,
        departId: "PN-DEPART",
        arriveeId: "PN-ARRIVEE",
        posDepart: POS_PN_DEPART_5KM,
        posArrivee: POS_PN_ARRIVEE,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_3,
    avertissementARisque: true,
  }),
  // 9 — seul candidat à risque (Piton fermé / écarté)
  gelerProfond({
    n: 9 as const,
    sentierDesactive: ID_M1,
    candidats: Object.freeze([
      gelerProfond({
        parcoursId: ID_PILOTE_2,
        nom: NOM_ROCHE_ECRITE,
        sentierId: ID_R1,
        verdict: VERDICT_A_RISQUE,
        departId: "RE-DEPART",
        arriveeId: "RE-ARRIVEE",
        posDepart: POS_RE_DEPART_30KM,
        posArrivee: POS_RE_ARRIVEE_LOIN,
        avecAlerte: false,
      }),
    ]),
    parcoursAttendu: ID_PILOTE_2,
    avertissementARisque: true,
  }),
]);

const PARCOURS_PILOTES = Object.freeze([
  gelerProfond({
    id: ID_PILOTE_1,
    nom: NOM_MAFATE,
    sentierIds: Object.freeze([ID_M1]),
  }),
  gelerProfond({
    id: ID_PILOTE_2,
    nom: NOM_ROCHE_ECRITE,
    sentierIds: Object.freeze([ID_R1]),
  }),
  gelerProfond({
    id: ID_PILOTE_3,
    nom: NOM_PN,
    sentierIds: Object.freeze([ID_P1]),
  }),
]);

const SENTIERS = gelerProfond({
  [ID_M1]: gelerProfond({ id: ID_M1, dansPanelPilote: true, panelPilote: true }),
  [ID_R1]: gelerProfond({ id: ID_R1, dansPanelPilote: true, panelPilote: true }),
  [ID_P1]: gelerProfond({ id: ID_P1, dansPanelPilote: true, panelPilote: true }),
});

function passage(
  sentierId: string,
  etat: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
) {
  return gelerProfond({
    sentierId,
    sens: SENS_PASSAGE_ALLER,
    debut: `${JOUR}T08:30:00.000${FUSEAU}`,
    fin: `${JOUR}T10:00:00.000${FUSEAU}`,
    etat,
    aJour: true,
  });
}

/**
 * Au plus deux candidats (sentier désactivé écarte son parcours).
 * Positions fournies — pas de distance pré-calculée (revue CASE).
 */
function construireCandidats(
  essai: Essai,
  ordreInverse: boolean,
): readonly Record<string, unknown>[] {
  const source = ordreInverse
    ? Object.freeze([...essai.candidats].reverse())
    : essai.candidats;

  return Object.freeze(
    source.map((c) =>
      gelerProfond({
        parcoursId: c.parcoursId,
        nom: c.nom,
        sentierIds: Object.freeze([c.sentierId]),
        passages: Object.freeze([
          passage(
            c.sentierId,
            c.ferme ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
          ),
        ]),
        verdict: c.verdict,
        departId: c.departId,
        arriveeId: c.arriveeId,
        // Positions : le moteur calcule vol d'oiseau et conservation
        depart: gelerProfond({
          id: c.departId,
          latitude: c.posDepart.lat,
          longitude: c.posDepart.lon,
          lat: c.posDepart.lat,
          lon: c.posDepart.lon,
        }),
        arrivee: gelerProfond({
          id: c.arriveeId,
          latitude: c.posArrivee.lat,
          longitude: c.posArrivee.lon,
          lat: c.posArrivee.lat,
          lon: c.posArrivee.lon,
        }),
        positionDepart: c.posDepart,
        positionArrivee: c.posArrivee,
      }),
    ),
  );
}

function construireAlertes(essai: Essai): readonly Record<string, unknown>[] {
  const alertes: Record<string, unknown>[] = [];
  for (const c of essai.candidats) {
    if (c.avecAlerte) {
      alertes.push(
        gelerProfond({
          ...ALERTE_MAFATE,
          sentierId: c.sentierId,
          id: `alerte-${c.sentierId}`,
        }),
      );
    }
  }
  return Object.freeze(alertes);
}

function construireTrajetChoisi(essai: Essai) {
  const sentierDesactive = essai.sentierDesactive;
  return gelerProfond({
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    departId: ID_A,
    arriveeId: ID_B,
    parcoursId:
      sentierDesactive === ID_M1 ? ID_PILOTE_1 : "trajet-a-b-mixte",
    sentierIds: Object.freeze([sentierDesactive]),
    passages: Object.freeze([passage(sentierDesactive, ETAT_SENTIER_FERME)]),
    depart: gelerProfond({
      id: ID_A,
      latitude: POS_A.lat,
      longitude: POS_A.lon,
      lat: POS_A.lat,
      lon: POS_A.lon,
    }),
    arrivee: gelerProfond({
      id: ID_B,
      latitude: POS_B.lat,
      longitude: POS_B.lon,
      lat: POS_B.lat,
      lon: POS_B.lon,
    }),
  });
}

function construireContexte(essai: Essai, ordreInverse: boolean) {
  return gelerProfond({
    instant: INSTANT,
    pointDepartSaisi: POS_A,
    trajetChoisi: construireTrajetChoisi(essai),
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 2_500,
      difficulteMaximale: null,
    }),
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    etatsSources: Object.freeze(
      essai.candidats.map((c) =>
        gelerProfond({
          sentierId: c.sentierId,
          etat: c.ferme ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT,
          aJour: true,
          connu: true,
        }),
      ),
    ),
    forcages: Object.freeze([]),
    regles: Object.freeze([]),
    previsions: gelerProfond({}),
    alertes: construireAlertes(essai),
    vigilance: null,
    // Verdicts fournis en entrée — Données CASE
    candidats: construireCandidats(essai, ordreInverse),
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
  if (c == null || typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function idParcoursTrajet(trajet: Record<string, unknown>): string {
  return String(trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "");
}

function estParcoursAttendu(
  trajet: Record<string, unknown>,
  attendu: ParcoursId,
): boolean {
  const id = idParcoursTrajet(trajet);
  if (id === attendu) return true;
  const texte = normaliser(texteAgrege(trajet));
  if (attendu === ID_PILOTE_2) {
    return (
      texte.includes("roche") ||
      texte.includes(normaliser(NOM_ROCHE_ECRITE))
    );
  }
  if (attendu === ID_PILOTE_3) {
    return (
      texte.includes("piton") || texte.includes(normaliser(NOM_PN))
    );
  }
  return (
    texte.includes("mafate") || texte.includes(normaliser(NOM_MAFATE))
  );
}

function aAvertissementARisque(
  resultat: ResultatTrajetConseille,
  trajet: Record<string, unknown>,
): boolean {
  const r = resultat as Record<string, unknown>;
  if (
    r.avertissementARisque === true ||
    r.avertissement === true ||
    trajet.avertissementARisque === true ||
    trajet.avertissement === true
  ) {
    return true;
  }
  const typeMsg = normaliser(
    String(
      r.typeAvertissement ??
        r.avertissementType ??
        trajet.typeAvertissement ??
        "",
    ),
  );
  const texte = normaliser(
    texteAgrege(r.avertissement ?? r.avertissements ?? r.message) +
      " " +
      texteAgrege(trajet.avertissement ?? trajet.messages ?? trajet),
  );
  return (
    typeMsg.includes("a_risque") ||
    typeMsg.includes("risque") ||
    (texte.includes("risque") &&
      (texte.includes("avert") ||
        texte.includes("dernier recours") ||
        texte.includes("attention")))
  );
}

function nombreTrajetsConseillees(
  resultat: ResultatTrajetConseille,
): number {
  const r = resultat as Record<string, unknown>;
  if (Array.isArray(r.trajetsConseillees)) return r.trajetsConseillees.length;
  if (Array.isArray(r.trajetsConseilles)) return r.trajetsConseilles.length;
  return extraireTrajet(resultat) != null ? 1 : 0;
}

function choisir(
  essai: Essai,
  ordreInverse: boolean,
): ResultatTrajetConseille {
  return choisirTrajetConseille(
    construireContexte(essai, ordreInverse),
  ) as ResultatTrajetConseille;
}

function assertEssai(
  essai: Essai,
  resultat: ResultatTrajetConseille,
  label: string,
): void {
  const conseille = extraireTrajet(resultat);
  expect(conseille, `${label} : trajet conseillé présent`).toBeTruthy();
  expect(
    nombreTrajetsConseillees(resultat),
    `${label} : un seul trajet conseillé`,
  ).toBe(1);
  expect(
    estParcoursAttendu(conseille!, essai.parcoursAttendu),
    `${label} : parcours = ${essai.parcoursAttendu}`,
  ).toBe(true);

  expect(
    aAvertissementARisque(resultat, conseille!),
    `${label} : avertissement à risque = ${essai.avertissementARisque}`,
  ).toBe(essai.avertissementARisque);
}

describe("CASE-TRAIL-59 — classement des candidats", () => {
  it("test_CASE_TRAIL_59_classement_des_candidats", () => {
    expect(ESSAIS).toHaveLength(9);
    expect(ID_PILOTE_2 < ID_PILOTE_3).toBe(true);

    // Essais 4 et 5 ne diffèrent que par l'arrivée de Mafate (B vs C)
    const e4 = ESSAIS.find((e) => e.n === 4)!;
    const e5 = ESSAIS.find((e) => e.n === 5)!;
    expect(e4.candidats[0]!.arriveeId).toBe(ID_B);
    expect(e5.candidats[0]!.arriveeId).toBe(ID_C);
    expect(e4.candidats[0]!.departId).toBe(e5.candidats[0]!.departId);
    expect(e4.candidats[0]!.verdict).toBe(e5.candidats[0]!.verdict);
    expect(e4.candidats[0]!.avecAlerte).toBe(e5.candidats[0]!.avecAlerte);
    expect(e4.parcoursAttendu).toBe(ID_PILOTE_1);
    expect(e5.parcoursAttendu).toBe(ID_PILOTE_2);

    // Essai 7 : positions → même distance (revue CASE)
    const e7 = ESSAIS.find((e) => e.n === 7)!;
    const dLonRe = Math.abs(e7.candidats[0]!.posDepart.lon - POS_A.lon);
    const dLonPn = Math.abs(e7.candidats[1]!.posDepart.lon - POS_A.lon);
    expect(dLonRe).toBe(dLonPn);

    // Essai 6 : arrivée RE à 1 km (ne doit pas départager)
    const e6 = ESSAIS.find((e) => e.n === 6)!;
    expect(
      Math.abs(e6.candidats[0]!.posArrivee.lon - POS_A.lon),
    ).toBeCloseTo(0.009, 5);

    let avertissements = 0;

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai, false);
      const candidats = contexte.candidats as readonly Record<
        string,
        unknown
      >[];

      // Au plus deux candidats
      expect(
        candidats.length,
        `essai ${essai.n} : ≤ 2 candidats`,
      ).toBeLessThanOrEqual(2);
      expect(candidats.length, `essai ${essai.n} : ≥ 1 candidat`).toBeGreaterThan(
        0,
      );

      // Pas de distance pré-calculée — positions présentes
      for (const c of candidats) {
        expect(
          c.distanceDepartVolOiseauM,
          `essai ${essai.n} : pas de distance pré-calculée`,
        ).toBeUndefined();
        expect(c.depart ?? c.positionDepart).toBeTruthy();
      }

      const resultat = choisir(essai, false);
      assertEssai(essai, resultat, `essai ${essai.n}`);

      if (essai.avertissementARisque) avertissements += 1;

      // Ordre inverse des candidats → mêmes résultats (revue CASE)
      const resultatInverse = choisir(essai, true);
      assertEssai(
        essai,
        resultatInverse,
        `essai ${essai.n} (ordre inverse)`,
      );
    }

    // Avertissements seulement essais 8 et 9
    expect(avertissements).toBe(2);
    for (const essai of ESSAIS) {
      if (essai.n <= 7) {
        expect(essai.avertissementARisque).toBe(false);
      } else {
        expect(essai.avertissementARisque).toBe(true);
      }
    }
  });
});
