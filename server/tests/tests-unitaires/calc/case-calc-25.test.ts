/**
 * CASE-CALC-25 — Vigilance officielle majeure prioritaire, filtrage
 * géographique et source indisponible (SPEC-CALC-06 AC-5, R-19, R-07,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : autres sources indisponibles → CASE-CALC-27 ;
 * ordre littéraire explication → CASE-CALC-28.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — fraîcheur 180 min ADR-011 pt 6
 * - niveaux / mentions ← SHD-CST-001 / SHD-SCH-007 (`signature-shared.md`)
 * - forme de table injectée conforme SRV-DOM-005 — ADR-008 pt 5–6
 */
import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerVerdict,
  type ContexteCalcul,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Vue d'inspection permissive de `ResultatVerdict` : variantes de noms de champs tolérées par le CASE. */
type ResultatVerdictInspecte = ResultatVerdict & {
  readonly vigilancesAffichees?: unknown;
};

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Niveaux SHD-CST-001. */
const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/** Données — fraîcheur vigilances SPEC-ARCH-05 = 180 min. */
const AGE_MAX_VIGILANCE_MIN = 180;

/** Horloge.maintenant() figée (ADR-011 pt 6). */
const INSTANT_ISO = "2026-06-15T12:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));
const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};

/** MAJ fraîche (< 180 min) vs périmée (> 180 min). */
const DATE_MAJ_FRAICHE = "2026-06-15T10:00:00.000+04:00";
const DATE_MAJ_PERIMEE = "2026-06-15T08:00:00.000+04:00";

const METEO_CLEMENTE = Object.freeze({
  temperatureC: 21,
  ventRafalesKmh: 15,
  pluieMmh: 0,
});

/** Grille minimale (météo clémente → aucun seuil franchi). */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-25",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 45,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 45 km/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
  ]),
});

const PASSAGES_C1_C2 = Object.freeze([
  Object.freeze({
    identifiant: "P-C1",
    zone: "Zone C1",
    commune: "C1",
    sentier: "Sentier C1",
    sens: "aller" as const,
    heurePassage: "09:00",
    ...METEO_CLEMENTE,
  }),
  Object.freeze({
    identifiant: "P-C2",
    zone: "Zone C2",
    commune: "C2",
    sentier: "Sentier C2",
    sens: "aller" as const,
    heurePassage: "11:00",
    ...METEO_CLEMENTE,
  }),
]);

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

function contexteBase(options: {
  readonly vigilances: readonly Record<string, unknown>[] | null;
  readonly sourceVigilances: Record<string, unknown> | null;
}): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instantReference: INSTANT_ISO,
    trajet: {
      type: "choisi",
      passages: PASSAGES_C1_C2,
      communesTraversees: Object.freeze(["C1", "C2"]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({ sentier: "Sentier C1", etat: "ouvert" as const }),
      Object.freeze({ sentier: "Sentier C2", etat: "ouvert" as const }),
    ]),
    vigilances: options.vigilances,
    sourceVigilances: options.sourceVigilances,
    parametres: {
      ageMaxVigilanceMinutes: AGE_MAX_VIGILANCE_MIN,
    },
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

/** V1 — vigilance orange fraîche sur C2 (parcours). */
function contexteV1(): ContexteCalcul {
  return contexteBase({
    sourceVigilances: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_FRAICHE,
    }),
    vigilances: Object.freeze([
      Object.freeze({
        commune: "C1",
        niveau: "verte",
        majeure: false,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
      Object.freeze({
        commune: "C2",
        niveau: "orange",
        majeure: true,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
    ]),
  });
}

/** V2 — cas limite 5 : rouge sur C3 hors parcours uniquement. */
function contexteV2(): ContexteCalcul {
  return contexteBase({
    sourceVigilances: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_FRAICHE,
    }),
    vigilances: Object.freeze([
      Object.freeze({
        commune: "C1",
        niveau: "verte",
        majeure: false,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
      Object.freeze({
        commune: "C2",
        niveau: "verte",
        majeure: false,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
      Object.freeze({
        commune: "C3",
        niveau: "rouge",
        majeure: true,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
    ]),
  });
}

/** V3 — cas limite 9 : source null / périmée (> 180 min). */
function contexteV3Indisponible(): ContexteCalcul {
  return contexteBase({
    sourceVigilances: null,
    vigilances: null,
  });
}

function contexteV3Perimee(): ContexteCalcul {
  return contexteBase({
    sourceVigilances: Object.freeze({
      etat: "perimee" as const,
      fraiche: false,
      dateMiseAJour: DATE_MAJ_PERIMEE,
    }),
    vigilances: Object.freeze([
      Object.freeze({
        commune: "C1",
        niveau: "verte",
        majeure: false,
        dateMiseAJour: DATE_MAJ_PERIMEE,
      }),
      Object.freeze({
        commune: "C2",
        niveau: "verte",
        majeure: false,
        dateMiseAJour: DATE_MAJ_PERIMEE,
      }),
    ]),
  });
}

function normaliserNiveau(brut: unknown): string {
  return enTexte(brut ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");
}

function verdictDuResultat(resultat: ResultatVerdict): string {
  const brut =
    resultat.verdict ??
    resultat.valeur ??
    resultat.niveau ??
    resultat.verdictGlobal ??
    resultat.trace?.verdict;
  expect(brut, "verdict global absent").toBeDefined();
  const niveau = normaliserNiveau(brut);
  if (niveau === "favorable") return VERDICT_FAVORABLE;
  if (niveau === "defavorable") return VERDICT_DEFAVORABLE;
  if (niveau === "a_risque" || niveau.includes("risque"))
    return VERDICT_A_RISQUE;
  return niveau;
}

function texteIntegral(resultat: ResultatVerdict): string {
  return JSON.stringify(resultat);
}

function alertesDuResultat(
  resultat: ResultatVerdictInspecte,
): Record<string, unknown>[] {
  const brut =
    resultat.alertes ??
    resultat.alertesPrioritaires ??
    resultat.alertePrioritaire ??
    resultat.vigilancesAffichees ??
    resultat.trace?.alertes ??
    resultat.trace?.alertesPrioritaires;
  if (Array.isArray(brut)) {
    return brut as Record<string, unknown>[];
  }
  if (brut && typeof brut === "object") {
    return [brut as unknown as Record<string, unknown>];
  }
  return [];
}

function alertePrioritaireEnTete(
  resultat: ResultatVerdict,
): Record<string, unknown> | null {
  const alertes = alertesDuResultat(resultat);
  if (alertes.length > 0) {
    return alertes[0] ?? null;
  }
  const criteres =
    resultat.criteresDeclenches ??
    resultat.criteres ??
    resultat.trace?.criteresDeclenches;
  if (Array.isArray(criteres) && criteres.length > 0) {
    const premier = criteres[0] as Record<string, unknown>;
    const texte = JSON.stringify(premier).toLowerCase();
    if (texte.includes("vigilance") || texte.includes("orange")) {
      return premier;
    }
  }
  return null;
}

function verdictIncomplet(resultat: ResultatVerdict): boolean {
  const brut =
    resultat.verdictIncomplet ??
    resultat.incomplet ??
    resultat.mentionVerdictIncomplet ??
    resultat.trace?.verdictIncomplet;
  if (typeof brut === "boolean") return brut;
  const texte = texteIntegral(resultat).toLowerCase();
  return (
    texte.includes("verdict incomplet") || texte.includes("verdict_incomplet")
  );
}

function inviteBulletinsOfficiels(resultat: ResultatVerdict): boolean {
  const texte = texteIntegral(resultat).toLowerCase();
  return (
    (texte.includes("bulletin") || texte.includes("consulter")) &&
    (texte.includes("officiel") || texte.includes("vigilance"))
  );
}

function nommeCommunesC1C2(resultat: ResultatVerdict): boolean {
  const texte = texteIntegral(resultat);
  return texte.includes("C1") && texte.includes("C2");
}

describe("CASE-CALC-25 — vigilance prioritaire, filtrage et indisponibilité", () => {
  it("test_CASE_CALC_25_vigilance_officielle_prioritaire_filtrage_et_indisponibilite", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- V1 : orange sur C2 → à risque + alerte prioritaire position 0 ---
    const resultatV1 = calculerVerdict(contexteV1());
    expect(verdictDuResultat(resultatV1), "V1 verdict").toBe(VERDICT_A_RISQUE);
    expect(verdictDuResultat(resultatV1), "V1 jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );

    const alerteV1 = alertePrioritaireEnTete(resultatV1);
    expect(alerteV1, "V1 alerte prioritaire absente").not.toBeNull();
    const texteAlerteV1 = JSON.stringify(alerteV1).toLowerCase();
    expect(
      texteAlerteV1.includes("c2") && texteAlerteV1.includes("orange"),
      "V1 alerte majeure C2 (orange) en tête",
    ).toBe(true);
    expect(verdictIncomplet(resultatV1), "V1 incomplet").toBe(false);

    // --- V2 : cas limite 5 — rouge C3 hors parcours → favorable, pas d'alerte ---
    const resultatV2 = calculerVerdict(contexteV2());
    expect(verdictDuResultat(resultatV2), "V2 verdict").toBe(VERDICT_FAVORABLE);
    expect(verdictIncomplet(resultatV2), "V2 incomplet").toBe(false);

    const alertesV2 = alertesDuResultat(resultatV2);
    const alerteC3 = alertesV2.some((a) =>
      JSON.stringify(a).toLowerCase().includes("c3"),
    );
    expect(alerteC3, "V2 : C3 hors parcours ne doit pas alerter").toBe(false);
    expect(
      texteIntegral(resultatV2).toLowerCase().includes("rouge") &&
        texteIntegral(resultatV2).includes("C3") &&
        alertesV2.length > 0,
      "V2 : pas d'alerte vigilance sur l'itinéraire",
    ).toBe(false);

    // --- V3a : source null → défavorable + verdict incomplet + bulletins ---
    const resultatV3a = calculerVerdict(contexteV3Indisponible());
    const niveauV3a = verdictDuResultat(resultatV3a);
    expect(
      niveauV3a === VERDICT_DEFAVORABLE || niveauV3a === VERDICT_A_RISQUE,
      "V3 indisponible : au moins défavorable",
    ).toBe(true);
    expect(niveauV3a, "V3a jamais favorable").not.toBe(VERDICT_FAVORABLE);
    expect(verdictIncomplet(resultatV3a), "V3a verdict incomplet").toBe(true);
    expect(
      inviteBulletinsOfficiels(resultatV3a),
      "V3a invitation bulletins officiels",
    ).toBe(true);
    expect(nommeCommunesC1C2(resultatV3a), "V3a nomme C1 et C2").toBe(true);

    // --- V3b : source périmée (âge > 180 min) — même effet ---
    const resultatV3b = calculerVerdict(contexteV3Perimee());
    const niveauV3b = verdictDuResultat(resultatV3b);
    expect(
      niveauV3b === VERDICT_DEFAVORABLE || niveauV3b === VERDICT_A_RISQUE,
      "V3 périmée : au moins défavorable",
    ).toBe(true);
    expect(niveauV3b, "V3b jamais favorable").not.toBe(VERDICT_FAVORABLE);
    expect(verdictIncomplet(resultatV3b), "V3b verdict incomplet").toBe(true);
    expect(
      inviteBulletinsOfficiels(resultatV3b),
      "V3b invitation bulletins officiels",
    ).toBe(true);
    expect(nommeCommunesC1C2(resultatV3b), "V3b nomme C1 et C2").toBe(true);
  });
});
