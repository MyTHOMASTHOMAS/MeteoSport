/**
 * @pendingAudit Sous-module extrait de `itinerary-assessment.service.ts` pour
 * respecter `SPEC-ARCH-07` (`<= 300` lignes) : enrichissement du trajet
 * (`troncons` chronométrés et `passages` météo) et surcharges paramétriques
 * des tables de règles pour les moteurs `domain/calc`.
 *
 * @packageDocumentation
 */
import type {
  ParametresCalcul,
  ResultatTempsParcours,
  ResultatVerdict,
  TablesReglesCalcul,
  TrajetCalcul,
} from "../../domain/calc/index.js";
import type { PassageMeteoEvalue } from "./itinerary-assessment-passage.service.js";

/** Entrée d'enrichissement d'un trajet déjà résolu en passages. */
export interface EntreeEnrichissementEvaluation {
  readonly trajet: Readonly<TrajetCalcul> | undefined;
  readonly tempsParcours: Readonly<ResultatTempsParcours> | null;
  readonly passages: readonly PassageMeteoEvalue[];
  readonly parametres: Readonly<ParametresCalcul>;
  readonly tablesRegles: Readonly<TablesReglesCalcul>;
}

/** Sortie enrichie prête pour `calculerQuantites`, `calculerEquipement`, `calculerVerdict`. */
export interface SortieEnrichissementEvaluation {
  readonly trajet: Readonly<TrajetCalcul> | undefined;
  readonly tablesRegles: Readonly<TablesReglesCalcul>;
}

function fraicheurPassage(
  p: PassageMeteoEvalue,
): "courante" | "perimee" | "indisponible" {
  if (p.disponible) return "courante";
  return p.motif === "perimee" ? "perimee" : "indisponible";
}

function construirePassagesTrajet(
  troncons: readonly TrajetCalcul["troncons"][number][],
  passages: readonly PassageMeteoEvalue[],
) {
  const parId = new Map(troncons.map((t) => [t.identifiant, t]));
  const nomsZones = new Map<string, string>();
  for (const t of troncons) {
    const ext = t as Readonly<{ readonly nomZone?: string }>;
    if (typeof t.zoneId === "string" && typeof ext.nomZone === "string") {
      nomsZones.set(t.zoneId, ext.nomZone);
    }
  }
  return Object.freeze(
    passages.map((p) => {
      const troncon = parId.get(p.tronconId ?? "");
      const extTroncon = troncon as
        | Readonly<{ readonly nomSentier?: string; readonly nomZone?: string }>
        | undefined;
      const fraicheur = fraicheurPassage(p);
      return Object.freeze({
        identifiant: p.tronconId,
        troncon: p.tronconId,
        zone: p.zoneId ?? undefined,
        nomZone: p.zoneId
          ? (nomsZones.get(p.zoneId) ?? extTroncon?.nomZone ?? p.zoneId)
          : undefined,
        nomSentier: extTroncon?.nomSentier,
        sens: p.sens,
        heurePassage: p.debutIso,
        temperatureC: p.temperatureC,
        ventRafalesKmh: p.rafalesKmh ?? p.ventMoyenKmh,
        pluieMmh: p.pluieMm,
        indiceUv: p.ensoleillement,
        etatFraicheur: fraicheur,
        fraiche: p.disponible,
        dateCollecte: p.dateMiseAJour,
        altitudes: troncon?.altitudes ?? null,
        prevision: Object.freeze({
          etat: fraicheur,
          fraiche: p.disponible,
        }),
      });
    }),
  );
}

function enrichirTroncons(
  troncons: readonly TrajetCalcul["troncons"][number][],
  tempsParcours: Readonly<ResultatTempsParcours> | null,
  passages: readonly PassageMeteoEvalue[],
) {
  const tempsParIdx = tempsParcours?.tempsParTroncon ?? [];
  return Object.freeze(
    troncons.map((t, index) => {
      const ext = t as TrajetCalcul["troncons"][number] & {
        readonly dureeHeures?: number;
        readonly zone?: string;
        readonly nomZone?: string;
        readonly nomSentier?: string;
        readonly temperaturePrevueC?: number | null;
        readonly etatFraicheur?: string;
      };
      const tp = tempsParIdx[index];
      const tempsMin = tp?.tempsMinutes;
      const dureeHeures =
        typeof tempsMin === "number" && Number.isFinite(tempsMin)
          ? tempsMin / 60
          : ext.dureeHeures;
      const passage = passages.find((p) => p.tronconId === t.identifiant);
      return Object.freeze({
        ...t,
        dureeHeures: ext.dureeHeures ?? dureeHeures,
        zone: ext.zone ?? t.zoneId ?? passage?.zoneId ?? undefined,
        nomZone: ext.nomZone,
        temperaturePrevueC:
          ext.temperaturePrevueC ?? passage?.temperatureC ?? null,
        etatFraicheur:
          ext.etatFraicheur ??
          (passage ? fraicheurPassage(passage) : "indisponible"),
      });
    }),
  );
}

function appliquerSeuilVestePluie(
  tablesRegles: Readonly<TablesReglesCalcul>,
  parametres: Readonly<ParametresCalcul>,
): Readonly<TablesReglesCalcul> {
  const seuilBrut = (parametres as Readonly<Record<string, unknown>>)[
    "equipement.veste_pluie.seuil_pluie_mmh"
  ];
  if (typeof seuilBrut !== "number" || !Number.isFinite(seuilBrut)) {
    return tablesRegles;
  }
  const equipement = tablesRegles.equipement as
    | {
        readonly listeBase?: readonly string[];
        readonly lignes?: readonly Readonly<Record<string, unknown>>[];
      }
    | undefined;
  const lignesBrutes = equipement?.lignes;
  if (!equipement || !lignesBrutes || !Array.isArray(lignesBrutes)) {
    return tablesRegles;
  }
  const lignesTypees: readonly Readonly<Record<string, unknown>>[] =
    lignesBrutes;
  const lignes = lignesTypees.map((ligne) => {
    const donnee =
      typeof ligne.donnee === "string" ? ligne.donnee.toLowerCase() : "";
    return donnee === "pluie" || donnee === "pluiemmh"
      ? Object.freeze({ ...ligne, operateur: ">", seuil: seuilBrut })
      : ligne;
  });
  return Object.freeze({
    ...tablesRegles,
    equipement: Object.freeze({ ...equipement, lignes }),
  });
}

/**
 * Enrichit le trajet (tronçons + passages météo) et applique les éventuels
 * seuils d'équipement issus des paramètres.
 *
 * @param entree - Trajet, temps, passages, paramètres et tables de règles.
 * @returns Trajet et tables de règles prêts pour les moteurs `domain/calc`.
 */
export function enrichirTrajetEvaluation(
  entree: Readonly<EntreeEnrichissementEvaluation>,
): SortieEnrichissementEvaluation {
  const tablesRegles = appliquerSeuilVestePluie(
    entree.tablesRegles,
    entree.parametres,
  );
  if (!entree.trajet) {
    return { trajet: undefined, tablesRegles };
  }
  const tronconsExistants = entree.trajet.troncons;
  const passagesExistants = (
    entree.trajet as Readonly<{
      readonly passages?: readonly Record<string, unknown>[];
    }>
  ).passages;
  const passages =
    passagesExistants && passagesExistants.length > 0
      ? passagesExistants
      : construirePassagesTrajet(tronconsExistants, entree.passages);
  const troncons = enrichirTroncons(
    tronconsExistants,
    entree.tempsParcours,
    entree.passages,
  );
  return {
    trajet: Object.freeze({
      ...entree.trajet,
      troncons,
      passages,
    }),
    tablesRegles,
  };
}

function indexerNomsTroncons(
  troncons: readonly Readonly<Record<string, unknown>>[],
): {
  readonly nomsZones: ReadonlyMap<string, string>;
  readonly nomsSentiers: ReadonlyMap<string, string>;
} {
  const nomsZones = new Map<string, string>();
  const nomsSentiers = new Map<string, string>();
  for (const t of troncons) {
    if (typeof t.zoneId === "string" && typeof t.nomZone === "string") {
      nomsZones.set(t.zoneId, t.nomZone);
    }
    if (typeof t.sentierId === "string" && typeof t.nomSentier === "string") {
      nomsSentiers.set(t.sentierId, t.nomSentier);
    }
  }
  return { nomsZones, nomsSentiers };
}

/**
 * Complète les critères du verdict avec les noms lisibles de zones et sentiers.
 *
 * @param verdict - Verdict calculé par le moteur.
 * @param troncons - Tronçons d'entrée portant éventuellement `nomZone` / `nomSentier`.
 * @returns Verdict enrichi des noms lisibles sans altérer les identifiants.
 */
export function enrichirNomsVerdict(
  verdict: Readonly<ResultatVerdict>,
  troncons: readonly Readonly<Record<string, unknown>>[] | undefined,
): ResultatVerdict {
  if (!troncons || troncons.length === 0) {
    return verdict;
  }
  const { nomsZones, nomsSentiers } = indexerNomsTroncons(troncons);
  const enrichir = (liste: readonly Record<string, unknown>[]) =>
    liste.map((c) => ({
      ...c,
      ...(typeof c.zone === "string" && nomsZones.has(c.zone)
        ? { nomZone: nomsZones.get(c.zone) }
        : {}),
      ...(typeof c.sentier === "string" && nomsSentiers.has(c.sentier)
        ? { nomSentier: nomsSentiers.get(c.sentier) }
        : {}),
    }));
  const criteres = enrichir(verdict.criteres ?? []);
  const nonEval = enrichir(verdict.criteresNonEvaluables ?? []);
  return Object.freeze({
    ...verdict,
    criteres: criteres as unknown as ResultatVerdict["criteres"],
    criteresNonEvaluables:
      nonEval as unknown as ResultatVerdict["criteresNonEvaluables"],
  });
}
