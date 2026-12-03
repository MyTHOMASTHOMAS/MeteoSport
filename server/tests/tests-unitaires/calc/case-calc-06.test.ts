/**
 * CASE-CALC-06 — Attribution du palier de niveau VMA : borne basse incluse
 * `[min ; max[`, rattachement hors bornes (cas limite 2) et indépendance
 * vis-à-vis de la cotation d'un sentier (SPEC-CALC-02 AC-1, REQ-010, R-20,
 * ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : niveau sans VMA → CASE-CALC-07 ; modification dynamique des
 * paliers → CASE-CALC-08 ; suggestion d'itinéraire → CASE-TRAIL-*.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerNiveauUtilisateur` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-032 `user-level.engine`, signature-server-domain.md)
 * - types ← SRV-DOM-030 (`calculation-context.types`, via index calc/)
 */
import { describe, expect, it } from "vitest";

import {
  calculerNiveauUtilisateur,
  type ContexteCalcul,
  type ResultatNiveauUtilisateur,
} from "../../../src/domain/calc/index.js";

/**
 * Paliers Données CASE : `debutant [6 ; 11[`, `intermediaire [11 ; 14[`,
 * `confirme [14 ; 24[` (injectés, jamais codés en dur dans le moteur).
 */
const PALIERS_VMA = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 6,
    vmaxExclusive: 11,
  }),
  Object.freeze({
    identifiant: "intermediaire",
    vminInclusive: 11,
    vmaxExclusive: 14,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 14,
    vmaxExclusive: 24,
  }),
]);

const PARAMETRES = Object.freeze({
  paliersVma: PALIERS_VMA,
});

/**
 * Résultat attendu calculé à la main (section CASE) :
 * 15 / 14 → confirme ; 11 → intermediaire ; 4 → debutant ; 26 → confirme.
 */
const CAS_VMA = Object.freeze([
  Object.freeze({
    id: "vma_15_dans_confirme",
    vma: 15,
    niveauAttendu: "confirme",
  }),
  Object.freeze({
    id: "vma_14_borne_basse_confirme",
    vma: 14,
    niveauAttendu: "confirme",
  }),
  Object.freeze({
    id: "vma_11_borne_basse_intermediaire",
    vma: 11,
    niveauAttendu: "intermediaire",
  }),
  Object.freeze({
    id: "vma_4_sous_premier_palier",
    vma: 4,
    niveauAttendu: "debutant",
  }),
  Object.freeze({
    id: "vma_26_au_dela_dernier_palier",
    vma: 26,
    niveauAttendu: "confirme",
  }),
]);

/** Cotation officielle d'exemple — ne doit jamais influer sur le niveau. */
const COTATION_OFFICIELLE_SENTIER = "T3";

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

function contextePourVma(
  vma: number,
  cotationOfficielle: string | null = null,
): ContexteCalcul {
  return gelerProfond({
    profil: { vma },
    parametres: PARAMETRES,
    sentierConsulte:
      cotationOfficielle === null
        ? null
        : { cotationOfficielle },
  }) as ContexteCalcul;
}

function niveauDuResultat(resultat: ResultatNiveauUtilisateur): string {
  const niveau =
    resultat.niveau ??
    resultat.identifiantPalier ??
    resultat.trace?.niveau ??
    resultat.trace?.identifiantPalier;
  expect(niveau, "niveau / identifiantPalier absent du résultat").toBeDefined();
  return niveau as string;
}

describe("CASE-CALC-06 — paliers VMA, bornes et indépendance cotation", () => {
  it("test_CASE_CALC_06_niveau_utilisateur_paliers_vma_et_bornes", () => {
    // --- Attribution [borneBasse ; borneHaute[ + cas limite 2 ---
    for (const cas of CAS_VMA) {
      const resultat = calculerNiveauUtilisateur(contextePourVma(cas.vma));
      expect(
        niveauDuResultat(resultat),
        `VMA=${cas.vma} (${cas.id})`,
      ).toBe(cas.niveauAttendu);
    }

    // --- Cotation officielle d'un sentier : aucun effet sur le niveau ---
    const vmaReference = 15;
    const sansCotation = calculerNiveauUtilisateur(
      contextePourVma(vmaReference, null),
    );
    const avecCotation = calculerNiveauUtilisateur(
      contextePourVma(vmaReference, COTATION_OFFICIELLE_SENTIER),
    );
    expect(niveauDuResultat(sansCotation)).toBe("confirme");
    expect(niveauDuResultat(avecCotation)).toBe(
      niveauDuResultat(sansCotation),
    );
    expect(niveauDuResultat(avecCotation)).toBe("confirme");
  });
});
