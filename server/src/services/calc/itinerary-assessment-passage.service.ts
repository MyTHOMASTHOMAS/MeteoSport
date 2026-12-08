/**
 * @pendingAudit Sous-module extrait de `itinerary-assessment.service.ts`
 * (SRV-SVC-025) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * résolution des passages de l'itinéraire et évaluation de la météo au passage
 * avec fraîcheur exacte par créneau.
 *
 * @packageDocumentation
 */
import {
  calculerHeuresPassage,
  calculerTempsParcours,
  type PassageTroncon,
  type ResultatHeuresPassage,
  type ResultatTempsParcours,
  type TrajetCalcul,
  type TronconCalcul,
} from "../../domain/calc/index.js";
import {
  calculerMeteoAuPassage,
  type MeteoPartiePassage,
} from "../../domain/meteo/index.js";
import type {
  ContexteCalculComplet,
  EntreeContexteCalcul,
  PaquetZoneContexte,
} from "./calculation-context.service.js";

const MS_PAR_HEURE = 3_600_000;

/** Passage fourni ou calculé pour l'évaluation météo. */
export interface PassageItineraireEntree {
  readonly tronconId: string;
  readonly zoneId?: string | null;
  readonly sens?: string;
  readonly heurePassageDebut?: string;
  readonly heurePassageFin?: string;
  readonly debutIso?: string;
  readonly finIso?: string;
  readonly longueurKm?: number;
  readonly sentier?: string;
}

/** Entrée d'évaluation d'un itinéraire. */
export interface EntreeEvaluationItineraire {
  readonly profil?: EntreeContexteCalcul["profil"];
  readonly trajet?: Readonly<TrajetCalcul>;
  readonly troncons?: TrajetCalcul["troncons"];
  readonly passages?: readonly PassageItineraireEntree[];
  readonly heureDepart?: string;
  readonly allerRetour?: boolean;
  readonly zoneId?: string | null;
  readonly zoneIds?: readonly string[];
  readonly sentierIds?: readonly string[];
  readonly pointsEau?: readonly Record<string, unknown>[];
  /** Source des points d'eau en panne pour un sentier du trajet (`P-18`). */
  readonly isSourcePointsEauEnPanne?: boolean;
  readonly pointSoleil?: EntreeContexteCalcul["pointSoleil"];
  readonly sentierConsulte?: EntreeContexteCalcul["sentierConsulte"];
  readonly tablesRegles?: EntreeContexteCalcul["tablesRegles"];
  readonly parametres?: EntreeContexteCalcul["parametres"];
  readonly nomsReferentiel?: readonly string[];
}

/** Passage évalué enrichi pour les moteurs aval et l'API. */
export interface PassageMeteoEvalue extends MeteoPartiePassage {
  readonly heurePassageDebut: string;
  readonly heurePassageFin: string;
  readonly estObservation: false;
}

/**
 * Calcule l'ISO du créneau horaire plein UTC correspondant à un instant ISO.
 *
 * @param iso - Instant ISO.
 * @returns ISO UTC du début de l'heure pleine, ou `null` si invalide.
 */
function creneauPleinUtcIso(iso: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    return null;
  }
  return new Date(Math.floor(ms / MS_PAR_HEURE) * MS_PAR_HEURE).toISOString();
}

/**
 * Cible le paquet de zone sur la fraîcheur exacte du créneau évalué.
 *
 * @param paquet - Paquet de zone complet.
 * @param debutIso - Début de la plage de passage.
 * @returns Paquet ciblé sur le créneau.
 */
function ciblerPaquetSurCreneau(
  paquet: Readonly<PaquetZoneContexte>,
  debutIso: string,
): PaquetZoneContexte {
  const cle = creneauPleinUtcIso(debutIso);
  if (cle === null) {
    return paquet;
  }
  const majCreneau = paquet.majParCreneauIso[cle];
  if (majCreneau === undefined) {
    return Object.freeze({
      ...paquet,
      dateMiseAJour: null,
      previsionsHoraires: Object.freeze([]),
    });
  }
  return Object.freeze({
    ...paquet,
    dateMiseAJour: majCreneau,
  });
}

/**
 * Évalue la météo au passage pour un tronçon/passage donné.
 *
 * @param contexte - Contexte complet.
 * @param passage - Passage horaire.
 * @returns Liste des parties météo évaluées.
 */
export function evaluerMeteoPassage(
  contexte: Readonly<ContexteCalculComplet>,
  passage: Readonly<PassageItineraireEntree>,
): readonly PassageMeteoEvalue[] {
  const debut = passage.heurePassageDebut ?? passage.debutIso;
  const finBrute = passage.heurePassageFin ?? passage.finIso;
  if (debut === undefined || finBrute === undefined) {
    return [];
  }
  const debutMs = Date.parse(debut);
  const finMs = Date.parse(finBrute);
  const fin =
    Number.isFinite(debutMs) && Number.isFinite(finMs) && finMs === debutMs
      ? new Date(debutMs + 1000).toISOString()
      : finBrute;
  const zoneId = passage.zoneId ?? null;
  const paquetSource =
    zoneId !== null ? contexte.previsionsParZone[zoneId] : undefined;
  const previsionsParZone =
    zoneId !== null && paquetSource !== undefined
      ? { [zoneId]: ciblerPaquetSurCreneau(paquetSource, debut) }
      : {};

  const brut = calculerMeteoAuPassage({
    zoneId,
    tronconId: passage.tronconId,
    sens: passage.sens,
    previsionsParZone,
    heurePassageDebut: debut,
    heurePassageFin: fin,
    longueurKm: passage.longueurKm,
    instant: contexte.maintenant,
    ageMaxHeures: contexte.ageMaxPrevisionsH,
  });
  const parties: readonly MeteoPartiePassage[] = Array.isArray(brut)
    ? (brut as readonly MeteoPartiePassage[])
    : [brut as MeteoPartiePassage];
  return parties.map((p) =>
    Object.freeze({
      ...p,
      heurePassageDebut: p.debutIso,
      heurePassageFin: p.finIso,
      estObservation: false as const,
    }),
  );
}

/**
 * Convertit un instant `string | Date` en ISO.
 *
 * @param valeur - Instant d'entrée ou de sortie d'un tronçon.
 * @returns Chaîne ISO.
 */
function instantIso(valeur: string | Readonly<Date>): string {
  return typeof valeur === "string" ? valeur : valeur.toISOString();
}

/**
 * Reporte sur chaque tronçon le temps estimé par `calculerTempsParcours`
 * (même ordre que le trajet), attendu par `calculerHeuresPassage`.
 *
 * @param troncons - Tronçons du trajet.
 * @param tempsParcours - Temps calculés, dans l'ordre du trajet.
 * @returns Les tronçons chronométrés, ou `null` si un temps n'est pas
 *   calculable (altitude manquante : aucune heure inventée).
 */
function reporterTemps(
  troncons: readonly TronconCalcul[],
  tempsParcours: Readonly<ResultatTempsParcours>,
): readonly TronconCalcul[] | null {
  const chronometres: TronconCalcul[] = [];
  for (const [index, troncon] of troncons.entries()) {
    const minutes = tempsParcours.tempsParTroncon[index]?.tempsMinutes;
    if (typeof minutes !== "number" || !Number.isFinite(minutes)) {
      return null;
    }
    chronometres.push({ ...troncon, tempsEstimeMinutes: minutes });
  }
  return Object.freeze(chronometres);
}

/**
 * Normalise le trajet d'entrée et calcule temps/passages si non pré-calculés.
 *
 * @param entree - Entrée d'évaluation.
 * @param contexte - Contexte complet.
 * @returns Temps, heures de passage et liste plate des passages à évaluer.
 */
export function resoudrePassagesItineraire(
  entree: Readonly<EntreeEvaluationItineraire>,
  contexte: Readonly<ContexteCalculComplet>,
): {
  readonly tempsParcours: ResultatTempsParcours | null;
  readonly heuresPassage: ResultatHeuresPassage | null;
  readonly passagesEntree: readonly PassageItineraireEntree[];
  readonly trajet: Readonly<TrajetCalcul> | undefined;
} {
  const trajet =
    entree.trajet ??
    (entree.troncons !== undefined
      ? Object.freeze({
          troncons: entree.troncons,
          allerRetour: entree.allerRetour,
        })
      : undefined);

  if (entree.passages !== undefined) {
    return {
      tempsParcours: null,
      heuresPassage: null,
      passagesEntree: entree.passages,
      trajet,
    };
  }
  if (trajet === undefined || trajet.troncons.length === 0) {
    return {
      tempsParcours: null,
      heuresPassage: null,
      passagesEntree: [],
      trajet,
    };
  }

  const contexteTrajet = { ...contexte, trajet };
  const tempsParcours = calculerTempsParcours(contexteTrajet);
  const tronconsChronometres = reporterTemps(trajet.troncons, tempsParcours);
  const heuresPassage =
    entree.heureDepart !== undefined && tronconsChronometres !== null
      ? calculerHeuresPassage({
          ...contexteTrajet,
          trajet: { ...trajet, troncons: tronconsChronometres },
          heureDepart: entree.heureDepart,
        })
      : null;

  const passagesEntree = (heuresPassage?.passages ?? []).map(
    (p: PassageTroncon) => ({
      tronconId: p.identifiant,
      zoneId:
        trajet.troncons.find((t) => t.identifiant === p.identifiant)?.zoneId ??
        entree.zoneId ??
        null,
      sens: p.sens,
      heurePassageDebut: instantIso(p.entree),
      heurePassageFin: instantIso(p.sortie),
    }),
  );
  return { tempsParcours, heuresPassage, passagesEntree, trajet };
}

/**
 * Collecte les identifiants de zones depuis l'entrée brute.
 *
 * @param entree - Entrée d'évaluation.
 * @returns Liste des zones concernées.
 */
export function collecterZonesEntree(
  entree: Readonly<EntreeEvaluationItineraire>,
): readonly string[] {
  const ids = new Set<string>(entree.zoneIds ?? []);
  if (typeof entree.zoneId === "string" && entree.zoneId.length > 0) {
    ids.add(entree.zoneId);
  }
  for (const p of entree.passages ?? []) {
    if (typeof p.zoneId === "string" && p.zoneId.length > 0) {
      ids.add(p.zoneId);
    }
  }
  for (const t of entree.trajet?.troncons ?? entree.troncons ?? []) {
    if (typeof t.zoneId === "string" && t.zoneId.length > 0) {
      ids.add(t.zoneId);
    }
  }
  return Object.freeze([...ids].sort());
}
