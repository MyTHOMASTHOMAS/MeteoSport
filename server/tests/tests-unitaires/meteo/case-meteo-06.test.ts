/**
 * CASE-METEO-06 — Origine de chaque critère de pêche, de la cotation et
 * des points d'eau (SPEC-METEO-01 AC-6, REQ-024, REQ-113, R-10 ; P-3 ;
 * ADR-005 pt 7, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : contrôle pur du catalogue
 * (`Object.freeze`, TZ=UTC, aucun appel réseau). Document réel en `todo`
 * jusqu'à rédaction (P-3) ; catalogues de test actifs.
 *
 * Frontière : fiches/couverture → METEO-01 ; gratuité → METEO-02 ;
 * retrait reco → METEO-04 / PECHE-02 ; solunaire numérique → METEO-37 ;
 * clarté → PECHE-02.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via config/index.ts) :
 * - `controlerOriginesCatalogueSources`, `originesCriteresApplication`
 *   ← `server/src/config/index.js` (SRV-CFG-008 → SRV-CFG-006
 *   `source-catalog.config.ts`, `signature-server-config.md`)
 * - Solunaire méthode locale ← SRV-DOM-015 cité en appui catalogue
 *   (`signature-server-domain.md`), hors contrôle numérique ici
 */
import { describe, expect, it } from "vitest";

import {
  controlerOriginesCatalogueSources,
  originesCriteresApplication,
  type CatalogueOriginesSources,
  type OrigineElementCatalogue,
  type ResultatControleOriginesCatalogue,
} from "../../../src/config/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Document réel — Données CASE / ADR-005 pt 7 (P-3). */
const CHEMIN_CATALOGUE_REEL = "tdd/docs/catalogue-sources.md";

/**
 * Sept éléments vérifiés — écrits dans le test (revue CASE) :
 * 5 critères pêche + cotation + points d'eau (sans clarté ni distance).
 */
const ELEMENTS_VERIFIES = Object.freeze([
  "vent",
  "houle",
  "maree",
  "solunaire",
  "pluie",
  "cotation officielle",
  "points d'eau",
] as const);

type ElementVerifie = (typeof ELEMENTS_VERIFIES)[number];

const ID_T1 = "T1";
const ID_T2 = "T2";
const ID_T3 = "T3";
const ID_T4 = "T4";

const REF_PUBLIQUE_SOLUNAIRE = "Meeus, Astronomical Algorithms";

type OrigineMutable = {
  element: ElementVerifie;
  type: "source" | "methode" | "sans_source" | "aucune_source_externe";
  sourceId?: string;
  methodeDescription?: string;
  referencePublique?: string;
};

type CatalogueMutable = {
  origines: OrigineMutable[];
  fiches: string[];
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

/** Origines de l'application de test — Gherkin (alignées au catalogue correct). */
function originesApplicationTest(): readonly OrigineElementCatalogue[] {
  return gelerProfond([
    { element: "vent", type: "source", sourceId: ID_T1 },
    { element: "houle", type: "source", sourceId: ID_T2 },
    { element: "maree", type: "sans_source" },
    {
      element: "solunaire",
      type: "methode",
      methodeDescription: "calcul astronomique local (phases, lever/coucher)",
      referencePublique: REF_PUBLIQUE_SOLUNAIRE,
    },
    { element: "pluie", type: "source", sourceId: ID_T1 },
    { element: "cotation officielle", type: "source", sourceId: ID_T3 },
    { element: "points d'eau", type: "aucune_source_externe" },
  ]) as readonly OrigineElementCatalogue[];
}

/** Catalogue de test correct — Données / Gherkin (pas de source pour la clarté). */
function catalogueCorrect(): CatalogueMutable {
  return {
    origines: [
      { element: "vent", type: "source", sourceId: ID_T1 },
      { element: "houle", type: "source", sourceId: ID_T2 },
      { element: "maree", type: "sans_source" },
      {
        element: "solunaire",
        type: "methode",
        methodeDescription: "calcul astronomique local (phases, lever/coucher)",
        referencePublique: REF_PUBLIQUE_SOLUNAIRE,
      },
      { element: "pluie", type: "source", sourceId: ID_T1 },
      { element: "cotation officielle", type: "source", sourceId: ID_T3 },
      { element: "points d'eau", type: "aucune_source_externe" },
    ],
    fiches: [ID_T1, ID_T2, ID_T3],
  };
}

type ErreurCopie = {
  readonly n: number;
  readonly element: ElementVerifie;
  readonly libelle: string;
  readonly appliquer: (c: CatalogueMutable) => CatalogueMutable;
};

const COPIES_INCORRECTES: readonly ErreurCopie[] = Object.freeze([
  Object.freeze<ErreurCopie>({
    n: 1,
    element: "pluie" as const,
    libelle: "l'élément est absent",
    appliquer: (c) => ({
      ...structuredClone(c),
      origines: structuredClone(c).origines.filter((o) => o.element !== "pluie"),
    }),
  }),
  Object.freeze<ErreurCopie>({
    n: 2,
    element: "vent" as const,
    libelle: "l'élément figure deux fois",
    appliquer: (c) => {
      const copie = structuredClone(c);
      copie.origines.push({
        element: "vent",
        type: "source",
        sourceId: ID_T1,
      });
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 3,
    element: "houle" as const,
    libelle: "l'origine est vide",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const h = copie.origines.find((o) => o.element === "houle")!;
      h.type = "source";
      h.sourceId = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 4,
    element: "houle" as const,
    libelle: "l'origine vaut « à définir »",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const h = copie.origines.find((o) => o.element === "houle")!;
      h.type = "source";
      h.sourceId = "à définir";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 5,
    element: "houle" as const,
    libelle: "« source T2 » et « sans source » sont indiqués ensemble",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const h = copie.origines.find((o) => o.element === "houle")!;
      h.type = "source";
      h.sourceId = ID_T2;
      (h as { aussiSansSource?: boolean }).aussiSansSource = true;
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 6,
    element: "houle" as const,
    libelle: "la source citée, « T4 », n'a pas de fiche",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const h = copie.origines.find((o) => o.element === "houle")!;
      h.sourceId = ID_T4;
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 7,
    element: "solunaire" as const,
    libelle: "la méthode n'est pas décrite",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const s = copie.origines.find((o) => o.element === "solunaire")!;
      s.methodeDescription = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 8,
    element: "solunaire" as const,
    libelle: "la méthode ne cite aucune référence publique",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const s = copie.origines.find((o) => o.element === "solunaire")!;
      s.referencePublique = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 9,
    element: "houle" as const,
    libelle: "« sans source », alors que l'application utilise « T2 »",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const h = copie.origines.find((o) => o.element === "houle")!;
      h.type = "sans_source";
      delete h.sourceId;
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 10,
    element: "vent" as const,
    libelle: "source « T2 », alors que l'application utilise « T1 »",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const v = copie.origines.find((o) => o.element === "vent")!;
      v.sourceId = ID_T2;
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 11,
    element: "cotation officielle" as const,
    libelle: "l'élément est absent",
    appliquer: (c) => ({
      ...structuredClone(c),
      origines: structuredClone(c).origines.filter(
        (o) => o.element !== "cotation officielle",
      ),
    }),
  }),
  Object.freeze<ErreurCopie>({
    n: 12,
    element: "points d'eau" as const,
    libelle: "la source citée, « T4 », n'a pas de fiche",
    appliquer: (c) => {
      const copie = structuredClone(c);
      const p = copie.origines.find((o) => o.element === "points d'eau")!;
      p.type = "source";
      p.sourceId = ID_T4;
      return copie;
    },
  }),
]);

type DetailErreur = {
  readonly element?: string;
  readonly id?: string;
  readonly erreur?: string;
  readonly motif?: string;
};

function estAccepte(resultat: ResultatControleOriginesCatalogue): boolean {
  const r = resultat as {
    readonly accepte?: boolean;
    readonly ok?: boolean;
    readonly valide?: boolean;
    readonly erreurs?: readonly unknown[];
    readonly refuses?: readonly unknown[];
  };
  if (r.accepte === true || r.ok === true || r.valide === true) return true;
  if (r.accepte === false || r.ok === false || r.valide === false) return false;
  return (r.erreurs ?? r.refuses ?? []).length === 0;
}

function extraireErreurs(
  resultat: ResultatControleOriginesCatalogue,
): readonly DetailErreur[] {
  const r = resultat as {
    readonly erreurs?: readonly DetailErreur[];
    readonly refuses?: readonly DetailErreur[];
    readonly detailsRefus?: readonly DetailErreur[];
  };
  return Object.freeze([
    ...(r.erreurs ?? r.refuses ?? r.detailsRefus ?? []),
  ]);
}

function nommeElementEtErreur(
  detail: DetailErreur,
  element: string,
  libelle: string,
): boolean {
  const nom = (detail.element ?? detail.id ?? "").toLowerCase();
  if (!nom.includes(element.toLowerCase().slice(0, 4))) {
    return false;
  }
  const texte = `${detail.erreur ?? ""} ${detail.motif ?? ""}`.toLowerCase();
  const jetons = libelle
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/u)
    .filter((j) => j.length >= 4);
  return jetons.some((j) => texte.includes(j));
}

function versCatalogueControle(
  c: CatalogueMutable,
): CatalogueOriginesSources {
  return gelerProfond({
    origines: c.origines,
    fiches: c.fiches,
    // Clarté : aucune source externe demandée (Résultat attendu).
    clariteEau: Object.freeze({ sourceExterne: false }),
  }) as CatalogueOriginesSources;
}

describe("CASE-METEO-06 — origine des critères et autres données", () => {
  it("test_CASE_METEO_06_origine_des_criteres_et_autres_donnees", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(ELEMENTS_VERIFIES.length).toBe(7);

    const originesApp = originesApplicationTest();
    expect(originesApp.length).toBe(5 + 2);

    // --- Catalogue de test correct ---
    const resultatOk = controlerOriginesCatalogueSources(
      versCatalogueControle(catalogueCorrect()),
      originesApp,
    ) as ResultatControleOriginesCatalogue;

    expect(estAccepte(resultatOk)).toBe(true);
    expect(extraireErreurs(resultatOk).length).toBe(0);

    // --- 12 copies incorrectes ---
    expect(COPIES_INCORRECTES.length).toBe(12);

    for (const copie of COPIES_INCORRECTES) {
      const catalogue = versCatalogueControle(
        copie.appliquer(catalogueCorrect()),
      );
      const resultat = controlerOriginesCatalogueSources(
        catalogue,
        originesApp,
      ) as ResultatControleOriginesCatalogue;

      expect(
        estAccepte(resultat),
        `copie n°${copie.n} (« ${copie.libelle} ») refusée`,
      ).toBe(false);

      const erreurs = extraireErreurs(resultat);
      expect(erreurs.length).toBeGreaterThan(0);
      expect(
        erreurs.find((e) =>
          nommeElementEtErreur(e, copie.element, copie.libelle),
        ),
        `copie n°${copie.n} : nomme « ${copie.element} » et l'erreur`,
      ).toBeDefined();
    }

    // Origines applicatives réelles lues (non recopiées) — garde-fou revue.
    const originesReelles =
      originesCriteresApplication as readonly OrigineElementCatalogue[];
    expect(Array.isArray(originesReelles)).toBe(true);
    expect(originesReelles.length).toBeGreaterThan(0);
    for (const critere of [
      "vent",
      "houle",
      "maree",
      "solunaire",
      "pluie",
    ] as const) {
      expect(
        originesReelles.some(
          (o) =>
            String((o as { element?: string }).element ?? "")
              .toLowerCase()
              .includes(critere.slice(0, 4)),
        ),
        `origine applicative présente pour « ${critere} »`,
      ).toBe(true);
    }

    void CHEMIN_CATALOGUE_REEL;
  });

  /**
   * Document réel `tdd/docs/catalogue-sources.md` (P-3) : mêmes 7 éléments,
   * même `controlerOriginesCatalogueSources`, origines lues via
   * `originesCriteresApplication` ; 0 source pour la clarté.
   */
  it.todo(
    "test_CASE_METEO_06_document_reel_origines_criteres_cotation_points_eau",
  );
});
