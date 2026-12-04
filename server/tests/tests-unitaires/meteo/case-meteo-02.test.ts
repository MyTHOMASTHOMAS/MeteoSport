/**
 * CASE-METEO-02 — Aucune source payante dans le catalogue
 * (SPEC-METEO-01 AC-2, cas limites 1 et 5, REQ-102, contrainte 2 ; P-3 ;
 * ADR-005 pt 7, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : contrôle pur de gratuité
 * (`Object.freeze`, TZ=UTC, aucun appel réseau / internet). Jusqu'à la
 * rédaction de `tdd/docs/catalogue-sources.md`, seuls les contrôles du
 * document réel sont en `todo` (P-3) ; les catalogues de test sont actifs.
 *
 * Frontière : autres champs fiche → CASE-METEO-01 ; estimation / plafond →
 * CASE-METEO-03 / CASE-METEO-35 ; suites sans source → CASE-METEO-04 ;
 * dépendances / outils → CASE-ARCH-36.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via config/index.ts) :
 * - `controlerGratuiteCatalogueSources`, types fiche gratuité
 *   ← `server/src/config/index.js` (SRV-CFG-008 → SRV-CFG-006
 *   `source-catalog.config.ts`, `signature-server-config.md` ; REQ-113,
 *   ADR-005)
 */
import { describe, expect, it } from "vitest";

import {
  controlerGratuiteCatalogueSources,
  type FicheGratuiteCatalogue,
  type ResultatControleGratuiteCatalogue,
} from "../../../src/config/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Document réel — Données CASE / ADR-005 pt 7 (à créer, P-3). */
const CHEMIN_CATALOGUE_REEL = "tdd/docs/catalogue-sources.md";

/** Identifiants catalogue de test — Données CASE. */
const ID_T1 = "T1";
const ID_T2 = "T2";

/**
 * Champs vérifiés et valeurs acceptées — Données CASE :
 * coût = 0 € ; durée = sans limite ; dépassement = appels refusés sans frais
 * ou « aucun quota » ; abonnement payant obligatoire = non.
 */
const CHAMPS_GRATUITE = Object.freeze([
  "cout",
  "dureeGratuite",
  "effetDepassementQuota",
  "abonnementPayantObligatoire",
] as const);

const VALEURS_ACCEPTEES = Object.freeze({
  cout: "0 €",
  dureeGratuite: "sans limite de durée",
  effetDepassementQuotaAppelsRefuses: "appels refusés sans frais",
  effetDepassementQuotaAucun: "aucun quota",
  abonnementPayantObligatoire: "non",
});

/** Usage prévu — Données CASE (contexte, non asserté hors gratuité). */
const USAGE_PREVU = "public et non commercial, dans les quotas";

type FicheGratuiteMutable = {
  id: string;
  cout: string;
  dureeGratuite: string;
  effetDepassementQuota: string;
  abonnementPayantObligatoire: string;
  /** Offre payante facultative (T1) — n'empêche pas l'acceptation. */
  offrePayanteFacultative?: string;
  /** Compte gratuit + clé (T2) — accepté. */
  compteGratuitAvecCle?: boolean;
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

/** Fiche T1 gratuite — offre payante facultative (Gherkin / Données). */
function ficheT1Gratuite(): FicheGratuiteMutable {
  return {
    id: ID_T1,
    cout: VALEURS_ACCEPTEES.cout,
    dureeGratuite: VALEURS_ACCEPTEES.dureeGratuite,
    effetDepassementQuota: VALEURS_ACCEPTEES.effetDepassementQuotaAppelsRefuses,
    abonnementPayantObligatoire: VALEURS_ACCEPTEES.abonnementPayantObligatoire,
    offrePayanteFacultative: "offre payante facultative hors usage prévu",
  };
}

/** Fiche T2 gratuite — compte gratuit et clé (Gherkin / Données). */
function ficheT2Gratuite(): FicheGratuiteMutable {
  return {
    id: ID_T2,
    cout: VALEURS_ACCEPTEES.cout,
    dureeGratuite: VALEURS_ACCEPTEES.dureeGratuite,
    effetDepassementQuota: VALEURS_ACCEPTEES.effetDepassementQuotaAucun,
    abonnementPayantObligatoire: VALEURS_ACCEPTEES.abonnementPayantObligatoire,
    compteGratuitAvecCle: true,
  };
}

const CATALOGUE_TEST_CORRECT: readonly FicheGratuiteCatalogue[] = gelerProfond([
  ficheT1Gratuite(),
  ficheT2Gratuite(),
]) as readonly FicheGratuiteCatalogue[];

type ErreurCopie = {
  readonly n: number;
  readonly libelle: string;
  readonly appliquer: (fiches: FicheGratuiteMutable[]) => FicheGratuiteMutable[];
};

/**
 * 9 copies incorrectes sur T1 — une erreur chacune (Gherkin / Données CASE).
 * Gardées seulement dans le test.
 */
const COPIES_INCORRECTES: readonly ErreurCopie[] = Object.freeze([
  Object.freeze<ErreurCopie>({
    n: 1,
    libelle: "le coût est de 5 € par mois",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.cout = "5 € par mois";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 2,
    libelle: "le coût est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.cout = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 3,
    libelle: "le coût vaut « à définir »",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.cout = "à définir";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 4,
    libelle: "la gratuité est limitée à 30 jours",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.dureeGratuite = "limitée à 30 jours";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 5,
    libelle: "la durée de la gratuité est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.dureeGratuite = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 6,
    libelle: "les appels au-delà du quota sont facturés",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.effetDepassementQuota =
        "appels au-delà du quota facturés";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 7,
    libelle: "l'effet d'un dépassement du quota est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.effetDepassementQuota = "";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 8,
    libelle: "un abonnement payant est obligatoire pour l'usage prévu",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.abonnementPayantObligatoire = "oui";
      return copie;
    },
  }),
  Object.freeze<ErreurCopie>({
    n: 9,
    libelle: "le besoin d'un abonnement payant est vide",
    appliquer: (fiches) => {
      const copie = structuredClone(fiches);
      copie.find((f) => f.id === ID_T1)!.abonnementPayantObligatoire = "";
      return copie;
    },
  }),
]);

type DetailErreurGratuite = {
  readonly source?: string;
  readonly id?: string;
  readonly identifiant?: string;
  readonly erreur?: string;
  readonly motif?: string;
  readonly champ?: string;
};

function estAccepte(resultat: ResultatControleGratuiteCatalogue): boolean {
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
  resultat: ResultatControleGratuiteCatalogue,
): readonly DetailErreurGratuite[] {
  const r = resultat as {
    readonly erreurs?: readonly DetailErreurGratuite[];
    readonly refuses?: readonly DetailErreurGratuite[];
    readonly detailsRefus?: readonly DetailErreurGratuite[];
  };
  return Object.freeze([
    ...(r.erreurs ?? r.refuses ?? r.detailsRefus ?? []),
  ]);
}

function idErreur(detail: DetailErreurGratuite): string | undefined {
  return detail.source ?? detail.id ?? detail.identifiant;
}

function texteErreur(detail: DetailErreurGratuite): string {
  return `${detail.erreur ?? ""} ${detail.motif ?? ""} ${detail.champ ?? ""}`.toLowerCase();
}

function nommeT1EtErreur(
  detail: DetailErreurGratuite,
  libelle: string,
): boolean {
  if (idErreur(detail) !== ID_T1) {
    return false;
  }
  const texte = texteErreur(detail);
  const jetons = libelle
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/u)
    .filter((j) => j.length >= 4);
  return jetons.some((j) => texte.includes(j));
}

function catalogueDeBase(): FicheGratuiteMutable[] {
  return [ficheT1Gratuite(), ficheT2Gratuite()];
}

describe("CASE-METEO-02 — aucune source payante dans le catalogue", () => {
  it("test_CASE_METEO_02_aucune_source_payante", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(CHAMPS_GRATUITE.length).toBe(4);
    void USAGE_PREVU;

    // --- Catalogue de test correct : T1 (offre facultative) + T2 (compte+clé) ---
    const resultatOk = controlerGratuiteCatalogueSources(
      CATALOGUE_TEST_CORRECT,
    ) as ResultatControleGratuiteCatalogue;

    expect(estAccepte(resultatOk)).toBe(true);
    expect(extraireErreurs(resultatOk).length).toBe(0);

    // --- 9 copies incorrectes : chacune refusée en nommant T1 + l'erreur ---
    expect(COPIES_INCORRECTES.length).toBe(9);

    for (const copie of COPIES_INCORRECTES) {
      const fichesIncorrectes = gelerProfond(
        copie.appliquer(catalogueDeBase()),
      ) as readonly FicheGratuiteCatalogue[];

      const resultat = controlerGratuiteCatalogueSources(
        fichesIncorrectes,
      ) as ResultatControleGratuiteCatalogue;

      expect(
        estAccepte(resultat),
        `copie n°${copie.n} (« ${copie.libelle} ») devrait être refusée`,
      ).toBe(false);

      const erreurs = extraireErreurs(resultat);
      expect(
        erreurs.length,
        `copie n°${copie.n} : au moins une erreur attendue`,
      ).toBeGreaterThan(0);

      const detail = erreurs.find((e) => nommeT1EtErreur(e, copie.libelle));
      expect(
        detail,
        `copie n°${copie.n} : résultat doit nommer « ${ID_T1} » et l'erreur (« ${copie.libelle} »)`,
      ).toBeDefined();
    }

    // --- Source devenue payante (copie 1) : retrait de T1 puis re-contrôle ---
    const copie1Payante = COPIES_INCORRECTES[0]!.appliquer(catalogueDeBase());
    const sansT1 = gelerProfond(
      copie1Payante.filter((f) => f.id !== ID_T1),
    ) as readonly FicheGratuiteCatalogue[];

    expect(sansT1.length).toBe(1);
    expect(sansT1[0]!.id).toBe(ID_T2);

    const resultatSansT1 = controlerGratuiteCatalogueSources(
      sansT1,
    ) as ResultatControleGratuiteCatalogue;

    // Nouveau contrôle, sans réutiliser le résultat de la copie 1.
    expect(estAccepte(resultatSansT1)).toBe(true);
    expect(extraireErreurs(resultatSansT1).length).toBe(0);
  });

  /**
   * Document réel `tdd/docs/catalogue-sources.md` (P-3 / ADR-005 pt 7) :
   * contrôles en `todo` jusqu'à rédaction. Même
   * `controlerGratuiteCatalogueSources` ; échoue si N = 0 fiche externe ;
   * coût total attendu = N × 0 €.
   */
  it.todo(
    "test_CASE_METEO_02_document_reel_toutes_sources_gratuites_usage_prevu",
  );

  // Rappel chemin document réel (activé avec le todo).
  void CHEMIN_CATALOGUE_REEL;
});
