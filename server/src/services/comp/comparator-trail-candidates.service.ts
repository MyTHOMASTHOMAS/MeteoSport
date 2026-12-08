/**
 * @pendingAudit Sous-module extrait de `comparator.service.ts` pour respecter
 * `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10, profondeur <= 3) : sélection et
 * évaluation des sentiers pilotes proches.
 *
 * @packageDocumentation
 */
import { ETAT_SENTIER_FERME } from '@meteosport/shared/constants/trail.constants.js';
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from '@meteosport/shared/constants/verdict.constants.js';
import {
  ETAT_FRAICHEUR_COURANTE,
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_VENT,
} from '@meteosport/shared/constants/weather.constants.js';
import type { IndisponibiliteSecteur } from '@meteosport/shared/types/weather.types.js';

import type { CandidatSentierComparateur } from '../../domain/comp/index.js';
import { evaluerFraicheur, type ZoneMeteo } from '../../domain/meteo/index.js';
import { evaluerEtatSentier } from '../../domain/trail/index.js';
import type { DepotAdministration } from '../../types/admin-repository.types.js';
import type { SentierStocke } from '../../types/referential-repository.types.js';
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import { datesFraicheur, nommerZone } from '../meteo/weather-read-format.service.js';
import {
  creerIndisponibilite,
  lireCumulPluieZone,
  lireVigilancesSecteur,
  type VigilancesZoneResolvees,
} from '../peche/fishing-data.service.js';
import {
  estDansEmpriseReunion,
  resoudreZoneSpot,
  type SeuilsFraicheurPeche,
} from '../peche/fishing-geo.service.js';
import { scoreCandidat, type FormuleScoreComparateur } from './comparator-formula.service.js';
import {
  distanceMinSentierKm,
  maxValeurPrevisionTrail,
} from './comparator-trail-criteria.service.js';
import { evaluerCriteresTrailAvecMeteo } from './comparator-trail-weather.service.js';

/** Score en dessous duquel un sentier est défavorable. */
const SEUIL_DEFAVORABLE_SCORE = 40;

/** Résultat d'évaluation des candidats pour une activité. */
export interface CandidatsEvalues<T> {
  readonly candidats: readonly T[];
  readonly idsEvalues: readonly string[];
  readonly idsEcartes: readonly string[];
  readonly indisponibilites: readonly IndisponibiliteSecteur[];
  readonly vigilancesZones: readonly VigilancesZoneResolvees[];
  readonly datesSources: readonly {
    readonly source: string;
    readonly dateMiseAJour: string | null;
  }[];
}

/**
 * Sélectionne et évalue les sentiers pilotes proches du point de départ.
 *
 * @complexityExemption Orchestration météo, pluie, vigilance et critères sécurité par sentier proche
 * @param args - Args.
 * @returns Valeur de type `Promise<CandidatsEvalues<CandidatSentierComparateur>>`.
 */
export async function evaluerSentiersProches(args: {
  readonly sentiers: readonly SentierStocke[];
  readonly piloteIds: ReadonlySet<string>;
  readonly depart: Readonly<{
    readonly latitude: number;
    readonly longitude: number;
  }>;
  readonly rayonProchesKm: number;
  /** Formule du score (table de règles `comparateur`). */
  readonly formule: FormuleScoreComparateur;
  readonly debutDate: Date;
  readonly finDate: Date;
  readonly maintenant: Date;
  readonly seuils: SeuilsFraicheurPeche;
  readonly seuilVentInconfortKmh?: number;
  readonly zonesMeteo: readonly ZoneMeteo[];
  readonly depotMeteo: Pick<
    DepotMeteo,
    'lirePrevisions' | 'lireVigilances' | 'lireEtatsSentier' | 'lireHistoriquePluies'
  > &
    Partial<Pick<DepotMeteo, 'estEnPanne' | 'estPlafondAtteint'>>;
  readonly depotAdministration: Pick<DepotAdministration, 'listerForcagesSentier'>;
}): Promise<CandidatsEvalues<CandidatSentierComparateur>> {
  const { sentiers, piloteIds, depart, rayonProchesKm, maintenant, seuils } = args;
  const candidats: CandidatSentierComparateur[] = [];
  const idsEvalues: string[] = [];
  const idsEcartes: string[] = [];
  const indisponibilites: IndisponibiliteSecteur[] = [];
  const vigilancesZones: VigilancesZoneResolvees[] = [];
  const datesSources: {
    readonly source: string;
    readonly dateMiseAJour: string | null;
  }[] = [];

  for (const sentier of sentiers) {
    const estPilote = sentier.estPanelPilote || piloteIds.has(sentier.id);
    const pt0 = sentier.trace.coordinates[0];
    const dansReunion = pt0 ? estDansEmpriseReunion(pt0[0], pt0[1]) : false;
    const distanceKm = distanceMinSentierKm(depart, sentier);

    if (!estPilote || !dansReunion || distanceKm > rayonProchesKm) {
      idsEcartes.push(sentier.id);
      continue;
    }
    idsEvalues.push(sentier.id);

    const zoneId = pt0
      ? resoudreZoneSpot(
          { longitude: pt0[0], latitude: pt0[1], altitude: pt0[2] },
          sentier.criteresSecurite[0]?.zoneId ?? null,
          args.zonesMeteo,
        )
      : (sentier.criteresSecurite[0]?.zoneId ?? null);
    const nomZone = zoneId ? nommerZone(zoneId, args.zonesMeteo) : undefined;

    const [forcages, infosEtat, previsions, pluie48h, vigZone] = await Promise.all([
      args.depotAdministration.listerForcagesSentier(sentier.id),
      args.depotMeteo.lireEtatsSentier(sentier.id),
      zoneId ? args.depotMeteo.lirePrevisions(zoneId) : Promise.resolve([]),
      lireCumulPluieZone(args.depotMeteo, zoneId, maintenant, {
        fenetreHeures: seuils.fenetrePluieH,
        ageMaxHeures: seuils.ageMaxPrevisionsH,
      }),
      lireVigilancesSecteur({
        depotMeteo: args.depotMeteo,
        zoneId,
        nomZone,
        maintenant,
        ageMaxVigilancesH: seuils.ageMaxVigilancesH,
      }),
    ]);

    vigilancesZones.push(vigZone);
    if (vigZone.indisponibilite) {
      indisponibilites.push(vigZone.indisponibilite);
    }

    const fraicheurMeteo = evaluerFraicheur({
      ...datesFraicheur(previsions),
      maintenant,
      ageMaxHeures: seuils.ageMaxPrevisionsH,
    });
    if (zoneId && fraicheurMeteo.etat !== ETAT_FRAICHEUR_COURANTE) {
      indisponibilites.push(
        creerIndisponibilite(TYPE_DONNEE_PLUIE, zoneId, nomZone ?? zoneId, {
          etat: fraicheurMeteo.etat,
          dateDonnee: fraicheurMeteo.dateDonnee,
        }),
      );
    }
    datesSources.push({
      source: 'meteo',
      dateMiseAJour: fraicheurMeteo.date,
    });
    datesSources.push({
      source: 'vigilance',
      dateMiseAJour: vigZone.fraicheur.dateDonnee?.date ?? null,
    });

    const forcageActif = forcages.find(
      (f) =>
        f.retireLe === null && (f.expireLe === null || f.expireLe.getTime() > maintenant.getTime()),
    );
    const etatEval = evaluerEtatSentier({
      sentierId: sentier.id,
      sentier: {
        id: sentier.id,
        nom: sentier.nom,
        dansPanelPilote: true,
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
            debut: forcageActif.poseLe,
            fin: forcageActif.expireLe,
            retireLe: forcageActif.retireLe,
          }
        : undefined,
      instant: maintenant,
    });

    const debutMs = args.debutDate.getTime();
    const finMs = args.finDate.getTime();
    const prevFenetre = previsions.filter(
      (p) => p.creneau.getTime() >= debutMs && p.creneau.getTime() < finMs,
    );
    const prevActives = prevFenetre.length > 0 ? prevFenetre : previsions;
    const mesures = {
      cumulPluiesMm: pluie48h.cumulMm,
      ventKmh: maxValeurPrevisionTrail(
        prevActives.filter((p) => p.typeDonnee === TYPE_DONNEE_VENT),
        (p) => p.valeur,
      ),
      pluieMm: maxValeurPrevisionTrail(
        prevActives.filter((p) => p.typeDonnee === TYPE_DONNEE_PLUIE),
        (p) => p.valeur,
      ),
      temperatureC: maxValeurPrevisionTrail(
        prevActives.filter((p) => p.typeDonnee === TYPE_DONNEE_TEMPERATURE),
        (p) => p.valeur,
      ),
    };

    const { nbDefavorables, critereARisque } = evaluerCriteresTrailAvecMeteo(
      sentier.criteresSecurite,
      mesures,
      args.seuilVentInconfortKmh,
    );

    const vigilanceIndispo = vigZone.fraicheur.etat !== ETAT_FRAICHEUR_COURANTE;
    const meteoIndispo = fraicheurMeteo.etat !== ETAT_FRAICHEUR_COURANTE;
    const estFerme = etatEval.etat === ETAT_SENTIER_FERME;
    let verdict: NiveauVerdict = VERDICT_FAVORABLE;
    let score = scoreCandidat(args.formule, nbDefavorables);
    if (estFerme || critereARisque || vigZone.majeure) {
      verdict = VERDICT_A_RISQUE;
      score = args.formule.scoreARisque;
    } else if (
      score < SEUIL_DEFAVORABLE_SCORE ||
      nbDefavorables > 0 ||
      vigilanceIndispo ||
      meteoIndispo
    ) {
      verdict = VERDICT_DEFAVORABLE;
    }

    const criteresNonEvaluables: string[] = [];
    if (meteoIndispo) {
      criteresNonEvaluables.push('meteo');
    }
    if (vigilanceIndispo) {
      criteresNonEvaluables.push('vigilance');
    }

    candidats.push({
      id: sentier.id,
      nom: sentier.nom,
      distanceKm,
      zoneMeteo: zoneId,
      verdict,
      score,
      evaluable: !meteoIndispo || estFerme || critereARisque || nbDefavorables > 0,
      critereDefavorableEtabli: estFerme || critereARisque || nbDefavorables > 0,
      nbCriteresDefavorables: nbDefavorables,
      incomplet: meteoIndispo || vigilanceIndispo,
      criteresNonEvaluables,
      justification: [
        estFerme || critereARisque
          ? 'Sentier fermé ou à risque.'
          : nbDefavorables === 0
            ? 'Conditions météo favorables sur les critères de sécurité.'
            : `${nbDefavorables} critère(s) de sécurité défavorable(s).`,
      ],
    });
  }

  return {
    candidats,
    idsEvalues,
    idsEcartes,
    indisponibilites,
    vigilancesZones,
    datesSources,
  };
}
