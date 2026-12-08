/**
 * @pendingAudit Découpe de `rule-evaluator.engine.ts` (lecture d'observations
 * et comparaison) pour tenir le plafond SPEC-ARCH-07.
 *
 * Helpers purs de lecture de mesures, fraîcheur et comparaison de seuils.
 *
 * @packageDocumentation
 */
import type {
  ConditionRegle,
  ContexteEvaluationRegles,
  ObservationsRegle,
  OperateurComparaisonRegle,
} from "./rule-table.types.js";

/**
 * Convertit une date injectée en epoch ms ; `undefined` si absente/invalide.
 *
 * @param valeur - Date ou chaîne ISO.
 * @returns Epoch ms ou `undefined`.
 */
export function epochDe(
  valeur: Date | string | null | undefined,
): number | undefined {
  if (valeur === null || valeur === undefined) {
    return undefined;
  }
  if (valeur instanceof Date) {
    const t = valeur.getTime();
    return Number.isFinite(t) ? t : undefined;
  }
  const t = new Date(valeur).getTime();
  return Number.isFinite(t) ? t : undefined;
}

/**
 * Résout le dictionnaire d'observations utile pour une zone.
 *
 * @param observations - Observations brutes.
 * @param zoneId - Zone ciblée éventuelle.
 * @returns Un dictionnaire plat de mesures.
 */
export function observationsPourZone(
  observations: ObservationsRegle | undefined,
  zoneId: string | undefined,
): ObservationsRegle {
  if (observations === undefined) {
    return Object.freeze({});
  }
  if (zoneId !== undefined) {
    const parZone = observations[zoneId];
    if (
      parZone !== null &&
      typeof parZone === "object" &&
      !Array.isArray(parZone)
    ) {
      return parZone as ObservationsRegle;
    }
  }
  return observations;
}

/**
 * Lit une mesure numérique nommée dans les observations.
 *
 * @param observations - Dictionnaire plat.
 * @param donnee - Nom de la donnée.
 * @returns La valeur ou `undefined` si absente.
 */
export function lireMesure(
  observations: ObservationsRegle,
  donnee: string,
): number | undefined {
  const brut = observations[donnee];
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut;
  }
  return undefined;
}

/**
 * Lit la date de mise à jour associée à une donnée (si fournie).
 *
 * @param observations - Dictionnaire plat.
 * @param donnee - Nom de la donnée.
 * @returns Epoch ms ou `undefined`.
 */
export function lireDateMesure(
  observations: ObservationsRegle,
  donnee: string,
): number | undefined {
  const initiale = donnee[0]?.toUpperCase() ?? "";
  const reste = donnee.slice(1);
  const cles = [
    `dateMiseAJour${initiale}${reste}`,
    `date${initiale}${reste}`,
    "dateMiseAJour",
    "date",
  ];
  for (const cle of cles) {
    const brut = observations[cle];
    if (typeof brut === "string" || brut instanceof Date) {
      const epoch = epochDe(brut);
      if (epoch !== undefined) {
        return epoch;
      }
    }
  }
  return undefined;
}

/**
 * Applique un opérateur de comparaison.
 *
 * @param valeur - Valeur observée.
 * @param operateur - Opérateur.
 * @param seuil - Seuil.
 * @returns `true` si la condition est remplie.
 */
export function comparerSeuil(
  valeur: number,
  operateur: OperateurComparaisonRegle,
  seuil: number,
): boolean {
  if (operateur === ">=") return valeur >= seuil;
  if (operateur === ">") return valeur > seuil;
  if (operateur === "<=") return valeur <= seuil;
  if (operateur === "<") return valeur < seuil;
  return valeur === seuil;
}

/**
 * Zone effective d'une condition dans un contexte.
 *
 * @param condition - Condition.
 * @param contexte - Contexte.
 * @returns L'identifiant de zone ou `undefined`.
 */
export function zoneEffective(
  condition: Readonly<ConditionRegle>,
  contexte: Readonly<ContexteEvaluationRegles>,
): string | undefined {
  return condition.zoneId ?? contexte.zoneId ?? contexte.rattachementZone;
}

/**
 * Indique si l'heure de passage est estimable pour une agrégation horaire.
 *
 * @param condition - Condition.
 * @param contexte - Contexte.
 * @returns `true` si l'évaluation horaire est possible.
 */
export function heureEstimablePour(
  condition: Readonly<ConditionRegle>,
  contexte: Readonly<ContexteEvaluationRegles>,
): boolean {
  if (condition.agregation !== "valeur_a_heure_passage") {
    return true;
  }
  if (contexte.heurePassageEstimable === false) {
    return false;
  }
  return contexte.heurePassage !== null;
}

/**
 * Indique si la donnée est périmée au regard de l'instant injecté.
 *
 * @param dateMesure - Epoch de la mesure.
 * @param contexte - Contexte (instant + âges max).
 * @param donnee - Nom de la donnée (choix de l'âge max).
 * @returns `true` si périmée.
 */
export function estDonneePerimee(
  dateMesure: number | undefined,
  contexte: Readonly<ContexteEvaluationRegles>,
  donnee: string,
): boolean {
  const instant = epochDe(contexte.instant);
  if (dateMesure === undefined || instant === undefined) {
    return false;
  }
  const estPluie =
    donnee.toLowerCase().includes("pluie") ||
    donnee.toLowerCase().includes("cumul");
  const ageMaxH = estPluie
    ? (contexte.ageMaxPluieHeures ?? contexte.ageMaxPrevisionsHeures)
    : contexte.ageMaxPrevisionsHeures;
  if (ageMaxH === undefined) {
    return false;
  }
  return instant - dateMesure > ageMaxH * 3_600_000;
}

/**
 * Indique si le critère est actif en service (`REQ-023`).
 *
 * @param condition - Critère à tester.
 * @returns `true` s'il doit être évalué.
 */
export function estActifEnService(
  condition: Readonly<ConditionRegle>,
): boolean {
  if (condition.statutValidationRecette === "non_valide") {
    return false;
  }
  if (condition.statutValidationRecette === "valide") {
    return true;
  }
  if (condition.valideALaRecette === false) {
    return false;
  }
  if (condition.valideALaRecette === true) {
    return true;
  }
  return condition.donnee !== undefined && condition.operateur !== undefined;
}

/** Alias des données horaires dans les créneaux de prévision. */
const ALIAS_DONNEES_CRENEAU: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    pluiePassage: Object.freeze(["pluieMmH", "precipitationMmH"]),
    pluie: Object.freeze(["pluieMmH", "precipitationMmH"]),
  });

/** Durée d'un créneau horaire de prévision (ms). */
const DUREE_CRENEAU_MS = 3_600_000;

/** Lecture des créneaux horaires couvrant un passage. */
export interface LectureCreneauxPassage {
  /** Valeurs des créneaux disponibles recouvrant le passage. */
  readonly valeurs: readonly number[];
  /** `true` si au moins un créneau recouvrant le passage est indisponible. */
  readonly manquant: boolean;
  /** Date de mise à jour la plus ancienne des créneaux lus (epoch ms). */
  readonly dateMesure: number | undefined;
}

/**
 * Valeur numérique d'une donnée dans un créneau (alias compris).
 *
 * @param creneau - Créneau de prévision.
 * @param donnee - Donnée recherchée.
 * @returns La valeur, ou `undefined`.
 */
function valeurCreneau(
  creneau: Readonly<Record<string, unknown>>,
  donnee: string,
): number | undefined {
  for (const cle of [donnee, ...(ALIAS_DONNEES_CRENEAU[donnee] ?? [])]) {
    const v = creneau[cle];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}

/** Créneau de prévision daté. */
type CreneauDate = Readonly<{
  c: Readonly<Record<string, unknown>>;
  t: number;
}>;

/**
 * Fenêtre de passage `[debut ; fin[` en epoch ms (fin ≥ début + 1 ms).
 *
 * @param contexte - Contexte portant début / fin / heure de passage.
 * @returns La fenêtre, ou `undefined` si le début est inconnu.
 */
function fenetrePassage(
  contexte: Readonly<ContexteEvaluationRegles>,
): { readonly debut: number; readonly fin: number } | undefined {
  const debut = epochDe(
    contexte.debutPassage ?? contexte.heurePassage ?? undefined,
  );
  if (debut === undefined) return undefined;
  const finBrute = epochDe(contexte.finPassage ?? undefined);
  return {
    debut,
    fin: finBrute !== undefined && finBrute > debut ? finBrute : debut + 1,
  };
}

/**
 * Créneaux exploitables (objets avec `debutIso` valide).
 *
 * @param brut - Liste brute `previsionsHoraires`.
 * @returns Créneaux datés.
 */
function creneauxDates(brut: readonly unknown[]): readonly CreneauDate[] {
  return brut
    .filter(
      (c): c is Readonly<Record<string, unknown>> =>
        c !== null && typeof c === "object",
    )
    .map((c) => ({ c, t: epochDe(c.debutIso as string | undefined) }))
    .filter((x): x is CreneauDate => x.t !== undefined);
}

/**
 * Lit, dans `previsionsHoraires` d'une zone, les créneaux d'une heure qui
 * recouvrent la fenêtre de passage (`R-03` : zone × heure de passage, heures
 * locales lues comme instants absolus). Un créneau attendu mais absent est
 * signalé (jamais remplacé par 0).
 *
 * @param observations - Observations de la zone.
 * @param donnee - Donnée de la condition.
 * @param contexte - Contexte portant début / fin / heure de passage.
 * @returns Lecture, ou `undefined` si la zone n'a pas de créneaux horaires.
 */
export function lireCreneauxPassage(
  observations: ObservationsRegle,
  donnee: string,
  contexte: Readonly<ContexteEvaluationRegles>,
): LectureCreneauxPassage | undefined {
  const brut = observations.previsionsHoraires;
  const fenetre = fenetrePassage(contexte);
  if (!Array.isArray(brut) || fenetre === undefined) return undefined;
  const creneaux = creneauxDates(brut as readonly unknown[]);
  const valeurs: number[] = [];
  const dates: number[] = [];
  let isManquant = false;
  const premiere =
    Math.floor(fenetre.debut / DUREE_CRENEAU_MS) * DUREE_CRENEAU_MS;
  for (let h = premiere; h < fenetre.fin; h += DUREE_CRENEAU_MS) {
    const trouve = creneaux.find((x) => x.t === h);
    const valeur = trouve ? valeurCreneau(trouve.c, donnee) : undefined;
    if (trouve === undefined || valeur === undefined) {
      isManquant = true;
      continue;
    }
    valeurs.push(valeur);
    const date = epochDe(trouve.c.dateMiseAJour as string | undefined);
    if (date !== undefined) dates.push(date);
  }
  // Date la plus ancienne des créneaux lus.
  const dateMesure = dates.length > 0 ? Math.min(...dates) : undefined;
  return { valeurs, manquant: isManquant, dateMesure };
}
