/**
 * CASE-TRAIL-37 — Candidat écarté si un sentier ne peut pas être vérifié
 * (SPEC-TRAIL-07 AC-9, cas limite 3 ; REQ-008, R-07 ; P-7, P-16, P-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : trajet choisi → TRAIL-36 ; fermeture/règle → TRAIL-27 ;
 * verdict manquant → CALC-27 ; classement → TRAIL-59 ; aucun candidat →
 * TRAIL-31 ; panne détaillée → TRAIL-21.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille`, `evaluerEtatSentier`
 *   ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 / SRV-DOM-046,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006)
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037) — situation 9 / P-7
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import { calculerVerdict } from "../../../src/domain/calc/index.js";
import { evaluerRegles } from "../../../src/domain/rules/index.js";
import {
  choisirTrajetConseille,
  evaluerEtatSentier,
  type ResultatEtatSentier,
  type ResultatTrajetConseille,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT = `${JOUR}T07:00:00.000${FUSEAU}`;

const PASSAGE_ALLER_DEBUT = `${JOUR}T09:10:00.000${FUSEAU}`;
const PASSAGE_ALLER_FIN = `${JOUR}T09:50:00.000${FUSEAU}`;
const PASSAGE_RETOUR_DEBUT = `${JOUR}T13:10:00.000${FUSEAU}`;
const PASSAGE_RETOUR_FIN = `${JOUR}T13:50:00.000${FUSEAU}`;
const PREV_ALLER = `${JOUR}T09:00:00.000${FUSEAU}`;
const PREV_RETOUR = `${JOUR}T13:00:00.000${FUSEAU}`;

const ETAT_IL_YA_49H = `2027-01-13T06:00:00.000${FUSEAU}`;
const ETAT_IL_YA_1H = `${JOUR}T06:00:00.000${FUSEAU}`;

const AGE_MAX_ETATS_H = 24;
const SEUIL_PLUIE_MMH = 10;
const PLUIE_FAIBLE = 2;
const DISTANCE_PN_M = 5_000;
const DISTANCE_RE_M = 30_000;

const ID_M1 = "M1";
const ID_P1 = "P1";
const ID_P2 = "P2";
const ID_R1 = "R1";
const ID_ZONE_P1 = "Z-P1";
const ID_REGLE = "regle-pluie-p1";
const NOM_REGLE = "pluie";

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";
const NOM_LPM = "La Possession → Mafate";

const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;

type MotifEcart =
  | "etat_inconnu"
  | "ferme"
  | "regle_non_evaluable_retour"
  | "regle_non_evaluable"
  | null;

type Situation = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  readonly sourceEnPanne: boolean;
  readonly aucuneSource: boolean;
  readonly aucunEtatJamais: boolean;
  readonly etatRecu: "ouvert" | "ferme" | null;
  readonly ageEtatH: number | null;
  readonly previsionRetourAbsente: boolean;
  readonly heurePassageEstimable: boolean;
  readonly rocheFermee: boolean;
  readonly ventGrilleManquant: boolean;
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | typeof ID_PARCOURS_PN;
  readonly motifEcartPiton: MotifEcart;
  readonly verdictAttendu:
    typeof VERDICT_FAVORABLE | typeof VERDICT_DEFAVORABLE;
  readonly incomplet: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 49,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "etat_inconnu" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 2 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: true,
    etatRecu: null,
    ageEtatH: null,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "etat_inconnu" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 3 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "etat_inconnu" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 4 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ferme" as const,
    ageEtatH: 1,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "ferme" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 5 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionRetourAbsente: true,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "regle_non_evaluable_retour" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 6 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionRetourAbsente: false,
    heurePassageEstimable: false,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_RE,
    motifEcartPiton: "regle_non_evaluable" as const,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 7 as const,
    sourceEnPanne: false,
    aucuneSource: true,
    aucunEtatJamais: true,
    etatRecu: null,
    ageEtatH: null,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_PN,
    motifEcartPiton: null,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 8 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: false,
    ventGrilleManquant: false,
    parcoursAttendu: ID_PARCOURS_PN,
    motifEcartPiton: null,
    verdictAttendu: VERDICT_FAVORABLE,
    incomplet: false,
  }),
  Object.freeze({
    n: 9 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionRetourAbsente: false,
    heurePassageEstimable: true,
    rocheFermee: true,
    ventGrilleManquant: true,
    parcoursAttendu: ID_PARCOURS_PN,
    motifEcartPiton: null,
    verdictAttendu: VERDICT_DEFAVORABLE,
    incomplet: true,
  }),
]);

const REGLE = gelerProfond({
  id: ID_REGLE,
  sensibilite: NOM_REGLE,
  nom: NOM_REGLE,
  donnee: "pluiePassage",
  agregation: "valeur_a_heure_passage",
  operateur: ">",
  seuil: SEUIL_PLUIE_MMH,
  unite: "mm/h",
  zoneId: ID_ZONE_P1,
  valideALaRecette: true,
  desactiveSiDeclenche: true,
});

function dateEtat(situation: Situation): string | null {
  if (situation.ageEtatH === 49) return ETAT_IL_YA_49H;
  if (situation.ageEtatH === 1) return ETAT_IL_YA_1H;
  return null;
}

function construireInformationsEtat(situation: Situation) {
  if (situation.aucunEtatJamais || situation.etatRecu == null) {
    return Object.freeze([]);
  }
  const date = dateEtat(situation)!;
  return Object.freeze([
    gelerProfond({
      etat:
        situation.etatRecu === "ouvert"
          ? ETAT_SENTIER_OUVERT
          : ETAT_SENTIER_FERME,
      recueLe: date,
      miseAJourLe: date,
      aJour: (situation.ageEtatH ?? 99) <= AGE_MAX_ETATS_H,
      sourceEnPanne: situation.sourceEnPanne,
    }),
  ]);
}

function passagesP1(situation: Situation) {
  const estimable = situation.heurePassageEstimable;
  return Object.freeze([
    gelerProfond({
      sens: SENS_PASSAGE_ALLER,
      debut: estimable ? PASSAGE_ALLER_DEBUT : null,
      fin: estimable ? PASSAGE_ALLER_FIN : null,
      heurePrevision: estimable ? PREV_ALLER : null,
      heurePassageEstimable: estimable,
      pluieMmH: PLUIE_FAIBLE,
    }),
    gelerProfond({
      sens: SENS_PASSAGE_RETOUR,
      debut: estimable ? PASSAGE_RETOUR_DEBUT : null,
      fin: estimable ? PASSAGE_RETOUR_FIN : null,
      heurePrevision: estimable ? PREV_RETOUR : null,
      heurePassageEstimable: estimable,
      // Situation 5 : prévision absente au retour seulement
      pluieMmH: situation.previsionRetourAbsente ? null : PLUIE_FAIBLE,
      previsionAbsente: situation.previsionRetourAbsente,
    }),
  ]);
}

function evaluerP1(situation: Situation): ResultatEtatSentier {
  const estimable = situation.heurePassageEstimable;
  const observationsAller = gelerProfond({
    [ID_ZONE_P1]: gelerProfond({ pluiePassage: PLUIE_FAIBLE }),
  });
  const observationsRetour = situation.previsionRetourAbsente
    ? gelerProfond({})
    : observationsAller;

  const evalAller = evaluerRegles(
    gelerProfond({
      criteres: Object.freeze([REGLE]),
      contexte: gelerProfond({
        sentierId: ID_P1,
        zoneId: ID_ZONE_P1,
        sensPassage: SENS_PASSAGE_ALLER,
        heurePassage: estimable ? new Date(PASSAGE_ALLER_DEBUT) : null,
        heurePassageEstimable: estimable,
        observations: observationsAller,
        ageMaxPrevisionsHeures: 24,
        instant: new Date(INSTANT),
      }),
    }) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  const evalRetour = evaluerRegles(
    gelerProfond({
      criteres: Object.freeze([REGLE]),
      contexte: gelerProfond({
        sentierId: ID_P1,
        zoneId: ID_ZONE_P1,
        sensPassage: SENS_PASSAGE_RETOUR,
        heurePassage: estimable ? new Date(PASSAGE_RETOUR_DEBUT) : null,
        heurePassageEstimable: estimable,
        observations: observationsRetour,
        previsionAbsente: situation.previsionRetourAbsente,
        ageMaxPrevisionsHeures: 24,
        instant: new Date(INSTANT),
      }),
    }) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  return evaluerEtatSentier(
    gelerProfond({
      sentierId: ID_P1,
      sentier: gelerProfond({
        id: ID_P1,
        dansPanelPilote: true,
        estPanelPilote: true,
        zoneId: ID_ZONE_P1,
        aucuneSourceJamais: situation.aucuneSource,
        aucuneSourceRattachee: situation.aucuneSource,
      }),
      informationsEtat: construireInformationsEtat(situation),
      sourceEtat: situation.aucuneSource
        ? null
        : gelerProfond({
            id: "src-etat-p1",
            enPanne: situation.sourceEnPanne,
            disponible: !situation.sourceEnPanne,
          }),
      sourceEnPanne: situation.sourceEnPanne,
      forcage: null,
      passages: passagesP1(situation),
      evaluationReglesAller: evalAller,
      evaluationReglesRetour: evalRetour,
      evaluationRegles: Object.freeze([evalAller, evalRetour]),
      criteres: Object.freeze([REGLE]),
      ageMaxHeures: AGE_MAX_ETATS_H,
      ageMaxPrevisionsHeures: 24,
      instant: new Date(INSTANT),
    }),
  );
}

function verdictCandidat(
  situation: Situation,
  parcoursId: string,
): Record<string, unknown> {
  if (!situation.ventGrilleManquant || parcoursId !== ID_PARCOURS_PN) {
    return gelerProfond({
      verdict: VERDICT_FAVORABLE,
      incomplet: false,
    });
  }

  // Situation 9 : vent manquant seulement dans la grille générale (P-7)
  const resultat = calculerVerdict(
    gelerProfond({
      instant: INSTANT,
      itineraires: Object.freeze([
        gelerProfond({
          parcoursId: ID_PARCOURS_PN,
          passages: passagesP1(situation),
        }),
      ]),
      grilleGenerale: gelerProfond({
        criteres: Object.freeze([
          gelerProfond({
            id: "vent",
            donnee: "ventKmH",
            // Donnée absente — aucune règle de sécurité de sentier
            valeur: null,
            manquante: true,
            utiliseeParRegleSecuriteSentier: false,
          }),
        ]),
      }),
      reglesSecuriteSentiers: Object.freeze([REGLE]),
      observations: gelerProfond({
        [ID_ZONE_P1]: gelerProfond({ pluiePassage: PLUIE_FAIBLE }),
        // vent volontairement absent
      }),
    }),
  ) as unknown as Record<string, unknown>;

  return gelerProfond({
    verdict: resultat.verdict ?? resultat.niveau ?? VERDICT_DEFAVORABLE,
    incomplet:
      resultat.incomplet === true ||
      resultat.verdictIncomplet === true ||
      normaliser(texteAgrege(resultat)).includes("incomplet"),
    traceVerdict: resultat,
  });
}

function construireCandidats(
  situation: Situation,
  etatP1: ResultatEtatSentier,
) {
  const verdictPn = verdictCandidat(situation, ID_PARCOURS_PN);

  return Object.freeze([
    gelerProfond({
      parcoursId: ID_PARCOURS_PN,
      nom: NOM_PN,
      sentierIds: Object.freeze([ID_P1, ID_P2]),
      distanceDepartVolOiseauM: DISTANCE_PN_M,
      passages: Object.freeze([
        ...passagesP1(situation).map((p) =>
          gelerProfond({
            ...p,
            sentierId: ID_P1,
            resultatEtat: etatP1,
          }),
        ),
        gelerProfond({
          sentierId: ID_P2,
          sens: SENS_PASSAGE_ALLER,
          etat: ETAT_SENTIER_OUVERT,
          aJour: true,
        }),
        gelerProfond({
          sentierId: ID_P2,
          sens: SENS_PASSAGE_RETOUR,
          etat: ETAT_SENTIER_OUVERT,
          aJour: true,
        }),
      ]),
      etatsSentiers: gelerProfond({ [ID_P1]: etatP1 }),
      // Pas la disponibilité pré-calculée du candidat — données P1 seules
      verdict: verdictPn.verdict,
      incomplet: verdictPn.incomplet,
      ventGrilleManquant: situation.ventGrilleManquant,
      departId: "PN-DEPART",
      arriveeId: "PN-ARRIVEE",
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_RE,
      nom: NOM_ROCHE_ECRITE,
      sentierIds: Object.freeze([ID_R1]),
      distanceDepartVolOiseauM: DISTANCE_RE_M,
      passages: Object.freeze([
        gelerProfond({
          sentierId: ID_R1,
          sens: SENS_PASSAGE_ALLER,
          etat: situation.rocheFermee
            ? ETAT_SENTIER_FERME
            : ETAT_SENTIER_OUVERT,
          aJour: true,
        }),
        gelerProfond({
          sentierId: ID_R1,
          sens: SENS_PASSAGE_RETOUR,
          etat: situation.rocheFermee
            ? ETAT_SENTIER_FERME
            : ETAT_SENTIER_OUVERT,
          aJour: true,
        }),
      ]),
      disponibleStructurelle: !situation.rocheFermee,
      verdict: VERDICT_FAVORABLE,
      incomplet: false,
      departId: "RE-DEPART",
      arriveeId: "RE-ARRIVEE",
    }),
  ]);
}

function choisir(situation: Situation, etatP1: ResultatEtatSentier) {
  return choisirTrajetConseille(
    gelerProfond({
      instant: INSTANT,
      trajetChoisi: gelerProfond({
        typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        allerRetour: true,
        parcoursId: ID_PARCOURS_LPM,
        sentierIds: Object.freeze([ID_M1]),
        passages: Object.freeze([
          gelerProfond({
            sentierId: ID_M1,
            sens: SENS_PASSAGE_ALLER,
            etat: ETAT_SENTIER_FERME,
            dansPanelPilote: true,
          }),
          gelerProfond({
            sentierId: ID_M1,
            sens: SENS_PASSAGE_RETOUR,
            etat: ETAT_SENTIER_FERME,
            dansPanelPilote: true,
          }),
        ]),
      }),
      filtres: gelerProfond({
        typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        deniveleAccepte: 2_000,
        difficulteMaximale: null,
      }),
      parcoursPilotes: Object.freeze([
        gelerProfond({
          id: ID_PARCOURS_LPM,
          nom: NOM_LPM,
          sentierIds: Object.freeze([ID_M1]),
        }),
        gelerProfond({
          id: ID_PARCOURS_RE,
          nom: NOM_ROCHE_ECRITE,
          sentierIds: Object.freeze([ID_R1]),
        }),
        gelerProfond({
          id: ID_PARCOURS_PN,
          nom: NOM_PN,
          sentierIds: Object.freeze([ID_P1, ID_P2]),
        }),
      ]),
      sentiers: gelerProfond({
        [ID_M1]: gelerProfond({ id: ID_M1, dansPanelPilote: true }),
        [ID_P1]: gelerProfond({
          id: ID_P1,
          dansPanelPilote: true,
          zoneId: ID_ZONE_P1,
        }),
        [ID_P2]: gelerProfond({ id: ID_P2, dansPanelPilote: true }),
        [ID_R1]: gelerProfond({ id: ID_R1, dansPanelPilote: true }),
      }),
      candidats: construireCandidats(situation, etatP1),
      regles: Object.freeze([REGLE]),
      forcages: Object.freeze([]),
      alertes: Object.freeze([]),
      vigilance: null,
      typeSortie: TYPE_SORTIE_ALLER_RETOUR,
    }),
  );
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
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function extraireTrajet(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const c = r.trajetConseille ?? r.trajet_conseille ?? r.trajet;
  if (c == null || typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function idParcours(
  resultat: ResultatTrajetConseille,
  trajet: Record<string, unknown> | null,
): string | null {
  if (trajet == null) return null;
  const id = enTexte(
    trajet.parcoursId ??
      trajet.id ??
      (resultat as Record<string, unknown>).parcoursId ??
      "",
  );
  if (id === ID_PARCOURS_RE || id === ID_PARCOURS_PN) return id;
  const t = normaliser(texteAgrege(trajet));
  if (t.includes("roche")) return ID_PARCOURS_RE;
  if (t.includes("piton")) return ID_PARCOURS_PN;
  return id || null;
}

function traceEcartePiton(
  resultat: ResultatTrajetConseille,
  motif: MotifEcart,
): boolean {
  if (motif == null) return true;
  const r = resultat as Record<string, unknown>;
  const trace = (r.trace ?? r.traceCalcul ?? r) as Record<string, unknown>;
  const ecartes =
    (trace.candidatsEcartes as unknown[]) ??
    (trace.parcoursEcartes as unknown[]) ??
    [];
  const texte = normaliser(texteAgrege(trace));

  const citePiton =
    texte.includes("piton") ||
    texte.includes(ID_PARCOURS_PN) ||
    texte.includes(ID_P1.toLowerCase());

  let motifOk = false;
  if (motif === "etat_inconnu") {
    motifOk = texte.includes("inconnu");
  } else if (motif === "ferme") {
    motifOk = texte.includes("ferm");
  } else if (motif === "regle_non_evaluable_retour") {
    motifOk =
      (texte.includes("non evaluable") || texte.includes("regle")) &&
      texte.includes("retour");
  } else if (motif === "regle_non_evaluable") {
    motifOk = texte.includes("non evaluable") || texte.includes("regle");
  }

  if (Array.isArray(ecartes)) {
    for (const e of ecartes) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const p = normaliser(enTexte(o.parcoursId ?? o.parcours ?? o.nom ?? ""));
      const m = normaliser(texteAgrege(o));
      if (
        p.includes("piton") ||
        p.includes(ID_PARCOURS_PN) ||
        m.includes(ID_P1.toLowerCase())
      ) {
        if (motif === "etat_inconnu") return m.includes("inconnu");
        if (motif === "ferme") return m.includes("ferm");
        if (motif === "regle_non_evaluable_retour") {
          return (
            (m.includes("non evaluable") || m.includes("regle")) &&
            m.includes("retour")
          );
        }
        if (motif === "regle_non_evaluable") {
          return m.includes("non evaluable") || m.includes("regle");
        }
      }
    }
  }

  return citePiton && motifOk;
}

describe("CASE-TRAIL-37 — candidat non vérifiable écarté", () => {
  it("test_CASE_TRAIL_37_candidat_non_verifiable_ecarte", () => {
    expect(DISTANCE_PN_M).toBeLessThan(DISTANCE_RE_M);
    expect(49).toBeGreaterThan(AGE_MAX_ETATS_H);

    // Sit. 2 vs 7 : sans état reçu ; seule la panne source les distingue
    const s2 = SITUATIONS.find((s) => s.n === 2)!;
    const s7 = SITUATIONS.find((s) => s.n === 7)!;
    expect(s2.aucunEtatJamais).toBe(true);
    expect(s7.aucunEtatJamais).toBe(true);
    expect(s2.sourceEnPanne).toBe(true);
    expect(s7.sourceEnPanne).toBe(false);
    expect(s7.aucuneSource).toBe(true);

    // Sit. 3 vs 4 : seule l'état reçu diffère
    const s3 = SITUATIONS.find((s) => s.n === 3)!;
    const s4 = SITUATIONS.find((s) => s.n === 4)!;
    expect(s3.sourceEnPanne).toBe(true);
    expect(s4.sourceEnPanne).toBe(true);
    expect(s3.etatRecu).toBe("ouvert");
    expect(s4.etatRecu).toBe("ferme");

    for (const situation of SITUATIONS) {
      const etatP1 = evaluerP1(situation);
      const resultat = choisir(situation, etatP1);
      const trajet = extraireTrajet(resultat);
      expect(
        trajet,
        `situation ${situation.n} : conseillé présent`,
      ).toBeTruthy();
      expect(
        idParcours(resultat, trajet),
        `situation ${situation.n} : parcours attendu`,
      ).toBe(situation.parcoursAttendu);

      if (situation.motifEcartPiton != null) {
        expect(
          traceEcartePiton(resultat, situation.motifEcartPiton),
          `situation ${situation.n} : trace écarte Piton (${situation.motifEcartPiton})`,
        ).toBe(true);
      }

      if (situation.n === 9) {
        const verdictPn = verdictCandidat(situation, ID_PARCOURS_PN);
        expect(verdictPn.verdict).toBe(VERDICT_DEFAVORABLE);
        expect(verdictPn.incomplet).toBe(true);
        // Vent manquant hors règles de sécurité sentier
        expect(situation.ventGrilleManquant).toBe(true);
        expect(situation.previsionRetourAbsente).toBe(false);
      }

      if (situation.n === 8) {
        // Piton normalement préféré (5 km < 30 km)
        expect(situation.parcoursAttendu).toBe(ID_PARCOURS_PN);
      }
    }
  });
});
