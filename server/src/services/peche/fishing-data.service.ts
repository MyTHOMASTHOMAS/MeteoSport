/**
 * @pendingAudit Sous-module extrait des services pêche (`SRV-SVC-031`,
 * `SRV-SVC-032`) pour respecter `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10,
 * profondeur <= 3) : lecture et normalisation des vigilances, pluies, marées
 * et indisponibilités.
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  MOTIF_METEO_HORS_ZONE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  NATURE_DATE_PRODUCTEUR,
  SECTEUR_SPOT,
  SECTEUR_ZONE,
  TYPE_DONNEE_HOULE,
  type TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_VIGILANCE,
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Fraicheur } from "@meteosport/shared/types/common.types.js";
import type {
  AlertePrioritaire,
  EtatVigilances,
  IndisponibiliteSecteur,
} from "@meteosport/shared/types/weather.types.js";

import {
  calculerCumulPluies,
  evaluerFraicheur,
  formulerMessageIndisponibilite,
} from "../../domain/meteo/index.js";
import { evaluerTendanceMaree } from "../../domain/peche/index.js";
import type {
  DepotMeteo,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import {
  datesFraicheur,
  maxMajLe,
} from "../meteo/weather-read-format.service.js";
import { formaterIsoReunion } from "./fishing-geo.service.js";

const MS_PAR_HEURE = 3_600_000;

/** Résultat d'évaluation des vigilances d'un secteur pour le contrat `shared`. */
export interface VigilancesZoneResolvees {
  readonly fraicheur: Fraicheur;
  readonly vigilances: readonly VigilanceStockee[];
  readonly alertePrioritaire: AlertePrioritaire | null;
  readonly majeure: boolean;
  readonly indisponibilite: IndisponibiliteSecteur | null;
}

/**
 * Vigilances d'un spot hors de toutes les zones météo : rien n'est lu, et
 * l'absence de vigilance n'est pas confirmée (`R-07`, `R-19`, `CASE-METEO-38`).
 *
 * @param spot - Spot hors zone.
 * @returns Indisponibilité signalée.
 */
function indisponibiliteHorsZone(
  spot: Readonly<{ readonly id: string; readonly nom: string }>,
): IndisponibiliteSecteur {
  const message =
    formulerMessageIndisponibilite({
      typeDonnee: TYPE_DONNEE_VIGILANCE,
      secteur: { type: SECTEUR_SPOT, nom: spot.nom },
      motif: MOTIF_METEO_HORS_ZONE,
    }) + " L'absence de vigilance n'est pas confirmée.";
  return {
    typeDonnee: TYPE_DONNEE_VIGILANCE,
    secteur: { type: SECTEUR_SPOT, id: spot.id, nom: spot.nom, portion: null },
    motif: MOTIF_METEO_HORS_ZONE,
    message,
    derniereDonnee: null,
  };
}

function estVigilanceMajeure(niveau: string): boolean {
  return niveau === VIGILANCE_ORANGE || niveau === VIGILANCE_ROUGE;
}

/**
 * Évalue les vigilances stockées d'une zone donnée à l'instant courant.
 *
 * @param depotMeteo - Depot meteo.
 * @param zoneId - Zone id.
 * @param maintenant - Maintenant.
 * @param ageMaxVigilancesH - Age max vigilances h.
 * @returns Valeur de type `Promise<VigilancesZoneResolvees>`.
 */
export async function lireVigilancesSecteur(
  depotMeteo: Pick<DepotMeteo, "lireVigilances">,
  zoneId: string | null,
  maintenant: Readonly<Date>,
  ageMaxVigilancesH: number,
  spot?: Readonly<{ readonly id: string; readonly nom: string }>,
): Promise<VigilancesZoneResolvees> {
  if (!zoneId) {
    return {
      fraicheur: { etat: ETAT_FRAICHEUR_INDISPONIBLE, dateDonnee: null },
      vigilances: [],
      alertePrioritaire: null,
      majeure: false,
      indisponibilite:
        spot === undefined ? null : indisponibiliteHorsZone(spot),
    };
  }

  const stockees = await depotMeteo.lireVigilances(zoneId);
  const resFraicheur = evaluerFraicheur({
    ...datesFraicheur(stockees),
    maintenant,
    ageMaxHeures: ageMaxVigilancesH,
  });
  const fraicheur: Fraicheur = {
    etat: resFraicheur.etat,
    dateDonnee: resFraicheur.dateDonnee,
  };

  if (fraicheur.etat !== ETAT_FRAICHEUR_COURANTE) {
    const motif =
      fraicheur.dateDonnee === null
        ? MOTIF_METEO_SOURCE_INDISPONIBLE
        : MOTIF_METEO_PERIMEE;
    const message = formulerMessageIndisponibilite({
      typeDonnee: TYPE_DONNEE_VIGILANCE,
      secteur: { type: SECTEUR_ZONE, nom: zoneId },
      motif,
    });
    return {
      fraicheur,
      vigilances: [],
      alertePrioritaire: null,
      majeure: false,
      indisponibilite: {
        typeDonnee: TYPE_DONNEE_VIGILANCE,
        secteur: { type: SECTEUR_ZONE, id: zoneId, nom: zoneId, portion: null },
        motif,
        message,
        derniereDonnee: fraicheur.dateDonnee,
      },
    };
  }

  const actives = stockees.filter((v) => estVigilanceMajeure(v.niveau));
  const majeure = actives.length > 0;
  const alertePrioritaire: AlertePrioritaire | null = majeure
    ? {
        message: `Vigilance officielle majeure (${actives.map((v) => v.niveau).join(", ")}) sur la zone ${zoneId} : aucune sortie n'est jugée favorable (R-19).`,
        vigilances: actives.map((v) => ({
          zoneId: v.zoneId,
          commune: null,
          niveau: v.niveau as NiveauVigilance,
          phenomene: null,
          majeure: true,
          dateDonnee: {
            date: formaterIsoReunion(v.majLe),
            nature: v.natureDate ?? NATURE_DATE_PRODUCTEUR,
          },
        })),
      }
    : null;

  return {
    fraicheur,
    vigilances: stockees,
    alertePrioritaire,
    majeure,
    indisponibilite: null,
  };
}

/**
 * Construit un objet `EtatVigilances` conforme à `SHD-SCH-008`.
 *
 * @param res - Res.
 * @returns Valeur de type `EtatVigilances`.
 */
export function construireEtatVigilances(
  res: VigilancesZoneResolvees,
): EtatVigilances {
  return {
    fraicheur: res.fraicheur,
    vigilances: res.vigilances.map((v) => ({
      zoneId: v.zoneId,
      commune: null,
      niveau: v.niveau as NiveauVigilance,
      phenomene: null,
      majeure: estVigilanceMajeure(v.niveau),
      dateDonnee: {
        date: formaterIsoReunion(v.majLe),
        nature: v.natureDate ?? NATURE_DATE_PRODUCTEUR,
      },
    })),
    message: res.indisponibilite?.message ?? null,
  };
}

/**
 * Calcule le cumul de pluie récent sur une zone, sans inventer de donnée absente.
 *
 * @param depotMeteo - Depot meteo.
 * @param zoneId - Zone id.
 * @param maintenant - Maintenant.
 * @param options - Options.
 * @returns Valeur de type `Promise<{ readonly cumulMm: number | null; readonly dateMaj: string | null; }>`.
 */
export async function lireCumulPluieZone(
  depotMeteo: Pick<DepotMeteo, "lireHistoriquePluies">,
  zoneId: string | null,
  maintenant: Readonly<Date>,
  options: {
    readonly fenetreHeures: number;
    readonly ageMaxHeures?: number;
  },
): Promise<{
  readonly cumulMm: number | null;
  readonly dateMaj: string | null;
}> {
  if (!zoneId) {
    return { cumulMm: null, dateMaj: null };
  }
  const { fenetreHeures, ageMaxHeures = fenetreHeures } = options;
  const debut = new Date(maintenant.getTime() - fenetreHeures * MS_PAR_HEURE);
  const lignes = await depotMeteo.lireHistoriquePluies(zoneId, {
    depuis: debut,
    jusqua: maintenant,
  });
  if (lignes.length === 0) {
    return { cumulMm: null, dateMaj: null };
  }
  const res = calculerCumulPluies({
    zoneId,
    instantIso: formaterIsoReunion(maintenant),
    dureeHeures: fenetreHeures,
    ageMaxHeures,
    fuseau: FUSEAU_REUNION,
    historiques: { [zoneId]: lignes },
  });
  if (!res.disponible) {
    return { cumulMm: null, dateMaj: null };
  }
  const maxDate = maxMajLe(lignes);
  return {
    cumulMm: res.cumulMm,
    dateMaj: maxDate ? formaterIsoReunion(maxDate) : null,
  };
}

/**
 * Extrait la tendance de marée sur un créneau à partir des données marines.
 *
 * @param creneaux - Creneaux.
 * @param debutIso - Debut iso.
 * @returns Valeur de type `string | null`.
 */
export function extraireTendanceMareeCreneau(
  creneaux: readonly {
    readonly creneau: Date;
    readonly hauteurMaree: number | null;
  }[],
  debutIso: string,
): string | null {
  const hauteurs = creneaux
    .filter(
      (c): c is { readonly creneau: Date; readonly hauteurMaree: number } =>
        c.hauteurMaree !== null,
    )
    .map((c) => ({
      heure: formaterIsoReunion(c.creneau),
      hauteurM: c.hauteurMaree,
    }));
  if (hauteurs.length < 2) {
    return null;
  }
  const res = evaluerTendanceMaree({ hauteurs, heureReference: debutIso });
  return res.disponible ? res.tendance : null;
}

/**
 * Construit l'indisponibilité de prévisions ou de houle sur un secteur.
 *
 * @param typeDonnee - Type donnee.
 * @param secteurId - Secteur id.
 * @param secteurNom - Secteur nom.
 * @param fraicheur - Fraicheur.
 * @returns Valeur de type `IndisponibiliteSecteur`.
 */
export function creerIndisponibilite(
  typeDonnee: typeof TYPE_DONNEE_PLUIE | typeof TYPE_DONNEE_HOULE,
  secteurId: string,
  secteurNom: string,
  fraicheur: Fraicheur,
): IndisponibiliteSecteur {
  const typeSecteur =
    typeDonnee === TYPE_DONNEE_HOULE ? SECTEUR_SPOT : SECTEUR_ZONE;
  const motif =
    fraicheur.dateDonnee === null
      ? MOTIF_METEO_SOURCE_INDISPONIBLE
      : MOTIF_METEO_PERIMEE;
  return {
    typeDonnee,
    secteur: {
      type: typeSecteur,
      id: secteurId,
      nom: secteurNom,
      portion: null,
    },
    motif,
    message: formulerMessageIndisponibilite({
      typeDonnee,
      secteur: { type: typeSecteur, nom: secteurNom },
      motif,
    }),
    derniereDonnee: fraicheur.dateDonnee,
  };
}

/**
 * Dédoublonne la liste des indisponibilités par type et secteur.
 *
 * @param liste - Liste.
 * @returns Valeur de type `readonly IndisponibiliteSecteur[]`.
 */
export function dedoublonnerIndisponibilites(
  liste: readonly IndisponibiliteSecteur[],
): readonly IndisponibiliteSecteur[] {
  const vus = new Set<string>();
  const uniques: IndisponibiliteSecteur[] = [];
  for (const item of liste) {
    const cle = `${item.typeDonnee}:${item.secteur.type}:${item.secteur.id ?? item.secteur.nom}`;
    if (!vus.has(cle)) {
      vus.add(cle);
      uniques.push(item);
    }
  }
  return uniques;
}
