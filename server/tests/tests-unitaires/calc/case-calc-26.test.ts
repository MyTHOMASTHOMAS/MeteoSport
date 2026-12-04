/**
 * CASE-CALC-26 — Pluie récente sur fenêtre configurable, sans historique
 * météo exposé (SPEC-CALC-06 AC-6, R-10, REQ-029, ADR-003, ADR-008,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : source pluie récente indisponible R-07 → CASE-CALC-27 ;
 * autres seuils horaires pilotes → CASE-CALC-23.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — borne de fenêtre ADR-011 pt 6
 * - niveaux / mention indicative ← SHD-CST-001 / SHD-SCH-007
 *   (`signature-shared.md`)
 * - forme de table injectée conforme SRV-DOM-005 — ADR-008 pt 5–6
 * - historique passé en entrée (cumul fenêtre côté moteur / service ;
 *   SRV-DOM-012 rain-history hors import direct du test)
 */
import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerVerdict,
  type ContexteCalcul,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Niveaux SHD-CST-001. */
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/** Mention hors panel (SHD-SCH-007). */
const MENTION_INDICATIF = "indicatif, sentier non calibré";

/** Données — Horloge.maintenant(). */
const INSTANT_ISO = "2026-06-15T06:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));
const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};

/** Fenêtre paramétrée SPEC-ARCH-05 / Données. */
const FENETRE_PLUIE_RECENTE_HEURES = 48;

/**
 * Historique Zone S3 (Données) :
 * - 30 mm dans [2026-06-13T06:00 ; 2026-06-15T06:00[
 * - 90 mm à -60 h (2026-06-12T18:00) hors fenêtre → ignoré
 */
const INSTANT_HORS_FENETRE_S3 = "2026-06-12T18:00:00.000+04:00";
const INSTANT_DANS_FENETRE_S3 = "2026-06-14T12:00:00.000+04:00";

const HISTORIQUE_ZONE_S3 = Object.freeze([
  Object.freeze({
    instant: INSTANT_HORS_FENETRE_S3,
    pluieMm: 90,
  }),
  Object.freeze({
    instant: INSTANT_DANS_FENETRE_S3,
    pluieMm: 30,
  }),
]);

/** Historique Zone NP2 : 70 mm dans la fenêtre. */
const HISTORIQUE_ZONE_NP2 = Object.freeze([
  Object.freeze({
    instant: "2026-06-14T08:00:00.000+04:00",
    pluieMm: 70,
  }),
]);

/** Règle propre S3 « boue » : >= 25 mm / 48 h → à risque (Données). */
const REGLE_BOUE_S3 = Object.freeze({
  identifiant: "boue-S3",
  sentier: "S3",
  libelle: "boue",
  donnee: "pluieRecente",
  agregation: "cumul_fenetre",
  operateur: ">=",
  seuil: 25,
  unite: "mm",
  fenetreHeures: FENETRE_PLUIE_RECENTE_HEURES,
  resultat: VERDICT_A_RISQUE,
  severite: "danger",
  motif: "pluie récente",
});

/**
 * Grille générale pluie récente (Données) :
 * >= 40 mm → défavorable ; >= 60 mm → à risque.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-26",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "pluieRecente",
      agregation: "cumul_fenetre",
      operateur: ">=",
      seuil: 40,
      unite: "mm",
      fenetreHeures: FENETRE_PLUIE_RECENTE_HEURES,
      libelleCondition: "Pluie récente 48 h >= 40 mm",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "pluieRecente",
      agregation: "cumul_fenetre",
      operateur: ">=",
      seuil: 60,
      unite: "mm",
      fenetreHeures: FENETRE_PLUIE_RECENTE_HEURES,
      libelleCondition: "Pluie récente 48 h >= 60 mm",
      resultat: VERDICT_A_RISQUE,
      severite: "danger",
    }),
  ]),
});

/** Jour de sortie : temps sec prévu (Gherkin). */
const METEO_JOUR_SEC = Object.freeze({
  temperatureC: 22,
  ventRafalesKmh: 15,
  pluieMmh: 0,
});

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

function contexteS3(): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instantReference: INSTANT_ISO,
    trajet: {
      type: "choisi",
      passages: Object.freeze([
        Object.freeze({
          identifiant: "S3-P1",
          zone: "Zone S3",
          sentier: "S3",
          sens: "aller" as const,
          heurePassage: "09:00",
          ...METEO_JOUR_SEC,
        }),
      ]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "S3",
        etat: "ouvert" as const,
        estPilote: true,
      }),
    ]),
    reglesPropresSentiers: Object.freeze([REGLE_BOUE_S3]),
    criteresSentiersPilotes: Object.freeze([REGLE_BOUE_S3]),
    historiquePluieParZone: Object.freeze({
      "Zone S3": HISTORIQUE_ZONE_S3,
    }),
    vigilances: Object.freeze([]),
    parametres: {
      fenetrePluieRecenteHeures: FENETRE_PLUIE_RECENTE_HEURES,
    },
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

function contexteNp2(): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instantReference: INSTANT_ISO,
    trajet: {
      type: "choisi",
      passages: Object.freeze([
        Object.freeze({
          identifiant: "NP2-P1",
          zone: "Zone NP2",
          sentier: "NP2",
          sens: "aller" as const,
          heurePassage: "09:00",
          ...METEO_JOUR_SEC,
        }),
      ]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "NP2",
        etat: "ouvert" as const,
        estPilote: false,
      }),
    ]),
    reglesPropresSentiers: Object.freeze([]),
    criteresSentiersPilotes: Object.freeze([]),
    historiquePluieParZone: Object.freeze({
      "Zone NP2": HISTORIQUE_ZONE_NP2,
    }),
    vigilances: Object.freeze([]),
    parametres: {
      fenetrePluieRecenteHeures: FENETRE_PLUIE_RECENTE_HEURES,
    },
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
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
  if (niveau === "a_risque" || niveau.includes("risque"))
    return VERDICT_A_RISQUE;
  if (niveau === "defavorable") return VERDICT_DEFAVORABLE;
  return niveau;
}

function criteresDuResultat(
  resultat: ResultatVerdict,
): Record<string, unknown>[] {
  const brut =
    resultat.criteresDeclenches ??
    resultat.criteres ??
    resultat.criteresEnCause ??
    resultat.trace?.criteresDeclenches ??
    resultat.trace?.criteres;
  expect(brut, "liste des critères déclenchés absente").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);
  return brut as unknown as Record<string, unknown>[];
}

function texteUsager(resultat: ResultatVerdict): string {
  /** Contrat destiné à l'usager : hors `trace` technique éventuelle. */
  const { trace: _trace, ...sortieUsager } = resultat as ResultatVerdict & {
    trace?: unknown;
  };
  return JSON.stringify(sortieUsager);
}

function texteIntegral(resultat: ResultatVerdict): string {
  return JSON.stringify(resultat);
}

function cumulRetenu(
  resultat: ResultatVerdict,
  zoneOuSentier: string,
): number | null {
  const criteres = criteresDuResultat(resultat);
  for (const c of criteres) {
    const cle = JSON.stringify(c);
    if (
      !cle.includes(zoneOuSentier) &&
      !cle.includes(zoneOuSentier.replace("Zone ", ""))
    ) {
      continue;
    }
    const brut =
      c.cumulRetenuMm ??
      c.cumulMm ??
      c.cumulPluieRecenteMm ??
      c.valeurObservee ??
      c.valeur ??
      (c.pluieRecente as Record<string, unknown> | undefined)?.cumulMm;
    if (typeof brut === "number") return brut;
    if (
      typeof brut === "string" &&
      brut.trim() !== "" &&
      !Number.isNaN(Number(brut))
    ) {
      return Number(brut);
    }
  }
  const trace = (resultat as { trace?: Record<string, unknown> }).trace;
  if (trace) {
    const t =
      trace.cumulsPluieRecente ?? trace.cumulPluieRecente ?? trace.pluieRecente;
    if (t && typeof t === "object") {
      const o = t as Record<string, unknown>;
      const pourZone =
        o[zoneOuSentier] ?? o[zoneOuSentier.replace("Zone ", "")];
      if (typeof pourZone === "number") return pourZone;
      if (pourZone && typeof pourZone === "object") {
        const c = pourZone as Record<string, unknown>;
        const n = c.cumulMm ?? c.cumulRetenuMm ?? c.valeur;
        if (typeof n === "number") return n;
      }
    }
  }
  return null;
}

function texteCritereNormalise(critere: Record<string, unknown>): string {
  return JSON.stringify(critere)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function critereBoueS3(
  criteres: readonly Record<string, unknown>[],
): Record<string, unknown> {
  const trouve = criteres.find((c) => {
    const texte = texteCritereNormalise(c);
    return (
      texte.includes("boue") ||
      (texte.includes("s3") && texte.includes("pluie"))
    );
  });
  expect(trouve, "critère règle « boue » S3 absent").toBeDefined();
  return trouve as Record<string, unknown>;
}

function criterePluieRecenteNp2(
  criteres: readonly Record<string, unknown>[],
): Record<string, unknown> {
  const trouve = criteres.find((c) => {
    const texte = texteCritereNormalise(c);
    return (
      texte.includes("pluie recente") ||
      texte.includes("pluie_recente") ||
      texte.includes("pluierecente") ||
      (texte.includes("pluie") && texte.includes("recente")) ||
      (texte.includes("np2") && texte.includes("pluie"))
    );
  });
  expect(trouve, "critère grille pluie récente NP2 absent").toBeDefined();
  return trouve as Record<string, unknown>;
}

function aucunHistoriqueMeteoExpose(resultat: ResultatVerdict): void {
  const usager = texteUsager(resultat).toLowerCase();

  /** Pas de série / tableau d'historique chiffré destiné à l'usager (R-10). */
  expect(
    usager.includes("historiquepluie") ||
      usager.includes("historique_pluie") ||
      usager.includes('"historique"') ||
      usager.includes("releveshoraires") ||
      usager.includes("seriehoraire") ||
      usager.includes("cumulhoraire"),
    "aucun champ d'historique météo exposé à l'usager",
  ).toBe(false);

  /** L'épisode hors fenêtre (-60 h / 90 mm daté) ne doit pas figurer en sortie usager. */
  expect(
    usager.includes("2026-06-12t18:00") ||
      usager.includes(INSTANT_HORS_FENETRE_S3.toLowerCase()),
    "relevé daté hors fenêtre ne doit pas être exposé",
  ).toBe(false);
}

function mentionIndicativePresente(resultat: ResultatVerdict): boolean {
  const texte = texteIntegral(resultat).toLowerCase();
  return (
    texte.includes(MENTION_INDICATIF.toLowerCase()) ||
    (texte.includes("indicatif") && texte.includes("non calibr"))
  );
}

describe("CASE-CALC-26 — pluie récente fenêtre 48 h sans historique exposé", () => {
  it("test_CASE_CALC_26_pluie_recente_fenetre_configurable_sans_historique_expose", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- S3 pilote : boue (30 mm retenus, 90 mm hors fenêtre exclus) ---
    const resultatS3 = calculerVerdict(contexteS3());
    expect(verdictDuResultat(resultatS3), "S3 verdict").toBe(VERDICT_A_RISQUE);

    const criteresS3 = criteresDuResultat(resultatS3);
    const boue = critereBoueS3(criteresS3);
    const texteBoue = texteCritereNormalise(boue);
    expect(
      texteBoue.includes("boue") || texteBoue.includes("s3"),
      "critère boue S3",
    ).toBe(true);
    expect(
      texteBoue.includes("pluie recente") ||
        texteBoue.includes("pluie_recente") ||
        (texteBoue.includes("pluie") && texteBoue.includes("recente")),
      "S3 : motif pluie récente (Résultat attendu)",
    ).toBe(true);

    /** Cumul retenu = 30 mm : seule preuve que les 90 mm à -60 h sont exclus. */
    const cumulS3 = cumulRetenu(resultatS3, "Zone S3");
    expect(cumulS3, "cumul retenu S3 exposé (critère/trace)").not.toBeNull();
    expect(cumulS3, "cumul retenu S3 = 30 mm (90 mm à -60 h exclu)").toBe(30);
    expect(cumulS3, "ne doit pas cumuler hors fenêtre (120)").not.toBe(120);
    expect(cumulS3, "ne doit pas retenir seul l'épisode -60 h").not.toBe(90);

    aucunHistoriqueMeteoExpose(resultatS3);

    // --- NP2 non pilote : grille pluie récente 70 >= 60 → à risque + mention ---
    const resultatNp2 = calculerVerdict(contexteNp2());
    expect(verdictDuResultat(resultatNp2), "NP2 verdict").toBe(
      VERDICT_A_RISQUE,
    );

    const criteresNp2 = criteresDuResultat(resultatNp2);
    const pluieRecente = criterePluieRecenteNp2(criteresNp2);
    expect(pluieRecente, "critère pluie récente NP2").toBeDefined();

    const cumulNp2 = cumulRetenu(resultatNp2, "Zone NP2");
    expect(cumulNp2, "cumul retenu NP2 exposé (critère/trace)").not.toBeNull();
    expect(cumulNp2, "cumul retenu NP2 = 70 mm").toBe(70);

    expect(
      mentionIndicativePresente(resultatNp2),
      `NP2 : mention « ${MENTION_INDICATIF} »`,
    ).toBe(true);

    aucunHistoriqueMeteoExpose(resultatNp2);
  });
});
