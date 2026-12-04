/**
 * CASE-CALC-38 — Source points d'eau indisponible ou périmée :
 * aucun point affiché, message nominatif SPEC-METEO-06, R-09 conservé
 * (SPEC-CALC-05 AC-4, R-07, REQ-103, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : source fraîche sans point dans le rayon → CASE-CALC-20 ;
 * recherche nominale frais → CASE-CALC-18.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerPointsEau` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-036 water-points.engine,
 *   signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatPointsEau` ← SRV-DOM-030
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — instant figé ADR-011 pt 6
 */
import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerPointsEau,
  type ContexteCalcul,
  type ResultatPointsEau,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données — Horloge.maintenant() figée. */
const INSTANT_ISO = "2026-06-15T06:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));

const ITINERAIRE = "Sentier Mafate";
const AGE_MAX_POINTS_EAU_JOURS = 30;
const DATE_MAJ_PERIMEE = "2026-04-01";

const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};

const SOUS_CAS = Object.freeze([
  Object.freeze({
    id: "A_source_indisponible",
    sourcePointsEau: null,
    pointsEau: Object.freeze([]),
  }),
  Object.freeze({
    id: "B_source_perimee",
    /**
     * Péremption via Horloge (ADR-011 pt 10) : donnée reçue normalement
     * avec MAJ 2026-04-01, sans pré-étiqueter `etat`/`fraiche` — la
     * comparaison à AGE_MAX (30 j) vs maintenant() est le sujet du cas.
     */
    sourcePointsEau: Object.freeze({
      dateMiseAJour: DATE_MAJ_PERIMEE,
    }),
    /** Contenu périmé présent — ne doit pas être affiché. */
    pointsEau: Object.freeze([
      Object.freeze({
        identifiant: "P1",
        nom: "Source périmée",
        distanceAuTraceM: 100,
        sentier: ITINERAIRE,
        sens: "aller" as const,
        source: Object.freeze({
          type: "externe" as const,
          dateMiseAJour: DATE_MAJ_PERIMEE,
        }),
      }),
    ]),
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

function contextePourSousCas(
  sousCas: (typeof SOUS_CAS)[number],
): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instant: HORLOGE.maintenant(),
    trajet: {
      type: "choisi",
      nom: ITINERAIRE,
      sentiers: Object.freeze([ITINERAIRE]),
      libelle: ITINERAIRE,
    },
    pointsEau: sousCas.pointsEau,
    sourcePointsEau: sousCas.sourcePointsEau,
    parametres: {
      ageMaxPointsEauJours: AGE_MAX_POINTS_EAU_JOURS,
      distanceMaxPointEauMetres: 500,
      rayonMaxM: 500,
    },
  }) as unknown as ContexteCalcul;
}

function pointsDuResultat(resultat: ResultatPointsEau): unknown[] {
  const brut =
    resultat.pointsEau ??
    resultat.points ??
    resultat.liste ??
    resultat.trace?.pointsEau;
  expect(brut, "liste de points d'eau absente du résultat").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);
  return brut as unknown[];
}

function sourceIndisponibleDuResultat(resultat: ResultatPointsEau): boolean {
  const brut =
    resultat.sourceIndisponible ??
    resultat.trace?.sourceIndisponible ??
    (resultat as { sourcePointsEauIndisponible?: boolean })
      .sourcePointsEauIndisponible;
  expect(brut, "sourceIndisponible absent du résultat").toBeDefined();
  return Boolean(brut);
}

/** Message SPEC-METEO-06 (Résultat attendu : champ `message`). */
function texteMessage(resultat: ResultatPointsEau): string {
  const brut =
    resultat.message ??
    resultat.messageSource ??
    resultat.messages?.[0] ??
    resultat.signalements?.[0] ??
    resultat.trace?.messages?.[0] ??
    resultat.trace?.manques?.[0];
  expect(brut, "message SPEC-METEO-06 absent du résultat").toBeDefined();
  return enTexte(brut);
}

function texteAvertissementR09(resultat: ResultatPointsEau): string {
  const avis =
    resultat.avertissementObligatoireR09 ??
    resultat.avertissementR09 ??
    resultat.trace?.avertissementObligatoireR09;

  expect(avis, "avertissementObligatoireR09 absent du résultat").toBeDefined();
  expect(
    avis,
    "avertissementObligatoireR09 ne doit pas être null",
  ).not.toBeNull();

  if (typeof avis === "string") {
    return avis;
  }
  const o = avis as unknown as Record<string, unknown>;
  return enTexte(
    o.texte ?? o.message ?? o.libelle ?? o.contenu ?? o.valeur ?? "",
  );
}

describe("CASE-CALC-38 — source points d'eau indisponible ou périmée", () => {
  it("test_CASE_CALC_38_source_points_eau_indisponible_ou_perimee_message_et_r09", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    for (const sousCas of SOUS_CAS) {
      const resultat = calculerPointsEau(contextePourSousCas(sousCas));

      // Alors : aucun point affiché (y compris P1 périmé cas B)
      expect(
        pointsDuResultat(resultat),
        `[${sousCas.id}] pointsEau affichés`,
      ).toEqual([]);
      expect(
        sourceIndisponibleDuResultat(resultat),
        `[${sousCas.id}] sourceIndisponible`,
      ).toBe(true);

      // Et : message SPEC-METEO-06 nomme Sentier Mafate + indispo/périmé
      // sans prétendre qu'il n'existe aucun point d'eau sur le terrain
      const message = texteMessage(resultat);
      expect(
        message.trim().length,
        `[${sousCas.id}] message d'information vide`,
      ).toBeGreaterThan(0);
      expect(
        message,
        `[${sousCas.id}] message doit nommer « ${ITINERAIRE} »`,
      ).toContain(ITINERAIRE);
      expect(
        message.toLowerCase(),
        `[${sousCas.id}] message doit signaler source indisponible ou périmée`,
      ).toMatch(
        /indisponib|p[eé]rim[eé]?e?|n['']a\s+pas\s+pu|n['']a\s+pas\s+[eé]t[eé]\s+obtenu|obtenir/,
      );
      expect(
        message.toLowerCase(),
        `[${sousCas.id}] ne doit pas prétendre qu'aucun point d'eau n'existe`,
      ).not.toMatch(
        /aucun\s+point\s+d['']?eau\s+(n['']est\s+)?connu|pas\s+de\s+point\s+d['']?eau\s+connu/,
      );

      // Et : avertissement obligatoire R-09 présent et actif
      const r09 = texteAvertissementR09(resultat);
      expect(
        r09.trim().length,
        `[${sousCas.id}] avertissementObligatoireR09 vide`,
      ).toBeGreaterThan(0);
      expect(
        r09.toLowerCase(),
        `[${sousCas.id}] R-09 disponibilité variable / réserve`,
      ).toMatch(/disponibilit|variable|emporter|r[eé]serve/);
    }
  });
});
