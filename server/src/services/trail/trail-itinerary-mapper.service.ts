/**
 * @pendingAudit Sous-module extrait des services trail (`SRV-SVC-027..029`)
 * pour respecter `SPEC-ARCH-07` : conversion des tronçons vers le contrat
 * `SHD-SCH-006`.
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  type SensPassage,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  NATURE_DATE_PRODUCTEUR,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Troncon } from "@meteosport/shared/types/itinerary.types.js";
import type { MeteoPassage } from "@meteosport/shared/types/weather.types.js";

import type {
  IssueCritereEntree,
  PassageTrajet,
} from "../../domain/trail/index.js";
import type { CritereSecuriteStocke } from "../../types/referential-repository.types.js";
import type {
  PassageMeteoEvalue,
  ResultatEvaluationItineraire,
} from "../calc/itinerary-assessment.service.js";

/**
 * Identifiant d'un tronçon de calcul : sentier et rang du passage dans le
 * trajet. Il relie chaque passage à ses parties météo.
 *
 * @param sentierId - Sentier du passage.
 * @param index - Rang du passage dans le trajet.
 * @returns L'identifiant du tronçon.
 */
export function identifiantTronconCalcul(
  sentierId: string,
  index: number,
): string {
  return `${sentierId}:${index}`;
}

/**
 * Parties météo d'un passage, dans l'ordre horaire. Un passage qui couvre
 * plusieurs créneaux en compte plusieurs : la liste évaluée ne s'indexe donc
 * pas par rang de passage.
 *
 * @param meteoPassages - Parties météo évaluées de tout le trajet.
 * @param sentierId - Sentier du passage.
 * @param index - Rang du passage dans le trajet.
 * @returns Les parties de ce passage (liste vide si aucune).
 */
export function meteoDuPassage(
  meteoPassages: readonly PassageMeteoEvalue[],
  sentierId: string,
  index: number,
): readonly PassageMeteoEvalue[] {
  const id = identifiantTronconCalcul(sentierId, index);
  return meteoPassages.filter((partie) => partie.tronconId === id);
}

function normaliserSens(sens: string | undefined): SensPassage {
  return sens === SENS_PASSAGE_RETOUR
    ? SENS_PASSAGE_RETOUR
    : SENS_PASSAGE_ALLER;
}

function mapperMeteoPassage(
  passage: PassageMeteoEvalue | undefined,
  zoneId: string,
  nomZone: string,
): MeteoPassage {
  const dateMaj = passage?.dateMiseAJour ?? null;
  const estDisponible = Boolean(
    passage && passage.disponible && !passage.indisponible && dateMaj !== null,
  );
  if (!estDisponible || !passage) {
    return {
      zoneId,
      nomZone,
      creneauIso: passage?.heurePassageDebut ?? null,
      disponible: false,
      temperatureC: null,
      pluieMm: null,
      ventMoyenKmh: null,
      rafalesKmh: null,
      ensoleillement: null,
      dateDonnee: dateMaj
        ? { date: dateMaj, nature: NATURE_DATE_PRODUCTEUR }
        : null,
      motifIndisponibilite: passage?.motif ?? MOTIF_METEO_SOURCE_INDISPONIBLE,
    };
  }
  return {
    zoneId,
    nomZone,
    creneauIso: passage.heurePassageDebut,
    disponible: true,
    temperatureC: passage.temperatureC ?? null,
    pluieMm: passage.pluieMm ?? null,
    ventMoyenKmh: passage.ventMoyenKmh ?? null,
    rafalesKmh: passage.rafalesKmh ?? null,
    ensoleillement: passage.ensoleillement ?? null,
    dateDonnee: { date: dateMaj!, nature: NATURE_DATE_PRODUCTEUR },
    motifIndisponibilite: null,
  };
}

function isoDepuisEntree(entree: string | Date | undefined): string | null {
  if (entree === undefined) {
    return null;
  }
  return entree instanceof Date ? entree.toISOString() : entree;
}

/**
 * Construit les tronçons `SHD-SCH-006` à partir des passages et de l'évaluation.
 *
 * @param passages - Passages du trajet choisi/conseillé.
 * @param evaluation - Résultat de `ServiceEvaluationItineraire`.
 * @param zoneParSentier - Zone principale associée à chaque sentier.
 * @param nomsZone - Noms lisibles des zones.
 * @returns Liste ordonnée des tronçons du contrat.
 */
export function mapperTronconsContrat(
  passages: readonly PassageTrajet[],
  evaluation: ResultatEvaluationItineraire,
  zoneParSentier: ReadonlyMap<string, string>,
  nomsZone: ReadonlyMap<string, string>,
): readonly Troncon[] {
  const heuresPassages = evaluation.resultats.heuresPassage?.passages ?? [];
  const meteoPassages = evaluation.passages;

  return passages.map((p, index) => {
    const heureInfo = heuresPassages[index];
    const meteoInfo = meteoDuPassage(meteoPassages, p.sentierId, index)[0];
    const zoneId =
      meteoInfo?.zoneId ?? zoneParSentier.get(p.sentierId) ?? "zone-inconnue";
    const nomZone = nomsZone.get(zoneId) ?? zoneId;
    const altitudeConnue = p.geometrie.every((pt) => Number.isFinite(pt.alt));
    const coords = p.geometrie.map((pt) =>
      altitudeConnue
        ? ([pt.lon, pt.lat, pt.alt] as [number, number, number])
        : ([pt.lon, pt.lat] as [number, number]),
    );
    const traceCoords: [
      [number, number] | [number, number, number],
      [number, number] | [number, number, number],
      ...([number, number] | [number, number, number])[],
    ] =
      coords.length >= 2
        ? [coords[0]!, coords[1]!, ...coords.slice(2)]
        : [coords[0] ?? [0, 0, 0], coords[0] ?? [0, 0, 0]];

    return {
      ordre: index,
      sentierId: p.sentierId,
      sens: normaliserSens(p.sens),
      longueurM: p.longueurM,
      denivelePositifM: altitudeConnue ? p.denivelePositifM : null,
      deniveleNegatifM: altitudeConnue ? p.deniveleNegatifM : null,
      altitudeConnue,
      heurePassage:
        isoDepuisEntree(heureInfo?.entree) ??
        meteoInfo?.heurePassageDebut ??
        null,
      dureeMinutes: heureInfo?.dureeMinutes ?? null,
      meteo: mapperMeteoPassage(meteoInfo, zoneId, nomZone),
      trace: {
        type: "LineString",
        coordinates: traceCoords,
      },
    };
  });
}

const CLE_METRIQUE: Readonly<Record<string, keyof PassageMeteoEvalue>> =
  Object.freeze({
    pluieMm: "pluieMm",
    pluieMmH: "pluieMm",
    pluie: "pluieMm",
    temperatureC: "temperatureC",
    temperature: "temperatureC",
    ventMoyenKmh: "ventMoyenKmh",
    ventKmh: "ventMoyenKmh",
    vent: "ventMoyenKmh",
    rafalesKmh: "rafalesKmh",
    rafales: "rafalesKmh",
    ensoleillement: "ensoleillement",
    uv: "ensoleillement",
  });

const COMPARATEURS_SEUIL: Readonly<
  Record<string, (v: number, s: number) => boolean>
> = Object.freeze({
  ">": (v, s) => v > s,
  ">=": (v, s) => v >= s,
  "<": (v, s) => v < s,
  "<=": (v, s) => v <= s,
  "==": (v, s) => v === s,
  "===": (v, s) => v === s,
});

/** @complexityExemption Évaluation multi-paramètres d'un critère de sécurité sur un passage météo */
function evaluerCriterePourPassage(
  critere: CritereSecuriteStocke,
  cond: Readonly<Record<string, unknown>>,
  item: {
    readonly passage: PassageTrajet;
    readonly meteo: PassageMeteoEvalue | undefined;
  },
): IssueCritereEntree | null {
  const donnee = typeof cond["donnee"] === "string" ? cond["donnee"] : "";
  const operateur =
    typeof cond["operateur"] === "string" ? cond["operateur"] : ">";
  const seuil = typeof cond["seuil"] === "number" ? cond["seuil"] : Number.NaN;
  const libelle =
    typeof cond["nom"] === "string" ? cond["nom"] : critere.sensibilite;
  const cle = CLE_METRIQUE[donnee];
  const comparateur = COMPARATEURS_SEUIL[operateur];
  if (!cle || !comparateur || Number.isNaN(seuil)) {
    return null;
  }
  const m = item.meteo;
  const brut = m && !m.indisponible && m.disponible ? m[cle] : null;
  const val = typeof brut === "number" ? brut : null;
  if (val === null) {
    return {
      critereId: critere.id,
      sensibilite: libelle,
      sens: item.passage.sens,
      issue: "non_evaluable",
    };
  }
  return comparateur(val, seuil)
    ? {
        critereId: critere.id,
        sensibilite: libelle,
        sens: item.passage.sens,
        issue: "declenchee",
        dateDonnee: m?.dateMiseAJour ?? null,
        heurePassage: m?.heurePassageDebut ?? null,
      }
    : null;
}

/**
 * Évalue les critères de sécurité validés d'un sentier pilote sur ses passages météo.
 *
 * @param criteres - Critères de sécurité du sentier.
 * @param passagesAvecMeteo - Passages du sentier associés à leur météo évaluée.
 * @returns Issues de règles prêtes pour `evaluerEtatSentier`.
 */
export function evaluerCriteresSentierSurPassages(
  criteres: readonly CritereSecuriteStocke[],
  passagesAvecMeteo: readonly {
    readonly passage: PassageTrajet;
    readonly meteo: PassageMeteoEvalue | undefined;
  }[],
): readonly IssueCritereEntree[] {
  const issues: IssueCritereEntree[] = [];
  for (const critere of criteres) {
    const cond = critere.condition as Readonly<Record<string, unknown>> | null;
    if (!critere.isValideRecette || !cond || typeof cond !== "object") {
      continue;
    }
    for (const item of passagesAvecMeteo) {
      const issue = evaluerCriterePourPassage(critere, cond, item);
      if (issue) {
        issues.push(issue);
      }
    }
  }
  return issues;
}
