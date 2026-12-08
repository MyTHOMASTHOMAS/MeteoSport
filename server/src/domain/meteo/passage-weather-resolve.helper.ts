/**
 * @pendingAudit Découpe de `passage-weather.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : résolution d'une partie (zone,
 * fraîcheur, créneau) (`SPEC-METEO-04`).
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  MOTIF_METEO_HORS_PERIODE,
  MOTIF_METEO_PERIMEE,
  SECTEUR_ZONE,
} from "@meteosport/shared/constants/weather.constants.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import {
  evaluerFraicheur,
  formulerMessageIndisponibilite,
} from "./freshness.engine.js";
import {
  parserMs,
  type PrevisionHoraireBrute,
} from "./forecast-window-creneau.helper.js";
import {
  isoOuNull,
  partieDisponible,
  partieHorsZone,
  partieIndispo,
} from "./passage-weather-result.helper.js";
import {
  isoDepuisMs,
  type PlageCreneauPassage,
} from "./passage-weather-split.helper.js";
import type {
  ContexteMeteoPassage,
  MeteoPartiePassage,
} from "./passage-weather.types.js";

export type {
  ContexteMeteoPassage,
  MesuresPassage,
  MeteoPartiePassage,
  PaquetZonePassage,
} from "./passage-weather.types.js";

/**
 * Résout la météo d'une plage (zone, fraîcheur, créneau).
 *
 * @param contexte - Contexte d'entrée.
 * @param plage - Plage horaire.
 * @param longueurKm - Longueur éventuelle de la partie.
 * @param instantMs - Horloge injectée.
 * @returns Partie figée.
 */
export function resoudrePartiePassage(
  contexte: Readonly<ContexteMeteoPassage>,
  plage: Readonly<PlageCreneauPassage>,
  longueurKm: number | undefined,
  instantMs: number,
): MeteoPartiePassage {
  if (contexte.zoneId === null || contexte.zoneId === "") {
    return partieHorsZone(contexte, plage, longueurKm);
  }
  const paquet = contexte.previsionsParZone[contexte.zoneId];
  if (paquet === undefined) {
    return partieHorsZone(contexte, plage, longueurKm);
  }
  const nomZone = paquet.nomZone ?? paquet.nom ?? contexte.zoneId;
  const fraicheur = evaluerFraicheur({
    dateMiseAJourSource: paquet.dateMiseAJour ?? null,
    ageMaxHeures: paquet.ageMaxHeures ?? contexte.ageMaxHeures,
    maintenant: new Date(instantMs),
  });
  if (fraicheur.etat !== ETAT_FRAICHEUR_COURANTE) {
    return partieIndispo({
      contexte,
      plage,
      longueurKm,
      zoneId: contexte.zoneId,
      nomZone,
      dateMiseAJour: fraicheur.date,
      motif: MOTIF_METEO_PERIMEE,
      message: formulerMessageIndisponibilite({
        typeDonnee: "previsions",
        secteur: { type: SECTEUR_ZONE, nom: nomZone },
        motif: MOTIF_METEO_PERIMEE,
      }),
    });
  }
  const prevision = trouverPrevisionCreneau(
    paquet.previsionsHoraires ?? [],
    plage.creneauMs,
  );
  if (prevision === undefined) {
    return partieIndispo({
      contexte,
      plage,
      longueurKm,
      zoneId: contexte.zoneId,
      nomZone,
      dateMiseAJour: isoOuNull(paquet.dateMiseAJour),
      motif: MOTIF_METEO_HORS_PERIODE,
      message: "Prévision indisponible : heure non couverte par la source.",
      heureNonCouverte: isoDepuisMs(plage.creneauMs),
    });
  }
  return partieDisponible({
    contexte,
    plage,
    longueurKm,
    zoneId: contexte.zoneId,
    nomZone,
    dateMiseAJour: isoOuNull(paquet.dateMiseAJour),
    prevision,
  });
}

/**
 * Recherche la prévision du créneau commencé (égalité ISO, sinon heure courte
 * sans `debutIso`).
 *
 * @param previsions - Liste reçue.
 * @param creneauMs - Début du créneau local.
 * @returns Prévision trouvée, ou `undefined`.
 */
function trouverPrevisionCreneau(
  previsions: readonly PrevisionHoraireBrute[],
  creneauMs: number,
): PrevisionHoraireBrute | undefined {
  const exacte = previsions.find((p) => {
    const ms = parserMs(p.debutIso ?? null);
    return ms !== null && ms === creneauMs;
  });
  if (exacte !== undefined) {
    return exacte;
  }
  const locaux = versFuseauReunion(new Date(creneauMs));
  const hh = String(locaux.heure).padStart(2, "0");
  // Repli forme courte : uniquement les entrées sans `debutIso`
  // (déjà couvertes par l'égalité absolue ci-dessus).
  return previsions.find(
    (p) =>
      parserMs(p.debutIso ?? null) === null &&
      typeof p.heure === "string" &&
      p.heure.startsWith(hh),
  );
}
