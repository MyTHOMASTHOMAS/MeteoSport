/**
 * @fileExemption Sous-module de mapping résultats [SHD-SCH-007] à 319 lignes
 * après formatage Prettier pour conserver les mappers de calcul et verdict groupés.
 * @pendingAudit Sous-module extrait de `trail-itinerary-mapper.helper.ts`
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes) : conversion des
 * résultats de calcul et du verdict (`SHD-SCH-007`).
 *
 * @packageDocumentation
 */
import {
  ALLURE_RANDONNEE,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  type SensPassage,
} from '@meteosport/shared/constants/trail.constants.js';
import {
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
  NIVEAUX_VERDICT,
  PORTEE_CRITERE_SENTIER,
  PORTEE_CRITERE_ZONE,
  VERDICT_A_RISQUE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from '@meteosport/shared/constants/verdict.constants.js';
import {
  NATURE_DATE_PRODUCTEUR,
  NIVEAUX_VIGILANCE,
  TYPE_DONNEE_ENSOLEILLEMENT,
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_RAFALES,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_VENT,
  TYPES_DONNEE_METEO,
  VIGILANCE_ROUGE,
  type NiveauVigilance,
  type TypeDonneeMeteo,
} from '@meteosport/shared/constants/weather.constants.js';
import {
  AVERTISSEMENT_POINTS_EAU,
  MENTION_INDICATIF_NON_CALIBRE,
  MENTION_VERDICT_INCOMPLET,
} from '@meteosport/shared/schemas/assessment.schema.js';
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_INCONNU,
} from '@meteosport/shared/constants/trail.constants.js';
import type {
  CritereVerdict,
  ResultatsCalcul,
  Verdict,
} from '@meteosport/shared/types/assessment.types.js';
import type { DateDonnee } from '@meteosport/shared/types/common.types.js';
import type { SentierItineraire } from '@meteosport/shared/types/itinerary.types.js';
import type { PointEau } from '@meteosport/shared/types/referential.types.js';
import type { IndisponibiliteSecteur } from '@meteosport/shared/types/weather.types.js';

import type { PointEauStocke } from '../../types/referential-repository.types.js';
import type { ResultatEvaluationItineraire } from '../calc/itinerary-assessment.service.js';
import { formaterIsoReunion } from '../../utils/reunion-datetime.utils.js';
import { formaterValeurObservee } from '../../domain/explanation/index.js';

const TYPES_DONNEE_SET: ReadonlySet<string> = new Set(TYPES_DONNEE_METEO);
const NIVEAUX_VERDICT_SET: ReadonlySet<string> = new Set(NIVEAUX_VERDICT);

function normaliserSens(sens: string | undefined): SensPassage {
  return sens === SENS_PASSAGE_RETOUR ? SENS_PASSAGE_RETOUR : SENS_PASSAGE_ALLER;
}

function normaliserNiveauVerdict(valeur: string | undefined): NiveauVerdict {
  if (valeur !== undefined && NIVEAUX_VERDICT_SET.has(valeur)) {
    return valeur as NiveauVerdict;
  }
  return VERDICT_FAVORABLE;
}

function normaliserTypeDonnee(valeur: string | undefined): TypeDonneeMeteo {
  if (valeur !== undefined && TYPES_DONNEE_SET.has(valeur)) {
    return valeur as TypeDonneeMeteo;
  }
  const t = (valeur ?? '').toLowerCase();
  if (t.includes('pluie')) return TYPE_DONNEE_PLUIE;
  if (t.includes('rafale')) return TYPE_DONNEE_RAFALES;
  if (t.includes('vent')) return TYPE_DONNEE_VENT;
  if (t.includes('uv') || t.includes('ensoleil')) {
    return TYPE_DONNEE_ENSOLEILLEMENT;
  }
  return TYPE_DONNEE_TEMPERATURE;
}

/** @complexityExemption Mapping complet du verdict et des alertes/statuts de sécurité */
function mapperVerdict(
  evaluation: ResultatEvaluationItineraire,
  options: OptionsMapperResultatsCalcul,
  nommer: (zone: string) => string,
): Verdict {
  const { heureDepartIso, sentiersItineraire = [] } = options;
  const isMixteHorsPanel = options.estMixteHorsPanel;
  const v = evaluation.resultats.verdict;
  const criteres: CritereVerdict[] = v.criteres.map((c) => {
    const issue =
      c.issue === ISSUE_REGLE_NON_EVALUABLE ? ISSUE_REGLE_NON_EVALUABLE : ISSUE_REGLE_DECLENCHEE;
    const portee = c.sentier ? PORTEE_CRITERE_SENTIER : PORTEE_CRITERE_ZONE;
    return {
      code: c.donnee ?? c.libelle,
      libelle: c.libelle,
      issue,
      gravite: normaliserNiveauVerdict(c.niveau),
      portee,
      zoneId: c.zone ?? null,
      nomZone:
        typeof c['nomZone'] === 'string' ? nommer(c['nomZone']) : c.zone ? nommer(c.zone) : null,
      sentierId: c.sentier ?? null,
      commune: c.commune ?? null,
      heurePassage: c.heurePassage ?? null,
      sens: c.sens ? normaliserSens(c.sens) : null,
      valeur:
        c.valeurObservee !== undefined ? formaterValeurObservee(c.donnee, c.valeurObservee) : null,
      reference: c.motif ?? null,
    };
  });

  const aSentierBloquant = sentiersItineraire.some(
    (s) => s.etat.etat === ETAT_SENTIER_DESACTIVE || s.etat.etat === ETAT_SENTIER_FERME,
  );
  const aSentierInconnu = sentiersItineraire.some(
    (s) => s.etat.etat === ETAT_SENTIER_INCONNU || s.etat.reglesNonEvaluables.length > 0,
  );
  for (const s of sentiersItineraire) {
    for (const r of s.etat.reglesDeclenchees) {
      criteres.push({
        code: r.code,
        libelle: r.libelle,
        issue: ISSUE_REGLE_DECLENCHEE,
        gravite: VERDICT_A_RISQUE,
        portee: PORTEE_CRITERE_SENTIER,
        zoneId: null,
        nomZone: null,
        sentierId: s.id,
        commune: null,
        heurePassage: r.heurePassage,
        sens: r.sens,
        valeur: null,
        reference: s.nom,
      });
    }
  }

  const aNonEvaluable = criteres.some((c) => c.issue === ISSUE_REGLE_NON_EVALUABLE);
  const incomplet = v.verdictIncomplet || aNonEvaluable || aSentierInconnu;
  const indicatifNonCalibre = isMixteHorsPanel || v.mentionIndicatif !== null;
  const alerteBrute = v.alertePrioritaire ?? v.alertes[0] ?? null;
  const vigStockee = evaluation.etatZones?.vigilances?.find(
    (vig) =>
      vig.niveau === (alerteBrute?.niveau ?? vig.niveau) &&
      (!alerteBrute?.commune || vig.zoneId === alerteBrute.commune),
  );
  const dateVigIso = vigStockee?.majLe ? formaterIsoReunion(vigStockee.majLe) : heureDepartIso;
  const niveauAlerte = NIVEAUX_VIGILANCE.includes(alerteBrute?.niveau as NiveauVigilance)
    ? (alerteBrute?.niveau as NiveauVigilance)
    : VIGILANCE_ROUGE;
  const alertePrioritaire = alerteBrute
    ? {
        message: alerteBrute.libelle,
        vigilances: [
          {
            zoneId: vigStockee?.zoneId ?? null,
            commune: alerteBrute.commune ?? null,
            niveau: niveauAlerte,
            phenomene:
              (vigStockee as { readonly phenomene?: string | null } | undefined)?.phenomene ?? null,
            majeure: true,
            dateDonnee: {
              date: dateVigIso,
              nature: NATURE_DATE_PRODUCTEUR,
            },
          },
        ],
      }
    : null;

  let valeur = normaliserNiveauVerdict(v.verdict);
  if (aSentierBloquant || alertePrioritaire !== null) {
    valeur = VERDICT_A_RISQUE;
  }

  return {
    valeur,
    criteres,
    incomplet,
    mentionIncomplet: incomplet ? MENTION_VERDICT_INCOMPLET : null,
    indicatifNonCalibre,
    mentionIndicatif: indicatifNonCalibre ? MENTION_INDICATIF_NON_CALIBRE : null,
    alertePrioritaire,
  };
}

/** Options de conversion des résultats de calcul (`SHD-SCH-007`). */
export interface OptionsMapperResultatsCalcul {
  readonly heureDepartIso: string;
  readonly pointsEauStockes: readonly PointEauStocke[];
  readonly estMixteHorsPanel: boolean;
  readonly sentiersItineraire?: readonly SentierItineraire[];
  readonly indisponibilites?: readonly IndisponibiliteSecteur[];
  readonly messagePointsEau?: string | null;
  /** Noms lisibles des zones météo, par identifiant. */
  readonly nomsZone?: ReadonlyMap<string, string>;
}

/**
 * Convertit `ResultatEvaluationItineraire` en `ResultatsCalcul` (`SHD-SCH-007`).
 *
 * @param evaluation - Résultat du service d'évaluation.
 * @param options - Contexte de conversion (heure, points d'eau, sentiers).
 * @returns Les résultats de calcul conformes à `schemaResultatsCalcul`.
 */
export function mapperResultatsCalcul(
  evaluation: ResultatEvaluationItineraire,
  options: OptionsMapperResultatsCalcul,
): ResultatsCalcul {
  const { heureDepartIso, pointsEauStockes, sentiersItineraire = [] } = options;
  const { niveau, tempsParcours, heuresPassage, quantites, equipement, pointsEau, explication } =
    evaluation.resultats;

  const nommer = (zone: string): string => options.nomsZone?.get(zone) ?? zone;
  const sourceEauDisponible = !(pointsEau?.sourceIndisponible ?? false);
  const idsRetenus = new Set((pointsEau?.pointsEau ?? []).map((pt) => pt.identifiant));
  const pointsMap: PointEau[] = sourceEauDisponible
    ? pointsEauStockes
        .filter((pe) => idsRetenus.has(pe.id))
        .map((pe) => ({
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
        }))
    : [];

  return {
    temps: {
      heureDepart: heureDepartIso,
      dureeTotaleMinutes:
        tempsParcours?.dureeTotaleMinutes ?? tempsParcours?.tempsTotalMinutes ?? null,
      heureArriveeEstimee: heuresPassage?.heureArrivee ?? null,
      allure: tempsParcours?.modeAllure === 'trail' ? 'trail' : ALLURE_RANDONNEE,
      niveau: {
        code: niveau.identifiantPalier,
        libelle: niveau.niveau,
        parDefaut: niveau.estDefautVma,
      },
      arriveeApresMinuit: heuresPassage?.apresMinuit ?? null,
      arriveeApresCoucherSoleil: heuresPassage?.apresCoucherSoleil ?? null,
    },
    quantites: {
      eauLitres: quantites.eauLitres,
      energieKcal: quantites.caloriesKcal,
      correctionChaleurAppliquee: !quantites.estMinimumEau,
      zonesSansTemperature: (quantites.zonesSansTemperature ?? []).map(nommer),
    },
    equipement: {
      elements: equipement.equipements
        .filter((el) => el.motifs.length > 0)
        .map((el) => ({
          code: el.nom,
          libelle: el.libelle ?? el.nom,
          motifs: el.motifs.map((m) => ({
            condition: normaliserTypeDonnee(m.condition ?? m.libelleCondition),
            zoneId: m.zone ?? 'zone-inconnue',
            nomZone: nommer(m.zone ?? 'zone-inconnue'),
            heurePassage: m.heurePassage ?? heureDepartIso,
            sens: normaliserSens(m.sens),
          })),
        })),
      zonesSansPrevision: (equipement.zonesSansPrevision ?? []).map(nommer),
    },
    pointsEau: {
      sourceDisponible: sourceEauDisponible,
      points: pointsMap,
      // Source périmée : la dernière date connue reste donnée (R-07).
      dateSource: dateProducteur(pointsMap[0]?.sourceMajLe ?? pointsEau?.dateDerniereMiseAJour),
      avertissement: AVERTISSEMENT_POINTS_EAU,
      message:
        pointsMap.length === 0
          ? (options.messagePointsEau ??
            pointsEau?.messageAbsence ??
            pointsEau?.message ??
            "Aucun point d'eau disponible sur ce parcours.")
          : null,
    },
    verdict: mapperVerdict(evaluation, options, nommer),
    explicationVerdict: {
      texte: [
        explication.texte,
        ...sentiersItineraire.flatMap((s) => [
          ...(s.etat.etat === 'ferme' || s.etat.etat === 'desactive'
            ? [`${s.nom} : ${s.etat.libelle}`]
            : []),
          ...s.etat.reglesDeclenchees.map(
            (r: { readonly libelle: string }) => `${s.nom} : ${r.libelle}`,
          ),
        ]),
      ]
        .filter(Boolean)
        .join(' — '),
      estGenereParIA: explication.estGenereParIA,
    },
    explicationTrajetConseille: null,
    valeursParDefaut: [...(quantites.valeursParDefaut ?? [])],
    indisponibilites: [...(options.indisponibilites ?? [])],
  };
}

/**
 * Date du producteur, ou `null` sans date.
 *
 * @param date - Date ISO éventuelle.
 * @returns La date datée par le producteur, ou `null`.
 */
function dateProducteur(date: string | undefined): DateDonnee | null {
  return date ? { date, nature: NATURE_DATE_PRODUCTEUR } : null;
}
