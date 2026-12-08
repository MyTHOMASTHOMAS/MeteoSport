/**
 * @pendingAudit Découpe de `spot-scoring.engine.ts` pour respecter le plafond
 * de 300 lignes physiques et la complexité cyclomatique (`SPEC-ARCH-07`,
 * `ADR-012`) : évaluation unitaire des critères `REQ-024` et de la vigilance
 * `R-19`.
 *
 * @packageDocumentation
 */

import {
  CRITERE_CLARTE,
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_PLUIE,
  CRITERE_SOLUNAIRE,
  CRITERE_VENT,
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_INDISPONIBLE,
  STATUT_CRITERE_RETIRE,
  LIBELLES_CRITERE_PECHE,
  type CriterePeche,
} from '@meteosport/shared/constants/fishing.constants.js';
import { ETAT_FRAICHEUR_COURANTE } from '@meteosport/shared/constants/weather.constants.js';
import { formaterMesureAffichage } from '@meteosport/shared/utils/display-rounding.utils.js';
import type {
  BAREME_PECHE_DEFAUT,
  DonneesSpotPeche,
  EvaluationCritereSpot,
  SpotPecheEntree,
} from './spot-scoring.types.js';
import { estimerClariteEau, type ResultatClariteEau } from './water-clarity.engine.js';

function estSourceFraiche(etat: string | null | undefined): boolean {
  return etat === undefined || etat === null || etat === ETAT_FRAICHEUR_COURANTE;
}

function critereRetire(critere: CriterePeche, isEstimation: boolean): EvaluationCritereSpot {
  return Object.freeze({
    critere,
    statut: STATUT_CRITERE_RETIRE,
    favorable: null,
    valeur: null,
    estimation: isEstimation,
    explication: `${LIBELLES_CRITERE_PECHE[critere]} : critère retiré du calcul faute de source gratuite.`,
    dateDonnee: null,
    scoreNormalise: null,
  });
}

function critereIndisponible(
  critere: CriterePeche,
  dateDonnee: string | null,
  isEstimation: boolean,
): EvaluationCritereSpot {
  return Object.freeze({
    critere,
    statut: STATUT_CRITERE_INDISPONIBLE,
    favorable: null,
    valeur: null,
    estimation: isEstimation,
    explication: `${LIBELLES_CRITERE_PECHE[critere]} : critère provisoirement écarté, donnée indisponible ou périmée.`,
    dateDonnee,
    scoreNormalise: null,
  });
}

function evaluerVent(
  donnees: Readonly<DonneesSpotPeche>,
  bareme: typeof BAREME_PECHE_DEFAUT,
): EvaluationCritereSpot {
  const dateMaj = donnees.dateMiseAJourVent ?? null;
  if (
    !estSourceFraiche(donnees.ventEtat) ||
    typeof donnees.ventKmH !== 'number' ||
    !Number.isFinite(donnees.ventKmH)
  ) {
    return critereIndisponible(CRITERE_VENT, dateMaj, false);
  }
  const v = donnees.ventKmH;
  const maxFav = bareme.vent.favorableMaxKmH;
  const minDef = bareme.vent.defavorableMinKmH;
  if (v <= maxFav) {
    const score = Number((100 - (v / Math.max(1, maxFav)) * 20).toFixed(2));
    return Object.freeze({
      critere: CRITERE_VENT,
      statut: STATUT_CRITERE_EVALUE,
      favorable: true,
      valeur: `${formaterMesureAffichage(v)} km/h`,
      estimation: false,
      explication: `Vent favorable (${formaterMesureAffichage(v)} km/h <= ${formaterMesureAffichage(maxFav)} km/h).`,
      dateDonnee: dateMaj,
      scoreNormalise: score,
    });
  }
  const ratio = v >= minDef ? 0 : 1 - (v - maxFav) / Math.max(1, minDef - maxFav);
  return Object.freeze({
    critere: CRITERE_VENT,
    statut: STATUT_CRITERE_EVALUE,
    favorable: false,
    valeur: `${formaterMesureAffichage(v)} km/h`,
    estimation: false,
    explication: `Vent défavorable (${formaterMesureAffichage(v)} km/h > ${formaterMesureAffichage(maxFav)} km/h).`,
    dateDonnee: dateMaj,
    scoreNormalise: Number((ratio * 40).toFixed(2)),
  });
}

function evaluerHoule(
  donnees: Readonly<DonneesSpotPeche>,
  bareme: typeof BAREME_PECHE_DEFAUT,
): EvaluationCritereSpot {
  const dateMaj = donnees.dateMiseAJourHoule ?? null;
  if (
    !estSourceFraiche(donnees.houleEtat) ||
    typeof donnees.houleM !== 'number' ||
    !Number.isFinite(donnees.houleM)
  ) {
    return critereIndisponible(CRITERE_HOULE, dateMaj, false);
  }
  const h = donnees.houleM;
  const maxFav = bareme.houle.favorableMaxM;
  const favorable = h <= maxFav;
  const score = favorable ? Number((100 - (h / Math.max(0.1, maxFav)) * 20).toFixed(2)) : 0;
  return Object.freeze({
    critere: CRITERE_HOULE,
    statut: STATUT_CRITERE_EVALUE,
    favorable,
    valeur: `${formaterMesureAffichage(h)} m`,
    estimation: false,
    explication: favorable
      ? `Houle favorable (${formaterMesureAffichage(h)} m <= ${formaterMesureAffichage(maxFav)} m).`
      : `Houle défavorable (${formaterMesureAffichage(h)} m > ${formaterMesureAffichage(maxFav)} m).`,
    dateDonnee: dateMaj,
    scoreNormalise: score,
  });
}

function evaluerMaree(
  donnees: Readonly<DonneesSpotPeche>,
  bareme: typeof BAREME_PECHE_DEFAUT,
): EvaluationCritereSpot {
  const dateMaj = donnees.dateMiseAJourMaree ?? null;
  if (
    !estSourceFraiche(donnees.mareeEtat) ||
    typeof donnees.mareeTendance !== 'string' ||
    donnees.mareeTendance.trim() === ''
  ) {
    return critereIndisponible(CRITERE_MAREE, dateMaj, true);
  }
  const tendance = donnees.mareeTendance.trim();
  const favorable = bareme.maree.tendancesFavorables.includes(tendance);
  const score = favorable ? 100 : tendance === 'etale' ? 50 : 0;
  return Object.freeze({
    critere: CRITERE_MAREE,
    statut: STATUT_CRITERE_EVALUE,
    favorable,
    valeur: `${tendance} (estimation)`,
    estimation: true,
    explication: favorable
      ? `Marée favorable (${tendance}, estimation).`
      : `Marée défavorable (${tendance}, estimation).`,
    dateDonnee: dateMaj,
    scoreNormalise: score,
  });
}

function evaluerSolunaire(
  donnees: Readonly<DonneesSpotPeche>,
  bareme: typeof BAREME_PECHE_DEFAUT,
): EvaluationCritereSpot {
  const dateMaj = donnees.dateMiseAJourSolunaire ?? null;
  if (
    !estSourceFraiche(donnees.solunaireEtat) ||
    typeof donnees.solunaireCoefficient !== 'number' ||
    !Number.isFinite(donnees.solunaireCoefficient)
  ) {
    return critereIndisponible(CRITERE_SOLUNAIRE, dateMaj, true);
  }
  const coef = donnees.solunaireCoefficient;
  const minFav = bareme.solunaire.coefficientMinFavorable;
  const favorable = coef >= minFav;
  const score = favorable
    ? Number(Math.min(100, 60 + (coef / 100) * 40).toFixed(2))
    : Number(Math.max(0, (coef / Math.max(1, minFav)) * 50).toFixed(2));
  return Object.freeze({
    critere: CRITERE_SOLUNAIRE,
    statut: STATUT_CRITERE_EVALUE,
    favorable,
    valeur: `indice ${coef}`,
    estimation: true,
    explication: favorable
      ? `Activité solunaire favorable (indice ${coef} >= ${minFav}).`
      : `Activité solunaire défavorable (indice ${coef} < ${minFav}).`,
    dateDonnee: dateMaj,
    scoreNormalise: score,
  });
}

function evaluerPluie(
  donnees: Readonly<DonneesSpotPeche>,
  bareme: typeof BAREME_PECHE_DEFAUT,
): EvaluationCritereSpot {
  const dateMaj = donnees.dateMiseAJourPluie ?? null;
  if (
    !estSourceFraiche(donnees.pluieEtat) ||
    typeof donnees.pluieMmH !== 'number' ||
    !Number.isFinite(donnees.pluieMmH)
  ) {
    return critereIndisponible(CRITERE_PLUIE, dateMaj, false);
  }
  const p = donnees.pluieMmH;
  const maxFav = bareme.pluie.favorableMaxMmH;
  const favorable = p <= maxFav;
  const score = favorable ? Number((100 - (p / Math.max(0.1, maxFav)) * 20).toFixed(2)) : 0;
  return Object.freeze({
    critere: CRITERE_PLUIE,
    statut: STATUT_CRITERE_EVALUE,
    favorable,
    valeur: `${formaterMesureAffichage(p)} mm/h`,
    estimation: false,
    explication: favorable
      ? `Pluie favorable (${formaterMesureAffichage(p)} mm/h <= ${formaterMesureAffichage(maxFav)} mm/h).`
      : `Pluie défavorable (${formaterMesureAffichage(p)} mm/h > ${formaterMesureAffichage(maxFav)} mm/h).`,
    dateDonnee: dateMaj,
    scoreNormalise: score,
  });
}

/**
 * Évalue les six critères `REQ-024` d'un spot en distinguant retrait faute de
 * source gratuite (`retire_sans_source`) et indisponibilité provisoire (`R-07`).
 *
 * @param spot - Spot.
 * @param bareme - Bareme.
 * @param retires - Retires.
 * @param heureReference - Heure reference.
 * @returns Valeur de type `{ readonly criteres: readonly EvaluationCritereSpot[]; readonly clarite: ResultatClariteEau; }`.
 */
export function evaluerCriteresSpot(
  spot: Readonly<SpotPecheEntree>,
  bareme: typeof BAREME_PECHE_DEFAUT,
  retires: ReadonlySet<CriterePeche>,
  heureReference: string | null,
): {
  readonly criteres: readonly EvaluationCritereSpot[];
  readonly clarite: ResultatClariteEau;
} {
  const donnees = spot.donnees ?? {};
  const clarite = estimerClariteEau({
    secteurPluie: spot.secteurPluie,
    cumulPluie48hMm: donnees.cumulPluie48hMm,
    dateMiseAJour: donnees.dateMiseAJourCumulPluie,
    etatSource: donnees.cumulPluieEtat,
    bareme: bareme.clarte,
    heureReference,
  });

  const evalClarte: EvaluationCritereSpot = retires.has(CRITERE_CLARTE)
    ? critereRetire(CRITERE_CLARTE, true)
    : !clarite.disponible
      ? critereIndisponible(CRITERE_CLARTE, clarite.dateMiseAJour, true)
      : Object.freeze({
          critere: CRITERE_CLARTE,
          statut: STATUT_CRITERE_EVALUE,
          favorable: clarite.favorable,
          valeur: clarite.valeur,
          estimation: true,
          explication: clarite.explication,
          dateDonnee: clarite.dateMiseAJour,
          scoreNormalise: clarite.scoreNormalise,
        });

  const criteres: readonly EvaluationCritereSpot[] = Object.freeze([
    retires.has(CRITERE_VENT) ? critereRetire(CRITERE_VENT, false) : evaluerVent(donnees, bareme),
    retires.has(CRITERE_HOULE)
      ? critereRetire(CRITERE_HOULE, false)
      : evaluerHoule(donnees, bareme),
    retires.has(CRITERE_MAREE) ? critereRetire(CRITERE_MAREE, true) : evaluerMaree(donnees, bareme),
    retires.has(CRITERE_SOLUNAIRE)
      ? critereRetire(CRITERE_SOLUNAIRE, true)
      : evaluerSolunaire(donnees, bareme),
    retires.has(CRITERE_PLUIE)
      ? critereRetire(CRITERE_PLUIE, false)
      : evaluerPluie(donnees, bareme),
    evalClarte,
  ]);
  return { criteres, clarite };
}
