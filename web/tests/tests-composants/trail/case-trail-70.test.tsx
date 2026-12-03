/**
 * CASE-TRAIL-70 — Cotations et difficulté du parcours à l'écran
 * (SPEC-TRAIL-06 AC-1 et AC-3 interface, cas limites 1 et 2 ; REQ-006).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; affichage sans couleurs/icônes.
 *
 * Frontière : calcul agrégation → TRAIL-23 ; cotation absente → TRAIL-25 ;
 * profil → TRAIL-24 ; états/dates → TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `ItinerarySummary` ← WEB-FT-013 (`signature-web-components.md`)
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`) — hôte éventuel
 * - `useTrailSearch` ← WEB-HK-007 ; `trailSearchStore` ← WEB-STO-004
 *   (`signature-web-etat.md`)
 * - Schéma itinéraire ← SHD-SCH-006 (`signature-shared.md`)
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

import { ItinerarySummary } from "../../../src/components/features/trail/itinerary-summary.js";

const FUSEAU_PROCESSUS = "UTC";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";
const LIBELLE_COTATION_NON_RENSEIGNEE = "cotation non renseignée";
const DIFFICULTE_NON_RENSEIGNEE = "non renseignée";

/**
 * Mention SPEC-TRAIL-06 (comparée sans majuscules ni ponctuation autour —
 * revue CASE).
 */
const MENTION_DIFFICULTE_DEDDUITE =
  "difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés";

type PassageSimule = Readonly<{
  sentierId: string;
  nom: string;
  cotation: string | null;
  cotationAbsente?: boolean;
}>;

type EcranFiche = Readonly<{
  n: number;
  passages: readonly PassageSimule[];
  difficulte: string;
  calculPartiel: boolean;
  mentionDedduite: boolean;
  sentiersManquants: readonly string[];
}>;

/** Trois réponses serveur — Gherkin / Données (affichées séparément). */
const ECRANS: readonly EcranFiche[] = Object.freeze([
  Object.freeze({
    n: 1,
    passages: Object.freeze([
      Object.freeze({
        sentierId: ID_S1,
        nom: ID_S1,
        cotation: COTATION_MOYEN,
      }),
      Object.freeze({
        sentierId: ID_S2,
        nom: ID_S2,
        cotation: COTATION_DIFFICILE,
      }),
    ]),
    difficulte: COTATION_DIFFICILE,
    calculPartiel: false,
    mentionDedduite: true,
    sentiersManquants: Object.freeze([] as string[]),
  }),
  Object.freeze({
    n: 2,
    passages: Object.freeze([
      Object.freeze({
        sentierId: ID_S1,
        nom: ID_S1,
        cotation: COTATION_MOYEN,
      }),
      Object.freeze({
        sentierId: ID_S3,
        nom: ID_S3,
        cotation: null,
        cotationAbsente: true,
      }),
    ]),
    difficulte: COTATION_MOYEN,
    calculPartiel: true,
    mentionDedduite: true,
    sentiersManquants: Object.freeze([ID_S3]),
  }),
  Object.freeze({
    n: 3,
    passages: Object.freeze([
      Object.freeze({
        sentierId: ID_S3,
        nom: ID_S3,
        cotation: null,
        cotationAbsente: true,
      }),
      Object.freeze({
        sentierId: ID_S4,
        nom: ID_S4,
        cotation: null,
        cotationAbsente: true,
      }),
    ]),
    difficulte: DIFFICULTE_NON_RENSEIGNEE,
    calculPartiel: false,
    mentionDedduite: false,
    sentiersManquants: Object.freeze([ID_S3, ID_S4]),
  }),
]);

/** Autres résultats identiques — Données CASE. */
const RESULTATS_COMMUNS = Object.freeze({
  longueurM: 5000,
  longueurKm: 5,
  denivelePositifM: 400,
  dureeEstimeeMin: 90,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  allerRetour: false,
});

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

function corpsReponse(ecran: EcranFiche): unknown {
  const passages = ecran.passages.map((p) =>
    gelerProfond({
      sentierId: p.sentierId,
      nom: p.nom,
      cotation: p.cotation,
      cotationAbsente: p.cotationAbsente === true,
      cotationNonRenseignee: p.cotation == null,
    }),
  );

  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: `trajet-ecran-${ecran.n}`,
      type: "choisi",
      ...RESULTATS_COMMUNS,
      difficulte: ecran.difficulte,
      difficulteGlobale: ecran.difficulte,
      calculPartiel: ecran.calculPartiel,
      difficultePartielle: ecran.calculPartiel,
      mentionDifficulteDedduite: ecran.mentionDedduite,
      typeMention: ecran.mentionDedduite ? "difficulte_deduite" : null,
      mention: ecran.mentionDedduite
        ? gelerProfond({
            type: "difficulte_deduite",
            texte: MENTION_DIFFICULTE_DEDDUITE,
          })
        : null,
      sentiersSansCotation: ecran.sentiersManquants,
      cotationsAbsentes: ecran.sentiersManquants,
      passages,
      sentiers: passages,
    }),
    resultats: gelerProfond({
      difficulte: ecran.difficulte,
      calculPartiel: ecran.calculPartiel,
      mentionDifficulteDedduite: ecran.mentionDedduite,
    }),
    trajetConseille: null,
  });
}

function monterEcran(ecran: EcranFiche): void {
  cleanup();
  const corps = corpsReponse(ecran);
  const trajet = (corps as { trajetChoisi: unknown }).trajetChoisi;
  render(
    <ItinerarySummary
      trajetChoisi={trajet as never}
      itineraire={trajet as never}
      resultat={corps as never}
      reponse={corps as never}
      passages={(trajet as { passages: unknown }).passages as never}
    />,
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/** Comparaison sans majuscules ni ponctuation autour (revue CASE). */
function normaliserPourComparaison(texte: string): string {
  return sansAccents(texte)
    .replace(/[«»""'']/g, "")
    .replace(/[.,;:!?()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function texteContientNormalise(
  haystack: string,
  needle: string,
): boolean {
  return normaliserPourComparaison(haystack).includes(
    normaliserPourComparaison(needle),
  );
}

/**
 * Zone d'écran propre à un sentier — cotation cherchée dans cette zone
 * (revue CASE).
 */
function zoneSentier(sentierId: string): HTMLElement {
  const parTestId =
    screen.queryByTestId(`sentier-${sentierId}`) ??
    screen.queryByTestId(`cotation-sentier-${sentierId}`) ??
    screen.queryByTestId(`passage-${sentierId}`);
  if (parTestId) return parTestId;

  const parRegion = screen.queryByRole("region", {
    name: new RegExp(sentierId, "i"),
  });
  if (parRegion) return parRegion;

  const parGroupe = screen.queryByRole("group", {
    name: new RegExp(sentierId, "i"),
  });
  if (parGroupe) return parGroupe;

  const parItem = screen.queryByRole("listitem", {
    name: new RegExp(sentierId, "i"),
  });
  if (parItem) return parItem;

  const candidats = screen.getAllByText(new RegExp(`\\b${sentierId}\\b`, "i"));
  expect(
    candidats.length,
    `zone propre au sentier ${sentierId}`,
  ).toBeGreaterThan(0);
  const conteneur =
    candidats[0]!.closest(
      "[data-sentier-id], li, article, section, tr, [data-testid]",
    ) ?? candidats[0]!.parentElement;
  expect(conteneur, `conteneur ${sentierId}`).toBeTruthy();
  return conteneur as HTMLElement;
}

/**
 * Zone difficulté du parcours — distincte des cotations de sentiers
 * (revue CASE).
 */
function zoneDifficulteParcours(): HTMLElement {
  const parTestId =
    screen.queryByTestId("difficulte-parcours") ??
    screen.queryByTestId("difficulte-globale") ??
    screen.queryByTestId("route-difficulty");
  if (parTestId) return parTestId;

  const parRegion =
    screen.queryByRole("region", { name: /difficult[eé]/i }) ??
    screen.queryByRole("group", { name: /difficult[eé]\s+(du\s+)?parcours/i });
  if (parRegion) return parRegion;

  const parLabel =
    screen.queryByText(/difficult[eé]\s+(du\s+)?parcours/i) ??
    screen.queryByText(/^difficult[eé]\s*:/i);
  if (parLabel) {
    return (
      (parLabel.closest("section, article, div, dl, li") as HTMLElement) ??
      (parLabel.parentElement as HTMLElement)
    );
  }

  // Repli : corps entier (assertions croisées avec zones sentiers).
  return document.body;
}

function texteEcran(): string {
  return document.body.textContent ?? "";
}

function mentionDedduiteVisible(): boolean {
  return texteContientNormalise(texteEcran(), MENTION_DIFFICULTE_DEDDUITE);
}

function signalManqueS3PourDifficulte(): boolean {
  const t = normaliserPourComparaison(texteEcran());
  const nommeS3 = /\bs3\b/.test(t);
  const manque =
    t.includes("manque") ||
    t.includes("manquante") ||
    t.includes("absente") ||
    t.includes("partiel") ||
    t.includes("sans cotation") ||
    t.includes(normaliserPourComparaison(LIBELLE_COTATION_NON_RENSEIGNEE));
  const lieDifficulte =
    t.includes("difficult") ||
    t.includes("calcul") ||
    t.includes("parcours");
  return nommeS3 && manque && lieDifficulte;
}

describe("CASE-TRAIL-70 — cotations et difficulté affichées", () => {
  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
  });

  afterEach(() => {
    cleanup();
  });

  it("test_CASE_TRAIL_70_cotations_et_difficulte_affichees", () => {
    let cotationsAffichees = 0;
    let cotationsNonRenseignees = 0;

    // ——— Écran 1 : S1 moyen, S2 difficile → difficile + mention ———
    {
      const ecran = ECRANS[0]!;
      monterEcran(ecran);

      const z1 = zoneSentier(ID_S1);
      const z2 = zoneSentier(ID_S2);
      expect(texteContientNormalise(z1.textContent ?? "", COTATION_MOYEN)).toBe(
        true,
      );
      expect(
        texteContientNormalise(z2.textContent ?? "", COTATION_DIFFICILE),
      ).toBe(true);
      cotationsAffichees += 2;

      const zDiff = zoneDifficulteParcours();
      expect(
        texteContientNormalise(zDiff.textContent ?? "", COTATION_DIFFICILE),
        "écran 1 : difficulté du parcours « difficile »",
      ).toBe(true);
      // Difficulté distincte des cotations sentiers : visible hors zone S1 seule
      expect(
        texteContientNormalise(z1.textContent ?? "", COTATION_DIFFICILE) &&
          !texteContientNormalise(z2.textContent ?? "", COTATION_DIFFICILE)
          ? false
          : texteContientNormalise(texteEcran(), COTATION_DIFFICILE),
      ).toBe(true);

      expect(mentionDedduiteVisible(), "écran 1 : mention déduite").toBe(true);
      expect(
        signalManqueS3PourDifficulte(),
        "écran 1 : aucun signalement de cotation manquante",
      ).toBe(false);
      expect(
        texteContientNormalise(texteEcran(), LIBELLE_COTATION_NON_RENSEIGNEE),
        "écran 1 : pas de « cotation non renseignée »",
      ).toBe(false);

      // Compréhensible sans couleurs / icônes (texte seul).
      expect(sansAccents(texteEcran())).toMatch(/difficult/);
      expect(sansAccents(texteEcran())).toMatch(/difficile/);
    }

    // ——— Écran 2 : S1 moyen, S3 sans cotation → moyen partiel + mention ———
    {
      const ecran = ECRANS[1]!;
      monterEcran(ecran);

      const z1 = zoneSentier(ID_S1);
      const z3 = zoneSentier(ID_S3);
      expect(texteContientNormalise(z1.textContent ?? "", COTATION_MOYEN)).toBe(
        true,
      );
      expect(
        texteContientNormalise(
          z3.textContent ?? "",
          LIBELLE_COTATION_NON_RENSEIGNEE,
        ),
        "écran 2 : S3 « cotation non renseignée » dans sa zone",
      ).toBe(true);
      cotationsAffichees += 1;
      cotationsNonRenseignees += 1;

      // Cotation absente non remplacée par la difficulté du parcours dans la zone S3
      const texteS3 = normaliserPourComparaison(z3.textContent ?? "");
      const seulementDifficulteSansSignal =
        texteS3.includes("moyen") &&
        !texteS3.includes(
          normaliserPourComparaison(LIBELLE_COTATION_NON_RENSEIGNEE),
        ) &&
        !texteS3.includes("non renseign");
      expect(
        seulementDifficulteSansSignal,
        "écran 2 : cotation S3 absente non masquée / non remplacée",
      ).toBe(false);

      const zDiff = zoneDifficulteParcours();
      expect(
        texteContientNormalise(zDiff.textContent ?? "", COTATION_MOYEN),
        "écran 2 : difficulté « moyen »",
      ).toBe(true);

      expect(mentionDedduiteVisible(), "écran 2 : mention déduite").toBe(true);
      expect(
        signalManqueS3PourDifficulte(),
        "écran 2 : S3 nommé et manque rattaché à la difficulté",
      ).toBe(true);

      // Difficulté partielle non présentée comme complète
      const t = normaliserPourComparaison(texteEcran());
      const presenteCommeCompletSansManque =
        !t.includes("partiel") &&
        !t.includes("manque") &&
        !t.includes("manquante") &&
        !t.includes("incomplet") &&
        !t.includes(normaliserPourComparaison(LIBELLE_COTATION_NON_RENSEIGNEE));
      expect(
        presenteCommeCompletSansManque,
        "écran 2 : difficulté partielle signalée",
      ).toBe(false);
    }

    // ——— Écran 3 : S3 et S4 sans cotation → non renseignée ———
    {
      const ecran = ECRANS[2]!;
      monterEcran(ecran);

      const z3 = zoneSentier(ID_S3);
      const z4 = zoneSentier(ID_S4);
      expect(
        texteContientNormalise(
          z3.textContent ?? "",
          LIBELLE_COTATION_NON_RENSEIGNEE,
        ),
      ).toBe(true);
      expect(
        texteContientNormalise(
          z4.textContent ?? "",
          LIBELLE_COTATION_NON_RENSEIGNEE,
        ),
      ).toBe(true);
      cotationsNonRenseignees += 2;

      const zDiff = zoneDifficulteParcours();
      expect(
        texteContientNormalise(
          zDiff.textContent ?? "",
          DIFFICULTE_NON_RENSEIGNEE,
        ) ||
          texteContientNormalise(
            texteEcran(),
            DIFFICULTE_NON_RENSEIGNEE,
          ),
        "écran 3 : difficulté « non renseignée »",
      ).toBe(true);

      // Mention hors portée quand aucun sentier coté — on ne l'exige pas.
    }

    // Totaux — Résultat attendu
    expect(cotationsAffichees, "cotations affichées (valeurs)").toBe(3);
    expect(
      cotationsNonRenseignees,
      "sentiers avec « cotation non renseignée »",
    ).toBe(3);
  });
});
