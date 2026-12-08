/**
 * @pendingAudit Découpe de `comparator.engine.ts` pour respecter le plafond de
 * 300 lignes physiques, `CC <= 10` et `profondeur <= 3` (`SPEC-ARCH-07`,
 * `ADR-012`).
 *
 * Fonctions pures d'évaluation de l'activité pêche et résolution des
 * vigilances/indisponibilités pour le comparateur (`SPEC-COMP-01`..`03`).
 *
 * @packageDocumentation
 */

import {
  LIBELLES_CRITERE_PECHE,
  type CriterePeche,
} from '@meteosport/shared/constants/fishing.constants.js';
import { ACTIVITE_PECHE } from '@meteosport/shared/constants/sport.constants.js';
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from '@meteosport/shared/constants/verdict.constants.js';
import { ETAT_FRAICHEUR_COURANTE } from '@meteosport/shared/constants/weather.constants.js';
import {
  calculerScoreCandidat,
  comparerCandidats,
  creerEvaluationNonEvaluable,
  resoudreDistanceKm,
  trierCriteresUniques,
  trierTextesUniques,
  type CandidatScore,
} from './comparator-trail.helper.js';
import type {
  AlertePrioritaireComparateur,
  CandidatSpotComparateur,
  EntreeComparateur,
  EtatVigilancesComparateur,
  EvaluationActiviteComparateur,
  IndisponibiliteSecteurComparateur,
} from './comparator.types.js';

/**
 * Trie les indisponibilités de façon déterministe par secteur puis donnée.
 *
 * @param liste - Liste.
 * @returns Valeur de type `readonly IndisponibiliteSecteurComparateur[]`.
 */
export function trierIndisponibilitesComparateur(
  liste: readonly IndisponibiliteSecteurComparateur[] | undefined,
): readonly IndisponibiliteSecteurComparateur[] {
  if (!liste || liste.length === 0) {
    return Object.freeze([]);
  }
  return Object.freeze(
    [...liste]
      .sort((a, b) => {
        const cmpNom = a.secteur.nom.localeCompare(b.secteur.nom);
        return cmpNom !== 0 ? cmpNom : a.typeDonnee.localeCompare(b.typeDonnee);
      })
      .map((item) => Object.freeze({ ...item })),
  );
}

/**
 * Normalise l'état des vigilances en entrée.
 *
 * @param entree - Entree.
 * @param jour - Jour.
 * @returns Valeur de type `Readonly<EtatVigilancesComparateur>`.
 */
export function resoudreVigilancesComparateur(
  entree: EntreeComparateur,
  jour: string,
): Readonly<EtatVigilancesComparateur> {
  if (entree.vigilances) {
    return Object.freeze({
      fraicheur: Object.freeze({ ...entree.vigilances.fraicheur }),
      vigilances: Object.freeze([...entree.vigilances.vigilances]),
      message: entree.vigilances.message,
    });
  }
  return Object.freeze({
    fraicheur: Object.freeze({
      etat: ETAT_FRAICHEUR_COURANTE,
      dateDonnee: `${jour}T00:00:00.000+04:00`,
      ageMinutes: 0,
    }),
    vigilances: Object.freeze([]),
    message: null,
  });
}

/**
 * Normalise l'alerte prioritaire `R-19` en entrée.
 *
 * @param entree - Entree.
 * @param jour - Jour.
 * @returns Valeur de type `Readonly<AlertePrioritaireComparateur> | null`.
 */
export function resoudreAlerteComparateur(
  entree: EntreeComparateur,
  jour: string,
): Readonly<AlertePrioritaireComparateur> | null {
  if (entree.alertePrioritaire) {
    return Object.freeze({
      message: entree.alertePrioritaire.message,
      vigilances: Object.freeze([...entree.alertePrioritaire.vigilances]),
    });
  }
  if (entree.vigilanceMajeure === true) {
    return Object.freeze({
      message: 'Vigilance officielle majeure active sur le secteur.',
      vigilances: Object.freeze([
        Object.freeze({
          zoneId: null,
          commune: null,
          niveau: 'orange',
          phenomene: null,
          majeure: true,
          dateDonnee: `${jour}T00:00:00.000+04:00`,
        }),
      ]),
    });
  }
  return null;
}

function nommerCriteres(criteres: readonly string[]): string {
  const libelles: Readonly<Record<string, string>> = LIBELLES_CRITERE_PECHE;
  return criteres.map((c) => libelles[c] ?? c).join(', ');
}

/**
 * Évalue l'activité pêche à partir des spots du référentiel proches.
 *
 * @param args - Args.
 * @returns Valeur de type `EvaluationActiviteComparateur`.
 */
export function evaluerActivitePeche(args: {
  readonly spots: readonly CandidatSpotComparateur[];
  readonly criteresRetiresGlobaux: readonly CriterePeche[];
  readonly seuilFavorablePeche: number;
  readonly vigilanceActive: boolean;
}): EvaluationActiviteComparateur {
  const evaluables = args.spots
    .filter((s) => s.evaluable !== false)
    .map((s): CandidatScore => {
      const verdict = s.verdict ?? VERDICT_FAVORABLE;
      return {
        id: s.id,
        nom: s.nom ?? s.id,
        distanceKm: resoudreDistanceKm(s.distanceKm, s.distanceM),
        score: calculerScoreCandidat(s.score, verdict, s.nbCriteresDefavorables),
        verdict,
        incomplet: s.incomplet === true,
        critereDefavorableEtabli: s.critereDefavorableEtabli === true,
        criteresNonEvaluables: s.criteresNonEvaluables ?? [],
        criteresRetires: s.criteresRetires ?? [],
      };
    })
    .sort(comparerCandidats);

  const criteresRetires = trierCriteresUniques([
    ...args.criteresRetiresGlobaux,
    ...args.spots.flatMap((s) => s.criteresRetires ?? []),
  ]);
  const criteresNonEvaluables = trierTextesUniques(
    args.spots.flatMap((s) => s.criteresNonEvaluables ?? []),
  );

  const meilleur = evaluables[0];
  if (!meilleur) {
    return creerEvaluationNonEvaluable({
      activite: ACTIVITE_PECHE,
      motif: 'Évaluation pêche impossible : aucune source exploitable.',
      criteresRetires,
      criteresNonEvaluables,
    });
  }

  const defavorableSurDonnees =
    meilleur.score < args.seuilFavorablePeche ||
    (meilleur.verdict === VERDICT_DEFAVORABLE &&
      (meilleur.critereDefavorableEtabli || !meilleur.incomplet));

  const incomplet =
    evaluables.some((c) => c.incomplet || c.criteresNonEvaluables.length > 0) ||
    criteresNonEvaluables.length > 0;

  let verdict: NiveauVerdict = VERDICT_FAVORABLE;
  if (defavorableSurDonnees) {
    verdict = VERDICT_DEFAVORABLE;
  } else if (args.vigilanceActive) {
    verdict = VERDICT_A_RISQUE;
  }

  const justification = [
    `Score pêche ${Math.round(meilleur.score)}/100 sur ${evaluables.length} spot(s) proche(s).`,
    ...(criteresRetires.length > 0
      ? [`Critère(s) retiré(s) faute de source gratuite : ${nommerCriteres(criteresRetires)}.`]
      : []),
    ...(criteresNonEvaluables.length > 0
      ? [`Critère(s) non évaluable(s) : ${nommerCriteres(criteresNonEvaluables)}.`]
      : []),
  ];

  return Object.freeze({
    activite: ACTIVITE_PECHE,
    evaluable: true,
    score: meilleur.score,
    verdict,
    incomplet,
    defavorableEtabli: defavorableSurDonnees,
    meilleurCandidat: null,
    justification: Object.freeze(justification),
    criteresRetires,
    criteresNonEvaluables,
  });
}
