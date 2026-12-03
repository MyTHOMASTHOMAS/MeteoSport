/**
 * Estimation du nombre d'appels aux sources externes comparé à leurs quotas
 * (`SPEC-METEO-01` AC-3, `REQ-102`, `ADR-005` point 6). Pour un découpage de
 * `Z` zones et `S` spots, chaque source est appelée à chaque collecte
 * (`appelsParHeureParZone × Z + appelsParHeureParSpot × S + appelsParCollecte`
 * appels) et collectée `collectesParHeure` fois par heure. Les appels d'une
 * même collecte partent ensemble : l'estimation par minute est celle d'une
 * collecte. Chaque estimation reste **strictement** sous chaque limite : propre
 * à la source, quota quotidien publié (sinon plafond de l'équipe), partagée.
 *
 * @pendingAudit Sous-module extrait de `source-catalog.config.ts`
 * (SRV-CFG-006) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à
 * inscrire à l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */

/** Nombre d'heures par jour. */
const HEURES_PAR_JOUR = 24;

/** Fréquence d'appel d'une source. */
export interface FrequenceAppelsSource {
  /** Appels par heure et par zone météo. */
  readonly appelsParHeureParZone?: number;
  /** Appels par heure et par spot de pêche. */
  readonly appelsParHeureParSpot?: number;
  /** Appels fixes par collecte (indépendants du découpage). */
  readonly appelsParCollecte?: number;
  /** Collectes par heure (1 par défaut). */
  readonly collectesParHeure?: number;
}

/** Source soumise à l'estimation. */
export interface SourceEstimationAppels {
  /** Identifiant de la source. */
  readonly id: string;
  /** Fréquence d'appel. */
  readonly frequence: FrequenceAppelsSource;
  /** Sources avec lesquelles la source partage ses quotas. */
  readonly partageQuotaAvec?: readonly string[];
  /** Limite propre par minute. */
  readonly limiteParMinute?: number;
  /** Limite propre par heure. */
  readonly limiteParHeure?: number;
  /** Quota quotidien publié, `false` s'il n'en existe pas. */
  readonly quotaQuotidienPublie?: number | false;
  /** Plafond quotidien fixé par l'équipe, `null` s'il n'est pas fixé. */
  readonly plafondQuotidienEquipe?: number | null;
}

/** Limites partagées par plusieurs sources. */
export interface LimitesQuotaPartage {
  /** Sources qui partagent ces limites. */
  readonly sources: readonly string[];
  /** Limite partagée par jour. */
  readonly parJour?: number;
  /** Limite partagée par heure. */
  readonly parHeure?: number;
  /** Limite partagée par minute. */
  readonly parMinute?: number;
}

/** Situation à estimer : découpage, sources et limites partagées. */
export interface SituationEstimationAppels {
  /** Nombre de zones météo du découpage. */
  readonly zones: number;
  /** Nombre de spots de pêche. */
  readonly spots: number;
  /** Sources appelées. */
  readonly sources: readonly SourceEstimationAppels[];
  /** Limites partagées éventuelles. */
  readonly limitesPartagees?: LimitesQuotaPartage;
}

/**
 * Configuration d'estimation de l'application : situation à estimer et
 * décompte du découpage et des spots retenus.
 */
export interface ConfigurationEstimationAppels extends SituationEstimationAppels {
  /** Nombre de zones météo retenu pour l'estimation. */
  readonly nombreZones: number;
  /** Nombre de spots de pêche retenu pour l'estimation. */
  readonly nombreSpots: number;
}

/** Estimation d'appels par jour, heure et minute. */
export interface EstimationAppels {
  /** Appels par jour. */
  readonly parJour: number;
  /** Appels par heure. */
  readonly parHeure: number;
  /** Appels par minute (une collecte). */
  readonly parMinute: number;
}

/** Refus : une estimation atteint ou dépasse une limite. */
export interface RefusEstimationAppels {
  /** Sources concernées. */
  readonly sources: readonly string[];
  /** Limite en cause (« par jour », « par heure », « par minute », « plafond quotidien »). */
  readonly limite: string;
  /** Valeur de la limite, `null` si elle manque. */
  readonly valeurLimite: number | null;
  /** Estimation comparée. */
  readonly estimation: number;
  /** Motif lisible. */
  readonly motif: string;
}

/** Résultat de l'estimation. */
export interface ResultatEstimationAppels {
  /** `true` si chaque estimation est strictement sous chaque limite. */
  readonly accepte: boolean;
  /** Estimation totale (toutes sources). */
  readonly estimation: EstimationAppels;
  /** Estimation par source. */
  readonly parSource: Readonly<Record<string, EstimationAppels>>;
  /** Refus relevés. */
  readonly refus: readonly RefusEstimationAppels[];
}

/**
 * Estime les appels d'une source pour un découpage.
 *
 * @param source - Source.
 * @param situation - Découpage (zones et spots).
 * @returns L'estimation par jour, heure et minute.
 */
function estimerSource(
  source: SourceEstimationAppels,
  situation: SituationEstimationAppels,
): EstimationAppels {
  const frequence = source.frequence;
  const parCollecte =
    (frequence.appelsParHeureParZone ?? 0) * situation.zones +
    (frequence.appelsParHeureParSpot ?? 0) * situation.spots +
    (frequence.appelsParCollecte ?? 0);
  const parHeure = parCollecte * (frequence.collectesParHeure ?? 1);
  return {
    parJour: HEURES_PAR_JOUR * parHeure,
    parHeure,
    parMinute: parCollecte,
  };
}

/**
 * Additionne des estimations.
 *
 * @param estimations - Estimations à additionner.
 * @returns Le total.
 */
function additionner(
  estimations: readonly EstimationAppels[],
): EstimationAppels {
  return estimations.reduce(
    (total, e) => ({
      parJour: total.parJour + e.parJour,
      parHeure: total.parHeure + e.parHeure,
      parMinute: total.parMinute + e.parMinute,
    }),
    { parJour: 0, parHeure: 0, parMinute: 0 },
  );
}

/**
 * Compare une estimation à une limite (strictement inférieure attendue).
 *
 * @param sources - Sources concernées.
 * @param limite - Libellé de la limite.
 * @param valeurLimite - Valeur de la limite (`undefined` : pas de limite).
 * @param estimation - Estimation comparée.
 * @returns Le refus, ou `undefined` si l'estimation est sous la limite.
 */
function comparer(
  sources: readonly string[],
  limite: string,
  valeurLimite: number | undefined,
  estimation: number,
): RefusEstimationAppels | undefined {
  if (valeurLimite === undefined || estimation < valeurLimite) {
    return undefined;
  }
  return {
    sources: [...sources],
    limite,
    valeurLimite,
    estimation,
    motif: `${sources.join(" et ")} : ${estimation} appels estimés ${limite}, pas strictement sous la limite de ${valeurLimite}.`,
  };
}

/**
 * Contrôle la limite quotidienne d'une source hors limites partagées : quota
 * quotidien publié, sinon plafond quotidien de l'équipe, obligatoire.
 *
 * @param source - Source.
 * @param parJour - Appels estimés par jour.
 * @param isCouverteParPartage - La source a une limite quotidienne partagée.
 * @returns Le refus, ou `undefined`.
 */
function controlerQuotidien(
  source: SourceEstimationAppels,
  parJour: number,
  isCouverteParPartage: boolean,
): RefusEstimationAppels | undefined {
  const plafond = source.plafondQuotidienEquipe ?? undefined;
  const quota =
    typeof source.quotaQuotidienPublie === "number"
      ? source.quotaQuotidienPublie
      : undefined;
  if (quota === undefined && plafond === undefined) {
    return isCouverteParPartage
      ? undefined
      : {
          sources: [source.id],
          limite: "plafond quotidien",
          valeurLimite: null,
          estimation: parJour,
          motif: `${source.id} : aucun quota quotidien publié et plafond quotidien de l'équipe manquant.`,
        };
  }
  return (
    comparer(
      [source.id],
      "par jour (quota quotidien publié)",
      quota,
      parJour,
    ) ??
    comparer(
      [source.id],
      "par jour (plafond quotidien de l'équipe)",
      plafond,
      parJour,
    )
  );
}

/**
 * Estime les appels quotidiens, horaires et par minute de chaque source pour
 * un découpage et les compare, strictement, à chaque limite.
 *
 * @param situation - Découpage, sources et limites partagées.
 * @returns Le résultat : estimation totale et par source, refus éventuels
 * nommant les sources et la limite en cause.
 */
export function estimerAppelsQuotas(
  situation: SituationEstimationAppels,
): ResultatEstimationAppels {
  const partage = situation.limitesPartagees;
  const parSource: Record<string, EstimationAppels> = {};
  const refus: (RefusEstimationAppels | undefined)[] = [];
  for (const source of situation.sources) {
    const estimation = estimerSource(source, situation);
    parSource[source.id] = estimation;
    const isPartagee =
      partage?.parJour !== undefined && partage.sources.includes(source.id);
    refus.push(
      comparer(
        [source.id],
        "par minute",
        source.limiteParMinute,
        estimation.parMinute,
      ),
      comparer(
        [source.id],
        "par heure",
        source.limiteParHeure,
        estimation.parHeure,
      ),
      controlerQuotidien(source, estimation.parJour, isPartagee),
    );
  }
  if (partage !== undefined) {
    const groupe = additionner(
      partage.sources.map(
        (id) => parSource[id] ?? { parJour: 0, parHeure: 0, parMinute: 0 },
      ),
    );
    refus.push(
      comparer(partage.sources, "par jour", partage.parJour, groupe.parJour),
      comparer(partage.sources, "par heure", partage.parHeure, groupe.parHeure),
      comparer(
        partage.sources,
        "par minute",
        partage.parMinute,
        groupe.parMinute,
      ),
    );
  }
  const retenus = refus.filter(
    (r): r is RefusEstimationAppels => r !== undefined,
  );
  return Object.freeze({
    accepte: retenus.length === 0,
    estimation: Object.freeze(additionner(Object.values(parSource))),
    parSource: Object.freeze(parSource),
    refus: Object.freeze(retenus.map((r) => Object.freeze(r))),
  });
}
