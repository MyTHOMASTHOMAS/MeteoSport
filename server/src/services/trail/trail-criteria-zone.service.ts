/**
 * @pendingAudit Sous-module extrait des services trail (`SRV-SVC-027..029`)
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes par fichier) : résolution de
 * la météo horaire des zones spécifiques déclarées sur les critères de sécurité
 * lorsque leur zone diffère de celle du passage.
 *
 * @packageDocumentation
 */
import {
  calculerMeteoAuPassage,
  periodeCumulCritere,
  type MeteoPartiePassage,
} from '../../domain/meteo/index.js';
import type { PassageTrajet } from '../../domain/trail/index.js';
import type { CritereSecuriteStocke } from '../../types/referential-repository.types.js';
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import type { PassageMeteoEvalue } from '../calc/itinerary-assessment.service.js';
import { grouperPrevisionsParCreneau } from '../meteo/weather-read-format.service.js';

const MS_PAR_HEURE = 3_600_000;
const DEFAUT_AGE_MAX_PREV_CRITERE_H = 6;

function zonesCriteresDistinctes(
  criteres: readonly CritereSecuriteStocke[],
  zoneSentier: string | undefined,
): string[] {
  const zones = new Set<string>();
  for (const critere of criteres) {
    const cond = critere.condition as Readonly<Record<string, unknown>> | null;
    if (
      !critere.isValideRecette ||
      !critere.zoneId ||
      critere.zoneId === zoneSentier ||
      !cond ||
      typeof cond !== 'object' ||
      periodeCumulCritere(cond) !== null
    ) {
      continue;
    }
    zones.add(critere.zoneId);
  }
  return [...zones];
}

function convertirPartieEvaluee(
  brut: MeteoPartiePassage | readonly MeteoPartiePassage[],
): PassageMeteoEvalue | undefined {
  const partie = Array.isArray(brut)
    ? (brut[0] as MeteoPartiePassage | undefined)
    : (brut as MeteoPartiePassage);
  if (!partie) {
    return undefined;
  }
  return Object.freeze({
    ...partie,
    heurePassageDebut: partie.debutIso,
    heurePassageFin: partie.finIso,
    estObservation: false as const,
  });
}

async function remplirMeteoZone(params: {
  readonly zoneId: string;
  readonly lirePrevisions: NonNullable<DepotMeteo['lirePrevisions']>;
  readonly passagesAvecMeteo: readonly {
    readonly passage: PassageTrajet;
    readonly meteo: PassageMeteoEvalue | undefined;
  }[];
  readonly depuis: Date;
  readonly jusqua: Date;
  readonly maintenant: Date;
  readonly res: Map<string, PassageMeteoEvalue>;
}): Promise<void> {
  const lignes = await params.lirePrevisions(params.zoneId, {
    depuis: params.depuis,
    jusqua: params.jusqua,
  });
  const { heures, derniereMaj } = grouperPrevisionsParCreneau(lignes);
  const previsionsParZone = {
    [params.zoneId]: {
      zoneId: params.zoneId,
      nomZone: params.zoneId,
      dateMiseAJour: derniereMaj ? derniereMaj.toISOString() : null,
      ageMaxHeures: DEFAUT_AGE_MAX_PREV_CRITERE_H,
      previsionsHoraires: heures,
    },
  };
  for (const item of params.passagesAvecMeteo) {
    const debut = item.meteo?.heurePassageDebut;
    if (!debut) continue;
    const fin = item.meteo?.heurePassageFin ?? debut;
    const finEffective =
      Date.parse(fin) === Date.parse(debut)
        ? new Date(Date.parse(debut) + 1000).toISOString()
        : fin;
    const brut = calculerMeteoAuPassage({
      zoneId: params.zoneId,
      tronconId: `${item.passage.sentierId}:${params.zoneId}`,
      sens: item.passage.sens,
      previsionsParZone,
      heurePassageDebut: debut,
      heurePassageFin: finEffective,
      longueurKm: item.passage.longueurM / 1000,
      instant: params.maintenant.toISOString(),
      ageMaxHeures: DEFAUT_AGE_MAX_PREV_CRITERE_H,
    });
    const evaluee = convertirPartieEvaluee(brut);
    if (evaluee) {
      params.res.set(`${params.zoneId}::${debut}`, evaluee);
    }
  }
}

/**
 * Charge la météo horaire des zones spécifiques déclarées sur les critères
 * horaires d'un sentier lorsque leur zone diffère de celle du passage.
 *
 * @param params - Critères, passages évalués, dépôt météo et horloge.
 * @returns Météo évaluée indexée par `${zoneId}::${heurePassageDebut}`.
 */
export async function chargerMeteoZonesCriteres(params: {
  readonly criteres: readonly CritereSecuriteStocke[];
  readonly passagesAvecMeteo: readonly {
    readonly passage: PassageTrajet;
    readonly meteo: PassageMeteoEvalue | undefined;
  }[];
  readonly depotMeteo: Partial<Pick<DepotMeteo, 'lirePrevisions'>>;
  readonly zoneSentier: string | undefined;
  readonly maintenant: Date;
}): Promise<ReadonlyMap<string, PassageMeteoEvalue>> {
  const res = new Map<string, PassageMeteoEvalue>();
  const zones = zonesCriteresDistinctes(params.criteres, params.zoneSentier);
  const lirePrevisions = params.depotMeteo.lirePrevisions;
  if (zones.length === 0 || !lirePrevisions) {
    return res;
  }
  const debuts = params.passagesAvecMeteo
    .map((p) => p.meteo?.heurePassageDebut)
    .filter((d): d is string => typeof d === 'string');
  if (debuts.length === 0) {
    return res;
  }
  const minMs = Math.min(...debuts.map((d) => Date.parse(d)));
  const maxMs = Math.max(
    ...params.passagesAvecMeteo.map((p) =>
      Date.parse(p.meteo?.heurePassageFin ?? p.meteo?.heurePassageDebut ?? ''),
    ),
  );
  const depuis = new Date(minMs - MS_PAR_HEURE);
  const jusqua = new Date(maxMs + MS_PAR_HEURE);
  for (const zoneId of zones) {
    await remplirMeteoZone({
      zoneId,
      lirePrevisions,
      passagesAvecMeteo: params.passagesAvecMeteo,
      depuis,
      jusqua,
      maintenant: params.maintenant,
      res,
    });
  }
  return res;
}

/**
 * Associe à un passage la météo de la zone spécifique du critère si disponible.
 *
 * @param critere - Critère de sécurité en cours d'évaluation.
 * @param item - Passage et sa météo sur le sentier.
 * @param meteoZonesDistinctes - Index `zoneId::heurePassageDebut` optionnel.
 * @returns Couple passage/météo à évaluer.
 */
export function resoudreItemMeteoZone(
  critere: CritereSecuriteStocke,
  item: {
    readonly passage: PassageTrajet;
    readonly meteo: PassageMeteoEvalue | undefined;
  },
  meteoZonesDistinctes?: ReadonlyMap<string, PassageMeteoEvalue>,
): {
  readonly passage: PassageTrajet;
  readonly meteo: PassageMeteoEvalue | undefined;
} {
  const debut = item.meteo?.heurePassageDebut;
  const cle = critere.zoneId && debut ? `${critere.zoneId}::${debut}` : '';
  const meteoZone = cle ? meteoZonesDistinctes?.get(cle) : undefined;
  return meteoZone ? { passage: item.passage, meteo: meteoZone } : item;
}
