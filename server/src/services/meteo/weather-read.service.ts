/** @fileExemption Service de lecture du cache météo déjà découpé avec weather-read-format.helper.ts (TSDoc complet).
 * [SRV-SVC-023] Lecture du cache météo avec état de fraîcheur par secteur
 * (`SPEC-METEO-03`, `SPEC-METEO-06`, `R-07`, `REQ-103`, `REQ-104`, `ADR-005`) :
 * prévisions 3 jours, vigilances officielles, données marines, états de sentiers
 * et cumul interne des pluies récentes, sans jamais inventer de valeur ni de
 * date en cas d'indisponibilité ou de péremption.
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  ETAT_FRAICHEUR_COURANTE,
  SECTEUR_SENTIER,
  SECTEUR_SPOT,
  SECTEUR_ZONE,
  TYPE_DONNEE_ETAT_SENTIER,
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_VIGILANCE,
} from "@meteosport/shared/constants/weather.constants.js";

import {
  calculerCumulPluies,
  evaluerFraicheur,
  preparerPrevisions,
  type ResultatCumulPluies,
  type ResultatFraicheur,
  type ResultatPrevisionsZone,
} from "../../domain/meteo/index.js";
import { creerDepotCacheMeteo } from "../../libs/db/weather-cache.repository.js";
import type { Horloge } from "../../types/clock.types.js";
import type { TypeDonneeSource } from "../../types/weather-source.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type {
  CreneauMarinStocke,
  DepotMeteo,
  EtatSentierRecuStocke,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";

import {
  etatDeFraicheur,
  grouperPrevisionsParCreneau,
  lireNomZone,
  lireParametresLecture,
  lireSeuilHeures,
  ajouterMessagePanne,
  datesFraicheur,
  natureDerniereMaj,
  messageSelonFraicheur,
  type SourceParametresLecture,
} from "./weather-read-format.service.js";
import { formaterIsoReunion } from "../../utils/reunion-datetime.utils.js";

function isoReunionOpt(iso: string | null): string | null {
  if (iso === null) {
    return null;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? formaterIsoReunion(new Date(ms)) : iso;
}

function fraicheurReunion(f: ResultatFraicheur): ResultatFraicheur {
  const dateIso = isoReunionOpt(f.dateDonnee?.date ?? null);
  return Object.freeze({
    etat: f.etat,
    dateDonnee: f.dateDonnee
      ? Object.freeze({
          ...f.dateDonnee,
          date: dateIso ?? f.dateDonnee.date,
        })
      : null,
    date: isoReunionOpt(f.date),
    dateMiseAJourSource: isoReunionOpt(f.dateMiseAJourSource),
    dateReception: isoReunionOpt(f.dateReception),
  });
}

export type { SourceParametresLecture } from "./weather-read-format.service.js";

/** Dépendances injectées du service de lecture météo. */
export interface DependancesLectureMeteo {
  /** Horloge applicative injectée. */
  readonly horloge: Horloge;
  /** Accès BDD (requis si `depotMeteo` ou `parametres` est absent). */
  readonly accesBdd?: AccesBdd;
  /** Dépôt météo optionnel (construit depuis `accesBdd` si absent). */
  readonly depotMeteo?: Pick<
    DepotMeteo,
    | "lirePrevisions"
    | "lireVigilances"
    | "lireDonneesMarines"
    | "lireEtatsSentier"
    | "lireHistoriquePluies"
    | "estEnPanne"
  >;
  /** Service ou snapshot des paramètres métier. */
  readonly parametres?: SourceParametresLecture;
  /** Nom des zones du découpage chargé, par identifiant (`R-03`). */
  readonly nomsZones?: ReadonlyMap<string, string>;
}

/** Résultat de lecture des vigilances d'une zone avec fraîcheur. */
export interface ResultatVigilancesZone {
  readonly zoneId: string;
  readonly nomZone: string;
  readonly fraicheur: ResultatFraicheur;
  readonly vigilances: readonly VigilanceStockee[];
  readonly message: string | null;
}

/** Résultat de lecture des données marines d'un spot avec fraîcheur. */
export interface ResultatDonneesMarinesSpot {
  readonly spotId: string;
  readonly nomSpot: string;
  readonly fraicheur: ResultatFraicheur;
  readonly creneaux: readonly CreneauMarinStocke[];
  readonly message: string | null;
}

/** Résultat de lecture de l'état automatique d'un sentier avec fraîcheur. */
export interface ResultatEtatSentierMeteo {
  readonly sentierId: string;
  readonly nomSentier: string;
  readonly fraicheur: ResultatFraicheur;
  readonly etat: EtatSentierRecuStocke | null;
  readonly message: string | null;
}

/** API publique du service de lecture météo. */
export interface ServiceLectureMeteo {
  readonly lirePrevisionsZone: (
    zoneId: string,
  ) => Promise<ResultatPrevisionsZone>;
  readonly preparerVueHoraire: (
    zoneId: string,
  ) => Promise<ResultatPrevisionsZone>;
  readonly lirePrevisions: (zoneId: string) => Promise<ResultatPrevisionsZone>;
  readonly lireVigilancesZone: (
    zoneId: string,
  ) => Promise<ResultatVigilancesZone>;
  readonly lireDonneesMarinesSpot: (
    spotId: string,
    nomSpot?: string,
  ) => Promise<ResultatDonneesMarinesSpot>;
  readonly lireEtatsSentier: (
    sentierId: string,
    nomSentier?: string,
  ) => Promise<ResultatEtatSentierMeteo>;
  readonly lireCumulPluiesZone: (
    zoneId: string,
    dureeHeures: number,
    zonesDecoupage?: readonly string[],
  ) => Promise<ResultatCumulPluies>;
}

/**
 * Crée le service de lecture du cache météo avec contrôle de fraîcheur (`SRV-SVC-023`).
 *
 * @param dependances - Horloge, dépôt/BDD et paramètres.
 * @returns Le service figé.
 * @throws {Error} Si ni `depotMeteo` ni `accesBdd` n'est fourni.
 */
export function creerServiceLectureMeteo(
  dependances: DependancesLectureMeteo,
): ServiceLectureMeteo {
  const { horloge, accesBdd, parametres } = dependances;
  const depot =
    dependances.depotMeteo ??
    (accesBdd !== undefined ? creerDepotCacheMeteo({ accesBdd }) : undefined);
  if (depot === undefined) {
    throw new Error(
      "creerServiceLectureMeteo : depotMeteo ou accesBdd requis.",
    );
  }
  // Nom d'abord pris dans le découpage chargé, sinon lu en base.
  const resoudreNomZone = (zoneId: string): Promise<string> => {
    const nom = dependances.nomsZones?.get(zoneId);
    return nom === undefined
      ? lireNomZone(accesBdd, zoneId)
      : Promise.resolve(nom);
  };
  const enPanne = (type: TypeDonneeSource, id: string): Promise<boolean> =>
    depot.estEnPanne?.(type, id) ?? Promise.resolve(false);

  const lirePrevisionsZone = async (
    zoneId: string,
  ): Promise<ResultatPrevisionsZone> => {
    const maintenant = horloge.maintenant();
    const [nomZone, lignes, jeu, panne] = await Promise.all([
      resoudreNomZone(zoneId),
      depot.lirePrevisions(zoneId),
      lireParametresLecture(parametres, accesBdd, horloge),
      enPanne("previsions", zoneId),
    ]);
    const ageMaxHeures = lireSeuilHeures(
      jeu,
      ["METEO.age_max_previsions_h", "age_max.previsions"],
      6,
    );
    const { heures, derniereMaj } = grouperPrevisionsParCreneau(lignes);
    const resultat = preparerPrevisions({
      zoneId,
      nomZone,
      previsionsHoraires: heures,
      instant: maintenant,
      dateMiseAJour: derniereMaj,
      natureDate: natureDerniereMaj(lignes),
      ageMaxHeures,
      fuseau: FUSEAU_REUNION,
    });
    const etat = etatDeFraicheur(resultat.fraicheur);
    const secteur = { type: SECTEUR_ZONE, nom: nomZone } as const;
    const message = ajouterMessagePanne(
      messageSelonFraicheur(etat, "previsions", secteur),
      panne,
      "previsions",
      secteur,
    );
    const fraicheur = fraicheurReunion(resultat.fraicheur);
    const dateMiseAJour = isoReunionOpt(resultat.dateMiseAJour);
    return Object.freeze({
      ...resultat,
      fraicheur,
      dateMiseAJour,
      ...(message === null ? {} : { message }),
    });
  };

  const lireVigilancesZone = async (
    zoneId: string,
  ): Promise<ResultatVigilancesZone> => {
    const maintenant = horloge.maintenant();
    const [nomZone, vigilances, jeu, panne] = await Promise.all([
      resoudreNomZone(zoneId),
      depot.lireVigilances(zoneId),
      lireParametresLecture(parametres, accesBdd, horloge),
      enPanne("vigilances", zoneId),
    ]);
    const ageMin = lireSeuilHeures(jeu, ["METEO.age_max_vigilances_min"], 0);
    const ageHeuresDirect = lireSeuilHeures(jeu, ["age_max.vigilances"], 0);
    const ageMaxHeures =
      ageMin > 0 ? ageMin / 60 : ageHeuresDirect > 0 ? ageHeuresDirect : 1;
    const fraicheur = fraicheurReunion(
      evaluerFraicheur({
        ...datesFraicheur(vigilances),
        ageMaxHeures,
        maintenant,
      }),
    );
    const etat = etatDeFraicheur(fraicheur);
    return Object.freeze({
      zoneId,
      nomZone,
      fraicheur,
      vigilances:
        etat === ETAT_FRAICHEUR_COURANTE ? vigilances : Object.freeze([]),
      message: ajouterMessagePanne(
        messageSelonFraicheur(etat, TYPE_DONNEE_VIGILANCE, {
          type: SECTEUR_ZONE,
          nom: nomZone,
        }),
        panne,
        TYPE_DONNEE_VIGILANCE,
        { type: SECTEUR_ZONE, nom: nomZone },
      ),
    });
  };

  const lireDonneesMarinesSpot = async (
    spotId: string,
    nomSpot?: string,
  ): Promise<ResultatDonneesMarinesSpot> => {
    const maintenant = horloge.maintenant();
    const [creneaux, jeu, panne] = await Promise.all([
      depot.lireDonneesMarines(spotId),
      lireParametresLecture(parametres, accesBdd, horloge),
      enPanne("marines", spotId),
    ]);
    const ageMaxHeures = lireSeuilHeures(
      jeu,
      ["METEO.age_max_marines_h", "age_max.marines"],
      6,
    );
    const nom = nomSpot ?? spotId;
    const fraicheur = fraicheurReunion(
      evaluerFraicheur({
        ...datesFraicheur(creneaux),
        ageMaxHeures,
        maintenant,
      }),
    );
    const etat = etatDeFraicheur(fraicheur);
    return Object.freeze({
      spotId,
      nomSpot: nom,
      fraicheur,
      creneaux: etat === ETAT_FRAICHEUR_COURANTE ? creneaux : Object.freeze([]),
      message: ajouterMessagePanne(
        messageSelonFraicheur(etat, TYPE_DONNEE_HOULE, {
          type: SECTEUR_SPOT,
          nom,
        }),
        panne,
        TYPE_DONNEE_HOULE,
        { type: SECTEUR_SPOT, nom },
      ),
    });
  };

  const lireEtatsSentier = async (
    sentierId: string,
    nomSentier?: string,
  ): Promise<ResultatEtatSentierMeteo> => {
    const maintenant = horloge.maintenant();
    const [etats, jeu] = await Promise.all([
      depot.lireEtatsSentier(sentierId),
      lireParametresLecture(parametres, accesBdd, horloge),
    ]);
    const ageMaxHeures = lireSeuilHeures(
      jeu,
      ["METEO.age_max_etat_sentiers_h", "age_max.etat_sentiers"],
      24,
    );
    const nom = nomSentier ?? sentierId;
    const plusRecent = etats.reduce<EtatSentierRecuStocke | null>(
      (acc, cur) =>
        acc === null || cur.majLe.getTime() > acc.majLe.getTime() ? cur : acc,
      null,
    );
    const fraicheur = fraicheurReunion(
      evaluerFraicheur({
        ...datesFraicheur(plusRecent === null ? [] : [plusRecent]),
        ageMaxHeures,
        maintenant,
      }),
    );
    return Object.freeze({
      sentierId,
      nomSentier: nom,
      fraicheur,
      etat: plusRecent,
      message: messageSelonFraicheur(
        etatDeFraicheur(fraicheur),
        TYPE_DONNEE_ETAT_SENTIER,
        { type: SECTEUR_SENTIER, nom },
      ),
    });
  };

  const lireCumulPluiesZone = async (
    zoneId: string,
    dureeHeures: number,
    zonesDecoupage?: readonly string[],
  ): Promise<ResultatCumulPluies> => {
    const maintenant = horloge.maintenant();
    const [historique, jeu] = await Promise.all([
      depot.lireHistoriquePluies(zoneId),
      lireParametresLecture(parametres, accesBdd, horloge),
    ]);
    const ageMaxHeures = lireSeuilHeures(
      jeu,
      ["METEO.age_max_previsions_h", "age_max.previsions"],
      6,
    );
    return calculerCumulPluies({
      zoneId,
      instantIso: maintenant.toISOString(),
      dureeHeures,
      ageMaxHeures,
      fuseau: FUSEAU_REUNION,
      historiques: { [zoneId]: historique },
      zonesDecoupage,
    });
  };

  return Object.freeze({
    lirePrevisionsZone,
    preparerVueHoraire: lirePrevisionsZone,
    lirePrevisions: lirePrevisionsZone,
    lireVigilancesZone,
    lireDonneesMarinesSpot,
    lireEtatsSentier,
    lireCumulPluiesZone,
  });
}
