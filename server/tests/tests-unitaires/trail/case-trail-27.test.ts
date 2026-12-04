/**
 * CASE-TRAIL-27 — Trajet conseillé disponible à tous ses passages
 * (SPEC-TRAIL-07 AC-2, cas limite 2 ; REQ-008, R-01, R-02, R-03).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs,
 * sans base, réseau ni horloge réelle ; entrées figées (`Object.freeze`),
 * heure passée en entrée, TZ=UTC.
 *
 * Frontière : déclenchement → TRAIL-26 ; filtres → TRAIL-28 ;
 * classement → TRAIL-59 ; état inconnu → TRAIL-37 ; aucun candidat →
 * TRAIL-31 ; règles → TRAIL-20/45 ; heures de passage → CALC-04.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `choisirTrajetConseille` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-048 advised-route.engine,
 *   `signature-server-domain.md`)
 * - Types résultat / trace ← SRV-DOM-039 / SRV-DOM-048 (via index)
 * - `evaluerEtatSentier` éventuel en amont ← SRV-DOM-046 (non fourni
 *   comme disponibilité pré-calculée des candidats)
 * - `ETAT_SENTIER_*`, `SENS_PASSAGE_*`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - Issues règles ← SHD-CST-001 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  choisirTrajetConseille,
  type ResultatTrajetConseille,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const JOUR = "2027-01-15";
const FUSEAU = "+04:00";

/** Instant de calcul — Données CASE (La Réunion UTC+4). */
const INSTANT = `${JOUR}T07:00:00.000${FUSEAU}`;

const ID_ZONE_RE = "Z_ROCHE_ECRITE";
const ID_ZONE_PN = "Z_PITON_DES_NEIGES";

const ID_M1 = "M1";
const ID_X1 = "X1";
const ID_R1 = "R1";
const ID_R2 = "R2";
const ID_P1 = "P1";
const ID_P2 = "P2";

const ID_PARCOURS_LPM = "la-possession-mafate";
const ID_PARCOURS_RE = "roche-ecrite";
const ID_PARCOURS_PN = "piton-des-neiges";
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const SEUIL_PLUIE_MMH = 10;
const PLUIE_FAIBLE_MMH = 2;
const PLUIE_FORTE_MMH = 12;
const LIBELLE_REGLE = "pluie forte";

const VERDICT_FAVORABLE = "favorable" as const;

type Sens = typeof SENS_PASSAGE_ALLER | typeof SENS_PASSAGE_RETOUR;

type PassageCandidat = {
  readonly sentierId: string;
  readonly sens: Sens;
  readonly debut: string;
  readonly fin: string;
  readonly heurePrevision: string;
  readonly zoneId: string;
};

type EtatRecu = typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME;

type Situation = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  /** Heures (0–23) avec 12 mm/h ; ailleurs 2 mm/h (07h–12h59). */
  readonly pluieForte: ReadonlyArray<{
    readonly zoneId: string;
    readonly heures: readonly number[];
  }>;
  readonly etats: Readonly<Record<string, EtatRecu>>;
  /** Forçage « ouvert » actif (situation 5 : R1). */
  readonly forcageOuvert: ReadonlyArray<string>;
  readonly parcoursAttendu: typeof ID_PARCOURS_RE | typeof ID_PARCOURS_PN;
  readonly sentiersAttendusAller: readonly string[];
  readonly parcoursEcarte: typeof ID_PARCOURS_RE | typeof ID_PARCOURS_PN;
  readonly sentierEcarte: string;
  readonly motifEcart: "regle_aller" | "regle_retour" | "ferme";
  readonly sensEcarte: Sens | null;
};

function iso(heure: number, minute: number): string {
  return `${JOUR}T${String(heure).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000${FUSEAU}`;
}

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

/** Passages des deux parcours candidats — Gherkin. */
const PASSAGES_RE: readonly PassageCandidat[] = Object.freeze([
  gelerProfond({
    sentierId: ID_R1,
    sens: SENS_PASSAGE_ALLER,
    debut: iso(8, 10),
    fin: iso(8, 50),
    heurePrevision: iso(8, 0),
    zoneId: ID_ZONE_RE,
  }),
  gelerProfond({
    sentierId: ID_R2,
    sens: SENS_PASSAGE_ALLER,
    debut: iso(9, 10),
    fin: iso(9, 50),
    heurePrevision: iso(9, 0),
    zoneId: ID_ZONE_RE,
  }),
  gelerProfond({
    sentierId: ID_R2,
    sens: SENS_PASSAGE_RETOUR,
    debut: iso(10, 10),
    fin: iso(10, 50),
    heurePrevision: iso(10, 0),
    zoneId: ID_ZONE_RE,
  }),
  gelerProfond({
    sentierId: ID_R1,
    sens: SENS_PASSAGE_RETOUR,
    debut: iso(11, 10),
    fin: iso(11, 50),
    heurePrevision: iso(11, 0),
    zoneId: ID_ZONE_RE,
  }),
]);

const PASSAGES_PN: readonly PassageCandidat[] = Object.freeze([
  gelerProfond({
    sentierId: ID_P1,
    sens: SENS_PASSAGE_ALLER,
    debut: iso(8, 10),
    fin: iso(8, 50),
    heurePrevision: iso(8, 0),
    zoneId: ID_ZONE_PN,
  }),
  gelerProfond({
    sentierId: ID_P2,
    sens: SENS_PASSAGE_ALLER,
    debut: iso(9, 10),
    fin: iso(9, 50),
    heurePrevision: iso(9, 0),
    zoneId: ID_ZONE_PN,
  }),
  gelerProfond({
    sentierId: ID_P2,
    sens: SENS_PASSAGE_RETOUR,
    debut: iso(10, 10),
    fin: iso(10, 50),
    heurePrevision: iso(10, 0),
    zoneId: ID_ZONE_PN,
  }),
  gelerProfond({
    sentierId: ID_P1,
    sens: SENS_PASSAGE_RETOUR,
    debut: iso(11, 10),
    fin: iso(11, 50),
    heurePrevision: iso(11, 0),
    zoneId: ID_ZONE_PN,
  }),
]);

function reglePluieForte(sentierId: string, zoneId: string) {
  return gelerProfond({
    id: `regle-pluie-forte-${sentierId}`,
    sentierId,
    nom: LIBELLE_REGLE,
    sensibilite: LIBELLE_REGLE,
    donnee: "pluieMmH",
    agregation: "valeur_a_heure_passage",
    operateur: ">",
    seuil: SEUIL_PLUIE_MMH,
    unite: "mm/h",
    zoneId,
    desactiveSiDeclenche: true,
    valideALaRecette: true,
  });
}

const REGLES = Object.freeze([
  reglePluieForte(ID_R1, ID_ZONE_RE),
  reglePluieForte(ID_R2, ID_ZONE_RE),
  reglePluieForte(ID_P1, ID_ZONE_PN),
  reglePluieForte(ID_P2, ID_ZONE_PN),
  // M1 panel — écarté via parcours LPM ; règle présente et validée
  reglePluieForte(ID_M1, ID_ZONE_RE),
]);

const SENTIERS = Object.freeze({
  [ID_M1]: gelerProfond({
    id: ID_M1,
    nom: ID_M1,
    dansPanelPilote: true,
    panelPilote: true,
    zoneId: ID_ZONE_RE,
  }),
  [ID_X1]: gelerProfond({
    id: ID_X1,
    nom: ID_X1,
    dansPanelPilote: false,
    panelPilote: false,
    zoneId: ID_ZONE_RE,
    procheDuDepart: true,
  }),
  [ID_R1]: gelerProfond({
    id: ID_R1,
    nom: ID_R1,
    dansPanelPilote: true,
    panelPilote: true,
    zoneId: ID_ZONE_RE,
  }),
  [ID_R2]: gelerProfond({
    id: ID_R2,
    nom: ID_R2,
    dansPanelPilote: true,
    panelPilote: true,
    zoneId: ID_ZONE_RE,
  }),
  [ID_P1]: gelerProfond({
    id: ID_P1,
    nom: ID_P1,
    dansPanelPilote: true,
    panelPilote: true,
    zoneId: ID_ZONE_PN,
  }),
  [ID_P2]: gelerProfond({
    id: ID_P2,
    nom: ID_P2,
    dansPanelPilote: true,
    panelPilote: true,
    zoneId: ID_ZONE_PN,
  }),
});

const PARCOURS_PILOTES = Object.freeze([
  gelerProfond({
    id: ID_PARCOURS_LPM,
    nom: NOM_LPM,
    sentierIds: Object.freeze([ID_M1]),
  }),
  gelerProfond({
    id: ID_PARCOURS_RE,
    nom: NOM_ROCHE_ECRITE,
    sentierIds: Object.freeze([ID_R1, ID_R2]),
  }),
  gelerProfond({
    id: ID_PARCOURS_PN,
    nom: NOM_PN,
    sentierIds: Object.freeze([ID_P1, ID_P2]),
  }),
]);

/** Trajet choisi aller-retour : M1 fermé du panel — déclenche le conseillé. */
const TRAJET_CHOISI = gelerProfond({
  typeSortie: TYPE_SORTIE_ALLER_RETOUR,
  allerRetour: true,
  sentierIds: Object.freeze([ID_M1]),
  passages: Object.freeze([
    gelerProfond({
      sentierId: ID_M1,
      sens: SENS_PASSAGE_ALLER,
      debut: iso(8, 0),
      fin: iso(9, 0),
    }),
    gelerProfond({
      sentierId: ID_M1,
      sens: SENS_PASSAGE_RETOUR,
      debut: iso(12, 0),
      fin: iso(13, 0),
    }),
  ]),
});

const FILTRES = gelerProfond({
  typeSortie: TYPE_SORTIE_ALLER_RETOUR,
  deniveleAccepte: 2_000,
  difficulteMaximale: null,
});

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    pluieForte: Object.freeze([
      Object.freeze({ zoneId: ID_ZONE_PN, heures: Object.freeze([8]) }),
    ]),
    etats: gelerProfond({
      [ID_M1]: ETAT_SENTIER_FERME,
      [ID_X1]: ETAT_SENTIER_OUVERT,
      [ID_R1]: ETAT_SENTIER_OUVERT,
      [ID_R2]: ETAT_SENTIER_OUVERT,
      [ID_P1]: ETAT_SENTIER_OUVERT,
      [ID_P2]: ETAT_SENTIER_OUVERT,
    }),
    forcageOuvert: Object.freeze([] as string[]),
    parcoursAttendu: ID_PARCOURS_RE,
    sentiersAttendusAller: Object.freeze([ID_R1, ID_R2]),
    parcoursEcarte: ID_PARCOURS_PN,
    sentierEcarte: ID_P1,
    motifEcart: "regle_aller" as const,
    sensEcarte: SENS_PASSAGE_ALLER,
  }),
  Object.freeze({
    n: 2 as const,
    pluieForte: Object.freeze([
      Object.freeze({ zoneId: ID_ZONE_RE, heures: Object.freeze([10]) }),
    ]),
    etats: gelerProfond({
      [ID_M1]: ETAT_SENTIER_FERME,
      [ID_X1]: ETAT_SENTIER_OUVERT,
      [ID_R1]: ETAT_SENTIER_OUVERT,
      [ID_R2]: ETAT_SENTIER_OUVERT,
      [ID_P1]: ETAT_SENTIER_OUVERT,
      [ID_P2]: ETAT_SENTIER_OUVERT,
    }),
    forcageOuvert: Object.freeze([] as string[]),
    parcoursAttendu: ID_PARCOURS_PN,
    sentiersAttendusAller: Object.freeze([ID_P1, ID_P2]),
    parcoursEcarte: ID_PARCOURS_RE,
    sentierEcarte: ID_R2,
    motifEcart: "regle_retour" as const,
    sensEcarte: SENS_PASSAGE_RETOUR,
  }),
  Object.freeze({
    n: 3 as const,
    // Pluie forte hors passages R1/R2 (07h et 12h) — Données / revue CASE
    pluieForte: Object.freeze([
      Object.freeze({
        zoneId: ID_ZONE_RE,
        heures: Object.freeze([7, 12]),
      }),
    ]),
    etats: gelerProfond({
      [ID_M1]: ETAT_SENTIER_FERME,
      [ID_X1]: ETAT_SENTIER_OUVERT,
      [ID_R1]: ETAT_SENTIER_OUVERT,
      [ID_R2]: ETAT_SENTIER_OUVERT,
      [ID_P1]: ETAT_SENTIER_FERME,
      [ID_P2]: ETAT_SENTIER_OUVERT,
    }),
    forcageOuvert: Object.freeze([] as string[]),
    parcoursAttendu: ID_PARCOURS_RE,
    sentiersAttendusAller: Object.freeze([ID_R1, ID_R2]),
    parcoursEcarte: ID_PARCOURS_PN,
    sentierEcarte: ID_P1,
    motifEcart: "ferme" as const,
    sensEcarte: null,
  }),
  Object.freeze({
    n: 4 as const,
    pluieForte: Object.freeze([] as Situation["pluieForte"]),
    etats: gelerProfond({
      [ID_M1]: ETAT_SENTIER_FERME,
      [ID_X1]: ETAT_SENTIER_OUVERT,
      [ID_R1]: ETAT_SENTIER_FERME,
      [ID_R2]: ETAT_SENTIER_OUVERT,
      [ID_P1]: ETAT_SENTIER_OUVERT,
      [ID_P2]: ETAT_SENTIER_OUVERT,
    }),
    forcageOuvert: Object.freeze([] as string[]),
    parcoursAttendu: ID_PARCOURS_PN,
    sentiersAttendusAller: Object.freeze([ID_P1, ID_P2]),
    parcoursEcarte: ID_PARCOURS_RE,
    sentierEcarte: ID_R1,
    motifEcart: "ferme" as const,
    sensEcarte: null,
  }),
  Object.freeze({
    n: 5 as const,
    pluieForte: Object.freeze([
      Object.freeze({ zoneId: ID_ZONE_RE, heures: Object.freeze([8]) }),
    ]),
    etats: gelerProfond({
      [ID_M1]: ETAT_SENTIER_FERME,
      [ID_X1]: ETAT_SENTIER_OUVERT,
      // R1 fermé par sa source mais forcé « ouvert »
      [ID_R1]: ETAT_SENTIER_FERME,
      [ID_R2]: ETAT_SENTIER_OUVERT,
      [ID_P1]: ETAT_SENTIER_OUVERT,
      [ID_P2]: ETAT_SENTIER_OUVERT,
    }),
    forcageOuvert: Object.freeze([ID_R1]),
    parcoursAttendu: ID_PARCOURS_PN,
    sentiersAttendusAller: Object.freeze([ID_P1, ID_P2]),
    parcoursEcarte: ID_PARCOURS_RE,
    sentierEcarte: ID_R1,
    motifEcart: "regle_aller" as const,
    sensEcarte: SENS_PASSAGE_ALLER,
  }),
]);

/**
 * Prévisions 07h–12h : 2 mm/h par défaut ; 12 mm/h aux heures de pluie forte.
 * Aucune disponibilité de candidat fournie — seulement les valeurs brutes.
 */
function construirePrevisions(
  pluieForte: Situation["pluieForte"],
): Record<string, readonly { debutIso: string; pluieMmH: number }[]> {
  const fortes = new Map<string, Set<number>>();
  for (const p of pluieForte) {
    fortes.set(p.zoneId, new Set(p.heures));
  }

  const zones = [ID_ZONE_RE, ID_ZONE_PN];
  const resultat: Record<
    string,
    readonly { debutIso: string; pluieMmH: number }[]
  > = {};

  for (const zoneId of zones) {
    const heuresZone = fortes.get(zoneId) ?? new Set<number>();
    const creneaux: { debutIso: string; pluieMmH: number }[] = [];
    for (let h = 7; h <= 12; h += 1) {
      const pluie = heuresZone.has(h) ? PLUIE_FORTE_MMH : PLUIE_FAIBLE_MMH;
      creneaux.push(
        gelerProfond({
          debutIso: iso(h, 0),
          pluieMmH: pluie,
        }),
      );
    }
    resultat[zoneId] = Object.freeze(creneaux);
  }

  return gelerProfond(resultat);
}

function construireEtatsSources(
  etats: Situation["etats"],
): readonly Record<string, unknown>[] {
  return Object.freeze(
    Object.entries(etats).map(([sentierId, etat]) =>
      gelerProfond({
        sentierId,
        etat,
        recueLe: iso(6, 0),
        miseAJourLe: iso(6, 0),
        aJour: true,
      }),
    ),
  );
}

function construireForcages(
  sentierIds: readonly string[],
): readonly Record<string, unknown>[] {
  return Object.freeze(
    sentierIds.map((sentierId) =>
      gelerProfond({
        sentierId,
        etat: ETAT_SENTIER_OUVERT,
        creeLe: iso(6, 0),
        expireLe: null,
        retireLe: null,
        actif: true,
      }),
    ),
  );
}

function passagesDuParcours(parcoursId: string): readonly PassageCandidat[] {
  if (parcoursId === ID_PARCOURS_RE) return PASSAGES_RE;
  if (parcoursId === ID_PARCOURS_PN) return PASSAGES_PN;
  return Object.freeze([]);
}

function construireContexte(situation: Situation) {
  const candidats = Object.freeze([
    gelerProfond({
      parcoursId: ID_PARCOURS_LPM,
      nom: NOM_LPM,
      sentierIds: Object.freeze([ID_M1]),
      // Passages M1 non fournis comme « disponible » — états/règles seuls
      passages: TRAJET_CHOISI.passages,
      verdict: VERDICT_FAVORABLE,
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_RE,
      nom: NOM_ROCHE_ECRITE,
      sentierIds: Object.freeze([ID_R1, ID_R2]),
      passages: PASSAGES_RE,
      verdict: VERDICT_FAVORABLE,
    }),
    gelerProfond({
      parcoursId: ID_PARCOURS_PN,
      nom: NOM_PN,
      sentierIds: Object.freeze([ID_P1, ID_P2]),
      passages: PASSAGES_PN,
      verdict: VERDICT_FAVORABLE,
    }),
    // X1 hors panel, ouvert, proche du départ, conforme aux filtres
    gelerProfond({
      parcoursId: "hors-panel-x1",
      nom: "X1 hors panel",
      sentierIds: Object.freeze([ID_X1]),
      passages: Object.freeze([
        gelerProfond({
          sentierId: ID_X1,
          sens: SENS_PASSAGE_ALLER,
          debut: iso(8, 10),
          fin: iso(8, 50),
          heurePrevision: iso(8, 0),
          zoneId: ID_ZONE_RE,
        }),
        gelerProfond({
          sentierId: ID_X1,
          sens: SENS_PASSAGE_RETOUR,
          debut: iso(11, 10),
          fin: iso(11, 50),
          heurePrevision: iso(11, 0),
          zoneId: ID_ZONE_RE,
        }),
      ]),
      verdict: VERDICT_FAVORABLE,
      horsPanel: true,
    }),
  ]);

  return gelerProfond({
    instant: INSTANT,
    trajetChoisi: TRAJET_CHOISI,
    filtres: FILTRES,
    parcoursPilotes: PARCOURS_PILOTES,
    sentiers: SENTIERS,
    regles: REGLES,
    etatsSources: construireEtatsSources(situation.etats),
    forcages: construireForcages(situation.forcageOuvert),
    previsions: construirePrevisions(situation.pluieForte),
    ageMaxEtatsHeures: 24,
    ageMaxPrevisionsHeures: 24,
    alertes: Object.freeze([]),
    vigilance: null,
    // Candidats structurels (parcours + passages) — pas la disponibilité
    candidats,
    typeSortie: TYPE_SORTIE_ALLER_RETOUR,
  });
}

function idsPassages(trajet: Record<string, unknown>): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    trajet.sentiers ??
    []) as Record<string, unknown>[];
  expect(Array.isArray(passages), "passages du trajet conseillé").toBe(true);
  return passages.map((p) =>
    enTexte(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? ""),
  );
}

function sensPassages(trajet: Record<string, unknown>): Sens[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as Record<string, unknown>[];
  return passages.map((p) => {
    const s = enTexte(p.sens ?? p.sensPassage ?? "");
    if (s.includes("retour") || s === String(SENS_PASSAGE_RETOUR)) {
      return SENS_PASSAGE_RETOUR;
    }
    return SENS_PASSAGE_ALLER;
  });
}

function idParcoursResultat(
  resultat: ResultatTrajetConseille,
): string | null {
  const r = resultat as Record<string, unknown>;
  const trajet =
    (r.trajetConseille as Record<string, unknown> | undefined) ??
    (r.trajet as Record<string, unknown> | undefined) ??
    (r.parcours as Record<string, unknown> | undefined);
  if (trajet == null) {
    return r.parcoursId != null ? enTexte(r.parcoursId) : null;
  }
  return enTexte(
    trajet.parcoursId ??
      trajet.id ??
      trajet.parcours ??
      r.parcoursId ??
      "",
  );
}

function extraireTrajet(
  resultat: ResultatTrajetConseille,
): Record<string, unknown> {
  const r = resultat as Record<string, unknown>;
  const trajet =
    (r.trajetConseille as Record<string, unknown> | undefined) ??
    (r.trajet as Record<string, unknown> | undefined) ??
    r;
  expect(trajet, "trajet conseillé présent").toBeTruthy();
  return trajet;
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

/**
 * Trace : parcours écarté + sentier + motif (fermeture / règle aller|retour).
 */
function traceConfirmeEcart(
  resultat: ResultatTrajetConseille,
  situation: Situation,
): void {
  const r = resultat as Record<string, unknown>;
  const trace = (r.trace ?? r.traceCalcul ?? r) as Record<string, unknown>;
  const texte = texteAgrege(trace).toLowerCase();

  const ecartes =
    (trace.candidatsEcartes as unknown[]) ??
    (trace.parcoursEcartes as unknown[]) ??
    (trace.ecarts as unknown[]) ??
    [];

  const cible = nomParcours(situation.parcoursEcarte).toLowerCase();
  const sentier = situation.sentierEcarte.toLowerCase();

  let trouve = false;
  if (Array.isArray(ecartes) && ecartes.length > 0) {
    for (const e of ecartes) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const parcours = enTexte(
        o.parcoursId ?? o.parcours ?? o.id ?? o.nom ?? "",
      ).toLowerCase();
      const sid = enTexte(
        o.sentierId ?? o.sentier ?? o.causeSentierId ?? "",
      ).toLowerCase();
      const motif = texteAgrege(o).toLowerCase();
      const matchParcours =
        parcours.includes(situation.parcoursEcarte) ||
        parcours.includes(cible) ||
        texteAgrege(o.nom).toLowerCase().includes(cible.split(" ")[0]!);
      const matchSentier = sid === sentier || motif.includes(sentier);
      if (!matchParcours && !matchSentier) continue;

      if (situation.motifEcart === "ferme") {
        expect(
          motif.includes("ferm") ||
            enTexte(o.motif ?? o.raison ?? o.cause ?? "")
              .toLowerCase()
              .includes("ferm"),
          `situation ${situation.n} : motif fermeture pour ${situation.sentierEcarte}`,
        ).toBe(true);
      } else {
        const attendSens =
          situation.motifEcart === "regle_aller"
            ? "aller"
            : "retour";
        expect(
          motif.includes("pluie") ||
            motif.includes("règle") ||
            motif.includes("regle") ||
            motif.includes("désactiv") ||
            motif.includes("desactiv") ||
            motif.includes(LIBELLE_REGLE),
          `situation ${situation.n} : motif règle pour ${situation.sentierEcarte}`,
        ).toBe(true);
        expect(
          motif.includes(attendSens) ||
            enTexte(o.sens ?? o.passage ?? o.sensPassage ?? "")
              .toLowerCase()
              .includes(attendSens) ||
            (situation.sensEcarte != null &&
              enTexte(o.sens ?? "").includes(String(situation.sensEcarte))),
          `situation ${situation.n} : passage ${attendSens} en cause`,
        ).toBe(true);
      }
      trouve = true;
      break;
    }
  }

  if (!trouve) {
    // Repli : la trace textuelle cite parcours, sentier et motif
    expect(
      texte.includes(situation.parcoursEcarte) ||
        texte.includes(cible) ||
        texte.includes(cible.split(" ")[0]!),
      `situation ${situation.n} : trace cite ${situation.parcoursEcarte}`,
    ).toBe(true);
    expect(
      texte.includes(sentier),
      `situation ${situation.n} : trace cite ${situation.sentierEcarte}`,
    ).toBe(true);
    if (situation.motifEcart === "ferme") {
      expect(texte.includes("ferm")).toBe(true);
    } else {
      const attendSens =
        situation.motifEcart === "regle_aller" ? "aller" : "retour";
      expect(
        texte.includes("pluie") ||
          texte.includes("regle") ||
          texte.includes("règle") ||
          texte.includes("desactiv") ||
          texte.includes("désactiv"),
      ).toBe(true);
      expect(texte.includes(attendSens)).toBe(true);
    }
  }
}

describe("CASE-TRAIL-27 — trajet conseillé disponible à chaque passage", () => {
  it("test_CASE_TRAIL_27_trajet_conseille_disponible_a_chaque_passage", () => {
    // Préconditions figées (revue) : X1 ouvert / hors panel ; M1 panel fermé
    expect(SENTIERS[ID_X1].dansPanelPilote).toBe(false);
    expect(SENTIERS[ID_M1].dansPanelPilote).toBe(true);
    expect(PLUIE_FORTE_MMH).toBeGreaterThan(SEUIL_PLUIE_MMH);
    expect(PLUIE_FAIBLE_MMH).toBeLessThanOrEqual(SEUIL_PLUIE_MMH);

    for (const situation of SITUATIONS) {
      const contexte = construireContexte(situation);

      const resultat = choisirTrajetConseille(contexte);

      const trajet = extraireTrajet(resultat);
      const parcoursId = idParcoursResultat(resultat);
      const ids = idsPassages(trajet);
      const sens = sensPassages(trajet);

      // Parcours retenu
      expect(
        parcoursId === situation.parcoursAttendu ||
          texteAgrege(trajet)
            .toLowerCase()
            .includes(nomParcours(situation.parcoursAttendu).toLowerCase()) ||
          ids[0] === situation.sentiersAttendusAller[0],
        `situation ${situation.n} : trajet conseillé = ${nomParcours(situation.parcoursAttendu)}`,
      ).toBe(true);

      // Emprunte les deux sentiers, à l'aller puis au retour
      const attendus = situation.sentiersAttendusAller;
      const [s1, s2] = attendus;
      expect(ids).toContain(s1);
      expect(ids).toContain(s2);
      expect(ids).toHaveLength(4);

      const aller = ids.filter((_, i) => sens[i] === SENS_PASSAGE_ALLER);
      const retour = ids.filter((_, i) => sens[i] === SENS_PASSAGE_RETOUR);
      expect(
        aller,
        `situation ${situation.n} : aller = deux sentiers du parcours`,
      ).toEqual([...attendus]);
      expect(
        retour,
        `situation ${situation.n} : retour = tracé inverse`,
      ).toEqual([s2!, s1!]);

      // LPM (M1) toujours écarté ; X1 jamais dans le conseillé
      expect(ids).not.toContain(ID_M1);
      expect(ids).not.toContain(ID_X1);
      expect(parcoursId).not.toBe(ID_PARCOURS_LPM);

      // Trace : parcours écarté, sentier et passage / motif
      traceConfirmeEcart(resultat, situation);

      // Un seul candidat disponible — classement sans effet (Résultat attendu)
      const r = resultat as Record<string, unknown>;
      const disponibles =
        (r.candidatsDisponibles as unknown[]) ??
        (r.trace as Record<string, unknown> | undefined)?.candidatsDisponibles;
      if (Array.isArray(disponibles)) {
        expect(
          disponibles.length,
          `situation ${situation.n} : un seul candidat disponible`,
        ).toBe(1);
      }
    }

    // Situation 2 : disponible à l'aller n'empêche pas l'écart au retour
    const passagesR2 = passagesDuParcours(ID_PARCOURS_RE).filter(
      (p) => p.sentierId === ID_R2,
    );
    expect(passagesR2.some((p) => p.sens === SENS_PASSAGE_ALLER)).toBe(true);
    expect(passagesR2.some((p) => p.sens === SENS_PASSAGE_RETOUR)).toBe(true);
  });
});
