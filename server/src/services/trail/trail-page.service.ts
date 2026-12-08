/**
 * [SRV-SVC-030] Service de la page d'un sentier (`SPEC-TRAIL-08`,
 * `SPEC-ADMIN-04`, `ADR-002`) : cotation, état daté, points d'eau indicatifs
 * et alertes en cours.
 *
 * @packageDocumentation
 */
import { NATURE_DATE_PRODUCTEUR } from '@meteosport/shared/constants/weather.constants.js';
import type { PageSentier, ReperesTrail } from '@meteosport/shared/types/referential.types.js';

import { evaluerEtatSentier } from '../../domain/trail/index.js';
import type { DepotAdministration } from '../../types/admin-repository.types.js';
import type { Horloge } from '../../types/clock.types.js';
import type { DepotReferentiel } from '../../types/referential-repository.types.js';
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import { ErreurIntrouvable } from '../../utils/app-error.utils.js';
import type { ServiceAlertes } from '../admin/alert.service.js';
import { decouperExtremitesNom } from './trail-point-name.service.js';

/** Dépendances injectées du service de page d'un sentier (`SRV-SVC-030`). */
export interface DependancesServicePageSentier {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    'lireSentier' | 'listerPointsEau' | 'listerSentiers' | 'listerParcoursPilotes'
  >;
  readonly depotAdministration: Pick<DepotAdministration, 'listerForcagesSentier'>;
  readonly depotMeteo: Pick<DepotMeteo, 'lireEtatsSentier'>;
  readonly serviceAlertes: Pick<ServiceAlertes, 'listerAlertesEnCoursActivite'>;
}

/** API publique du service de page d'un sentier. */
export interface ServicePageSentier {
  readonly obtenirPageSentier: (sentierId: string) => Promise<PageSentier>;
  /** Points de départ et d'arrivée connus et parcours pilotes (`ECR-TRAIL-01`). */
  readonly obtenirReperes: () => Promise<ReperesTrail>;
}

type SentierNomme = Readonly<{ id: string; nom: string; cotationOfficielle: string }>;

function extremites(nom: string): { readonly depart: string; readonly arrivee: string } {
  const decoupe = decouperExtremitesNom(nom);
  return decoupe === null
    ? { depart: nom, arrivee: nom }
    : { depart: decoupe.gauche, arrivee: decoupe.droite };
}

function decrireParcours(
  parcours: Readonly<{ id: string; nom: string; sentierIds: readonly string[] }>,
  sentiers: ReadonlyMap<string, SentierNomme>,
): ReperesTrail['parcoursPilotes'][number] {
  const suite = parcours.sentierIds.flatMap((id) => sentiers.get(id) ?? []);
  const cotations = [...new Set(suite.map((s) => s.cotationOfficielle))];
  const premier = suite[0];
  const dernier = suite.at(-1);
  const depart = premier ? extremites(premier.nom).depart : null;
  const arrivee = dernier ? extremites(dernier.nom).arrivee : null;
  return {
    id: parcours.id,
    nom: parcours.nom,
    cotation: cotations.length > 0 ? cotations.join(', ') : null,
    depart,
    // Un sentier au nom unique ne désigne pas deux points distincts.
    arrivee: arrivee === depart ? null : arrivee,
  };
}

/**
 * Crée le service de page d'un sentier (`SRV-SVC-030`).
 *
 * @param deps - Horloge, dépôts et service d'alertes injectés.
 * @returns L'API `ServicePageSentier`.
 */
export function creerServicePageSentier(
  deps: Readonly<DependancesServicePageSentier>,
): ServicePageSentier {
  const obtenirPageSentier = async (sentierId: string): Promise<PageSentier> => {
    const maintenant = deps.horloge.maintenant();
    const sentier = await deps.depotReferentiel.lireSentier(sentierId);
    if (!sentier) {
      throw new ErreurIntrouvable('Sentier introuvable.');
    }

    const [pointsEauStockes, forcages, infosEtat, alertesRes] = await Promise.all([
      deps.depotReferentiel.listerPointsEau(sentierId),
      deps.depotAdministration.listerForcagesSentier(sentierId),
      deps.depotMeteo.lireEtatsSentier(sentierId),
      deps.serviceAlertes.listerAlertesEnCoursActivite(sentierId),
    ]);

    const forcageActif = forcages.find(
      (f) =>
        f.retireLe === null && (f.expireLe === null || f.expireLe.getTime() > maintenant.getTime()),
    );

    const etatEval = evaluerEtatSentier({
      sentierId: sentier.id,
      sentier: {
        id: sentier.id,
        nom: sentier.nom,
        dansPanelPilote: sentier.estPanelPilote,
        criteres: sentier.criteresSecurite,
      },
      informationsEtat: infosEtat.map((i) => ({
        source: i.source,
        etat: i.etat,
        date: i.majLe,
      })),
      forcage: forcageActif
        ? {
            etat: forcageActif.etatForce,
            // Date de l'information d'état : celle de la saisie (R-08).
            date: forcageActif.poseLe,
            debut: forcageActif.poseLe,
            fin: forcageActif.expireLe,
            retireLe: forcageActif.retireLe,
          }
        : undefined,
      alertes: alertesRes.alertes.map((a) => ({
        id: a.id,
        contenu: a.contenu,
        debut: a.debut,
        expireLe: a.expireLe,
      })),
      instant: maintenant,
    });

    return {
      id: sentier.id,
      nom: sentier.nom,
      cotation: sentier.cotationOfficielle,
      longueur: sentier.longueurMetres,
      denivelePositif: sentier.denivelePositifM,
      deniveleNegatif: sentier.deniveleNegatifM,
      trace: sentier.trace,
      etat: {
        etat: etatEval.etat,
        miseAJour: etatEval.dateInfoEtat
          ? { date: etatEval.dateInfoEtat, nature: NATURE_DATE_PRODUCTEUR }
          : null,
        libelle: etatEval.libelleEtat,
      },
      pointsEau: pointsEauStockes.map((pe) => ({
        id: pe.id,
        nom: pe.nom,
        position: {
          lon: pe.position.coordinates[0],
          lat: pe.position.coordinates[1],
          altitude: pe.position.coordinates[2],
        },
        sentierIds: [...pe.sentierIds],
        sourceMajLe: pe.sourceMajLe,
        estIndicatif: true,
      })),
      alertes: [...alertesRes.alertes],
    };
  };

  const obtenirReperes = async (): Promise<ReperesTrail> => {
    const [sentiers, parcours] = await Promise.all([
      deps.depotReferentiel.listerSentiers(),
      deps.depotReferentiel.listerParcoursPilotes(),
    ]);
    const points = sentiers.flatMap((s) => {
      const { depart, arrivee } = extremites(s.nom);
      return [depart, arrivee];
    });
    const parId = new Map(sentiers.map((s) => [s.id, s]));
    return {
      pointsAcces: [...new Set(points)].sort((a, b) => a.localeCompare(b, 'fr')),
      parcoursPilotes: parcours.map((p) => decrireParcours(p, parId)),
    };
  };

  return Object.freeze({ obtenirPageSentier, obtenirReperes });
}
