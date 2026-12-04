/**
 * [SRV-DOM-033] Temps de parcours et heures de passage par tronçon, aller
 * et retour (`SPEC-CALC-01`, `R-05`, `R-17`, `ADR-008`).
 *
 * Effort équivalent (distance + D+ converti, D- selon la règle injectée) ;
 * allure = % VMA selon le palier, ou allure figée de la table de test.
 * Aucune altitude inventée (cas limite 5). Horloge et coefficients injectés.
 *
 * @packageDocumentation
 */
import type {
  ContexteCalcul,
  ParametresCalcul,
  ResultatHeuresPassage,
  ResultatTempsParcours,
  TempsParTroncon,
  TronconCalcul,
} from "./calculation-context.types.js";
import {
  coefficientDeniveleNegatif,
  coefficientDenivelePositif,
  distanceEffortKm,
  minutesDepuisEffort,
  profilEstDefautVma,
  resoudreAllure,
} from "./travel-time-allure.helper.js";
import { cumulerPassages } from "./travel-time-passage.helper.js";

/** Motif signalé quand les altitudes manquent. */
const MOTIF_ALTITUDE_MANQUANTE =
  "altitude manquante : temps non calculable (aucune altitude inventée)";

/**
 * Indique si un tronçon a des altitudes exploitables.
 *
 * @param troncon - Tronçon candidat.
 * @returns `false` si `altitudes` est `null` / absent / vide, ou si un
 *   sommet a une altitude non numérique (`cas limite 5`, filet défensif).
 */
function hasAltitudes(troncon: Readonly<TronconCalcul>): boolean {
  if (troncon.altitudes === null || troncon.altitudes === undefined) {
    return false;
  }
  if (troncon.altitudes.length === 0) {
    return false;
  }
  return troncon.altitudes.every(
    (altitude) => typeof altitude === "number" && Number.isFinite(altitude),
  );
}

/**
 * Lit la VMA du profil (saisi ou effectif).
 *
 * @param profil - Profil du contexte.
 * @returns VMA finie, ou `null`.
 */
function lireVma(profil: ContexteCalcul["profil"]): number | null {
  if (
    profil !== undefined &&
    typeof profil.vma === "number" &&
    Number.isFinite(profil.vma)
  ) {
    return profil.vma;
  }
  return null;
}

/** Paramètres numériques du calcul d'un tronçon. */
interface ParamsEffortTroncon {
  readonly allureKmH: number;
  readonly coeffPos: number;
  readonly coeffNeg: number;
  /** Garantit un temps strictement positif. */
  readonly garantitPlancher: boolean;
}

/**
 * Estime le temps d'un tronçon ; `null` si altitude absente.
 *
 * @param troncon - Tronçon.
 * @param params - Allure, coefficients et plancher.
 * @returns Entrée de résultat.
 */
function estimerTroncon(
  troncon: Readonly<TronconCalcul>,
  params: Readonly<ParamsEffortTroncon>,
): TempsParTroncon {
  if (!hasAltitudes(troncon)) {
    return Object.freeze({
      identifiant: troncon.identifiant,
      tempsMinutes: null,
      motifNonCalculable: MOTIF_ALTITUDE_MANQUANTE,
      sens: troncon.sens,
    });
  }
  const longueur =
    typeof troncon.longueurKm === "number" &&
    Number.isFinite(troncon.longueurKm)
      ? troncon.longueurKm
      : 0;
  const dPlus =
    typeof troncon.denivelePositifM === "number" &&
    Number.isFinite(troncon.denivelePositifM)
      ? troncon.denivelePositifM
      : 0;
  const dMoins =
    typeof troncon.deniveleNegatifM === "number" &&
    Number.isFinite(troncon.deniveleNegatifM)
      ? troncon.deniveleNegatifM
      : 0;
  const effort = distanceEffortKm({
    longueurKm: longueur,
    denivelePositifM: dPlus,
    deniveleNegatifM: dMoins,
    coeffPos: params.coeffPos,
    coeffNeg: params.coeffNeg,
  });
  const minutes = minutesDepuisEffort(
    effort,
    params.allureKmH,
    params.garantitPlancher,
  );
  return Object.freeze({
    identifiant: troncon.identifiant,
    tempsMinutes: minutes,
    sens: troncon.sens,
  });
}

/**
 * Résout la VMA effective et indique si elle provient du défaut.
 *
 * @param profil - Profil du contexte.
 * @param parametres - Paramètres scalaires.
 * @returns VMA et drapeau `estDefaut`.
 */
function resoudreVmaEffective(
  profil: ContexteCalcul["profil"],
  parametres: Readonly<ParametresCalcul>,
): { readonly vma: number | null; readonly estDefaut: boolean } {
  const vmaProfil = lireVma(profil);
  if (vmaProfil !== null) {
    return { vma: vmaProfil, estDefaut: profilEstDefautVma(profil) };
  }
  if (
    typeof parametres.vmaDefaut === "number" &&
    Number.isFinite(parametres.vmaDefaut)
  ) {
    return { vma: parametres.vmaDefaut, estDefaut: true };
  }
  return { vma: null, estDefaut: profilEstDefautVma(profil) };
}

/**
 * Calcule le temps de chaque tronçon et le total (somme exacte non arrondie).
 *
 * @param contexte - Trajet, profil, paramètres et règle d'effort.
 * @returns Temps par tronçon, total (`null` si manque d'altitude) et trace.
 * @throws {RangeError} Si le contexte ou l'allure est invalide.
 */
export function calculerTempsParcours(
  contexte: Readonly<ContexteCalcul>,
): ResultatTempsParcours {
  if (contexte === null || typeof contexte !== "object") {
    throw new RangeError("contexte : objet attendu");
  }
  const tronconsBruts = contexte.trajet?.troncons;
  if (!Array.isArray(tronconsBruts)) {
    throw new RangeError("trajet.troncons : liste attendue");
  }
  const troncons: readonly TronconCalcul[] = tronconsBruts;
  const parametres = contexte.parametres ?? {};
  const regle = contexte.tablesRegles?.effortEquivalent;
  const paliers =
    parametres.paliersVma ??
    (contexte.tablesRegles?.paliersVma);

  const { vma, estDefaut } = resoudreVmaEffective(contexte.profil, parametres);

  const allure = resoudreAllure({
    vma,
    parametres,
    regle,
    paliers,
  });
  const coeffPos = coefficientDenivelePositif(regle);
  const coeffNeg = coefficientDeniveleNegatif(regle);
  const garantitPlancher = regle?.plancherPositifGaranti !== false;

  const paramsEffort = Object.freeze({
    allureKmH: allure.allureKmH,
    coeffPos,
    coeffNeg,
    garantitPlancher,
  });
  const tempsParTroncon: TempsParTroncon[] = troncons.map((troncon) =>
    estimerTroncon(troncon, paramsEffort),
  );

  const hasManque = tempsParTroncon.some((t) => t.tempsMinutes === null);
  const tempsTotalMinutes = hasManque
    ? null
    : Math.round(
        tempsParTroncon.reduce(
          (somme, t) => somme + (t.tempsMinutes as number),
          0,
        ) * 1e9,
      ) / 1e9;

  const avertissements: string[] = [];
  if (estDefaut) {
    avertissements.push(
      "VMA absente : temps de parcours non personnalisé (allure déduite de la VMA par défaut)",
    );
  }
  const signalements = hasManque
    ? Object.freeze([MOTIF_ALTITUDE_MANQUANTE])
    : Object.freeze([] as string[]);
  const manques = hasManque
    ? Object.freeze(
        tempsParTroncon
          .filter((t) => t.tempsMinutes === null)
          .map((t) =>
            Object.freeze({
              code: "altitude_manquante",
              message: MOTIF_ALTITUDE_MANQUANTE,
              tronconId: t.identifiant,
              champ: "altitude",
            }),
          ),
      )
    : Object.freeze([]);

  return Object.freeze({
    tempsParTroncon: Object.freeze(tempsParTroncon),
    tempsTotalMinutes,
    dureeTotaleMinutes: tempsTotalMinutes,
    modeAllure: allure.modeAllure,
    allureKmH: allure.allureKmH,
    avertissements: Object.freeze(avertissements),
    signalements,
    trace: Object.freeze({
      modeAllure: allure.modeAllure,
      allureKmH: allure.allureKmH,
      tempsTotalMinutes,
      estDefautVma: estDefaut,
      avertissements: Object.freeze(avertissements),
      manques,
      signalements,
    }),
  });
}

/**
 * Cumule les heures de passage depuis l'heure de départ saisie.
 * Les durées par tronçon sont celles déjà estimées (`tempsEstimeMinutes`) ;
 * le dénivelé inverse du retour est assumé déjà reflété dans ces durées.
 *
 * @param contexte - `heureDepart`, `coucherSoleil` et tronçons ordonnés.
 * @returns Plages entrée–sortie, arrivée et signalements tardifs.
 * @throws {RangeError} Si départ ou durées manquent.
 */
export function calculerHeuresPassage(
  contexte: Readonly<ContexteCalcul>,
): ResultatHeuresPassage {
  if (contexte === null || typeof contexte !== "object") {
    throw new RangeError("contexte : objet attendu");
  }
  if (typeof contexte.heureDepart !== "string") {
    throw new RangeError("heureDepart : chaîne ISO attendue");
  }
  const troncons = contexte.trajet?.troncons;
  if (!Array.isArray(troncons) || troncons.length === 0) {
    throw new RangeError("trajet.troncons : liste non vide attendue");
  }
  return cumulerPassages({
    heureDepart: contexte.heureDepart,
    coucherSoleil:
      typeof contexte.coucherSoleil === "string"
        ? contexte.coucherSoleil
        : undefined,
    troncons,
  });
}
