/**
 * CASE-TRAIL-36 — Information manquante sur le trajet choisi : aucun trajet conseillé
 * (SPEC-TRAIL-07 AC-8, cas limite 8 ; REQ-103, R-02, R-07 ; P-16, P-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : candidat → TRAIL-37 ; états/dates → TRAIL-21 ;
 * heure non estimable → TRAIL-69 ; tous connus → TRAIL-30 ;
 * affichage → TRAIL-68 ; verdict → CALC-27.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `evaluerEtatSentier`, `choisirTrajetConseille`
 *   ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 / SRV-DOM-048,
 *   `signature-server-domain.md`)
 * - `evaluerRegles` ← `server/src/domain/rules/index.js`
 *   (SRV-DOM-007 → SRV-DOM-006)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_SIMPLE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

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
const PASSAGE_DEBUT = `${JOUR}T09:10:00.000${FUSEAU}`;
const PASSAGE_FIN = `${JOUR}T09:50:00.000${FUSEAU}`;
const HEURE_PREV = `${JOUR}T09:00:00.000${FUSEAU}`;

const AGE_MAX_ETATS_H = 24;
const SEUIL_PLUIE_MMH = 10;
const PLUIE_FAIBLE = 2;
const DENIVELE_ACCEPTE = 1_000;

const ID_P1 = "P1";
const ID_R1 = "R1";
const ID_PN1 = "PN1";
const ID_ZONE = "Z-P1";
const ID_REGLE = "regle-pluie-p1";
const NOM_REGLE = "pluie";

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";
const NOM_LPM = "La Possession → Mafate";

const VERDICT_FAVORABLE = "favorable" as const;
const ISSUE_NON_DECLENCHEE = "non_declenchee" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

type InfoAttendue =
  | "inconnu_source_indisponible"
  | "regle_non_evaluable"
  | "disponible_par_defaut"
  | "ferme_avec_panne";

type Situation = {
  readonly n: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly sourceEnPanne: boolean;
  readonly aucuneSource: boolean;
  readonly aucunEtatJamais: boolean;
  readonly etatRecu: "ouvert" | "ferme" | null;
  /** Heures depuis la réception de l'état. */
  readonly ageEtatH: number | null;
  readonly previsionAbsente: boolean;
  readonly heurePassageEstimable: boolean;
  readonly infoAttendue: InfoAttendue;
  readonly invitation: boolean | "non_verifiee";
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | null;
  readonly desactive: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

/** Dates d'état explicites — Données CASE. */
const ETAT_IL_YA_49H = `${JOUR.replace("15", "13")}T06:00:00.000${FUSEAU}`; // ~49 h avant 07h le 15
const ETAT_IL_YA_1H = `${JOUR}T06:00:00.000${FUSEAU}`;

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 49,
    previsionAbsente: false,
    heurePassageEstimable: true,
    infoAttendue: "inconnu_source_indisponible" as const,
    invitation: true,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 2 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionAbsente: true,
    heurePassageEstimable: true,
    infoAttendue: "regle_non_evaluable" as const,
    invitation: true,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 3 as const,
    sourceEnPanne: false,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionAbsente: false,
    heurePassageEstimable: false,
    infoAttendue: "regle_non_evaluable" as const,
    invitation: true,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 4 as const,
    sourceEnPanne: false,
    aucuneSource: true,
    aucunEtatJamais: true,
    etatRecu: null,
    ageEtatH: null,
    previsionAbsente: false,
    heurePassageEstimable: true,
    infoAttendue: "disponible_par_defaut" as const,
    invitation: false,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 5 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: true,
    etatRecu: null,
    ageEtatH: null,
    previsionAbsente: false,
    heurePassageEstimable: true,
    infoAttendue: "inconnu_source_indisponible" as const,
    invitation: true,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 6 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ouvert" as const,
    ageEtatH: 1,
    previsionAbsente: false,
    heurePassageEstimable: true,
    infoAttendue: "inconnu_source_indisponible" as const,
    invitation: true,
    parcoursAttendu: null,
    desactive: false,
  }),
  Object.freeze({
    n: 7 as const,
    sourceEnPanne: true,
    aucuneSource: false,
    aucunEtatJamais: false,
    etatRecu: "ferme" as const,
    ageEtatH: 1,
    previsionAbsente: false,
    heurePassageEstimable: true,
    infoAttendue: "ferme_avec_panne" as const,
    invitation: "non_verifiee" as const,
    parcoursAttendu: ID_PARCOURS_RE,
    desactive: true,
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
  zoneId: ID_ZONE,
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

function evaluerP1(situation: Situation): ResultatEtatSentier {
  const heureEstimable = situation.heurePassageEstimable;
  const observations = situation.previsionAbsente
    ? gelerProfond({})
    : gelerProfond({
        [ID_ZONE]: gelerProfond({ pluiePassage: PLUIE_FAIBLE }),
      });

  const evaluation = evaluerRegles(
    (gelerProfond({
      criteres: Object.freeze([REGLE]),
      contexte: gelerProfond({
        sentierId: ID_P1,
        zoneId: ID_ZONE,
        sensPassage: SENS_PASSAGE_ALLER,
        heurePassage: heureEstimable ? new Date(PASSAGE_DEBUT) : null,
        heurePassageEstimable: heureEstimable,
        debutPassage: heureEstimable ? new Date(PASSAGE_DEBUT) : null,
        finPassage: heureEstimable ? new Date(PASSAGE_FIN) : null,
        heurePrevision: heureEstimable ? new Date(HEURE_PREV) : null,
        observations,
        ageMaxPrevisionsHeures: 24,
        previsionAbsente: situation.previsionAbsente,
        instant: new Date(INSTANT),
      }),
    })) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  return evaluerEtatSentier(
    gelerProfond({
      sentierId: ID_P1,
      sentier: gelerProfond({
        id: ID_P1,
        dansPanelPilote: true,
        estPanelPilote: true,
        zoneId: ID_ZONE,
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
      passages: Object.freeze([
        gelerProfond({
          sens: SENS_PASSAGE_ALLER,
          debut: heureEstimable ? PASSAGE_DEBUT : null,
          fin: heureEstimable ? PASSAGE_FIN : null,
          heurePrevision: heureEstimable ? HEURE_PREV : null,
          heurePassageEstimable: heureEstimable,
        }),
      ]),
      evaluationRegles: evaluation,
      criteres: Object.freeze([REGLE]),
      observations,
      ageMaxHeures: AGE_MAX_ETATS_H,
      ageMaxPrevisionsHeures: 24,
      instant: new Date(INSTANT),
    }),
  );
}

function choisirConseille(
  situation: Situation,
  etatP1: ResultatEtatSentier,
): ResultatTrajetConseille {
  const etatObj = etatP1 as Record<string, unknown>;
  const trajetChoisi = gelerProfond({
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    sentierIds: Object.freeze([ID_P1]),
    passages: Object.freeze([
      gelerProfond({
        sentierId: ID_P1,
        sens: SENS_PASSAGE_ALLER,
        debut: situation.heurePassageEstimable ? PASSAGE_DEBUT : null,
        fin: situation.heurePassageEstimable ? PASSAGE_FIN : null,
        etat: etatObj.etat ?? etatObj.etatSentier,
        dansPanelPilote: true,
        resultatEtat: etatP1,
      }),
    ]),
  });

  return choisirTrajetConseille(
    gelerProfond({
      instant: INSTANT,
      trajetChoisi,
      filtres: gelerProfond({
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        deniveleAccepte: DENIVELE_ACCEPTE,
        difficulteMaximale: null,
      }),
      parcoursPilotes: Object.freeze([
        gelerProfond({
          id: ID_PARCOURS_LPM,
          nom: NOM_LPM,
          sentierIds: Object.freeze([ID_P1]),
        }),
        gelerProfond({
          id: ID_PARCOURS_RE,
          nom: NOM_ROCHE_ECRITE,
          sentierIds: Object.freeze([ID_R1]),
        }),
        gelerProfond({
          id: ID_PARCOURS_PN,
          nom: NOM_PN,
          sentierIds: Object.freeze([ID_PN1]),
        }),
      ]),
      sentiers: gelerProfond({
        [ID_P1]: gelerProfond({
          id: ID_P1,
          dansPanelPilote: true,
          panelPilote: true,
        }),
        [ID_R1]: gelerProfond({
          id: ID_R1,
          dansPanelPilote: true,
          panelPilote: true,
          denivelePositifM: 500,
        }),
        [ID_PN1]: gelerProfond({
          id: ID_PN1,
          dansPanelPilote: true,
          panelPilote: true,
        }),
      }),
      etatsSentiers: gelerProfond({ [ID_P1]: etatP1 }),
      candidats: Object.freeze([
        gelerProfond({
          parcoursId: ID_PARCOURS_RE,
          nom: NOM_ROCHE_ECRITE,
          sentierIds: Object.freeze([ID_R1]),
          passages: Object.freeze([
            gelerProfond({
              sentierId: ID_R1,
              sens: SENS_PASSAGE_ALLER,
              debut: PASSAGE_DEBUT,
              fin: PASSAGE_FIN,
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
          disponible: false,
          passages: Object.freeze([
            gelerProfond({
              sentierId: ID_PN1,
              sens: SENS_PASSAGE_ALLER,
              etat: ETAT_SENTIER_FERME,
            }),
          ]),
        }),
      ]),
      forcages: Object.freeze([]),
      alertes: Object.freeze([]),
      vigilance: null,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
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
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function analyserInfoP1(etat: ResultatEtatSentier): {
  info: InfoAttendue | "autre";
  desactive: boolean;
  invitation: boolean;
  messageSourceIndisponible: boolean;
  messagePanne: boolean;
} {
  const o = etat as Record<string, unknown>;
  const etatCode = normaliser(
    enTexte(o.etat ?? o.etatSentier ?? o.statut ?? ""),
  );
  const texte = normaliser(texteAgrege(etat));
  const message = normaliser(
    texteAgrege(o.message ?? o.messages ?? o.libelle ?? o.information ?? ""),
  );
  const tout = `${etatCode} ${texte} ${message}`;

  const desactive =
    etatCode.includes("desactiv") ||
    o.desactive === true ||
    o.etat === ETAT_SENTIER_DESACTIVE;

  const invitation =
    o.invitationVerifierEtat === true ||
    o.inviterAVerifier === true ||
    tout.includes("verifier l'etat") ||
    tout.includes("verifiez l'etat") ||
    tout.includes("invitation");

  const messageSourceIndisponible =
    tout.includes("source indisponible") ||
    tout.includes("inconnu — source") ||
    tout.includes("inconnu - source");

  const messagePanne =
    tout.includes("panne") || tout.includes("source indisponible");

  let info: InfoAttendue | "autre" = "autre";
  if (
    tout.includes("disponible par defaut") ||
    tout.includes("aucune information d'etat") ||
    etatCode.includes("disponible_par_defaut") ||
    o.disponibleParDefaut === true
  ) {
    info = "disponible_par_defaut";
  } else if (
    tout.includes("regle non evaluable") ||
    tout.includes("non evaluable") ||
    o.regleNonEvaluable === true ||
    o.issueRegle === ISSUE_NON_EVALUABLE
  ) {
    info = "regle_non_evaluable";
  } else if (
    (etatCode.includes("ferm") || o.etat === ETAT_SENTIER_FERME) &&
    messagePanne
  ) {
    info = "ferme_avec_panne";
  } else if (
    tout.includes("inconnu") ||
    messageSourceIndisponible ||
    etatCode.includes("inconnu")
  ) {
    info = "inconnu_source_indisponible";
  }

  return {
    info,
    desactive,
    invitation,
    messageSourceIndisponible,
    messagePanne,
  };
}

function extraireConseille(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> | null {
  const r = resultat as Record<string, unknown>;
  const c = r.trajetConseille ?? r.trajet_conseille;
  if (c == null || typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  const id = enTexte(trajet.parcoursId ?? trajet.id ?? "");
  if (id === ID_PARCOURS_RE) return true;
  return normaliser(texteAgrege(trajet)).includes("roche");
}

function messagesAbsenceConseille(resultat: ResultatTrajetConseille): {
  horsPanel: boolean;
  aucunCandidat: boolean;
} {
  const r = resultat as Record<string, unknown>;
  const typeMsg = normaliser(
    enTexte(r.typeMessage ?? r.issue ?? r.messageType ?? ""),
  );
  const texte = normaliser(texteAgrege(r.message ?? r.messages ?? r));
  return {
    horsPanel:
      typeMsg.includes("non_disponible_parcours") ||
      typeMsg.includes("hors_panel") ||
      (texte.includes("non disponible") && texte.includes("parcours")),
    aucunCandidat:
      typeMsg.includes("aucun_trajet_conseille") ||
      texte.includes("aucun trajet conseille disponible") ||
      (texte.includes("aucun trajet conseille") &&
        !texte.includes("pour ce parcours")),
  };
}

describe("CASE-TRAIL-36 — information manquante, sans trajet conseillé", () => {
  it("test_CASE_TRAIL_36_information_manquante_sans_trajet_conseille", () => {
    expect(49).toBeGreaterThan(AGE_MAX_ETATS_H);
    expect(1).toBeLessThanOrEqual(AGE_MAX_ETATS_H);
    expect(PLUIE_FAIBLE).toBeLessThanOrEqual(SEUIL_PLUIE_MMH);

    // Situations 4 et 5 : seule différence = source en panne (revue)
    const s4 = SITUATIONS.find((s) => s.n === 4)!;
    const s5 = SITUATIONS.find((s) => s.n === 5)!;
    expect(s4.aucunEtatJamais).toBe(true);
    expect(s5.aucunEtatJamais).toBe(true);
    expect(s4.sourceEnPanne).toBe(false);
    expect(s5.sourceEnPanne).toBe(true);
    expect(s4.aucuneSource).toBe(true);
    expect(s5.aucuneSource).toBe(false);

    // Situations 6 et 7 : seule différence = état reçu (revue)
    const s6 = SITUATIONS.find((s) => s.n === 6)!;
    const s7 = SITUATIONS.find((s) => s.n === 7)!;
    expect(s6.sourceEnPanne).toBe(true);
    expect(s7.sourceEnPanne).toBe(true);
    expect(s6.etatRecu).toBe("ouvert");
    expect(s7.etatRecu).toBe("ferme");
    expect(s6.ageEtatH).toBe(s7.ageEtatH);

    for (const situation of SITUATIONS) {
      // Données brutes → moteurs (pas l'état/règle calculés fournis)
      const etatP1 = evaluerP1(situation);
      const analyse = analyserInfoP1(etatP1);

      expect(
        analyse.info,
        `situation ${situation.n} : information sur P1`,
      ).toBe(situation.infoAttendue);

      expect(
        analyse.desactive,
        `situation ${situation.n} : désactivation P1`,
      ).toBe(situation.desactive);

      if (situation.invitation !== "non_verifiee") {
        expect(
          analyse.invitation,
          `situation ${situation.n} : invitation à vérifier l'état`,
        ).toBe(situation.invitation);
      }

      if (situation.n === 4) {
        expect(
          analyse.messageSourceIndisponible,
          "situation 4 : pas de message source indisponible",
        ).toBe(false);
      }

      const conseille = choisirConseille(situation, etatP1);
      const trajet = extraireConseille(conseille);
      const msgs = messagesAbsenceConseille(conseille);

      if (situation.parcoursAttendu === null) {
        expect(
          trajet,
          `situation ${situation.n} : aucun trajet conseillé`,
        ).toBeNull();
        expect(
          msgs.horsPanel,
          `situation ${situation.n} : pas de message hors panel`,
        ).toBe(false);
        expect(
          msgs.aucunCandidat,
          `situation ${situation.n} : pas de message aucun candidat`,
        ).toBe(false);
      } else {
        expect(
          trajet,
          `situation ${situation.n} : trajet conseillé présent`,
        ).toBeTruthy();
        expect(
          estRocheEcrite(trajet!),
          `situation ${situation.n} : Roche Écrite`,
        ).toBe(true);
      }

      // Règle non déclenchée quand évaluable (sauf non évaluable / fermeture)
      if (
        !situation.previsionAbsente &&
        situation.heurePassageEstimable &&
        situation.n !== 2 &&
        situation.n !== 3
      ) {
        const o = etatP1 as Record<string, unknown>;
        const issue = enTexte(o.issueRegle ?? o.issue ?? "");
        if (issue.length > 0 && situation.n !== 7) {
          expect(
            issue === ISSUE_NON_DECLENCHEE ||
              normaliser(issue).includes("non_declench"),
          ).toBe(true);
        }
      }
    }
  });
});
