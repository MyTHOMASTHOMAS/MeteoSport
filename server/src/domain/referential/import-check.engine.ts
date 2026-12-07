/** @fileExemption Orchestrateur pur d'import référentiel déjà découpé en 6 sous-modules (TSDoc complet).
 * [SRV-DOM-017] Contrôles de cohérence d'un import référentiel : altitudes,
 * emprise, jonctions, points d'eau, unicité id/alias, panel / parcours ;
 * calcul de la longueur et des dénivelés (`SPEC-REF-04`, `ADR-007`).
 *
 * Moteur pur : zéro I/O, zéro horloge, zéro mutation des entrées.
 *
 * @packageDocumentation
 */
import {
  collecterDoublons,
  collecterPairesAlias,
  indexerJonctions,
} from "./import-check-batch.helper.js";
import {
  collecterIdsPanel,
  controlerAliasFichier,
  estIdParcoursPanel,
  lireSentierIdsParcours,
  motifAliasConflitBase,
  motifParcoursSentierAbsent,
} from "./import-check-coherence.helper.js";
import {
  controlerUnPointEau,
  controlerUnSentier,
  controlerUnSpot,
} from "./import-check-elements.helper.js";
import { motifJonctionSentierInvalide } from "./import-check-jonction.helper.js";
import {
  IDS_PARCOURS_PANEL_PILOTE,
  MOTIF_PANEL_PILOTE_FERME,
  type AliasEnBase,
  type CritereImportBrut,
  type DetailRefusImport,
  type EntreeConsultationCriteres,
  type EntreeControleImport,
  type ParcoursPiloteImportBrut,
  type PointEauImportBrut,
  type ResultatControleImport,
  type ResultatControlePanel,
  type SentierAdmisImport,
  type SentierImportBrut,
  type SpotImportBrut,
} from "./import-check.types.js";

export type {
  AliasEnBase,
  CritereImportBrut,
  DetailRefusImport,
  EntreeConsultationCriteres,
  EntreeControleImport,
  MetriquesTrace,
  ParametresControleImport,
  ParcoursPiloteImportBrut,
  PointEauImportBrut,
  ReferentielCriteresPanel,
  ResultatControleImport,
  ResultatControlePanel,
  SentierAdmisImport,
  SentierImportBrut,
  SpotImportBrut,
} from "./import-check.types.js";

export {
  IDS_PARCOURS_PANEL_PILOTE,
  MOTIF_ALIAS_AMBIGU,
  MOTIF_ALIAS_EN_BASE,
  MOTIF_COTATION_MANQUANTE,
  MOTIF_CRITERES_RESERVES_PANEL,
  MOTIF_DOUBLON,
  MOTIF_HORS_REUNION,
  MOTIF_PANEL_PILOTE_FERME,
} from "./import-check.types.js";

export { calculerMetriquesTrace } from "./import-check-geometry.helper.js";

/**
 * Contrôle l'ensemble des alias (intérieurs au fichier puis contre la base).
 *
 * @param sentiers - Sentiers du lot.
 * @param spots - Spots du lot.
 * @param aliasEnBase - Alias existants en base.
 * @returns Refus d'alias.
 */
function controlerTousAlias(
  sentiers: readonly SentierImportBrut[],
  spots: readonly SpotImportBrut[],
  aliasEnBase: readonly AliasEnBase[],
): readonly DetailRefusImport[] {
  const pairesAlias = collecterPairesAlias(sentiers, spots);
  const ctrlAlias = controlerAliasFichier(pairesAlias);
  const aliasRefuses: DetailRefusImport[] = [...ctrlAlias.refuses];
  for (const paire of pairesAlias) {
    if (ctrlAlias.ambigus.has(paire.alias)) {
      continue;
    }
    const conflit = motifAliasConflitBase(
      paire.alias,
      paire.elementId,
      aliasEnBase,
    );
    if (conflit !== null) {
      aliasRefuses.push(conflit);
    }
  }
  return aliasRefuses;
}

/** Résultat du contrôle d'un lot : éléments admis et refus motivés. */
type LotControle<T> = Readonly<{
  admis: T[];
  refuses: readonly DetailRefusImport[];
}>;

/**
 * Contrôle le lot de sentiers et retourne les admis, tracés et refus.
 *
 * @param entree - Lot complet.
 * @param idsPanel - Identifiants du panel.
 * @param idsDupliques - Identifiants en doublon.
 * @returns Sentiers admis, tracés indexés et refus.
 */
function controlerLotSentiers(
  entree: Readonly<EntreeControleImport>,
  idsPanel: ReadonlySet<string>,
  idsDupliques: ReadonlySet<string>,
): {
  readonly admis: SentierAdmisImport[];
  readonly traces: Map<string, NonNullable<SentierImportBrut["trace"]>>;
  readonly refuses: readonly DetailRefusImport[];
} {
  const refuses: DetailRefusImport[] = [];
  const jonctionsParId = indexerJonctions(entree.jonctions ?? []);
  const admis: SentierAdmisImport[] = [];
  const traces = new Map<string, NonNullable<SentierImportBrut["trace"]>>();
  for (const sentier of entree.sentiers ?? []) {
    if (typeof sentier.id === "string" && idsDupliques.has(sentier.id)) {
      continue;
    }
    const resultat = controlerUnSentier(sentier, idsPanel, entree.zonesActives);
    if ("refus" in resultat) {
      refuses.push(resultat.refus);
      continue;
    }
    if (resultat.detailsRefus !== undefined) {
      refuses.push(...resultat.detailsRefus);
    }
    if (sentier.trace !== undefined) {
      const refusJonction = motifJonctionSentierInvalide(
        sentier,
        sentier.trace,
        jonctionsParId,
        entree.toleranceJonctionMetres,
      );
      if (refusJonction !== null) {
        refuses.push(refusJonction);
        continue;
      }
      traces.set(resultat.admis.id, sentier.trace);
    }
    admis.push(resultat.admis);
  }
  return { admis, traces, refuses };
}

/**
 * Contrôle le lot de spots.
 *
 * @param spots - Spots du lot.
 * @param idsDupliques - Identifiants en doublon.
 * @returns Spots admis et refus.
 */
function controlerLotSpots(
  spots: readonly SpotImportBrut[],
  idsDupliques: ReadonlySet<string>,
): LotControle<SpotImportBrut> {
  const refuses: DetailRefusImport[] = [];
  const spotsAdmis: SpotImportBrut[] = [];
  for (const spot of spots) {
    if (typeof spot.id === "string" && idsDupliques.has(spot.id)) {
      continue;
    }
    const resultat = controlerUnSpot(spot);
    if ("refus" in resultat) {
      refuses.push(resultat.refus);
      continue;
    }
    spotsAdmis.push(resultat.admis);
  }
  return { admis: spotsAdmis, refuses };
}

/**
 * Contrôle le lot de points d'eau.
 *
 * @param pointsEau - Points d'eau du lot.
 * @param idsDupliques - Identifiants en doublon.
 * @param options - Tracés et distance maximale.
 * @returns Points d'eau admis et refus.
 */
function controlerLotPointsEau(
  pointsEau: readonly PointEauImportBrut[],
  idsDupliques: ReadonlySet<string>,
  options: {
    readonly traces: ReadonlyMap<
      string,
      NonNullable<SentierImportBrut["trace"]>
    >;
    readonly distanceMax: number | undefined;
  },
): LotControle<PointEauImportBrut> {
  const refuses: DetailRefusImport[] = [];
  const pointsEauAdmis: PointEauImportBrut[] = [];
  for (const point of pointsEau) {
    if (typeof point.id === "string" && idsDupliques.has(point.id)) {
      continue;
    }
    const resultat = controlerUnPointEau(
      point,
      options.traces,
      options.distanceMax,
    );
    if ("refus" in resultat) {
      refuses.push(resultat.refus);
      continue;
    }
    pointsEauAdmis.push(resultat.admis);
  }
  return { admis: pointsEauAdmis, refuses };
}

/**
 * Contrôle la cohérence complète d'un lot d'import.
 *
 * @param entree - Lot et paramètres injectés.
 * @returns Éléments admis et refus motivés (les valides ne sont pas bloqués).
 */
export function controlerImport(
  entree: Readonly<EntreeControleImport>,
): ResultatControleImport {
  const sentiers = entree.sentiers ?? [];
  const spots = entree.spots ?? [];
  const pointsEau = entree.pointsEau ?? [];
  const parcours = entree.parcoursPilotes ?? [];
  const refuses: DetailRefusImport[] = [];

  const dupSentiers = collecterDoublons(
    sentiers
      .map((s) => s.id)
      .filter((id): id is string => typeof id === "string"),
    "sentier",
  );
  const dupSpots = collecterDoublons(
    spots.map((s) => s.id).filter((id): id is string => typeof id === "string"),
    "spot",
  );
  const dupPointsEau = collecterDoublons(
    pointsEau
      .map((p) => p.id)
      .filter((id): id is string => typeof id === "string"),
    "point_eau",
  );
  refuses.push(
    ...dupSentiers.refuses,
    ...dupSpots.refuses,
    ...dupPointsEau.refuses,
  );

  const idsPanel = collecterIdsPanel(sentiers, parcours);
  const aliasRefuses = controlerTousAlias(
    sentiers,
    spots,
    entree.aliasEnBase ?? [],
  );
  const lotSentiers = controlerLotSentiers(
    entree,
    idsPanel,
    dupSentiers.idsDupliques,
  );
  const { admis, traces } = lotSentiers;
  const lotSpots = controlerLotSpots(spots, dupSpots.idsDupliques);
  // Tracés en base d'abord, ceux du fichier les remplacent (mise à jour).
  const tracesConnues = new Map<
    string,
    NonNullable<SentierImportBrut["trace"]>
  >([...(entree.tracesExistantes ?? new Map()), ...traces]);
  const lotPointsEau = controlerLotPointsEau(
    pointsEau,
    dupPointsEau.idsDupliques,
    { traces: tracesConnues, distanceMax: entree.distanceMaxPointEauMetres },
  );
  refuses.push(
    ...lotSentiers.refuses,
    ...lotSpots.refuses,
    ...lotPointsEau.refuses,
  );
  const spotsAdmis = lotSpots.admis;
  const pointsEauAdmis = lotPointsEau.admis;

  const idsSentiersConnus = new Set<string>([
    ...(entree.idsExistants ?? []),
    ...admis.map((s) => s.id),
  ]);
  const parcoursAdmis: ParcoursPiloteImportBrut[] = [];
  for (const p of parcours) {
    const refus = motifParcoursSentierAbsent(p, idsSentiersConnus);
    if (refus !== null) {
      refuses.push(refus);
      continue;
    }
    parcoursAdmis.push(p);
  }

  const ok = refuses.length === 0;
  const refusesFiges = Object.freeze([...refuses]);
  return Object.freeze({
    ok,
    valide: ok,
    admis: Object.freeze([...admis]),
    sentiersAdmis: Object.freeze([...admis]),
    spotsAdmis: Object.freeze([...spotsAdmis]),
    pointsEauAdmis: Object.freeze([...pointsEauAdmis]),
    parcoursAdmis: Object.freeze([...parcoursAdmis]),
    refuses: refusesFiges,
    detailsRefus: refusesFiges,
    aliasRefuses: Object.freeze([...aliasRefuses]),
  });
}

/**
 * Contrôle le panel pilote fermé à exactement les 3 parcours autorisés.
 *
 * @param panel - Liste ordonnée des parcours soumis.
 * @returns Parcours admis et refus hors panel.
 */
export function controlerPanelPilote(
  panel: readonly ParcoursPiloteImportBrut[],
): ResultatControlePanel {
  const admis: ParcoursPiloteImportBrut[] = [];
  const refuses: DetailRefusImport[] = [];
  for (const parcours of panel) {
    const id = parcours.id;
    if (typeof id !== "string" || !estIdParcoursPanel(id)) {
      refuses.push(
        Object.freeze({
          id: typeof id === "string" ? id : "parcours",
          motif: MOTIF_PANEL_PILOTE_FERME,
          type: "parcours",
        }),
      );
      continue;
    }
    admis.push(
      Object.freeze({
        ...parcours,
        id,
        sentierIds: lireSentierIdsParcours(parcours),
      }),
    );
  }
  const panelFerme = refuses.length > 0;
  const ok = !panelFerme && admis.length <= IDS_PARCOURS_PANEL_PILOTE.length;
  const admisFiges = Object.freeze([...admis]);
  const refusesFiges = Object.freeze([...refuses]);
  return Object.freeze({
    ok,
    valide: ok,
    panelFerme,
    admis: admisFiges,
    parcoursAdmis: admisFiges,
    parcours: admisFiges,
    refuses: refusesFiges,
    detailsRefus: refusesFiges,
    motif: panelFerme ? MOTIF_PANEL_PILOTE_FERME : undefined,
  });
}

/**
 * Consulte le jeu unique de critères rattaché à un sentier (indépendant
 * du parcours de consultation — `SPEC-REF-05` AC-4).
 *
 * @param entree - Sentier, parcours informatif et référentiel.
 * @returns Le jeu de critères du sentier (liste vide si absent).
 */
export function consulterCriteresSentier(
  entree: Readonly<EntreeConsultationCriteres>,
): readonly CritereImportBrut[] {
  const jeu = entree.referentiel.criteresParSentierId[entree.sentierId];
  if (jeu === undefined) {
    return Object.freeze([]);
  }
  return Object.freeze([...jeu]);
}
