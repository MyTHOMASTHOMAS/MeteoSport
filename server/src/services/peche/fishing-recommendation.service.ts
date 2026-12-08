/**
 * [SRV-SVC-031] Service de recommandation de spots de pêche pour le créneau du
 * jour même et le point de départ (`SPEC-PECHE-01`, `SPEC-PECHE-02`, `R-07`,
 * `R-10`, `R-18`, `R-19`, `ADR-005`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { CriterePeche } from '@meteosport/shared/constants/fishing.constants.js';
import { ETAT_FRAICHEUR_INDISPONIBLE } from '@meteosport/shared/constants/weather.constants.js';
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from '@meteosport/shared/types/fishing.types.js';
import type { EtatVigilances } from '@meteosport/shared/types/weather.types.js';

import type { ZoneMeteo } from '../../domain/meteo/index.js';
import { classerSpots, type BaremePeche } from '../../domain/peche/index.js';
import type { Horloge } from '../../types/clock.types.js';
import type { DepotReferentiel } from '../../types/referential-repository.types.js';
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import { ErreurRequeteInvalide } from '../../utils/app-error.utils.js';
import type { ServiceAlertes } from '../admin/alert.service.js';
import { construireEtatVigilances, dedoublonnerIndisponibilites } from './fishing-data.service.js';
import {
  estDansEmpriseReunion,
  estSourceMarineRetiree,
  extraireCriteresRetires,
  resoudreCreneauJourMeme,
  resoudreSeuilsFraicheur,
} from './fishing-geo.service.js';
import {
  mapperSpotRecommande,
  preparerSpotPourClassement,
} from './fishing-recommendation-prep.service.js';
import { chargerZonesNommees } from '../meteo/weather-read-format.service.js';

/** Dépendances injectées du service de recommandation de spots (`SRV-SVC-031`). */
export interface DependancesServiceRecommandationPeche {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<DepotReferentiel, 'listerSpots'>;
  readonly depotMeteo: Pick<
    DepotMeteo,
    'lirePrevisions' | 'lireVigilances' | 'lireDonneesMarines' | 'lireHistoriquePluies'
  > &
    Partial<Pick<DepotMeteo, 'lireZonesMeteo'>>;
  readonly serviceAlertes: Pick<ServiceAlertes, 'listerAlertesEnCoursActivites'>;
  readonly zonesMeteo?: readonly ZoneMeteo[];
  readonly parametres?: Readonly<Record<string, unknown>>;
  readonly bareme?: Readonly<BaremePeche> | null;
  readonly criteresSansSource?: readonly string[];
  readonly catalogueSources?: Readonly<Record<string, unknown>>;
}

/** Résultat enrichi de recommandation pêche. */
export interface ResultatRecommandationPeche extends RecommandationPeche {
  readonly dureeMinutes: number;
  readonly dateMiseAJourMeteo: string | null;
  readonly dateMiseAJourMarines: string | null;
  readonly dateMiseAJourVigilances: string | null;
}

/** API publique du service de recommandation de spots de pêche. */
export interface ServiceRecommandationPeche {
  readonly recommander: (demande: DemandeRecommandation) => Promise<ResultatRecommandationPeche>;
}

/**
 * Crée le service de recommandation de spots de pêche (`SRV-SVC-031`).
 *
 * @param deps - Horloge, dépôts, zones et barème injectés.
 * @returns L'API `ServiceRecommandationPeche`.
 */
export function creerServiceRecommandationPeche(
  deps: Readonly<DependancesServiceRecommandationPeche>,
): ServiceRecommandationPeche {
  const recommander = async (
    demande: DemandeRecommandation,
  ): Promise<ResultatRecommandationPeche> => {
    if (!estDansEmpriseReunion(demande.depart.longitude, demande.depart.latitude)) {
      throw new ErreurRequeteInvalide('Le point de départ doit être situé à La Réunion.');
    }

    const maintenant = deps.horloge.maintenant();
    const creneau = resoudreCreneauJourMeme(maintenant, demande.heureDebut, demande.dureeMinutes);
    const seuils = resoudreSeuilsFraicheur(deps.parametres);
    const criteresRetires: readonly CriterePeche[] = extraireCriteresRetires(
      deps.catalogueSources,
      deps.criteresSansSource,
    );
    const marineRetiree = estSourceMarineRetiree(deps.catalogueSources);

    const tousSpots = await deps.depotReferentiel.listerSpots();
    const spotsReunion = tousSpots.filter((s) =>
      estDansEmpriseReunion(s.position.coordinates[0], s.position.coordinates[1]),
    );

    if (spotsReunion.length === 0) {
      const vigilancesVides: EtatVigilances = {
        fraicheur: {
          etat: ETAT_FRAICHEUR_INDISPONIBLE,
          dateDonnee: null,
        },
        vigilances: [],
        message: 'Aucun spot de pêche disponible à La Réunion.',
      };
      return {
        jour: creneau.jour,
        creneau: { debutIso: creneau.debutIso, finIso: creneau.finIso },
        dureeMinutes: demande.dureeMinutes,
        spots: [],
        criteresRetires: [...criteresRetires],
        vigilances: vigilancesVides,
        indisponibilites: [],
        message: 'Aucun spot de pêche disponible à La Réunion.',
        dateMiseAJourMeteo: null,
        dateMiseAJourMarines: null,
        dateMiseAJourVigilances: null,
      };
    }

    const zonesNommees = await chargerZonesNommees(deps.zonesMeteo ?? [], deps.depotMeteo);
    const [prepares, alertesMap] = await Promise.all([
      Promise.all(
        spotsReunion.map((spot) =>
          preparerSpotPourClassement({
            spot,
            depart: demande.depart,
            debutDate: creneau.debutDate,
            finDate: creneau.finDate,
            maintenant,
            seuils,
            zonesMeteo: deps.zonesMeteo ?? [],
            zonesNommees,
            marineRetiree,
            depotMeteo: deps.depotMeteo,
          }),
        ),
      ),
      deps.serviceAlertes.listerAlertesEnCoursActivites(spotsReunion.map((s) => s.id)),
    ]);

    const classement = classerSpots({
      heureReference: creneau.debutIso,
      bareme: deps.bareme,
      criteresSansSource: criteresRetires,
      spots: prepares.map((p) => p.entree),
    });

    const spotParId = new Map(spotsReunion.map((s) => [s.id, s]));
    const prepParId = new Map(prepares.map((p) => [p.entree.id ?? '', p]));
    const spotsRecommandes = classement.classement
      .map((classe) => {
        const spot = spotParId.get(classe.identifiant);
        const prep = prepParId.get(classe.identifiant);
        if (!spot || !prep) {
          return null;
        }
        return mapperSpotRecommande({
          classe,
          spot,
          alertes: alertesMap.get(spot.id)?.alertes ?? [],
          alertePrioritaire: prep.vigilancesZone.alertePrioritaire,
          dateMarines: prep.dateMarines,
        });
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    const vigRef = prepares[0]!.vigilancesZone;
    return {
      jour: creneau.jour,
      creneau: { debutIso: creneau.debutIso, finIso: creneau.finIso },
      dureeMinutes: demande.dureeMinutes,
      spots: spotsRecommandes,
      criteresRetires: [...classement.criteresRetires],
      vigilances: construireEtatVigilances(vigRef),
      indisponibilites: [
        ...dedoublonnerIndisponibilites(prepares.flatMap((p) => p.indisponibilites)),
      ],
      message: classement.message,
      dateMiseAJourMeteo: prepares.find((p) => p.dateMeteo !== null)?.dateMeteo ?? null,
      dateMiseAJourMarines: prepares.find((p) => p.dateMarines !== null)?.dateMarines ?? null,
      dateMiseAJourVigilances: vigRef.fraicheur.dateDonnee?.date ?? null,
    };
  };

  return { recommander };
}
