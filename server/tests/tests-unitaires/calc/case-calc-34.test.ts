/**
 * CASE-CALC-34 — Exécution des jeux de référence JSON panel pilote sous
 * TZ=UTC (SPEC-CALC-08 AC-2, REQ-107, R-05, ADR-008, ADR-011 pts 7 et 15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : points d'eau → CASE-CALC-18 ; textes types → CASE-CALC-28..32 ;
 * doc `regles-calcul.md` → CASE-CALC-36.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerTempsParcours`, `calculerNiveauUtilisateur`, `calculerQuantites`,
 *   `calculerEquipement`, `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-033/032/034/035/037 ; types SRV-DOM-030 ;
 *   signature-server-domain.md)
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — now explicite du JSON (UTC+4)
 * - arrondis d'affichage ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md)
 * - forme des tables injectées SRV-DOM-005 / SRV-CFG-005
 *   (signature-server-domain.md, signature-server-config.md)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
  arrondirTempsAffichage,
} from "@meteosport/shared/utils/display-rounding.utils.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerEquipement,
  calculerNiveauUtilisateur,
  calculerQuantites,
  calculerTempsParcours,
  calculerVerdict,
  type ContexteCalcul,
  type ResultatEquipement,
  type ResultatNiveauUtilisateur,
  type ResultatQuantites,
  type ResultatTempsParcours,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — emplacement ADR-011 pt 15. */
const REPERTOIRE_JEUX = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/calc",
);

/**
 * Sentiers pilotes représentatifs (Données CASE) — doivent tous être
 * exécutés, aucune fixture ignorée.
 */
const SENTIERS_PILOTES = Object.freeze([
  "La Possession -> Mafate",
  "Roche Écrite",
  "Piton des Neiges",
] as const);

/** Variantes de libellé acceptées pour le rattachement aux pilotes. */
const ALIAS_PILOTES: Readonly<Record<(typeof SENTIERS_PILOTES)[number], readonly string[]>> =
  Object.freeze({
    "La Possession -> Mafate": Object.freeze([
      "la possession -> mafate",
      "la possession → mafate",
      "la possession-mafate",
      "possession-mafate",
      "possession_mafate",
    ]),
    "Roche Écrite": Object.freeze([
      "roche écrite",
      "roche ecrite",
      "roche-ecrite",
      "roche_ecrite",
    ]),
    "Piton des Neiges": Object.freeze([
      "piton des neiges",
      "piton-des-neiges",
      "piton_des_neiges",
    ]),
  });

type AttenduPerimetre = {
  readonly avantArrondiAffichage?: unknown;
  readonly dureeBruteMinutes?: unknown;
  readonly heuresPassageExactes?: unknown;
  readonly temps?: unknown;
  readonly niveau?: unknown;
  readonly eau?: unknown;
  readonly nourriture?: unknown;
  readonly ravitaillement?: unknown;
  readonly equipement?: unknown;
  readonly verdict?: unknown;
  readonly criteres?: unknown;
  readonly criteresDeclenches?: unknown;
  readonly trace?: unknown;
  readonly grandeursAffichees?: unknown;
};

type JeuReferenceCalc = {
  readonly nom?: string;
  readonly scenario?: string;
  readonly itineraires?: string;
  readonly sentierPilote?: string;
  readonly contexte: ContexteCalcul & {
    readonly now?: string;
    readonly instantReference?: string;
    readonly previsions?: readonly unknown[];
    readonly criteres?: readonly unknown[];
    readonly tablesRegles?: Record<string, unknown>;
  };
  readonly attendu: AttenduPerimetre;
  readonly resultatAttendu?: AttenduPerimetre;
  readonly traceAttendue?: unknown;
};

type PipelineCalcul = {
  readonly temps: ResultatTempsParcours;
  readonly niveau: ResultatNiveauUtilisateur;
  readonly ravitaillement: ResultatQuantites;
  readonly equipement: ResultatEquipement;
  readonly verdict: ResultatVerdict;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function normaliserLibelle(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/→/g, "->")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rattachePilote(
  jeu: JeuReferenceCalc,
  cheminFichier: string,
): (typeof SENTIERS_PILOTES)[number] | null {
  const candidats = [
    jeu.sentierPilote,
    jeu.nom,
    jeu.scenario,
    jeu.itineraires,
    path.basename(cheminFichier, ".json"),
  ]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .map(normaliserLibelle);

  for (const pilote of SENTIERS_PILOTES) {
    const cibles = [
      normaliserLibelle(pilote),
      ...ALIAS_PILOTES[pilote].map(normaliserLibelle),
    ];
    if (candidats.some((c) => cibles.some((t) => c.includes(t) || t.includes(c)))) {
      return pilote;
    }
  }
  return null;
}

function listerJeuxReference(): readonly {
  readonly chemin: string;
  readonly jeu: JeuReferenceCalc;
}[] {
  expect(
    fs.existsSync(REPERTOIRE_JEUX),
    `répertoire manquant : ${REPERTOIRE_JEUX} (ADR-011 pt 15)`,
  ).toBe(true);

  const fichiers = fs
    .readdirSync(REPERTOIRE_JEUX)
    .filter((nom) => nom.endsWith(".json"))
    .sort((a, b) => a.localeCompare(b));

  expect(
    fichiers.length,
    "aucun jeu *.json sous server/tests/jeux-reference/calc/",
  ).toBeGreaterThan(0);

  return fichiers.map((nom) => {
    const chemin = path.join(REPERTOIRE_JEUX, nom);
    const brut = JSON.parse(fs.readFileSync(chemin, "utf8")) as JeuReferenceCalc;
    expect(
      brut && typeof brut === "object",
      `${nom} : JSON objet attendu`,
    ).toBe(true);
    expect(
      brut.contexte && typeof brut.contexte === "object",
      `${nom} : champ contexte obligatoire (ADR-011 pt 15)`,
    ).toBe(true);
    const attendu = brut.attendu ?? brut.resultatAttendu;
    expect(
      attendu && typeof attendu === "object",
      `${nom} : champ attendu / resultatAttendu obligatoire`,
    ).toBe(true);
    return { chemin, jeu: gelerProfond(brut) as JeuReferenceCalc };
  });
}

function creerHorlogeDepuisContexte(contexte: JeuReferenceCalc["contexte"]): Horloge {
  const iso =
    contexte.now ??
    contexte.instantReference ??
    (contexte as { heureCourante?: string }).heureCourante;
  expect(
    typeof iso === "string" && iso.length > 0,
    "chaque JSON doit définir now / instantReference en UTC+4 (Données CASE)",
  ).toBe(true);
  const instant = new Date(iso as string);
  expect(Number.isNaN(instant.getTime()), `horodatage invalide : ${iso}`).toBe(
    false,
  );
  return {
    maintenant: () => new Date(instant.getTime()),
  };
}

function contextePourExecution(
  contexteSource: JeuReferenceCalc["contexte"],
  options?: {
    readonly permuterCollections?: boolean;
  },
): ContexteCalcul {
  const horloge = creerHorlogeDepuisContexte(contexteSource);
  const previsions = [...(contexteSource.previsions ?? [])];
  const criteres = [...(contexteSource.criteres ?? [])];
  if (options?.permuterCollections) {
    previsions.reverse();
    criteres.reverse();
  }
  return gelerProfond({
    ...contexteSource,
    horloge,
    previsions,
    criteres,
  }) as ContexteCalcul;
}

function executerPipeline(contexte: ContexteCalcul): PipelineCalcul {
  return {
    temps: calculerTempsParcours(contexte),
    niveau: calculerNiveauUtilisateur(contexte),
    ravitaillement: calculerQuantites(contexte),
    equipement: calculerEquipement(contexte),
    verdict: calculerVerdict(contexte),
  };
}

function attenduDuJeu(jeu: JeuReferenceCalc): AttenduPerimetre {
  const base = (jeu.attendu ?? jeu.resultatAttendu ?? {}) as AttenduPerimetre;
  const trace = base.trace ?? jeu.traceAttendue;
  return gelerProfond({ ...base, trace }) as AttenduPerimetre;
}

function extraitPerimetreCalcule(pipeline: PipelineCalcul): Record<string, unknown> {
  const {
    temps,
    niveau,
    ravitaillement,
    equipement,
    verdict,
  } = pipeline;

  const dureeBrute =
    (temps as { tempsTotalMinutes?: unknown }).tempsTotalMinutes ??
    (temps as { dureeTotaleMinutes?: unknown }).dureeTotaleMinutes ??
    (temps as { dureeBruteMinutes?: unknown }).dureeBruteMinutes;

  const heuresPassage =
    (temps as { heuresPassage?: unknown }).heuresPassage ??
    (temps as { heuresPassageExactes?: unknown }).heuresPassageExactes ??
    (temps as { plagesPassage?: unknown }).plagesPassage;

  const eauBrute =
    (ravitaillement as { eauLitres?: unknown }).eauLitres ??
    (ravitaillement as { eau?: unknown }).eau;

  const nourritureBrute =
    (ravitaillement as { caloriesKcal?: unknown }).caloriesKcal ??
    (ravitaillement as { nourritureKcal?: unknown }).nourritureKcal ??
    (ravitaillement as { calories?: unknown }).calories;

  const verdictValeur =
    (verdict as { verdict?: unknown }).verdict ??
    (verdict as { valeur?: unknown }).valeur ??
    (verdict as { niveau?: unknown }).niveau;

  const criteres =
    (verdict as { criteresDeclenches?: unknown }).criteresDeclenches ??
    (verdict as { criteres?: unknown }).criteres ??
    (verdict as { criteresEnCause?: unknown }).criteresEnCause;

  return {
    temps,
    niveau,
    ravitaillement,
    eau: ravitaillement,
    nourriture: ravitaillement,
    equipement,
    verdict: verdictValeur,
    criteres,
    criteresDeclenches: criteres,
    dureeBruteMinutes: dureeBrute,
    heuresPassageExactes: heuresPassage,
    avantArrondiAffichage: {
      dureeBruteMinutes: dureeBrute,
      heuresPassageExactes: heuresPassage,
      niveau,
      eau: eauBrute,
      nourriture: nourritureBrute,
      equipement,
      verdict: verdictValeur,
      criteres,
      traceTemps: (temps as { trace?: unknown }).trace,
      traceNiveau: (niveau as { trace?: unknown }).trace,
      traceRavitaillement: (ravitaillement as { trace?: unknown }).trace,
      traceEquipement: (equipement as { trace?: unknown }).trace,
      traceVerdict: (verdict as { trace?: unknown }).trace,
    },
    grandeursAffichees: {
      dureeMinutes:
        typeof dureeBrute === "number"
          ? arrondirTempsAffichage(dureeBrute)
          : dureeBrute,
      eauLitres:
        typeof eauBrute === "number" ? arrondirEauAffichage(eauBrute) : eauBrute,
      nourritureKcal:
        typeof nourritureBrute === "number"
          ? arrondirEnergieAffichage(nourritureBrute)
          : nourritureBrute,
    },
    trace: {
      temps: (temps as { trace?: unknown }).trace,
      niveau: (niveau as { trace?: unknown }).trace,
      ravitaillement: (ravitaillement as { trace?: unknown }).trace,
      equipement: (equipement as { trace?: unknown }).trace,
      verdict: (verdict as { trace?: unknown }).trace,
    },
  };
}

/**
 * Compare uniquement le périmètre SPEC-CALC-01..04 + 06.
 * Ignore volontairement points d'eau / textes types / faits (hors CASE).
 */
function assertEgalitePerimetre(
  calcule: Record<string, unknown>,
  attendu: AttenduPerimetre,
  libelleJeu: string,
): void {
  const clesPerimetre = [
    "avantArrondiAffichage",
    "dureeBruteMinutes",
    "heuresPassageExactes",
    "temps",
    "niveau",
    "eau",
    "nourriture",
    "ravitaillement",
    "equipement",
    "verdict",
    "criteres",
    "criteresDeclenches",
    "trace",
    "grandeursAffichees",
  ] as const;

  let nbComparaisons = 0;
  for (const cle of clesPerimetre) {
    if (attendu[cle] === undefined) {
      continue;
    }
    nbComparaisons += 1;
    expect(
      calcule[cle],
      `${libelleJeu} — écart sur « ${cle} » (périmètre 01–04 + 06)`,
    ).toEqual(attendu[cle]);
  }

  expect(
    nbComparaisons,
    `${libelleJeu} — aucune grandeur du périmètre 01–04 + 06 dans l'attendu`,
  ).toBeGreaterThan(0);

  // Hors périmètre : ne jamais exiger points d'eau / textes / faits.
  expect(
    Object.prototype.hasOwnProperty.call(calcule, "pointsEau") &&
      (attendu as { pointsEau?: unknown }).pointsEau !== undefined,
  ).toBe(false);
}

function permuterCollectionsContexte(
  contexte: JeuReferenceCalc["contexte"],
): ContexteCalcul {
  return contextePourExecution(contexte, { permuterCollections: true });
}

describe("CASE-CALC-34 — jeux de référence JSON sous TZ=UTC", () => {
  it("test_CASE_CALC_34_execution_jeux_reference_json_sous_tz_utc", () => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7 / Données CASE)",
    ).toBe(FUSEAU_PROCESSUS);

    const jeux = listerJeuxReference();
    const pilotesCouvert = new Set<(typeof SENTIERS_PILOTES)[number]>();

    for (const { chemin, jeu } of jeux) {
      const libelle = path.basename(chemin);
      const pilote = rattachePilote(jeu, chemin);
      if (pilote !== null) {
        pilotesCouvert.add(pilote);
      }

      const attendu = attenduDuJeu(jeu);

      // --- Ordre nominal ---
      const contexteNominal = contextePourExecution(jeu.contexte);
      const pipelineNominal = executerPipeline(contexteNominal);
      const calculeNominal = extraitPerimetreCalcule(pipelineNominal);
      assertEgalitePerimetre(calculeNominal, attendu, `${libelle} [nominal]`);

      // --- Stabilité : second passage + permutation des collections ---
      const pipelineBis = executerPipeline(contexteNominal);
      expect(
        extraitPerimetreCalcule(pipelineBis),
        `${libelle} — second calcul sur même contexte`,
      ).toEqual(calculeNominal);

      const contextePermute = permuterCollectionsContexte(jeu.contexte);
      const pipelinePermute = executerPipeline(contextePermute);
      const calculePermute = extraitPerimetreCalcule(pipelinePermute);
      assertEgalitePerimetre(calculePermute, attendu, `${libelle} [permuté]`);
      expect(
        calculePermute,
        `${libelle} — résultat identique après permutation (ADR-008 pt 4)`,
      ).toEqual(calculeNominal);
    }

    // Au moins les 3 sentiers pilotes exécutés, aucune fixture pilote ignorée.
    for (const pilote of SENTIERS_PILOTES) {
      expect(
        pilotesCouvert.has(pilote),
        `jeu de référence manquant ou non exécuté pour « ${pilote} »`,
      ).toBe(true);
    }
    expect(pilotesCouvert.size).toBe(SENTIERS_PILOTES.length);
  });
});
