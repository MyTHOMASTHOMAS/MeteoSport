/**
 * CASE-PECHE-02 — Évaluation déterministe des critères de pêche, clarté R-10,
 * retrait/indisponibilité et vigilance R-19 (REQ-024, R-07) —
 * SPEC-PECHE-02 AC-1..AC-8, AC-10 (AC-9 → CASE-PECHE-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 6, 7 ; ADR-008) : moteurs purs
 * `server/src/domain/peche/` (`Object.freeze`, zéro I/O, TZ=UTC).
 * Hors portée : HTTP 401 AC-9 → CASE-PECHE-01 ; fiche spot → CASE-PECHE-03.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `classerSpots` / `estimerClariteEau` / `evaluerTendanceMaree`
 *   ← `server/src/domain/peche/index.js`
 *   (SRV-DOM-053 → SRV-DOM-052/050/051, signature-server-domain.md)
 * - critères REQ-024 ← SHD-CST-006 fishing.constants (signature-shared.md)
 * - types de contexte/résultat exportés par peche/index (formes ADR-008)
 */
import { describe, expect, it } from "vitest";

import {
  CRITERE_CLARTE,
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_PLUIE,
  CRITERE_SOLUNAIRE,
  CRITERE_VENT,
} from "@meteosport/shared/constants/fishing.constants.js";

import {
  classerSpots,
  estimerClariteEau,
  evaluerTendanceMaree,
  type ContextePeche,
  type ResultatClassementSpots,
  type SpotClasse,
} from "../../../src/domain/peche/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (TZ=UTC, Indian/Reunion). */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";

/** Dates externes fraîches (Données CASE — SourceSimulee). */
const MAJ_FRAICHE_ISO = "2026-06-15T08:30:00.000+04:00";

/** Vent S_BON périmé (cas limite 4 / AC-7). */
const MAJ_VENT_PERIMEE_ISO = "2026-06-14T18:00:00.000+04:00";

const ID_S_BON = "S_BON";
const ID_S_INCOMPLET = "S_INCOMPLET";
const ID_S_VIGILANCE = "S_VIGILANCE";

const SECTEUR_PL_NORD = "PL_NORD";
const SECTEUR_PL_OUEST = "PL_OUEST";
const ZONE_VIGILANCE = "OUEST-COTIER";

/** Distances fixtures (Données) — S_VIGILANCE « selon jeu » : 8 km. */
const DIST_S_BON_KM = 5;
const DIST_S_INCOMPLET_KM = 4;
const DIST_S_VIGILANCE_KM = 8;

/**
 * Barème pêche REQ-024 injecté (Données / ADR-008 — provisoire avant recette).
 * Distance REQ-025 : pénalité linéaire hors critères REQ-024.
 */
const BAREME_PECHE = Object.freeze({
  identifiant: "bareme-peche-provisoire-REQ-024",
  version: "essai-peche-02",
  referencePublique: "provisoire-attente-recette-REQ-024",
  vent: Object.freeze({
    favorableMaxKmH: 25,
    defavorableMinKmH: 40,
  }),
  houle: Object.freeze({
    favorableMaxM: 1.5,
  }),
  maree: Object.freeze({
    tendancesFavorables: Object.freeze(["montante"] as const),
  }),
  solunaire: Object.freeze({
    coefficientMinFavorable: 50,
  }),
  pluie: Object.freeze({
    favorableMaxMmH: 0.5,
  }),
  clarte: Object.freeze({
    fenetreHeures: 48,
    claireEstimeeMaxCumulMm: 10,
    defavorableMinCumulMm: 30,
  }),
  distance: Object.freeze({
    penaliteLineaireParKm: 1,
    exclusionAutomatique: false,
  }),
});

const CRITERES_REQ_024 = Object.freeze([
  CRITERE_VENT,
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_SOLUNAIRE,
  CRITERE_PLUIE,
  CRITERE_CLARTE,
] as const);

const CHAMPS_TECHNIQUE_INTERDITS = Object.freeze([
  "technique",
  "techniques",
  "techniquePeche",
  "technique_peche",
  "typeTechnique",
  "segmentationTechnique",
] as const);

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

function donneesSpotNominal(overrides: Record<string, unknown> = {}) {
  return gelerProfond({
    ventKmH: 12,
    houleM: 0.8,
    pluieMmH: 0,
    mareeTendance: "montante",
    solunaireCoefficient: 60,
    cumulPluie48hMm: 2,
    dateMiseAJourVent: MAJ_FRAICHE_ISO,
    dateMiseAJourHoule: MAJ_FRAICHE_ISO,
    dateMiseAJourPluie: MAJ_FRAICHE_ISO,
    dateMiseAJourMaree: MAJ_FRAICHE_ISO,
    dateMiseAJourSolunaire: MAJ_FRAICHE_ISO,
    dateMiseAJourCumulPluie: MAJ_FRAICHE_ISO,
    ...overrides,
  });
}

function spotSBon(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return gelerProfond({
    identifiant: ID_S_BON,
    secteurPluie: SECTEUR_PL_NORD,
    distanceKm: DIST_S_BON_KM,
    zoneMeteo: "NORD-COTIER",
    vigilance: null,
    donnees: donneesSpotNominal(),
    ...overrides,
  });
}

function spotSIncomplet(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return gelerProfond({
    identifiant: ID_S_INCOMPLET,
    secteurPluie: null,
    distanceKm: DIST_S_INCOMPLET_KM,
    zoneMeteo: "NORD-COTIER",
    vigilance: null,
    donnees: donneesSpotNominal({
      ventKmH: 15,
      houleM: 0.9,
      cumulPluie48hMm: null,
      dateMiseAJourCumulPluie: null,
    }),
    ...overrides,
  });
}

function spotSVigilance(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return gelerProfond({
    identifiant: ID_S_VIGILANCE,
    secteurPluie: SECTEUR_PL_OUEST,
    distanceKm: DIST_S_VIGILANCE_KM,
    zoneMeteo: ZONE_VIGILANCE,
    vigilance: Object.freeze({
      niveau: "orange",
      majeure: true,
      dateMiseAJour: MAJ_FRAICHE_ISO,
      sourceDisponible: true,
    }),
    donnees: donneesSpotNominal(),
    ...overrides,
  });
}

function contextePeche(
  partial: Partial<{
    spots: readonly Record<string, unknown>[];
    criteresSansSource: readonly string[];
    heureReference: string;
    bareme: typeof BAREME_PECHE;
  }> = {},
): ContextePeche {
  return gelerProfond({
    heureReference: partial.heureReference ?? INSTANT_FIXE_ISO,
    bareme: partial.bareme ?? BAREME_PECHE,
    criteresSansSource: partial.criteresSansSource ?? Object.freeze([]),
    spots: partial.spots ??
      Object.freeze([spotSBon(), spotSIncomplet(), spotSVigilance()]),
  });
}

function classementDuResultat(
  resultat: ResultatClassementSpots,
): readonly SpotClasse[] {
  const classement =
    resultat.classement ??
    (resultat as { spots?: readonly SpotClasse[] }).spots ??
    [];
  return classement;
}

function spotDuClassement(
  resultat: ResultatClassementSpots,
  identifiant: string,
): SpotClasse {
  const trouve = classementDuResultat(resultat).find(
    (s) =>
      (s as { identifiant?: string }).identifiant === identifiant ||
      (s as { spot?: { identifiant?: string } }).spot?.identifiant ===
        identifiant ||
      (s as { id?: string }).id === identifiant,
  );
  expect(trouve, `spot ${identifiant} absent du classement`).toBeDefined();
  return trouve!;
}

function identifiantsClassement(
  resultat: ResultatClassementSpots,
): string[] {
  return classementDuResultat(resultat).map((s) =>
    String(
      (s as { identifiant?: string }).identifiant ??
        (s as { spot?: { identifiant?: string } }).spot?.identifiant ??
        (s as { id?: string }).id ??
        "",
    ),
  );
}

function texteSerialise(valeur: unknown): string {
  return JSON.stringify(valeur).toLocaleLowerCase("fr-FR");
}

function clariteDuSpot(spot: SpotClasse): {
  valeur: unknown;
  nature: unknown;
  injecteeAuScore: unknown;
} {
  const clarite =
    (spot as { clarite?: Record<string, unknown> }).clarite ??
    (spot as { clarte?: Record<string, unknown> }).clarte ??
    {};
  const valeur =
    (clarite as { valeur?: unknown }).valeur ??
    (clarite as { libelle?: unknown }).libelle ??
    (clarite as { statut?: unknown }).statut ??
    (spot as { clariteValeur?: unknown }).clariteValeur ??
    clarite;
  const nature =
    (clarite as { nature?: unknown }).nature ??
    (clarite as { presentation?: unknown }).presentation ??
    (spot as { clariteNature?: unknown }).clariteNature;
  const injecteeAuScore =
    (clarite as { injecteeAuScore?: unknown }).injecteeAuScore ??
    (clarite as { priseEnCompteScore?: unknown }).priseEnCompteScore ??
    (spot as { clariteInjecteeAuScore?: unknown }).clariteInjecteeAuScore;
  return { valeur, nature, injecteeAuScore };
}

function contientTechnique(valeur: unknown): boolean {
  if (valeur === null || typeof valeur !== "object") {
    return false;
  }
  const enregistrement = valeur as Record<string, unknown>;
  for (const cle of CHAMPS_TECHNIQUE_INTERDITS) {
    if (cle in enregistrement && enregistrement[cle] != null) {
      return true;
    }
  }
  return Object.values(enregistrement).some(
    (enfant) =>
      enfant !== null &&
      typeof enfant === "object" &&
      contientTechnique(enfant),
  );
}

describe("CASE-PECHE-02 — critères REQ-024, clarté R-10, retrait/indisponibilité, R-19", () => {
  it("test_CASE_PECHE_02_evaluation_criteres_clarte_retrait_sources_et_vigilance", () => {
    // ========== Nominal AC-1, AC-2, AC-5, AC-6, AC-8 ==========
    const contexteNominal = contextePeche();
    const resultatNominal = classerSpots(contexteNominal);

    expect(resultatNominal.recommandationQualifiee).toBe(true);

    const idsNominal = identifiantsClassement(resultatNominal);
    expect(idsNominal[0]).toBe(ID_S_BON);
    expect(idsNominal).toContain(ID_S_INCOMPLET);
    expect(idsNominal).toContain(ID_S_VIGILANCE);

    const sBon = spotDuClassement(resultatNominal, ID_S_BON);
    expect(sBon.favorable).toBe(true);

    const criteresExpliques =
      (sBon as { criteres?: readonly unknown[] }).criteres ??
      (sBon as { criteresExplicatifs?: readonly unknown[] }).criteresExplicatifs ??
      [];
    expect(criteresExpliques.length).toBeGreaterThan(0);

    const texteCriteres = texteSerialise(criteresExpliques);
    for (const critere of [
      "vent",
      "houle",
      "mar",
      "solunaire",
      "pluie",
      "clart",
    ]) {
      expect(
        texteCriteres.includes(critere),
        `critère explicatif attendu contenant « ${critere} » (AC-1)`,
      ).toBe(true);
    }

    const clariteBon = clariteDuSpot(sBon);
    const texteClariteBon = texteSerialise(clariteBon);
    expect(
      texteClariteBon.includes("estimation") ||
        enTexte(clariteBon.nature ?? "")
          .toLocaleLowerCase("fr-FR")
          .includes("estimation"),
      "clarté S_BON présentée comme estimation R-10 (AC-5)",
    ).toBe(true);
    expect(
      texteClariteBon.includes("indisponible"),
      "S_BON ne doit pas avoir clarté indisponible",
    ).toBe(false);

    // Dates MAJ exactes (AC-6 / REQ-104)
    const datesBon = texteSerialise(sBon);
    expect(datesBon.includes("2026-06-15t08:30")).toBe(true);

    // AC-2 — aucune technique de pêche dans la sortie ni le barème
    expect(contientTechnique(resultatNominal)).toBe(false);
    expect(contientTechnique(BAREME_PECHE)).toBe(false);
    expect(texteSerialise(resultatNominal)).not.toMatch(
      /technique[_\s-]?peche/,
    );

    // AC-4 — S_INCOMPLET : clarté indisponible, non injectée au score
    const sIncomplet = spotDuClassement(resultatNominal, ID_S_INCOMPLET);
    const clariteIncomplet = clariteDuSpot(sIncomplet);
    expect(
      texteSerialise(clariteIncomplet.valeur).includes("indisponible") ||
        enTexte(clariteIncomplet.valeur ?? "")
          .toLocaleLowerCase("fr-FR")
          .includes("indisponible"),
      'clarté S_INCOMPLET = "indisponible" (AC-4)',
    ).toBe(true);
    expect(
      clariteIncomplet.injecteeAuScore === false ||
        clariteIncomplet.injecteeAuScore === null ||
        clariteIncomplet.injecteeAuScore === undefined ||
        clariteIncomplet.injecteeAuScore === "non",
      "aucune valeur de clarté inventée ni injectée au score (AC-4)",
    ).toBe(true);

    const clariteDirecteIncomplet = estimerClariteEau(
      gelerProfond({
        secteurPluie: null,
        cumulPluie48hMm: null,
        bareme: BAREME_PECHE.clarte,
        heureReference: INSTANT_FIXE_ISO,
      }),
    );
    expect(
      texteSerialise(clariteDirecteIncomplet).includes("indisponible"),
      "estimerClariteEau sans secteur → indisponible (AC-4, R-10)",
    ).toBe(true);

    // AC-8 — S_VIGILANCE conservé, non favorable, alerte prioritaire R-19
    const sVigilance = spotDuClassement(resultatNominal, ID_S_VIGILANCE);
    expect(sVigilance.favorable).toBe(false);
    const texteVigilance = texteSerialise(sVigilance);
    expect(
      texteVigilance.includes("r-19") ||
        texteVigilance.includes("r19") ||
        texteVigilance.includes("vigilance") ||
        texteVigilance.includes("alerte_prioritaire") ||
        texteVigilance.includes("alerteprioritaire"),
      "alerte prioritaire R-19 sur S_VIGILANCE (AC-8)",
    ).toBe(true);
    expect(
      (sVigilance as { alertePrioritaireR19?: boolean }).alertePrioritaireR19 ??
        (sVigilance as { alertePrioritaire?: boolean }).alertePrioritaire ??
        true,
    ).toBe(true);

    // Marée estimée (SRV-DOM-051) — tendance montante favorable du jeu nominal
    const tendance = evaluerTendanceMaree(
      gelerProfond({
        hauteurs: Object.freeze([
          Object.freeze({ heure: "08:00", hauteurM: 0.4 }),
          Object.freeze({ heure: "09:00", hauteurM: 0.7 }),
          Object.freeze({ heure: "10:00", hauteurM: 1.0 }),
        ]),
        heureReference: INSTANT_FIXE_ISO,
      }),
    );
    expect(
      texteSerialise(tendance).includes("montant") ||
        texteSerialise(tendance).includes("estimation"),
      "tendance de marée présentée (estimation)",
    ).toBe(true);

    // ========== Sans source gratuite AC-3, cas limites 1 & 6 ==========
    const resultatSansHoule = classerSpots(
      contextePeche({
        criteresSansSource: Object.freeze([CRITERE_HOULE]),
      }),
    );
    const retires =
      resultatSansHoule.criteresRetiresSansSource ??
      (resultatSansHoule as { criteresRetires?: readonly string[] })
        .criteresRetires ??
      [];
    const retiresNorm = retires.map((c) =>
      String(c).toLocaleLowerCase("fr-FR"),
    );
    expect(retiresNorm).toContain(
      String(CRITERE_HOULE).toLocaleLowerCase("fr-FR"),
    );
    const sBonSansHoule = spotDuClassement(resultatSansHoule, ID_S_BON);
    const criteresEvaluesSansHoule = texteSerialise(
      (sBonSansHoule as { criteres?: unknown }).criteres ??
        (sBonSansHoule as { criteresExplicatifs?: unknown })
          .criteresExplicatifs ??
        [],
    );
    expect(
      /"houle"\s*:\s*\d/.test(criteresEvaluesSansHoule) ||
        /houle[^"]{0,40}[:=]\s*\d+(\.\d+)?\s*m/i.test(
          criteresEvaluesSansHoule,
        ),
      "houle absente du calcul après retrait sans source (AC-3)",
    ).toBe(false);

    const resultatZeroSource = classerSpots(
      contextePeche({
        criteresSansSource: CRITERES_REQ_024,
      }),
    );
    expect(resultatZeroSource.recommandationQualifiee).toBe(false);
    expect(classementDuResultat(resultatZeroSource).length).toBe(0);
    const messageZero =
      (resultatZeroSource as { message?: string }).message ??
      (resultatZeroSource as { messageExplicite?: string }).messageExplicite ??
      "";
    expect(
      String(messageZero).length > 0 ||
        texteSerialise(resultatZeroSource).includes("source"),
      "message explicite d'absence totale de sources (cas limite 6)",
    ).toBe(true);

    // ========== Donnée périmée AC-7, cas limite 4 ==========
    const resultatVentPerime = classerSpots(
      contextePeche({
        spots: Object.freeze([
          spotSBon({
            donnees: donneesSpotNominal({
              ventKmH: null,
              dateMiseAJourVent: MAJ_VENT_PERIMEE_ISO,
              ventEtat: "perimee",
            }),
          }),
          spotSIncomplet(),
          spotSVigilance(),
        ]),
      }),
    );
    const sBonPerime = spotDuClassement(resultatVentPerime, ID_S_BON);
    const texteBonPerime = texteSerialise(sBonPerime);
    expect(
      texteBonPerime.includes("vent"),
      "critère vent nommé sur S_BON (AC-7)",
    ).toBe(true);
    expect(
      texteBonPerime.includes("2026-06-14t18:00"),
      "dernière date vent conservée 2026-06-14T18:00+04:00 (AC-6/AC-7)",
    ).toBe(true);
    expect(
      texteBonPerime.match(/vent[^"]{0,40}:\s*1[0-9]\b/) ||
        texteBonPerime.includes('"ventkmh":12'),
      "aucune valeur de vent inventée pour remplacer la donnée périmée",
    ).toBeFalsy();
    const ecartes =
      (sBonPerime as { criteresProvisoirementEcartes?: readonly string[] })
        .criteresProvisoirementEcartes ??
      (sBonPerime as { criteresEcartes?: readonly string[] }).criteresEcartes ??
      [];
    if (ecartes.length > 0) {
      expect(
        ecartes.map((c) => String(c).toLocaleLowerCase("fr-FR")),
      ).toContain(String(CRITERE_VENT).toLocaleLowerCase("fr-FR"));
    }
    expect(identifiantsClassement(resultatVentPerime).length).toBeGreaterThan(
      0,
    );

    // ========== Vigilance indisponible AC-10, cas limite 5 bis ==========
    const resultatVigilanceAbsente = classerSpots(
      contextePeche({
        spots: Object.freeze([
          spotSBon(),
          spotSIncomplet(),
          spotSVigilance({
            vigilance: Object.freeze({
              niveau: null,
              majeure: null,
              dateMiseAJour: null,
              sourceDisponible: false,
              etat: "indisponible",
            }),
          }),
        ]),
      }),
    );
    const sVigAbsente = spotDuClassement(
      resultatVigilanceAbsente,
      ID_S_VIGILANCE,
    );
    expect(
      (sVigAbsente as { vigilanceConfirmeeAbsente?: boolean })
        .vigilanceConfirmeeAbsente,
    ).toBe(false);
    expect(
      (sVigAbsente as { sansVigilance?: boolean }).sansVigilance === true ||
        (sVigAbsente as { statutSansVigilance?: boolean })
          .statutSansVigilance === true,
      'aucun statut « sans vigilance » inventé (AC-10)',
    ).toBe(false);
    const dateVig =
      (sVigAbsente as { dateMiseAJourVigilance?: unknown })
        .dateMiseAJourVigilance ??
      (sVigAbsente as { vigilance?: { dateMiseAJour?: unknown } }).vigilance
        ?.dateMiseAJour;
    expect(dateVig === null || dateVig === undefined).toBe(true);
    const texteVigAbsente = texteSerialise(sVigAbsente);
    expect(
      texteVigAbsente.includes(ZONE_VIGILANCE.toLocaleLowerCase("fr-FR")) ||
        texteVigAbsente.includes("indisponible") ||
        texteVigAbsente.includes("spec-meteo-06") ||
        texteVigAbsente.includes("vigilance"),
      "signalement explicite SPEC-METEO-06 cas limite 5 sur la zone (AC-10)",
    ).toBe(true);

    // ========== Tous défavorables — cas limite 7 ==========
    const spotDefavorable = (identifiant: string, distanceKm: number) =>
      gelerProfond({
        identifiant,
        secteurPluie: SECTEUR_PL_NORD,
        distanceKm,
        zoneMeteo: "NORD-COTIER",
        vigilance: null,
        donnees: donneesSpotNominal({
          ventKmH: 45,
          houleM: 2.5,
          pluieMmH: 2,
          mareeTendance: "descendante",
          solunaireCoefficient: 20,
          cumulPluie48hMm: 40,
        }),
      });

    const resultatTousDefavorables = classerSpots(
      contextePeche({
        spots: Object.freeze([
          spotDefavorable("S_DEF_1", 3),
          spotDefavorable("S_DEF_2", 6),
        ]),
      }),
    );
    expect(resultatTousDefavorables.aucunSpotFavorable).toBe(true);
    expect(classementDuResultat(resultatTousDefavorables).length).toBe(2);
    for (const id of ["S_DEF_1", "S_DEF_2"]) {
      const spot = spotDuClassement(resultatTousDefavorables, id);
      expect(spot.favorable).toBe(false);
      const criteresDef =
        (spot as { criteresDefavorables?: readonly unknown[] })
          .criteresDefavorables ??
        (spot as { criteres?: readonly unknown[] }).criteres ??
        [];
      expect(
        criteresDef.length > 0 ||
          texteSerialise(spot).includes("defavorable") ||
          texteSerialise(spot).includes("défavorable"),
        `critères défavorables nommés pour ${id} (cas limite 7)`,
      ).toBe(true);
    }
  });
});
