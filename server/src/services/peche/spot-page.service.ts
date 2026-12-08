/**
 * [SRV-SVC-032] Service de la page d'un spot de pêche (`SPEC-PECHE-03`,
 * `SPEC-ADMIN-04`, `R-07`, `R-19`, `REQ-031`, `REQ-104`, `ADR-005`) :
 * prévisions 3 jours (`J..J+2`, sans historique, jour J >= heure courante),
 * données marines datées, alertes en cours, invitation réglementaire du
 * littoral et vigilance `R-19`.
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  HORIZON_PREVISIONS_JOURS,
  MOTIF_METEO_HORS_ZONE,
  SECTEUR_HORS_ZONE,
  TYPE_DONNEE_PLUIE,
} from "@meteosport/shared/constants/weather.constants.js";
import { TEXTE_INVITATION_REGLEMENTATION_LOCALE } from "@meteosport/shared/schemas/referential.schema.js";
import type {
  PageSpotComplete,
  PrevisionsSpot,
} from "@meteosport/shared/types/fishing.types.js";
import type {
  IndisponibiliteSecteur,
  PrevisionsZone,
} from "@meteosport/shared/types/weather.types.js";

import {
  formulerMessageIndisponibilite,
  preparerPrevisions,
  type ZoneMeteo,
} from "../../domain/meteo/index.js";
import type { Horloge } from "../../types/clock.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import { ErreurIntrouvable } from "../../utils/app-error.utils.js";
import type { ServiceAlertes } from "../admin/alert.service.js";
import { grouperPrevisionsParCreneau } from "../meteo/weather-read-format.service.js";
import {
  construireEtatVigilances,
  lireVigilancesSecteur,
} from "./fishing-data.service.js";
import {
  estDansEmpriseReunion,
  estSourceMarineRetiree,
  resoudreSeuilsFraicheur,
  resoudreZoneSpot,
} from "./fishing-geo.service.js";
import {
  lireParametresLecture,
  natureDerniereMaj,
  type SourceParametresLecture,
} from "../meteo/weather-read-format.service.js";
import {
  construireDonneesMarinesSpot,
  mapperPrevisionsZoneSpot,
} from "./spot-page-format.service.js";

/** Dépendances injectées du service de page d'un spot (`SRV-SVC-032`). */
export interface DependancesServicePageSpot {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<DepotReferentiel, "lireSpot">;
  readonly depotMeteo: Pick<
    DepotMeteo,
    "lirePrevisions" | "lireDonneesMarines" | "lireVigilances" | "estEnPanne"
  >;
  readonly serviceAlertes: Pick<ServiceAlertes, "listerAlertesEnCoursActivite">;
  readonly zonesMeteo?: readonly ZoneMeteo[];
  /** Paramètres courants : service S0 (relus à chaque page) ou jeu figé. */
  readonly parametres?: SourceParametresLecture;
  readonly catalogueSources?: Readonly<Record<string, unknown>>;
}

/** Page complète d'un spot : contrat partagé `schemaPageSpotComplete`. */
export type { PageSpotComplete };

/** API publique du service de page d'un spot. */
export interface ServicePageSpot {
  readonly obtenirPageSpot: (spotId: string) => Promise<PageSpotComplete>;
}

/**
 * Crée le service de page d'un spot de pêche (`SRV-SVC-032`).
 *
 * @param deps - Horloge, dépôts, zones et service d'alertes injectés.
 * @returns L'API `ServicePageSpot`.
 */
export function creerServicePageSpot(
  deps: Readonly<DependancesServicePageSpot>,
): ServicePageSpot {
  const obtenirPageSpot = async (spotId: string): Promise<PageSpotComplete> => {
    const maintenant = deps.horloge.maintenant();
    const spot = await deps.depotReferentiel.lireSpot(spotId);
    if (
      !spot ||
      !estDansEmpriseReunion(
        spot.position.coordinates[0],
        spot.position.coordinates[1],
      )
    ) {
      throw new ErreurIntrouvable("Spot introuvable.");
    }

    const seuils = resoudreSeuilsFraicheur(
      await lireParametresLecture(deps.parametres, undefined, deps.horloge),
    );
    const marineRetiree = estSourceMarineRetiree(deps.catalogueSources);
    const zoneId = resoudreZoneSpot(
      {
        longitude: spot.position.coordinates[0],
        latitude: spot.position.coordinates[1],
        altitude: spot.position.coordinates[2],
      },
      spot.secteurPluieZoneId,
      deps.zonesMeteo ?? [],
    );
    const nomZone = zoneId
      ? (deps.zonesMeteo?.find((z) => z.identifiant === zoneId)?.nom ?? zoneId)
      : null;

    const [
      alertesRes,
      previsionsBrutes,
      marinesBrutes,
      vigilancesZone,
      marinesEnPanne,
    ] = await Promise.all([
      deps.serviceAlertes.listerAlertesEnCoursActivite(spot.id),
      zoneId ? deps.depotMeteo.lirePrevisions(zoneId) : Promise.resolve([]),
      marineRetiree
        ? Promise.resolve([])
        : deps.depotMeteo.lireDonneesMarines(spot.id),
      lireVigilancesSecteur({
        depotMeteo: deps.depotMeteo,
        zoneId,
        nomZone,
        maintenant,
        ageMaxVigilancesH: seuils.ageMaxVigilancesH,
        spot: { id: spot.id, nom: spot.nom },
      }),
      deps.depotMeteo.estEnPanne?.("marines", spot.id) ??
        Promise.resolve(false),
    ]);

    let meteo: PrevisionsZone | null = null;
    let indisponibiliteMeteo: IndisponibiliteSecteur | null = null;
    if (!zoneId) {
      indisponibiliteMeteo = {
        typeDonnee: TYPE_DONNEE_PLUIE,
        secteur: {
          type: SECTEUR_HORS_ZONE,
          id: null,
          nom: spot.nom,
          portion: null,
        },
        motif: MOTIF_METEO_HORS_ZONE,
        message: formulerMessageIndisponibilite({
          typeDonnee: TYPE_DONNEE_PLUIE,
          secteur: { type: SECTEUR_HORS_ZONE, nom: spot.nom },
          motif: MOTIF_METEO_HORS_ZONE,
        }),
        derniereDonnee: null,
      };
    } else {
      const { heures, derniereMaj } =
        grouperPrevisionsParCreneau(previsionsBrutes);
      const resPrep = preparerPrevisions({
        zoneId,
        nomZone: nomZone ?? zoneId,
        previsionsHoraires: heures,
        instant: maintenant,
        dateMiseAJour: derniereMaj,
        natureDate: natureDerniereMaj(previsionsBrutes),
        ageMaxHeures: seuils.ageMaxPrevisionsH,
        fuseau: FUSEAU_REUNION,
        horizonJours: HORIZON_PREVISIONS_JOURS,
      });
      meteo = mapperPrevisionsZoneSpot(zoneId, resPrep, spot.nom);
    }

    const marines = construireDonneesMarinesSpot({
      spotId: spot.id,
      spotNom: spot.nom,
      lignes: marinesBrutes,
      maintenant,
      ageMaxMarinesH: seuils.ageMaxMarinesH,
      marineRetiree,
      sourceEnPanne: marinesEnPanne,
    });
    const alertes = [...alertesRes.alertes];

    const previsions: PrevisionsSpot = {
      spotId: spot.id,
      meteo,
      indisponibiliteMeteo,
      marines,
      vigilances: construireEtatVigilances(vigilancesZone),
      alertePrioritaire: vigilancesZone.alertePrioritaire,
    };

    return {
      id: spot.id,
      nom: spot.nom,
      position: {
        lon: spot.position.coordinates[0],
        lat: spot.position.coordinates[1],
        altitude: spot.position.coordinates[2],
      },
      commune: spot.commune,
      alertes,
      invitationReglementationLocale:
        alertes.length > 0 ? TEXTE_INVITATION_REGLEMENTATION_LOCALE : null,
      previsions,
      sortieFavorableAutorisee: !vigilancesZone.majeure,
      dateMiseAJourMeteo: meteo?.fraicheur.dateDonnee?.date ?? null,
      dateMiseAJourMarines: marines.fraicheur.dateDonnee?.date ?? null,
      dateMiseAJourVigilances:
        vigilancesZone.dateMiseAJour ??
        vigilancesZone.fraicheur.dateDonnee?.date ??
        null,
    };
  };

  return { obtenirPageSpot };
}
