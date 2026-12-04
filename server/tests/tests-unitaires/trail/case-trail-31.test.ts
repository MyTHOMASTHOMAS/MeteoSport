/**
 * CASE-TRAIL-31 — Aucun candidat valide : message sans tracé inventé
 * (SPEC-TRAIL-07 AC-6, cas limite 1 ; REQ-008, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : hors panel → TRAIL-29 ; motifs détail → TRAIL-27/28/37 ;
 * à risque → TRAIL-59 ; alertes choisi → TRAIL-08 ; écran → TRAIL-73 ;
 * formulation exacte hors périmètre.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - Issue « aucun candidat » → message
 *   « aucun trajet conseillé disponible » (SRV-DOM-048)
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
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT = `${JOUR}T07:00:00.000${FUSEAU}`;

const ID_M1 = "M1";
const ID_X1 = "X1";
const ID_R1 = "R1";
const ID_P1 = "P1";

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";
const NOM_LPM = "La Possession → Mafate";

const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";
const ECHELLE_COTATION = Object.freeze([
  COTATION_FACILE,
  COTATION_MOYEN,
  COTATION_DIFFICILE,
]);

const VERDICT_FAVORABLE = "favorable" as const;
const DENIVELE_ACCEPTE = 1_000;
const DENIVELE_DEFAUT = 800;
const DENIVELE_RE_ESSAI2 = 1_001;
const DENIVELE_PN_ESSAI4 = 1_200;
const DENIVELE_X1 = 200;

const TYPE_MSG_AUCUN_CANDIDAT = "aucun_trajet_conseille_disponible" as const;
const TYPE_MSG_HORS_PANEL = "trajet_conseille_non_disponible_parcours" as const;

type MotifCandidat =
  | "ferme"
  | "regle_declenchee"
  | "denivele"
  | "cotation"
  | "etat_inconnu"
  | "regle_non_evaluable"
  | "ok";

type Essai = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  readonly roche: MotifCandidat;
  readonly piton: MotifCandidat;
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | null;
  readonly messageAucunCandidat: boolean;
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
    roche: "ferme" as const,
    piton: "regle_declenchee" as const,
    parcoursAttendu: null,
    messageAucunCandidat: true,
  }),
  Object.freeze({
    n: 2 as const,
    roche: "denivele" as const,
    piton: "cotation" as const,
    parcoursAttendu: null,
    messageAucunCandidat: true,
  }),
  Object.freeze({
    n: 3 as const,
    roche: "etat_inconnu" as const,
    piton: "regle_non_evaluable" as const,
    parcoursAttendu: null,
    messageAucunCandidat: true,
  }),
  Object.freeze({
    n: 4 as const,
    roche: "ferme" as const,
    piton: "denivele" as const,
    parcoursAttendu: null,
    messageAucunCandidat: true,
  }),
  Object.freeze({
    n: 5 as const,
    roche: "ok" as const,
    piton: "ferme" as const,
    parcoursAttendu: ID_PARCOURS_RE,
    messageAucunCandidat: false,
  }),
]);

const TRAJET_CHOISI_BASE = gelerProfond({
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  allerRetour: false,
  sentierIds: Object.freeze([ID_M1]),
  passages: Object.freeze([
    gelerProfond({
      sentierId: ID_M1,
      sens: SENS_PASSAGE_ALLER,
      debut: iso(8, 0),
      fin: iso(9, 0),
      etat: ETAT_SENTIER_FERME,
      dansPanelPilote: true,
    }),
  ]),
});

function caracteristiquesCandidat(motif: MotifCandidat, parcours: "re" | "pn") {
  const deniveleDefaut = DENIVELE_DEFAUT;
  const cotationDefaut = COTATION_MOYEN;

  switch (motif) {
    case "ferme":
      return gelerProfond({
        etat: ETAT_SENTIER_FERME,
        etatConnu: true,
        aJour: true,
        denivelePositifM: deniveleDefaut,
        cotation: cotationDefaut,
        regleDeclenchee: false,
        regleNonEvaluable: false,
        disponible: false,
      });
    case "regle_declenchee":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
        denivelePositifM: deniveleDefaut,
        cotation: cotationDefaut,
        regleDeclenchee: true,
        regleNonEvaluable: false,
        // Désactivé par règle — pas l'état « disponible » pré-calculé seul
        disponible: false,
      });
    case "denivele":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
        denivelePositifM:
          parcours === "re" ? DENIVELE_RE_ESSAI2 : DENIVELE_PN_ESSAI4,
        cotation: cotationDefaut,
        regleDeclenchee: false,
        regleNonEvaluable: false,
        disponible: true,
      });
    case "cotation":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
        denivelePositifM: deniveleDefaut,
        cotation: COTATION_DIFFICILE,
        regleDeclenchee: false,
        regleNonEvaluable: false,
        disponible: true,
      });
    case "etat_inconnu":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: false,
        aJour: false,
        // Source en panne, dernier état ouvert périmé — Données CASE
        sourceEnPanne: true,
        dernierEtatPerime: true,
        denivelePositifM: deniveleDefaut,
        cotation: cotationDefaut,
        regleDeclenchee: false,
        regleNonEvaluable: false,
        disponible: false,
      });
    case "regle_non_evaluable":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
        denivelePositifM: deniveleDefaut,
        cotation: cotationDefaut,
        regleDeclenchee: false,
        regleNonEvaluable: true,
        disponible: false,
      });
    case "ok":
      return gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
        denivelePositifM: deniveleDefaut,
        cotation: cotationDefaut,
        regleDeclenchee: false,
        regleNonEvaluable: false,
        disponible: true,
      });
  }
}

function construireCandidat(
  parcoursId: string,
  nom: string,
  sentierId: string,
  motif: MotifCandidat,
  parcours: "re" | "pn",
) {
  const c = caracteristiquesCandidat(motif, parcours);
  return gelerProfond({
    parcoursId,
    nom,
    sentierIds: Object.freeze([sentierId]),
    passages: Object.freeze([
      gelerProfond({
        sentierId,
        sens: SENS_PASSAGE_ALLER,
        debut: iso(8, 0),
        fin: iso(9, 0),
        etat: c.etat,
        etatConnu: c.etatConnu,
        aJour: c.aJour,
      }),
    ]),
    denivelePositifM: c.denivelePositifM,
    deniveleSortieM: c.denivelePositifM,
    cotation: c.cotation,
    verdict: VERDICT_FAVORABLE,
    regleDeclenchee: c.regleDeclenchee,
    regleNonEvaluable: c.regleNonEvaluable,
    sourceEnPanne: "sourceEnPanne" in c ? c.sourceEnPanne : false,
    dernierEtatPerime: "dernierEtatPerime" in c ? c.dernierEtatPerime : false,
    // Structure seule — le moteur déduit la validité (sauf disponible structurel)
    disponibleStructurelle: c.disponible,
  });
}

function construireCandidatX1() {
  // Toujours disponible, hors panel, conforme aux filtres — Données / revue
  return gelerProfond({
    parcoursId: "hors-panel-x1",
    nom: "X1 hors panel",
    sentierIds: Object.freeze([ID_X1]),
    horsPanel: true,
    dansPanelPilote: false,
    passages: Object.freeze([
      gelerProfond({
        sentierId: ID_X1,
        sens: SENS_PASSAGE_ALLER,
        debut: iso(8, 0),
        fin: iso(8, 30),
        etat: ETAT_SENTIER_OUVERT,
        etatConnu: true,
        aJour: true,
      }),
    ]),
    denivelePositifM: DENIVELE_X1,
    deniveleSortieM: DENIVELE_X1,
    cotation: COTATION_FACILE,
    verdict: VERDICT_FAVORABLE,
    procheDuDepart: true,
    disponibleStructurelle: true,
  });
}

function construireContexte(essai: Essai) {
  const trajetChoisi = structuredClone(TRAJET_CHOISI_BASE);

  const candidats = Object.freeze([
    gelerProfond({
      parcoursId: ID_PARCOURS_LPM,
      nom: NOM_LPM,
      sentierIds: Object.freeze([ID_M1]),
      passages: TRAJET_CHOISI_BASE.passages,
      disponibleStructurelle: false,
      verdict: VERDICT_FAVORABLE,
    }),
    construireCandidat(
      ID_PARCOURS_RE,
      NOM_ROCHE_ECRITE,
      ID_R1,
      essai.roche,
      "re",
    ),
    construireCandidat(
      ID_PARCOURS_PN,
      NOM_PN,
      ID_P1,
      essai.piton,
      "pn",
    ),
    construireCandidatX1(),
  ]);

  const regles = Object.freeze(
    [
      essai.piton === "regle_declenchee" ||
      essai.piton === "regle_non_evaluable"
        ? gelerProfond({
            id: "regle-pn",
            sentierId: ID_P1,
            nom: "pluie forte",
            declenchee: essai.piton === "regle_declenchee",
            nonEvaluable: essai.piton === "regle_non_evaluable",
            valideALaRecette: true,
          })
        : null,
      essai.roche === "regle_declenchee"
        ? gelerProfond({
            id: "regle-re",
            sentierId: ID_R1,
            nom: "pluie forte",
            declenchee: true,
            nonEvaluable: false,
            valideALaRecette: true,
          })
        : null,
    ].filter(Boolean),
  );

  return gelerProfond({
    instant: INSTANT,
    trajetChoisi,
    filtres: gelerProfond({
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: DENIVELE_ACCEPTE,
      difficulteMaximale: COTATION_MOYEN,
    }),
    echelleCotation: ECHELLE_COTATION,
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
        sentierIds: Object.freeze([ID_P1]),
      }),
    ]),
    sentiers: gelerProfond({
      [ID_M1]: gelerProfond({
        id: ID_M1,
        dansPanelPilote: true,
        panelPilote: true,
      }),
      [ID_X1]: gelerProfond({
        id: ID_X1,
        dansPanelPilote: false,
        panelPilote: false,
        denivelePositifM: DENIVELE_X1,
        cotation: COTATION_FACILE,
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
    }),
    etatsSources: Object.freeze([
      gelerProfond({
        sentierId: ID_M1,
        etat: ETAT_SENTIER_FERME,
        aJour: true,
        connu: true,
      }),
      gelerProfond({
        sentierId: ID_X1,
        etat: ETAT_SENTIER_OUVERT,
        aJour: true,
        connu: true,
      }),
    ]),
    forcages: Object.freeze([]),
    regles,
    previsions: gelerProfond({}),
    alertes: Object.freeze([]),
    vigilance: null,
    candidats,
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
  const c = r.trajetConseille ?? r.trajet_conseille;
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function contientTraceConseille(resultat: ResultatTrajetConseille): boolean {
  const r = resultat as Record<string, unknown>;
  if (extraireTrajetConseille(resultat) != null) return true;
  for (const cle of [
    "traceConseillee",
    "trace_conseillee",
    "geometrieConseillee",
    "tronconsConseille",
    "passagesConseille",
  ]) {
    const v = r[cle];
    if (v != null && v !== false && !(Array.isArray(v) && v.length === 0)) {
      return true;
    }
  }
  return false;
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  const id = enTexte(trajet.parcoursId ?? trajet.id ?? trajet.parcours ?? "");
  if (id === ID_PARCOURS_RE) return true;
  const texte = normaliser(texteAgrege(trajet));
  return (
    texte.includes("roche") ||
    texte.includes(ID_R1.toLowerCase()) ||
    texte.includes(normaliser(NOM_ROCHE_ECRITE))
  );
}

function contientX1(resultat: ResultatTrajetConseille): boolean {
  const conseille = extraireTrajetConseille(resultat);
  if (conseille != null) {
    const ids = (conseille.sentierIds ??
      (conseille.passages as Record<string, unknown>[] | undefined)?.map(
        (p) => p.sentierId,
      ) ??
      []) as unknown[];
    if (ids.map(String).includes(ID_X1)) return true;
    if (normaliser(texteAgrege(conseille)).includes("x1")) return true;
  }
  return normaliser(texteAgrege(resultat)).includes("hors-panel-x1");
}

function analyserMessage(resultat: ResultatTrajetConseille): {
  aucunCandidat: boolean;
  horsPanel: boolean;
} {
  const r = resultat as Record<string, unknown>;
  const typeMsg = enTexte(
    r.typeMessage ??
      r.messageType ??
      r.issue ??
      r.codeMessage ??
      (r.message as Record<string, unknown> | undefined)?.type ??
      "",
  );
  const typeNorm = normaliser(typeMsg);
  const texte = normaliser(texteAgrege(r.message ?? r.messages ?? r));

  const aucunCandidat =
    typeMsg === TYPE_MSG_AUCUN_CANDIDAT ||
    typeNorm.includes("aucun_trajet_conseille") ||
    texte.includes("aucun trajet conseille disponible") ||
    (texte.includes("aucun trajet conseille") &&
      !texte.includes("pour ce parcours"));

  const horsPanel =
    typeMsg === TYPE_MSG_HORS_PANEL ||
    typeNorm.includes("non_disponible_parcours") ||
    typeNorm.includes("hors_panel") ||
    (texte.includes("non disponible") && texte.includes("parcours"));

  return { aucunCandidat, horsPanel };
}

function idsTrajetChoisi(trajet: Record<string, unknown>): string[] {
  if (Array.isArray(trajet.sentierIds)) {
    return (trajet.sentierIds as unknown[]).map(String);
  }
  const passages = (trajet.passages ?? []) as Record<string, unknown>[];
  return passages.map((p) =>
    enTexte(p.sentierId ?? p.sentier ?? p.id ?? ""),
  );
}

describe("CASE-TRAIL-31 — aucun candidat, aucun tracé inventé", () => {
  it("test_CASE_TRAIL_31_aucun_candidat_aucun_trace", () => {
    expect(DENIVELE_RE_ESSAI2).toBeGreaterThan(DENIVELE_ACCEPTE);
    expect(DENIVELE_PN_ESSAI4).toBeGreaterThan(DENIVELE_ACCEPTE);
    expect(DENIVELE_X1).toBeLessThanOrEqual(DENIVELE_ACCEPTE);
    expect(ECHELLE_COTATION.indexOf(COTATION_MOYEN)).toBeLessThan(
      ECHELLE_COTATION.indexOf(COTATION_DIFFICILE),
    );

    for (const essai of ESSAIS) {
      const contexte = construireContexte(essai);
      const choisiAvant = structuredClone(
        contexte.trajetChoisi as Record<string, unknown>,
      );
      const idsAvant = idsTrajetChoisi(choisiAvant);

      // X1 conforme et disponible dans chaque essai (revue)
      const x1 = (
        contexte.candidats as readonly Record<string, unknown>[]
      ).find((c) => c.parcoursId === "hors-panel-x1");
      expect(x1, `essai ${essai.n} : X1 présent`).toBeTruthy();
      expect(x1!.horsPanel).toBe(true);
      expect(x1!.disponibleStructurelle).toBe(true);
      expect(Number(x1!.denivelePositifM)).toBeLessThanOrEqual(
        DENIVELE_ACCEPTE,
      );
      expect(String(x1!.cotation)).toBe(COTATION_FACILE);

      const resultat = choisirTrajetConseille(
        contexte,
      );

      const conseille = extraireTrajetConseille(resultat);
      const msgs = analyserMessage(resultat);
      const choisiApres =
        ((resultat as Record<string, unknown>).trajetChoisi as
          | Record<string, unknown>
          | undefined) ??
        (contexte.trajetChoisi);

      if (essai.messageAucunCandidat) {
        expect(
          conseille,
          `essai ${essai.n} : aucun trajet conseillé`,
        ).toBeNull();
        expect(
          contientTraceConseille(resultat),
          `essai ${essai.n} : aucun tracé conseillé inventé`,
        ).toBe(false);
        expect(
          msgs.aucunCandidat,
          `essai ${essai.n} : message « aucun trajet conseillé disponible »`,
        ).toBe(true);
        expect(
          msgs.horsPanel,
          `essai ${essai.n} : pas le message hors panel`,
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
        expect(msgs.aucunCandidat).toBe(false);
        expect(msgs.horsPanel).toBe(false);
      }

      // X1 jamais proposé
      expect(
        contientX1(resultat),
        `essai ${essai.n} : X1 hors panel non proposé`,
      ).toBe(false);

      // Trajet choisi M1 présent et inchangé
      expect(idsTrajetChoisi(choisiApres)).toEqual(idsAvant);
      expect(idsTrajetChoisi(choisiApres)).toEqual([ID_M1]);
    }

    // Essai 5 : RE convient quand disponible (revue)
    expect(ESSAIS.find((e) => e.n === 5)!.roche).toBe("ok");
    expect(ESSAIS.find((e) => e.n === 5)!.parcoursAttendu).toBe(
      ID_PARCOURS_RE,
    );
  });
});
