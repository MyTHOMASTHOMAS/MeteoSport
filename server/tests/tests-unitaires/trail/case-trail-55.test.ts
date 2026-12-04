/**
 * CASE-TRAIL-55 — Référence publique et validation de chaque règle de sécurité
 * (SPEC-TRAIL-05 AC-10 ; R-05, REQ-023 ; P-12 ; ADR-008 pt 9, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : contrôle documentaire pur
 * (`Object.freeze`, TZ=UTC, aucun appel réseau). Jusqu'à la recette, les
 * contrôles du document réel `tdd/docs/regles-calcul.md` sont en `todo`
 * (P-12) ; le document de test T1/T2 et les 7 copies incorrectes sont actifs.
 *
 * Frontière : qualité scientifique / choix des seuils → recette humaine ;
 * accord client réel hors date → hors portée ; règles CALC → CALC-36 ;
 * statut activation référentiel → REF-30 ; mise en forme exacte hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `config/index.ts`) :
 * - `controlerDocumentationReglesSecurite`, types règle / résultat
 *   ← `server/src/config/index.js` (SRV-CFG-008 → SRV-CFG-005
 *   `rule-tables.config.ts`, `signature-server-config.md`)
 * - `listerReglesSecuritePanelPilote` (id + parcours) lues dans le catalogue
 *   / fichier d'import des critères panel ← même module (SRV-CFG-005 /
 *   SRV-CFG-004) ; hors inventaire figé dans le test
 * - forme critère sentier ← SRV-DOM-005 (`signature-server-domain.md`)
 * - document réel ← `tdd/docs/regles-calcul.md` (ADR-008 pt 9)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  controlerDocumentationReglesSecurite,
  listerReglesSecuritePanelPilote,
  type RegleSecuriteDocumentee,
  type RegleSecuritePanel,
  type ResultatControleDocumentationRegles,
} from "../../../src/config/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Document réel — Données CASE / ADR-008 pt 9 (à créer avant la recette, P-12). */
const CHEMIN_DOCUMENT_REEL = "tdd/docs/regles-calcul.md";

/** Parcours pilotes — Données CASE (3 sur 3). */
const PARCOURS_PILOTES = Object.freeze([
  "La Possession → Mafate",
  "Roche Écrite",
  "Piton des Neiges",
] as const);

/** Identifiants du document de test — Données CASE. */
const ID_T1 = "T1";
const ID_T2 = "T2";

const REF_T1 = Object.freeze({
  titre: "Référence publique de test T1",
  adresseOuIdentifiant: "doi:10.0000/test-t1",
});
const REF_T2 = Object.freeze({
  titre: "Référence publique de test T2",
  adresseOuIdentifiant: "https://exemple.re/ref-t2",
});

const DATE_T1 = "2026-11-30";
const DATE_T2 = "2026-12-01";

const VALEURS_PROVISOIRES_REF = Object.freeze(["à définir", "a definir"] as const);
const VALEURS_PROVISOIRES_DATE = Object.freeze([
  "à valider",
  "a valider",
] as const);

type RegleMutable = {
  id: string;
  parcours: string;
  referencePublique: {
    titre: string;
    adresseOuIdentifiant: string;
  };
  dateValidationClient: string;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

/** Règles T1 et T2 complètes — Données CASE. */
function regleT1(): RegleMutable {
  return {
    id: ID_T1,
    parcours: PARCOURS_PILOTES[0],
    referencePublique: { ...REF_T1 },
    dateValidationClient: DATE_T1,
  };
}

function regleT2(): RegleMutable {
  return {
    id: ID_T2,
    parcours: PARCOURS_PILOTES[1],
    referencePublique: { ...REF_T2 },
    dateValidationClient: DATE_T2,
  };
}

/** Panel de test aligné sur le document de test (T1, T2). */
const PANEL_TEST: readonly RegleSecuritePanel[] = gelerProfond([
  Object.freeze({ id: ID_T1, parcours: PARCOURS_PILOTES[0] }),
  Object.freeze({ id: ID_T2, parcours: PARCOURS_PILOTES[1] }),
]) as readonly RegleSecuritePanel[];

const DOCUMENT_TEST_CORRECT: readonly RegleSecuriteDocumentee[] = gelerProfond([
  regleT1(),
  regleT2(),
]) as readonly RegleSecuriteDocumentee[];

type ErreurCopie = {
  readonly n: number;
  readonly regle: typeof ID_T1 | typeof ID_T2 | "inconnue";
  readonly libelle: string;
  readonly appliquer: (
    document: RegleMutable[],
    panel: { id: string; parcours: string }[],
  ) => {
    readonly document: RegleMutable[];
    readonly panel: { id: string; parcours: string }[];
  };
};

/**
 * 7 copies incorrectes — une erreur chacune (Gherkin / Données CASE).
 * Gardées seulement dans le test.
 */
const COPIES_INCORRECTES: readonly ErreurCopie[] = Object.freeze([
  Object.freeze<ErreurCopie>({
    n: 1,
    regle: ID_T1,
    libelle: "une règle du panel est absente",
    appliquer: (document, panel) => ({
      document: document.filter((r) => r.id !== ID_T1),
      panel,
    }),
  }),
  Object.freeze<ErreurCopie>({
    n: 2,
    regle: ID_T1,
    libelle: "une règle figure deux fois",
    appliquer: (document, panel) => ({
      document: [...document, { ...regleT1(), parcours: PARCOURS_PILOTES[2] }],
      panel,
    }),
  }),
  Object.freeze<ErreurCopie>({
    n: 3,
    regle: "inconnue" as const,
    libelle: "une règle du document n'existe pas dans le panel",
    appliquer: (document, panel) => ({
      document: [
        ...document,
        {
          id: "TX",
          parcours: PARCOURS_PILOTES[2],
          referencePublique: {
            titre: "Référence inconnue",
            adresseOuIdentifiant: "doi:10.0000/tx",
          },
          dateValidationClient: "2026-11-15",
        },
      ],
      panel,
    }),
  }),
  Object.freeze<ErreurCopie>({
    n: 4,
    regle: ID_T1,
    libelle: "une référence publique est vide",
    appliquer: (document, panel) => {
      const copie = structuredClone(document);
      const cible = copie.find((r) => r.id === ID_T1)!;
      cible.referencePublique.titre = "";
      cible.referencePublique.adresseOuIdentifiant = "";
      return { document: copie, panel };
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 5,
    regle: ID_T2,
    libelle: "une référence vaut « à définir »",
    appliquer: (document, panel) => {
      const copie = structuredClone(document);
      const cible = copie.find((r) => r.id === ID_T2)!;
      cible.referencePublique.adresseOuIdentifiant = VALEURS_PROVISOIRES_REF[0];
      return { document: copie, panel };
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 6,
    regle: ID_T1,
    libelle: "une date de validation est vide",
    appliquer: (document, panel) => {
      const copie = structuredClone(document);
      const cible = copie.find((r) => r.id === ID_T1)!;
      cible.dateValidationClient = "";
      return { document: copie, panel };
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 7,
    regle: ID_T2,
    libelle: "une date de validation vaut « à valider »",
    appliquer: (document, panel) => {
      const copie = structuredClone(document);
      const cible = copie.find((r) => r.id === ID_T2)!;
      cible.dateValidationClient = VALEURS_PROVISOIRES_DATE[0];
      return { document: copie, panel };
    },
  }),
]);

type DetailErreur = {
  readonly regle?: string;
  readonly id?: string;
  readonly identifiant?: string;
  readonly erreur?: string;
  readonly motif?: string;
  readonly champ?: string;
};

function estAccepte(resultat: ResultatControleDocumentationRegles): boolean {
  const r = resultat as {
    readonly accepte?: boolean;
    readonly ok?: boolean;
    readonly valide?: boolean;
    readonly erreurs?: readonly unknown[];
    readonly refuses?: readonly unknown[];
  };
  if (r.accepte === true || r.ok === true || r.valide === true) return true;
  if (r.accepte === false || r.ok === false || r.valide === false) return false;
  const erreurs = r.erreurs ?? r.refuses ?? [];
  return erreurs.length === 0;
}

function extraireErreurs(
  resultat: ResultatControleDocumentationRegles,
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

function idErreur(detail: DetailErreur): string | undefined {
  return detail.regle ?? detail.id ?? detail.identifiant;
}

function texteErreur(detail: DetailErreur): string {
  return `${detail.erreur ?? ""} ${detail.motif ?? ""} ${detail.champ ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function nommeRegleEtErreur(
  detail: DetailErreur,
  regleAttendue: string,
  libelle: string,
): boolean {
  const id = idErreur(detail);
  // Copie 3 : la règle concernée est « TX » (absente du panel).
  const idOk =
    regleAttendue === "inconnue"
      ? id === "TX" || id === "inconnue"
      : id === regleAttendue;
  if (!idOk) return false;

  const texte = texteErreur(detail);
  const jetons = libelle
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/u)
    .filter((j) => j.length >= 4);
  return jetons.some((j) => texte.includes(j));
}

function documentDeBase(): RegleMutable[] {
  return [regleT1(), regleT2()];
}

function panelDeBase(): { id: string; parcours: string }[] {
  return [
    { id: ID_T1, parcours: PARCOURS_PILOTES[0] },
    { id: ID_T2, parcours: PARCOURS_PILOTES[1] },
  ];
}

describe("CASE-TRAIL-55 — référence et validation de chaque règle", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // Aucun accès en ligne aux références (Données / revue).
    fetchSpy = vi.fn(() => {
      throw new Error(
        "CASE-TRAIL-55 : appel réseau interdit (contrôle documentaire)",
      );
    });
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_55_reference_et_validation_de_chaque_regle", () => {
    // --- Document de test complet (Gherkin) : T1 + T2 accepté ---
    const resultatOk = controlerDocumentationReglesSecurite(
      PANEL_TEST,
      DOCUMENT_TEST_CORRECT,
    ) as ResultatControleDocumentationRegles;

    expect(estAccepte(resultatOk)).toBe(true);
    expect(extraireErreurs(resultatOk).length).toBe(0);

    // --- 7 copies incorrectes : chacune refusée en nommant la règle ---
    expect(COPIES_INCORRECTES.length).toBe(7);

    for (const copie of COPIES_INCORRECTES) {
      const { document, panel } = copie.appliquer(
        documentDeBase(),
        panelDeBase(),
      );

      const resultat = controlerDocumentationReglesSecurite(
        gelerProfond(panel) as readonly RegleSecuritePanel[],
        gelerProfond(document) as readonly RegleSecuriteDocumentee[],
      ) as ResultatControleDocumentationRegles;

      expect(
        estAccepte(resultat),
        `copie n°${copie.n} (« ${copie.libelle} ») devrait être refusée`,
      ).toBe(false);

      const erreurs = extraireErreurs(resultat);
      expect(
        erreurs.length,
        `copie n°${copie.n} : au moins une erreur attendue`,
      ).toBeGreaterThan(0);

      const detail = erreurs.find((e) =>
        nommeRegleEtErreur(e, copie.regle, copie.libelle),
      );
      expect(
        detail,
        `copie n°${copie.n} : résultat doit nommer la règle (« ${copie.regle} ») et l'erreur (« ${copie.libelle} »)`,
      ).toBeDefined();
    }

    // Valeurs provisoires bien refusées (garde-fou revue).
    expect(VALEURS_PROVISOIRES_REF[0]).toMatch(/définir/i);
    expect(VALEURS_PROVISOIRES_DATE[0]).toMatch(/valider/i);

    expect(fetchSpy).not.toHaveBeenCalled();

    // --- Liste du panel lue dans l'application (pas d'IDs / N en dur) ---
    const listePanel = listerReglesSecuritePanelPilote() as readonly RegleSecuritePanel[];
    expect(
      Array.isArray(listePanel) ? listePanel.length : 0,
      "la liste des règles du panel ne doit pas être vide (N > 0)",
    ).toBeGreaterThan(0);

    const parcoursCouverts = new Set(
      listePanel.map((r) => String(r.parcours ?? r.parcoursId ?? "")),
    );
    for (const parcours of PARCOURS_PILOTES) {
      const couvert = [...parcoursCouverts].some(
        (p) =>
          p === parcours ||
          p
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            .includes(
              parcours
                .normalize("NFD")
                .replace(/\p{M}/gu, "")
                .toLowerCase()
                .slice(0, 8),
            ),
      );
      expect(
        couvert,
        `parcours pilote « ${parcours} » doit avoir au moins une règle`,
      ).toBe(true);
    }

    // P-12 : document réel `${CHEMIN_DOCUMENT_REEL}` → même contrôle, via le todo.
    void CHEMIN_DOCUMENT_REEL;
  });

  /**
   * Document réel `tdd/docs/regles-calcul.md` (P-12 / ADR-008 pt 9) :
   * contrôles en `todo` jusqu'à la recette. Même
   * `controlerDocumentationReglesSecurite` que pour les documents de test ;
   * règles du panel lues via `listerReglesSecuritePanelPilote`, jamais
   * recopiées ici. Retirer `todo` avant de clore AC-10.
   */
  it.todo(
    "test_CASE_TRAIL_55_document_reel_regles_panel_references_et_dates",
  );
});
