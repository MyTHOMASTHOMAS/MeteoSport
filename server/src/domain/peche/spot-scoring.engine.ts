/**
 * [SRV-DOM-052] Score et classement déterministe des spots de pêche sur le
 * créneau du jour même (`SPEC-PECHE-02`, `REQ-024`, `REQ-025`, `R-07`, `R-10`,
 * `R-19`, `ADR-008`).
 *
 * Aucune distinction de technique de pêche (`AC-2`).
 *
 * @packageDocumentation
 */

import {
  CRITERES_PECHE,
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_INDISPONIBLE,
  type CriterePeche,
} from "@meteosport/shared/constants/fishing.constants.js";
import { evaluerCriteresSpot } from "./spot-scoring-criteria.helper.js";
import { evaluerVigilanceSpot } from "./spot-scoring-vigilance.helper.js";
import {
  BAREME_PECHE_DEFAUT,
  type AlertePrioritaireSpot,
  type BaremePeche,
  type EvaluationCritereSpot,
  type SpotPecheEntree,
} from "./spot-scoring.types.js";
import type { ResultatClariteEau } from "./water-clarity.engine.js";

export type {
  AlertePrioritaireSpot,
  BaremePeche,
  DonneesSpotPeche,
  EvaluationCritereSpot,
  SpotPecheEntree,
  VigilanceSpotEntree,
} from "./spot-scoring.types.js";

/** Contexte d'entrée complet pour le classement des spots de pêche. */
export interface ContextePeche {
  /** Horodatage ISO de référence (`SPEC-ARCH-02`). */
  readonly heureReference?: string | null;
  /** Alias Date injecté (ex. harnais `CASE-ARCH-08`). */
  readonly now?: Readonly<Date> | string | null;
  /** Barème injecté (`ADR-008`). */
  readonly bareme?: Readonly<BaremePeche> | null;
  /** Critères retirés faute de source gratuite (`REQ-024` AC-3). */
  readonly criteresSansSource?: readonly string[];
  /** Liste des spots candidats à La Réunion. */
  readonly spots: readonly SpotPecheEntree[];
}

/** Spot évalué et classé dans la recommandation. */
export interface SpotClasse {
  readonly identifiant: string;
  readonly nom: string;
  readonly rang: number;
  readonly distanceKm: number;
  readonly zoneMeteo: string | null;
  readonly score: number | null;
  readonly favorable: boolean;
  readonly verdict: "favorable" | "defavorable";
  readonly criteres: readonly EvaluationCritereSpot[];
  readonly criteresExplicatifs: readonly EvaluationCritereSpot[];
  readonly criteresDefavorables: readonly CriterePeche[];
  readonly criteresProvisoirementEcartes: readonly CriterePeche[];
  readonly criteresEcartes: readonly CriterePeche[];
  readonly clarite: ResultatClariteEau;
  readonly alertePrioritaireR19: boolean;
  readonly alertePrioritaire: AlertePrioritaireSpot | boolean | null;
  readonly vigilanceConfirmeeAbsente: boolean;
  readonly sansVigilance: false;
  readonly dateMiseAJourVigilance: string | null;
  readonly signalementVigilance: string | null;
}

/** Résultat complet du classement des spots de pêche. */
export interface ResultatClassementSpots {
  readonly recommandationQualifiee: boolean;
  readonly aucunSpotFavorable: boolean;
  readonly classement: readonly SpotClasse[];
  readonly spots: readonly SpotClasse[];
  readonly criteresRetiresSansSource: readonly CriterePeche[];
  readonly criteresRetires: readonly CriterePeche[];
  readonly message: string | null;
  readonly messageExplicite: string | null;
}

function resoudreBareme(
  bareme: Readonly<BaremePeche> | null | undefined,
): typeof BAREME_PECHE_DEFAUT {
  if (!bareme) {
    return BAREME_PECHE_DEFAUT;
  }
  return {
    vent: bareme.vent ?? BAREME_PECHE_DEFAUT.vent,
    houle: bareme.houle ?? BAREME_PECHE_DEFAUT.houle,
    maree: bareme.maree ?? BAREME_PECHE_DEFAUT.maree,
    solunaire: bareme.solunaire ?? BAREME_PECHE_DEFAUT.solunaire,
    pluie: bareme.pluie ?? BAREME_PECHE_DEFAUT.pluie,
    clarte: bareme.clarte ?? BAREME_PECHE_DEFAUT.clarte,
    distance: bareme.distance ?? BAREME_PECHE_DEFAUT.distance,
  };
}

function normaliserCriteresSansSource(
  liste: readonly string[] | undefined,
): readonly CriterePeche[] {
  if (!liste || liste.length === 0) {
    return Object.freeze([]);
  }
  const set = new Set<string>(liste.map((c) => c.trim().toLowerCase()));
  return Object.freeze(CRITERES_PECHE.filter((c) => set.has(c)));
}

function resoudreDistanceKm(spot: Readonly<SpotPecheEntree>): number {
  if (typeof spot.distanceKm === "number" && Number.isFinite(spot.distanceKm)) {
    return Math.max(0, spot.distanceKm);
  }
  if (typeof spot.distanceM === "number" && Number.isFinite(spot.distanceM)) {
    return Math.max(0, spot.distanceM / 1000);
  }
  return 0;
}

function resoudreHeureReference(
  contexte: Readonly<ContextePeche>,
): string | null {
  if (
    typeof contexte.heureReference === "string" &&
    contexte.heureReference.length > 0
  ) {
    return contexte.heureReference;
  }
  if (contexte.now instanceof Date) {
    return contexte.now.toISOString();
  }
  if (typeof contexte.now === "string" && contexte.now.length > 0) {
    return contexte.now;
  }
  return null;
}

function evaluerUnSpot(
  spot: Readonly<SpotPecheEntree>,
  bareme: typeof BAREME_PECHE_DEFAUT,
  retires: ReadonlySet<CriterePeche>,
  heureReference: string | null,
): Omit<SpotClasse, "rang"> {
  const identifiant = spot.identifiant ?? spot.id ?? "";
  const nom = spot.nom?.trim() || identifiant;
  const distanceKm = resoudreDistanceKm(spot);
  const { criteres, clarite } = evaluerCriteresSpot(
    spot,
    bareme,
    retires,
    heureReference,
  );
  const vigilance = evaluerVigilanceSpot(spot);

  const evalues = criteres.filter((c) => c.statut === STATUT_CRITERE_EVALUE);
  const defavorables = Object.freeze(
    evalues.filter((c) => c.favorable === false).map((c) => c.critere),
  );
  const ecartes = Object.freeze(
    criteres
      .filter((c) => c.statut === STATUT_CRITERE_INDISPONIBLE)
      .map((c) => c.critere),
  );

  let score: number | null = null;
  if (evalues.length > 0) {
    const somme = evalues.reduce((acc, c) => acc + (c.scoreNormalise ?? 0), 0);
    const moyenne = somme / evalues.length;
    const penalite = distanceKm * bareme.distance.penaliteLineaireParKm;
    score = Number((moyenne - penalite).toFixed(2));
  }

  const favorable =
    !vigilance.alertePrioritaireR19 &&
    evalues.length > 0 &&
    defavorables.length === 0;

  return {
    identifiant,
    nom,
    distanceKm,
    zoneMeteo: spot.zoneMeteo ?? null,
    score,
    favorable,
    verdict: favorable ? "favorable" : "defavorable",
    criteres,
    criteresExplicatifs: criteres,
    criteresDefavorables: defavorables,
    criteresProvisoirementEcartes: ecartes,
    criteresEcartes: ecartes,
    clarite,
    ...vigilance,
  };
}

function comparerSpots(
  a: Omit<SpotClasse, "rang">,
  b: Omit<SpotClasse, "rang">,
): number {
  if (a.favorable !== b.favorable) {
    return a.favorable ? -1 : 1;
  }
  const sa = a.score ?? Number.NEGATIVE_INFINITY;
  const sb = b.score ?? Number.NEGATIVE_INFINITY;
  if (sa !== sb) {
    return sb - sa;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  return a.identifiant.localeCompare(b.identifiant, "fr");
}

/**
 * Classe les spots de pêche sur le créneau du jour même selon les critères
 * `REQ-024`, la distance `REQ-025`, la clarté estimée `R-10`, l'indisponibilité
 * `R-07` et la vigilance majeure `R-19` (`SRV-DOM-052`).
 *
 * @param contexte - Spots candidats, barème injecté, critères sans source et horloge.
 * @returns Classement déterministe et messages explicites associés.
 */
export function classerSpots(
  contexte: Readonly<ContextePeche>,
): ResultatClassementSpots {
  const retires = normaliserCriteresSansSource(contexte.criteresSansSource);
  if (retires.length >= CRITERES_PECHE.length) {
    const msg =
      "Aucune recommandation qualifiée : tous les critères météo et marins sont retirés faute de source gratuite.";
    return Object.freeze({
      recommandationQualifiee: false,
      aucunSpotFavorable: true,
      classement: Object.freeze([]),
      spots: Object.freeze([]),
      criteresRetiresSansSource: retires,
      criteresRetires: retires,
      message: msg,
      messageExplicite: msg,
    });
  }

  const bareme = resoudreBareme(contexte.bareme);
  const heureRef = resoudreHeureReference(contexte);
  const retiresSet = new Set<CriterePeche>(retires);

  const evalues = (contexte.spots ?? [])
    .map((spot) => evaluerUnSpot(spot, bareme, retiresSet, heureRef))
    .sort(comparerSpots);

  const classement: readonly SpotClasse[] = Object.freeze(
    evalues.map((spot, index) => Object.freeze({ ...spot, rang: index + 1 })),
  );

  const aucunSpotFavorable =
    classement.length === 0 || classement.every((s) => !s.favorable);

  const message =
    classement.length === 0
      ? "Aucun spot de pêche disponible dans le référentiel à La Réunion."
      : aucunSpotFavorable
        ? "Aucun spot n'est favorable sur le créneau demandé ; classement informatif avec les critères défavorables."
        : null;

  return Object.freeze({
    recommandationQualifiee: true,
    aucunSpotFavorable,
    classement,
    spots: classement,
    criteresRetiresSansSource: retires,
    criteresRetires: retires,
    message,
    messageExplicite: message,
  });
}

/** Alias de `classerSpots` pour compatibilité de contrat. */
export const scorerSpots = classerSpots;
