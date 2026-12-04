/**
 * CASE-METEO-03 — Appels estimés strictement sous chaque quota
 * (SPEC-METEO-01 AC-3, REQ-102, contrainte 3 ; P-4, P-15 ; ADR-005 pt 6,
 * ADR-011 pts 1, 7, 11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest : estimation pure (`Object.freeze`, TZ=UTC,
 * aucun appel réseau). Emplacement du calcul non inventorié dans les
 * signatures (écart sommaire METEO « Estimation des appels ») : retenu
 * dans `config/source-catalog` (quotas publiés SRV-CFG-006) exporté via
 * `config/index` (SRV-CFG-008), cohérent Double DAG et METEO-01/02.
 *
 * Frontière : fréquence réelle → CASE-METEO-05 ; arrêt plafond →
 * CASE-METEO-35 ; plafond admin / compteur → CASE-ARCH-19 / 37 ;
 * fiches catalogue → CASE-METEO-01.
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `estimerAppelsQuotas`, `CONFIGURATION_ESTIMATION_REELLE`
 *   ← `server/src/config/index.js` (SRV-CFG-008 → SRV-CFG-006
 *   `source-catalog.config.ts` ; limites / partage P-4 ; `signature-server-config.md`)
 * - décompte zones réel : schéma découpage SRV-CFG-003 `weather-zones.config`
 *   exposé via la même config d'estimation (pas de recopie dans le test)
 */
import { describe, expect, it } from "vitest";

import {
  CONFIGURATION_ESTIMATION_REELLE,
  estimerAppelsQuotas,
  type ConfigurationEstimationAppels,
  type ResultatEstimationAppels,
  type SituationEstimationAppels,
} from "../../../src/config/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Sources de test — Gherkin. */
const SOURCE_PREVISIONS = "Prévisions";
const SOURCE_MARINE = "Marine";
const SOURCE_VIGILANCES = "Vigilances";

/** Fréquences — Gherkin / Données. */
const FREQ_PREVISIONS = Object.freeze({
  appelsParHeureParZone: 1,
} as const);
const FREQ_MARINE = Object.freeze({
  appelsParHeureParSpot: 1,
} as const);
const FREQ_VIGILANCES = Object.freeze({
  /** Une collecte toutes les 15 min pour toute l'île → 1 appel / collecte. */
  appelsParCollecte: 1,
  collectesParHeure: 4,
} as const);

type LimitesPartagees = {
  readonly parJour: number;
  readonly parHeure: number;
  readonly parMinute: number;
};

type SituationPartagee = {
  readonly n: number;
  readonly zones: number;
  readonly spots: number;
  readonly limites: LimitesPartagees;
  readonly attendu: "accepte" | "refus_jour" | "refus_heure" | "refus_minute";
  readonly estimationJour: number;
  readonly estimationHeureMinute: number;
};

type SituationVigilances = {
  readonly n: number;
  readonly zones: number;
  readonly spots: number;
  readonly plafondQuotidien: number | null;
  readonly attendu: "accepte" | "refus_plafond" | "refus_plafond_manquant";
};

/**
 * Situations 1–6 — Prévisions + Marine, limites partagées (P-4, P-15).
 * Résultat attendu calculé à la main (CASE).
 */
const SITUATIONS_PARTAGEES: readonly SituationPartagee[] = Object.freeze([
  Object.freeze({
    n: 1,
    zones: 40,
    spots: 30,
    limites: Object.freeze({
      parJour: 10_000,
      parHeure: 5_000,
      parMinute: 600,
    }),
    attendu: "accepte",
    estimationJour: 1_680, // (24×40)+(24×30)
    estimationHeureMinute: 70, // 40+30
  }),
  Object.freeze({
    n: 2,
    zones: 6,
    spots: 3,
    limites: Object.freeze({ parJour: 240, parHeure: 60, parMinute: 60 }),
    attendu: "accepte",
    estimationJour: 216, // 24×(6+3)
    estimationHeureMinute: 9,
  }),
  Object.freeze({
    n: 3,
    zones: 7,
    spots: 3,
    limites: Object.freeze({ parJour: 240, parHeure: 60, parMinute: 60 }),
    attendu: "refus_jour",
    estimationJour: 240, // 24×(7+3) — pas strictement < 240
    estimationHeureMinute: 10,
  }),
  Object.freeze({
    n: 4,
    zones: 6,
    spots: 4,
    limites: Object.freeze({ parJour: 1_000, parHeure: 10, parMinute: 60 }),
    attendu: "refus_heure",
    estimationJour: 240, // 24×10
    estimationHeureMinute: 10, // pas strictement < 10
  }),
  Object.freeze({
    n: 5,
    zones: 6,
    spots: 4,
    limites: Object.freeze({ parJour: 1_000, parHeure: 60, parMinute: 10 }),
    attendu: "refus_minute",
    estimationJour: 240,
    estimationHeureMinute: 10, // pas strictement < 10
  }),
  Object.freeze({
    n: 6,
    zones: 6,
    spots: 4,
    limites: Object.freeze({ parJour: 241, parHeure: 11, parMinute: 11 }),
    attendu: "accepte",
    estimationJour: 240,
    estimationHeureMinute: 10,
  }),
]);

/**
 * Situations 7–10 — Vigilances, 96 appels/jour, 1/minute (indépendant du découpage).
 */
const SITUATIONS_VIGILANCES: readonly SituationVigilances[] = Object.freeze([
  Object.freeze({
    n: 7,
    zones: 6,
    spots: 3,
    plafondQuotidien: 97,
    attendu: "accepte",
  }),
  Object.freeze({
    n: 8,
    zones: 40,
    spots: 30,
    plafondQuotidien: 97,
    attendu: "accepte",
  }),
  Object.freeze({
    n: 9,
    zones: 6,
    spots: 3,
    plafondQuotidien: 96,
    attendu: "refus_plafond",
  }),
  Object.freeze({
    n: 10,
    zones: 6,
    spots: 3,
    plafondQuotidien: null,
    attendu: "refus_plafond_manquant",
  }),
]);

const ESTIMATION_VIGILANCES_JOUR = 96; // 24×4
const ESTIMATION_VIGILANCES_MINUTE = 1;
const LIMITE_VIGILANCES_MINUTE = 60;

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

function situationPartageeVersEntree(
  s: SituationPartagee,
): SituationEstimationAppels {
  return gelerProfond({
    zones: s.zones,
    spots: s.spots,
    sources: Object.freeze([
      Object.freeze({
        id: SOURCE_PREVISIONS,
        frequence: FREQ_PREVISIONS,
        partageQuotaAvec: Object.freeze([SOURCE_MARINE]),
      }),
      Object.freeze({
        id: SOURCE_MARINE,
        frequence: FREQ_MARINE,
        partageQuotaAvec: Object.freeze([SOURCE_PREVISIONS]),
      }),
    ]),
    limitesPartagees: Object.freeze({
      sources: Object.freeze([SOURCE_PREVISIONS, SOURCE_MARINE]),
      parJour: s.limites.parJour,
      parHeure: s.limites.parHeure,
      parMinute: s.limites.parMinute,
    }),
  }) as SituationEstimationAppels;
}

function situationVigilancesVersEntree(
  s: SituationVigilances,
): SituationEstimationAppels {
  return gelerProfond({
    zones: s.zones,
    spots: s.spots,
    sources: Object.freeze([
      Object.freeze({
        id: SOURCE_VIGILANCES,
        frequence: FREQ_VIGILANCES,
        limiteParMinute: LIMITE_VIGILANCES_MINUTE,
        plafondQuotidienEquipe: s.plafondQuotidien,
        quotaQuotidienPublie: false,
      }),
    ]),
  }) as SituationEstimationAppels;
}

type DetailRefusEstimation = {
  readonly sources?: readonly string[];
  readonly source?: string;
  readonly limite?: string;
  readonly typeLimite?: string;
  readonly valeurLimite?: number;
  readonly estimation?: number;
  readonly motif?: string;
};

function estAccepte(resultat: ResultatEstimationAppels): boolean {
  const r = resultat as {
    readonly accepte?: boolean;
    readonly ok?: boolean;
    readonly valide?: boolean;
  };
  return r.accepte === true || r.ok === true || r.valide === true;
}

function extraireRefus(
  resultat: ResultatEstimationAppels,
): readonly DetailRefusEstimation[] {
  const r = resultat as {
    readonly refus?: readonly DetailRefusEstimation[];
    readonly erreurs?: readonly DetailRefusEstimation[];
    readonly detailsRefus?: readonly DetailRefusEstimation[];
  };
  return Object.freeze([
    ...(r.refus ?? r.erreurs ?? r.detailsRefus ?? []),
  ]);
}

function estimationsDuResultat(resultat: ResultatEstimationAppels): {
  readonly parJour?: number;
  readonly parHeure?: number;
  readonly parMinute?: number;
} {
  const r = resultat as {
    readonly estimation?: {
      readonly parJour?: number;
      readonly parHeure?: number;
      readonly parMinute?: number;
    };
    readonly estimations?: {
      readonly parJour?: number;
      readonly parHeure?: number;
      readonly parMinute?: number;
    };
    readonly appelsParJour?: number;
    readonly appelsParHeure?: number;
    readonly appelsParMinute?: number;
  };
  const bloc = r.estimation ?? r.estimations;
  return Object.freeze({
    parJour: bloc?.parJour ?? r.appelsParJour,
    parHeure: bloc?.parHeure ?? r.appelsParHeure,
    parMinute: bloc?.parMinute ?? r.appelsParMinute,
  });
}

function texteRefus(detail: DetailRefusEstimation): string {
  return `${detail.limite ?? ""} ${detail.typeLimite ?? ""} ${detail.motif ?? ""}`.toLowerCase();
}

function refusePourLimite(
  refus: readonly DetailRefusEstimation[],
  type: "jour" | "heure" | "minute" | "plafond",
): boolean {
  const motifs: Record<typeof type, RegExp> = {
    jour: /jour|quotidien|par\s*jour/i,
    heure: /heure|par\s*heure/i,
    minute: /minute|par\s*minute/i,
    plafond: /plafond|quotidien|manquant|absent|aucun/i,
  };
  return refus.some((d) => motifs[type].test(texteRefus(d)));
}

function nommeSourcesPartagees(
  refus: readonly DetailRefusEstimation[],
): boolean {
  return refus.some((d) => {
    const liste = d.sources ?? (d.source ? [d.source] : []);
    const texte = `${liste.join(" ")} ${texteRefus(d)}`.toLowerCase();
    return (
      texte.includes(SOURCE_PREVISIONS.toLowerCase()) &&
      texte.includes(SOURCE_MARINE.toLowerCase())
    );
  });
}

function nommeVigilances(refus: readonly DetailRefusEstimation[]): boolean {
  return refus.some((d) => {
    const liste = d.sources ?? (d.source ? [d.source] : []);
    const texte = `${liste.join(" ")} ${texteRefus(d)}`.toLowerCase();
    return texte.includes(SOURCE_VIGILANCES.toLowerCase());
  });
}

describe("CASE-METEO-03 — appels estimés sous chaque quota", () => {
  it("test_CASE_METEO_03_appels_estimes_sous_chaque_quota", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    let acceptees = 0;

    // --- Situations 1–6 : Prévisions + Marine, limites partagées ---
    // Situations 2 et 3 : mêmes sources/limites, seul le nombre de zones change.
    expect(SITUATIONS_PARTAGEES[1]!.limites).toEqual(
      SITUATIONS_PARTAGEES[2]!.limites,
    );
    expect(SITUATIONS_PARTAGEES[1]!.spots).toBe(SITUATIONS_PARTAGEES[2]!.spots);
    expect(SITUATIONS_PARTAGEES[2]!.zones - SITUATIONS_PARTAGEES[1]!.zones).toBe(
      1,
    );

    for (const situation of SITUATIONS_PARTAGEES) {
      const resultat = estimerAppelsQuotas(
        situationPartageeVersEntree(situation),
      ) as ResultatEstimationAppels;

      const est = estimationsDuResultat(resultat);
      expect(
        est.parJour,
        `situation ${situation.n} : estimation par jour`,
      ).toBe(situation.estimationJour);
      expect(
        est.parHeure,
        `situation ${situation.n} : estimation par heure`,
      ).toBe(situation.estimationHeureMinute);
      expect(
        est.parMinute,
        `situation ${situation.n} : estimation par minute (collecte regroupée)`,
      ).toBe(situation.estimationHeureMinute);

      if (situation.attendu === "accepte") {
        expect(estAccepte(resultat), `situation ${situation.n} acceptée`).toBe(
          true,
        );
        acceptees += 1;
      } else {
        expect(estAccepte(resultat), `situation ${situation.n} refusée`).toBe(
          false,
        );
        const refus = extraireRefus(resultat);
        expect(refus.length).toBeGreaterThan(0);
        expect(
          nommeSourcesPartagees(refus),
          `situation ${situation.n} : refus nomme Prévisions et Marine`,
        ).toBe(true);

        if (situation.attendu === "refus_jour") {
          expect(refusePourLimite(refus, "jour")).toBe(true);
          // Chaque source séparément sous 240, mais le total partagé non.
          expect(24 * situation.zones).toBe(168);
          expect(24 * situation.spots).toBe(72);
        } else if (situation.attendu === "refus_heure") {
          expect(refusePourLimite(refus, "heure")).toBe(true);
        } else if (situation.attendu === "refus_minute") {
          expect(refusePourLimite(refus, "minute")).toBe(true);
        }

        // Le refus porte la valeur de limite et l'estimation.
        expect(
          refus.some(
            (d) =>
              d.valeurLimite !== undefined ||
              d.estimation !== undefined ||
              /\d/.test(texteRefus(d)),
          ),
        ).toBe(true);
      }
    }

    // --- Situations 7–10 : Vigilances (96/j, indépendant du découpage) ---
    const resultatsVigilances: ResultatEstimationAppels[] = [];
    for (const situation of SITUATIONS_VIGILANCES) {
      const resultat = estimerAppelsQuotas(
        situationVigilancesVersEntree(situation),
      ) as ResultatEstimationAppels;
      resultatsVigilances.push(resultat);

      const est = estimationsDuResultat(resultat);
      expect(est.parJour, `situation ${situation.n} : 96 appels/jour`).toBe(
        ESTIMATION_VIGILANCES_JOUR,
      );
      expect(
        est.parMinute,
        `situation ${situation.n} : 1 appel/minute`,
      ).toBe(ESTIMATION_VIGILANCES_MINUTE);

      if (situation.attendu === "accepte") {
        expect(estAccepte(resultat), `situation ${situation.n} acceptée`).toBe(
          true,
        );
        acceptees += 1;
      } else {
        expect(estAccepte(resultat), `situation ${situation.n} refusée`).toBe(
          false,
        );
        const refus = extraireRefus(resultat);
        expect(nommeVigilances(refus)).toBe(true);
        if (situation.attendu === "refus_plafond") {
          expect(refusePourLimite(refus, "plafond")).toBe(true);
        } else {
          expect(refusePourLimite(refus, "plafond")).toBe(true);
        }
      }
    }

    // Situations 7 et 8 : même estimation malgré découpages différents.
    expect(estimationsDuResultat(resultatsVigilances[0]!).parJour).toBe(
      estimationsDuResultat(resultatsVigilances[1]!).parJour,
    );

    // 5 situations acceptées sur 10 (1, 2, 6, 7, 8).
    expect(acceptees).toBe(5);

    // --- Application réelle : découpage / spots / sources / limites lus ---
    // (jamais recopiés) ; le contrôle encapsule strict < chaque limite,
    // plafonds d'équipe et totaux des quotas partagés (P-4, P-15).
    const configReelle =
      CONFIGURATION_ESTIMATION_REELLE as ConfigurationEstimationAppels;
    expect(
      configReelle.nombreZones,
      "découpage réel : au moins une zone",
    ).toBeGreaterThan(0);
    expect(
      configReelle.nombreSpots,
      "spots réels : au moins un spot",
    ).toBeGreaterThan(0);
    expect(
      configReelle.sources?.length ?? 0,
      "sources réelles : liste non vide",
    ).toBeGreaterThan(0);

    const resultatReel = estimerAppelsQuotas(
      configReelle as unknown as SituationEstimationAppels,
    ) as ResultatEstimationAppels;

    expect(
      estAccepte(resultatReel),
      "estimation réelle strictement sous chaque limite publiée / plafond",
    ).toBe(true);
    expect(extraireRefus(resultatReel).length).toBe(0);
  });
});
