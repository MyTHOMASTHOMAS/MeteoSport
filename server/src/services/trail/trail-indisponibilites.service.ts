/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` : rédaction
 * structurée des indisponibilités météo et points d'eau d'un trajet avec
 * secteur nommé (`SPEC-METEO-06` AC-6, `R-07`, `CASE-METEO-27..30`, `46`).
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  SECTEUR_SENTIER,
  SECTEUR_ZONE,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_VIGILANCE,
  type MotifIndisponibiliteMeteo,
} from "@meteosport/shared/constants/weather.constants.js";
import type { SentierItineraire } from "@meteosport/shared/types/itinerary.types.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";

import {
  formulerMessageIndisponibilite,
  formulerMessagePanne,
} from "../../domain/meteo/index.js";
import type { SentierStocke } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { ResultatEvaluationItineraire } from "../calc/itinerary-assessment.service.js";
import { etatDeFraicheur } from "../meteo/weather-read-format.service.js";
import type { PassageTrajetEtendu } from "./trail-zone-troncons.service.js";
import {
  ajouterIndisposEtatsSentiers,
  ajouterIndisposHorsZone,
  dateProducteurReunion,
  sentiersDeZone,
} from "./trail-indisponibilites-zones.service.js";

/** Paramètres de construction des indisponibilités d'un trajet. */
export interface EntreeIndisponibilitesTrajet {
  readonly passages: readonly PassageTrajetEtendu[];
  readonly zoneIds: readonly string[];
  readonly nomsZone: ReadonlyMap<string, string>;
  readonly sentiersParId: ReadonlyMap<string, SentierStocke>;
  readonly sentiersItineraire: readonly SentierItineraire[];
  readonly evaluation: ResultatEvaluationItineraire;
  readonly depotMeteo: Partial<
    Pick<DepotMeteo, "estEnPanne" | "estPlafondAtteint">
  >;
  readonly sourceEauDisponible: boolean;
}

type VigZoneInfo = {
  readonly fraicheur: Parameters<typeof etatDeFraicheur>[0];
  readonly enPanne: boolean;
  readonly plafondAtteint: boolean;
  readonly dateMiseAJour: string | null;
};

async function construireIndispoPrevisionZone(
  entree: EntreeIndisponibilitesTrajet,
  zoneId: string,
): Promise<IndisponibiliteSecteur | null> {
  const prevZones = entree.evaluation.etatZones?.previsionsParZone ?? {};
  const passagesZone = entree.evaluation.passages.filter(
    (p) => p.zoneId === zoneId,
  );
  const indispoPassage = passagesZone.find(
    (p) => !p.disponible || p.indisponible,
  );
  const [enPanne, plafond] = await Promise.all([
    entree.depotMeteo.estEnPanne?.("previsions", zoneId) ??
      Promise.resolve(false),
    entree.depotMeteo.estPlafondAtteint?.("previsions", zoneId) ??
      Promise.resolve(false),
  ]);
  if (!indispoPassage && !(enPanne && !plafond)) {
    return null;
  }
  const nomZone = entree.nomsZone.get(zoneId) ?? zoneId;
  const dependants = sentiersDeZone(
    zoneId,
    entree.passages,
    entree.sentiersParId,
  );
  const secteur = {
    type: SECTEUR_ZONE,
    id: zoneId,
    nom: nomZone,
    portion: null,
  };
  const brutMaj =
    indispoPassage?.dateMiseAJour ?? prevZones[zoneId]?.dateMiseAJour;
  const dateMaj = dateProducteurReunion(
    brutMaj instanceof Date ? brutMaj.toISOString() : brutMaj,
  );
  if (!indispoPassage) {
    return {
      typeDonnee: TYPE_DONNEE_TEMPERATURE,
      secteur,
      motif: MOTIF_METEO_SOURCE_INDISPONIBLE,
      message: formulerMessagePanne("previsions", {
        type: SECTEUR_ZONE,
        nom: nomZone,
        dependants,
      }),
      derniereDonnee: dateMaj,
    };
  }
  const motif = indispoPassage.motif ?? MOTIF_METEO_SOURCE_INDISPONIBLE;
  const msgBase = formulerMessageIndisponibilite({
    typeDonnee: "previsions",
    secteur: { type: SECTEUR_ZONE, nom: nomZone, dependants },
    motif,
  });
  const suffixe = motif === MOTIF_METEO_PERIMEE ? " (donnée périmée)" : "";
  const panneTexte =
    enPanne && !plafond
      ? ` ${formulerMessagePanne("previsions", { type: SECTEUR_ZONE, nom: nomZone })}`
      : "";
  return {
    typeDonnee: TYPE_DONNEE_TEMPERATURE,
    secteur,
    motif,
    message: `${msgBase}${suffixe}${panneTexte}`,
    derniereDonnee: dateMaj,
  };
}

function motifVigilance(vigZone: VigZoneInfo): MotifIndisponibiliteMeteo {
  const etat = etatDeFraicheur(vigZone.fraicheur);
  if (etat === ETAT_FRAICHEUR_PERIMEE) {
    return MOTIF_METEO_PERIMEE;
  }
  const cacheExiste = vigZone.dateMiseAJour !== null;
  return etat === ETAT_FRAICHEUR_INDISPONIBLE && cacheExiste && !vigZone.enPanne
    ? MOTIF_METEO_PERIMEE
    : MOTIF_METEO_SOURCE_INDISPONIBLE;
}

function construireIndispoVigilanceZone(
  zoneId: string,
  nomZone: string,
  dependants: readonly string[],
  vigZone: VigZoneInfo,
): IndisponibiliteSecteur | null {
  const etat = etatDeFraicheur(vigZone.fraicheur);
  const secteur = {
    type: SECTEUR_ZONE,
    id: zoneId,
    nom: nomZone,
    portion: null,
  };
  const dateMaj = dateProducteurReunion(vigZone.dateMiseAJour);
  if (etat === ETAT_FRAICHEUR_COURANTE) {
    if (!vigZone.enPanne || vigZone.plafondAtteint) {
      return null;
    }
    return {
      typeDonnee: TYPE_DONNEE_VIGILANCE,
      secteur,
      motif: MOTIF_METEO_SOURCE_INDISPONIBLE,
      message: formulerMessagePanne(TYPE_DONNEE_VIGILANCE, {
        type: SECTEUR_ZONE,
        nom: nomZone,
        dependants,
      }),
      derniereDonnee: dateMaj,
    };
  }
  const motif = motifVigilance(vigZone);
  const msgBase = formulerMessageIndisponibilite({
    typeDonnee: TYPE_DONNEE_VIGILANCE,
    secteur: { type: SECTEUR_ZONE, nom: nomZone, dependants },
    motif,
  });
  const suffixe = etat === ETAT_FRAICHEUR_PERIMEE ? " (donnée périmée)" : "";
  const panneTxt =
    vigZone.enPanne && !vigZone.plafondAtteint
      ? ` ${formulerMessagePanne(TYPE_DONNEE_VIGILANCE, { type: SECTEUR_ZONE, nom: nomZone })}`
      : "";
  return {
    typeDonnee: TYPE_DONNEE_VIGILANCE,
    secteur,
    motif,
    message: `${msgBase}${suffixe}${panneTxt}`,
    derniereDonnee: dateMaj,
  };
}

/**
 * Construit les indisponibilités par secteur et le message de points d'eau
 * nommant l'ensemble des sentiers si la source est indisponible.
 *
 * @param entree - Contexte d'assemblage et résultats d'évaluation du trajet.
 * @returns Liste d'indisponibilités `SHD-SCH-007` et message points d'eau éventuel.
 */
export async function construireIndisponibilitesTrajet(
  entree: EntreeIndisponibilitesTrajet,
): Promise<{
  readonly indisponibilites: readonly IndisponibiliteSecteur[];
  readonly messagePointsEau: string | null;
}> {
  const indisponibilites: IndisponibiliteSecteur[] = [];
  ajouterIndisposHorsZone(
    entree.passages,
    entree.sentiersParId,
    indisponibilites,
  );

  const vigsZones = entree.evaluation.etatZones?.vigilancesParZone ?? {};
  for (const zoneId of entree.zoneIds) {
    const prevIndispo = await construireIndispoPrevisionZone(entree, zoneId);
    if (prevIndispo) {
      indisponibilites.push(prevIndispo);
    }
    const vigZone = vigsZones[zoneId];
    if (!vigZone) {
      continue;
    }
    const vigIndispo = construireIndispoVigilanceZone(
      zoneId,
      entree.nomsZone.get(zoneId) ?? zoneId,
      sentiersDeZone(zoneId, entree.passages, entree.sentiersParId),
      vigZone,
    );
    if (vigIndispo) {
      indisponibilites.push(vigIndispo);
    }
  }

  ajouterIndisposEtatsSentiers(entree.sentiersItineraire, indisponibilites);

  let messagePointsEau: string | null = null;
  if (!entree.sourceEauDisponible && entree.sentiersItineraire.length > 0) {
    const noms = entree.sentiersItineraire.map((s) => s.nom);
    messagePointsEau = formulerMessageIndisponibilite({
      typeDonnee: "points_eau",
      secteur: {
        type: SECTEUR_SENTIER,
        nom: noms[0]!,
        dependants: noms.slice(1),
      },
      motif: MOTIF_METEO_SOURCE_INDISPONIBLE,
    });
  }

  return { indisponibilites, messagePointsEau };
}
