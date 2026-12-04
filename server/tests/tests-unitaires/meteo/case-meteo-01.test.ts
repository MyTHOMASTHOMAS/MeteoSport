/**
 * CASE-METEO-01 — Fiche complète et couverture de La Réunion pour chaque
 * source appelée (SPEC-METEO-01 AC-1, cas limites 4 et 6, REQ-113,
 * contrainte 4 ; P-3, P-15 ; ADR-005 pt 7, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : contrôle pur du catalogue
 * (`Object.freeze`, TZ=UTC, aucun appel réseau). Jusqu'à la rédaction de
 * `tdd/docs/catalogue-sources.md`, seuls les contrôles du document réel
 * sont en `todo` (P-3) ; les catalogues de test sont actifs.
 *
 * Frontière : gratuité → CASE-METEO-02 ; estimation quotas → CASE-METEO-03 ;
 * suites sans source → CASE-METEO-04 ; critères/méthodes → CASE-METEO-06 ;
 * affichage mentions → CASE-METEO-36.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via config/index.ts) :
 * - `controlerCatalogueSources`, types fiche / source appelée
 *   ← `server/src/config/index.js` (SRV-CFG-008 → SRV-CFG-006
 *   `source-catalog.config.ts`, `signature-server-config.md`)
 * - `sourcesAppellees` (id + mention) lues dans le catalogue applicatif
 *   ← même module (SRV-CFG-006) ; registre runtime SRV-SVC-020 hors portée
 *   unitaire (`signature-server-services.md`)
 * - champs documentaires fiabilité / couverture La Réunion : ADR-005 pt 7
 *   (`tdd/docs/catalogue-sources.md`) — absents de SRV-CFG-006 (écart
 *   sommaire METEO), couverts par le même contrôle une fois le document rédigé
 */
import { describe, expect, it } from "vitest";

import {
  controlerCatalogueSources,
  sourcesAppellees,
  type FicheSourceCatalogue,
  type ResultatControleCatalogueSources,
  type SourceAppelee,
} from "../../../src/config/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Document réel — Données CASE / ADR-005 pt 7 (à créer, P-3). */
const CHEMIN_CATALOGUE_REEL = "tdd/docs/catalogue-sources.md";

/** Identifiants de l'application de test — Données CASE. */
const ID_T1 = "T1";
const ID_T2 = "T2";

/** Mentions — Données CASE (« aucune » = absence de mention). */
const MENTION_T1 = "Données T1";
const MENTION_AUCUNE = "aucune";

/** Quotas — Données CASE. */
const QUOTAS_T1 = "1 000 appels par jour";
const QUOTAS_T2 =
  "60 appels par minute ; pas de quota quotidien publié ; plafond de l'équipe : 200 appels par jour";

/** Les huit champs vérifiés — Données CASE. */
const CHAMPS_FICHE = Object.freeze([
  "producteur",
  "donneesFournies",
  "frequenceMiseAJour",
  "quotas",
  "conditionsUtilisation",
  "mentionAAfficher",
  "justificationFiabilite",
  "couvertureLaReunion",
] as const);

type ChampFiche = (typeof CHAMPS_FICHE)[number];

type CouvertureLaReunion = {
  readonly couverte: boolean | "" | "oui" | "non";
  readonly verification: string;
};

type FicheMutable = {
  id: string;
  producteur: string;
  donneesFournies: string;
  frequenceMiseAJour: string;
  quotas: string;
  conditionsUtilisation: string;
  mentionAAfficher: string;
  justificationFiabilite: string;
  couvertureLaReunion: CouvertureLaReunion;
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

/** Fiche T1 complète — Données CASE. */
function ficheT1Complete(): FicheMutable {
  return {
    id: ID_T1,
    producteur: "Producteur T1",
    donneesFournies: "prévisions horaires de test",
    frequenceMiseAJour: "horaire",
    quotas: QUOTAS_T1,
    conditionsUtilisation: "usage public non commercial avec mention",
    mentionAAfficher: MENTION_T1,
    justificationFiabilite: "jeu de test figé, reproductible",
    couvertureLaReunion: {
      couverte: "oui",
      verification: "emprise test limitée à La Réunion (974)",
    },
  };
}

/** Fiche T2 complète — Données CASE / P-15 (pas de quota quotidien + plafond). */
function ficheT2Complete(): FicheMutable {
  return {
    id: ID_T2,
    producteur: "Producteur T2",
    donneesFournies: "vigilances de test",
    frequenceMiseAJour: "toutes les 15 minutes",
    quotas: QUOTAS_T2,
    conditionsUtilisation: "usage public non commercial sans mention",
    mentionAAfficher: MENTION_AUCUNE,
    justificationFiabilite: "jeu de test figé, reproductible",
    couvertureLaReunion: {
      couverte: "oui",
      verification: "territoire 974 couvert par le flux de test",
    },
  };
}

/** Sources appelées par l'application de test — Données CASE. */
const SOURCES_APPELLEES_TEST: readonly SourceAppelee[] = gelerProfond([
  { id: ID_T1, mention: MENTION_T1 },
  { id: ID_T2, mention: MENTION_AUCUNE },
]) as readonly SourceAppelee[];

const CATALOGUE_TEST_CORRECT: readonly FicheSourceCatalogue[] = gelerProfond([
  ficheT1Complete(),
  ficheT2Complete(),
]) as readonly FicheSourceCatalogue[];

type ErreurCopie = {
  readonly n: number;
  readonly source: typeof ID_T1 | typeof ID_T2;
  readonly libelle: string;
  readonly appliquer: (fiches: FicheMutable[]) => FicheMutable[];
};

/**
 * 15 copies incorrectes — une erreur chacune (Gherkin / Données CASE).
 * Gardées seulement dans le test.
 */
const COPIES_INCORRECTES: readonly ErreurCopie[] = Object.freeze([
  Object.freeze<ErreurCopie>({
    n: 1,
    source: ID_T1,
    libelle: "le producteur est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.producteur = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 2,
    source: ID_T1,
    libelle: "les données fournies sont vides",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.donneesFournies = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 3,
    source: ID_T1,
    libelle: "la fréquence de mise à jour est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.frequenceMiseAJour = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 4,
    source: ID_T1,
    libelle: "les quotas sont vides",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.quotas = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 5,
    source: ID_T1,
    libelle: "les conditions d'utilisation sont vides",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.conditionsUtilisation = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 6,
    source: ID_T1,
    libelle: "la mention à afficher est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.mentionAAfficher = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 7,
    source: ID_T1,
    libelle: "la justification de la fiabilité est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.justificationFiabilite = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 8,
    source: ID_T1,
    libelle: "la couverture de La Réunion est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.couvertureLaReunion = { couverte: "", verification: "" };
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 9,
    source: ID_T1,
    libelle: "la justification de la fiabilité vaut « à définir »",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.justificationFiabilite = "à définir";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 10,
    source: ID_T1,
    libelle: "la fiche indique que La Réunion n'est pas couverte",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.couvertureLaReunion = {
        couverte: "non",
        verification: "hors territoire 974",
      };
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 11,
    source: ID_T1,
    libelle: "La Réunion est indiquée comme couverte, sans dire comment",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.couvertureLaReunion = { couverte: "oui", verification: "" };
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 12,
    source: ID_T1,
    libelle: "la mention de la fiche est « Données T2 »",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T1)!;
      cible.mentionAAfficher = "Données T2";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 13,
    source: ID_T1,
    libelle: "la source a deux fiches",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.push({ ...ficheT1Complete(), producteur: "Doublon T1" });
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 14,
    source: ID_T2,
    libelle: "la source n'a pas de fiche",
    appliquer: (fiches) => fiches.filter((f) => f.id !== ID_T2),
  }),
  Object.freeze<ErreurCopie>({
    n: 15,
    source: ID_T2,
    libelle:
      "aucun quota quotidien publié ni plafond fixé par l'équipe",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      const cible = copie.find((f) => f.id === ID_T2)!;
      cible.quotas = "60 appels par minute";
      return copie;
    },
  }),
]);

type DetailErreurCatalogue = {
  readonly source?: string;
  readonly id?: string;
  readonly identifiant?: string;
  readonly erreur?: string;
  readonly motif?: string;
  readonly champ?: string;
};

function estAccepte(resultat: ResultatControleCatalogueSources): boolean {
  const r = resultat as {
    readonly accepte?: boolean;
    readonly ok?: boolean;
    readonly valide?: boolean;
    readonly erreurs?: readonly unknown[];
    readonly refuses?: readonly unknown[];
  };
  if (r.accepte === true || r.ok === true || r.valide === true) {
    return true;
  }
  if (r.accepte === false || r.ok === false || r.valide === false) {
    return false;
  }
  const erreurs = r.erreurs ?? r.refuses ?? [];
  return erreurs.length === 0;
}

function extraireErreurs(
  resultat: ResultatControleCatalogueSources,
): readonly DetailErreurCatalogue[] {
  const r = resultat as {
    readonly erreurs?: readonly DetailErreurCatalogue[];
    readonly refuses?: readonly DetailErreurCatalogue[];
    readonly detailsRefus?: readonly DetailErreurCatalogue[];
  };
  return Object.freeze([
    ...(r.erreurs ?? r.refuses ?? r.detailsRefus ?? []),
  ]);
}

function idErreur(detail: DetailErreurCatalogue): string | undefined {
  return detail.source ?? detail.id ?? detail.identifiant;
}

function texteErreur(detail: DetailErreurCatalogue): string {
  return `${detail.erreur ?? ""} ${detail.motif ?? ""} ${detail.champ ?? ""}`.toLowerCase();
}

function nommeSourceEtErreur(
  detail: DetailErreurCatalogue,
  sourceAttendue: string,
  libelle: string,
): boolean {
  if (idErreur(detail) !== sourceAttendue) {
    return false;
  }
  const texte = texteErreur(detail);
  const jetons = libelle
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/u)
    .filter((j) => j.length >= 4);
  // Au moins un jeton significatif du libellé d'erreur doit apparaître.
  return jetons.some((j) => texte.includes(j));
}

function catalogueDeBase(): FicheMutable[] {
  return [ficheT1Complete(), ficheT2Complete()];
}

describe("CASE-METEO-01 — fiche complète et couverture La Réunion", () => {
  it("test_CASE_METEO_01_fiche_complete_et_couverture_de_chaque_source", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // --- Catalogue de test correct (Gherkin) : T1 + T2, 8 champs, P-15 ---
    const resultatOk = controlerCatalogueSources(
      SOURCES_APPELLEES_TEST,
      CATALOGUE_TEST_CORRECT,
    ) as ResultatControleCatalogueSources;

    expect(estAccepte(resultatOk)).toBe(true);
    expect(extraireErreurs(resultatOk).length).toBe(0);

    // Les huit champs sont bien ceux contrôlés (garde-fou revue CASE).
    expect(CHAMPS_FICHE.length).toBe(8);

    // --- 15 copies incorrectes : chacune refusée en nommant source + erreur ---
    expect(COPIES_INCORRECTES.length).toBe(15);

    for (const copie of COPIES_INCORRECTES) {
      const fichesIncorrectes = gelerProfond(
        copie.appliquer(catalogueDeBase()),
      ) as readonly FicheSourceCatalogue[];

      const resultat = controlerCatalogueSources(
        SOURCES_APPELLEES_TEST,
        fichesIncorrectes,
      ) as ResultatControleCatalogueSources;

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
        nommeSourceEtErreur(e, copie.source, copie.libelle),
      );
      expect(
        detail,
        `copie n°${copie.n} : résultat doit nommer « ${copie.source} » et l'erreur (« ${copie.libelle} »)`,
      ).toBeDefined();
    }
  });

  /**
   * Document réel `tdd/docs/catalogue-sources.md` (P-3 / ADR-005 pt 7) :
   * contrôles en `todo` jusqu'à rédaction. Même `controlerCatalogueSources`
   * que pour les catalogues de test ; sources et mentions lues dans
   * l'application (`sourcesAppellees`), jamais recopiées ici.
   */
  it.todo(
    "test_CASE_METEO_01_document_reel_fiches_completes_et_couverture_reunion",
  );

  it("test_CASE_METEO_01_sources_appelees_non_vides_dans_l_application", () => {
    // Garde-fou revue : sources et mentions lues dans l'application (non recopiées).
    const liste = sourcesAppellees as readonly SourceAppelee[];
    expect(
      Array.isArray(liste) ? liste.length : 0,
      "le catalogue applicatif des sources appelées ne doit pas être vide (N > 0)",
    ).toBeGreaterThan(0);

    for (const source of liste) {
      expect(source.id, "chaque source appelée a un identifiant").toBeTruthy();
      expect(
        source.mention === MENTION_AUCUNE ||
          (typeof source.mention === "string" && source.mention.length > 0),
        `source « ${source.id} » : mention lue dans l'application (texte ou « aucune »)`,
      ).toBe(true);
    }

    // P-3 : document réel `${CHEMIN_CATALOGUE_REEL}` → même contrôle, via le todo.
    void CHEMIN_CATALOGUE_REEL;
  });
});
