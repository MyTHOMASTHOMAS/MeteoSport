/** @fileExemption Sous-module de contrôles unitaires déjà découpé depuis import-check.engine.ts (TSDoc complet).
 * Contrôles unitaires d'éléments d'import (sentier, spot, point d'eau).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import {
  lireCriteresSentier,
  motifCriteresHorsPanel,
  motifZoneCritereAbsente,
} from "./import-check-coherence.helper.js";
import {
  calculerMetriquesTrace,
  distanceAuTrace,
  motifAltitudeManquante,
  motifHorsEmprise,
  motifTraceHorsEmprise,
  normaliserPosition,
} from "./import-check-geometry.helper.js";
import {
  MOTIF_COTATION_MANQUANTE,
  type CritereImportBrut,
  type DetailRefusImport,
  type MetriquesTrace,
  type PointEauImportBrut,
  type SentierAdmisImport,
  type SentierImportBrut,
  type SpotImportBrut,
} from "./import-check.types.js";

/** Résultat d'un contrôle unitaire (refus global ou admission). */
export type ResultatElement<T> =
  | { readonly refus: DetailRefusImport }
  | { readonly admis: T; readonly detailsRefus?: readonly DetailRefusImport[] };

/**
 * Sépare les critères valides des critères à zone absente (cas limite 10).
 * Le sentier reste chargeable avec les seuls critères retenus (`CASE-REF-21`).
 *
 * @param criteres - Critères du sentier.
 * @param sentierId - Identifiant porteur.
 * @param zonesActives - Zones actives éventuelles.
 * @returns Critères retenus et refus unitaires.
 */
function filtrerCriteresZones(
  criteres: readonly CritereImportBrut[],
  sentierId: string,
  zonesActives: readonly string[] | undefined,
): {
  readonly retenus: readonly CritereImportBrut[];
  readonly refuses: readonly DetailRefusImport[];
} {
  const retenus: CritereImportBrut[] = [];
  const refuses: DetailRefusImport[] = [];
  for (const critere of criteres) {
    const zoneAbsente = motifZoneCritereAbsente(
      critere,
      sentierId,
      zonesActives,
    );
    if (zoneAbsente !== null) {
      refuses.push(zoneAbsente);
      continue;
    }
    retenus.push(critere);
  }
  return Object.freeze({
    retenus: Object.freeze(retenus),
    refuses: Object.freeze(refuses),
  });
}

/**
 * Contrôle les champs complets d'un sentier (nom, cotation, tracé, emprise).
 *
 * @param sentier - Sentier candidat.
 * @param id - Identifiant validé.
 * @returns Refus ou métriques calculées.
 */
function controlerChampsCompletsSentier(
  sentier: Readonly<SentierImportBrut>,
  id: string,
):
  | { readonly refus: DetailRefusImport }
  | { readonly metriques: MetriquesTrace } {
  if (typeof sentier.nom !== "string" || sentier.nom.trim() === "") {
    return {
      refus: Object.freeze({ id, motif: "nom manquant", type: "sentier" }),
    };
  }
  if (
    typeof sentier.cotationOfficielle !== "string" ||
    sentier.cotationOfficielle.trim() === ""
  ) {
    return {
      refus: Object.freeze({
        id,
        motif: MOTIF_COTATION_MANQUANTE,
        type: "sentier",
      }),
    };
  }
  const trace = sentier.trace;
  const motifAlt = motifAltitudeManquante(trace);
  if (motifAlt !== null) {
    return { refus: Object.freeze({ id, motif: motifAlt, type: "sentier" }) };
  }
  const traceComplet = trace as NonNullable<typeof trace>;
  const motifEmprise = motifTraceHorsEmprise(traceComplet);
  if (motifEmprise !== null) {
    return {
      refus: Object.freeze({ id, motif: motifEmprise, type: "sentier" }),
    };
  }
  return { metriques: calculerMetriquesTrace(traceComplet) };
}

/**
 * Contrôle un sentier unitaire (champs, géométrie, critères panel).
 *
 * @param sentier - Sentier candidat.
 * @param idsPanel - Identifiant panel.
 * @param zonesActives - Zones actives éventuelles.
 * @returns Refus ou sentier admis avec métriques (critères unitaires refusés à part).
 */
export function controlerUnSentier(
  sentier: Readonly<SentierImportBrut>,
  idsPanel: ReadonlySet<string>,
  zonesActives: readonly string[] | undefined,
): ResultatElement<SentierAdmisImport> {
  const id = sentier.id;
  if (typeof id !== "string" || id.length === 0) {
    return {
      refus: Object.freeze({
        id: "sentier",
        motif: "identifiant manquant",
        type: "sentier",
      }),
    };
  }
  const horsPanel = motifCriteresHorsPanel(sentier, idsPanel);
  if (horsPanel !== null) {
    return { refus: horsPanel };
  }
  const filtrage = filtrerCriteresZones(
    lireCriteresSentier(sentier),
    id,
    zonesActives,
  );
  const controleComplet =
    sentier.trace !== undefined ||
    sentier.cotationOfficielle !== undefined ||
    sentier.nom !== undefined;
  let metriques: MetriquesTrace = Object.freeze({
    longueurMetres: 0,
    denivelePositifM: 0,
    deniveleNegatifM: 0,
  });
  if (controleComplet) {
    const res = controlerChampsCompletsSentier(sentier, id);
    if ("refus" in res) {
      return { refus: res.refus };
    }
    metriques = res.metriques;
  }
  const estPanel = sentier.estPanelPilote === true || idsPanel.has(id);
  return {
    admis: Object.freeze({
      ...sentier,
      id,
      longueurMetres: metriques.longueurMetres,
      denivelePositifM: metriques.denivelePositifM,
      deniveleNegatifM: metriques.deniveleNegatifM,
      estPanelPilote: estPanel,
      criteres: estPanel
        ? filtrage.retenus
        : Object.freeze([] as CritereImportBrut[]),
    }),
    detailsRefus: filtrage.refuses,
  };
}

/**
 * Contrôle un spot (champs obligatoires + emprise).
 *
 * @param spot - Spot candidat.
 * @returns Refus ou spot admis.
 */
export function controlerUnSpot(
  spot: Readonly<SpotImportBrut>,
): ResultatElement<SpotImportBrut> {
  const id = spot.id;
  if (typeof id !== "string" || id.length === 0) {
    return {
      refus: Object.freeze({
        id: "spot",
        motif: "identifiant manquant",
        type: "spot",
      }),
    };
  }
  if (typeof spot.nom !== "string" || spot.nom.trim() === "") {
    return {
      refus: Object.freeze({ id, motif: "nom manquant", type: "spot" }),
    };
  }
  const position = normaliserPosition(spot.position);
  if (position === null) {
    return {
      refus: Object.freeze({
        id,
        motif: "position manquante",
        type: "spot",
      }),
    };
  }
  const hors = motifHorsEmprise(position);
  if (hors !== null) {
    return { refus: Object.freeze({ id, motif: hors, type: "spot" }) };
  }
  return { admis: spot };
}

/**
 * Vérifie les rattachements d'un point d'eau aux tracés connus.
 *
 * @param id - Identifiant du point d'eau.
 * @param position - Position normalisée.
 * @param sentierIds - Identifiants des sentiers rattachés.
 * @param options - Tracés indexés et distance max.
 * @returns Refus éventuel ou `null`.
 */
function verifierRattachementsPointEau(
  id: string,
  position: readonly [number, number] | readonly [number, number, number],
  sentierIds: readonly string[],
  options: {
    readonly tracesParSentier: ReadonlyMap<
      string,
      NonNullable<SentierImportBrut["trace"]>
    >;
    readonly distanceMax: number | undefined;
  },
): DetailRefusImport | null {
  for (const sid of sentierIds) {
    const trace = options.tracesParSentier.get(sid);
    if (trace === undefined) {
      return Object.freeze({
        id,
        motif: "sentier de rattachement introuvable",
        type: "point_eau",
      });
    }
    if (options.distanceMax === undefined) {
      continue;
    }
    const distance = distanceAuTrace(position, trace);
    if (distance === null || distance > options.distanceMax) {
      return Object.freeze({
        id,
        motif: "distance maximale dépassée",
        type: "point_eau",
      });
    }
  }
  return null;
}

/**
 * Contrôle un point d'eau (rattachement + distance au tracé).
 *
 * @param point - Point d'eau.
 * @param tracesParSentier - Tracés des sentiers connus.
 * @param distanceMax - Distance max paramétrée, optionnelle.
 * @returns Refus ou point admis.
 */
export function controlerUnPointEau(
  point: Readonly<PointEauImportBrut>,
  tracesParSentier: ReadonlyMap<
    string,
    NonNullable<SentierImportBrut["trace"]>
  >,
  distanceMax: number | undefined,
): ResultatElement<PointEauImportBrut> {
  const id = point.id;
  if (typeof id !== "string" || id.length === 0) {
    return {
      refus: Object.freeze({
        id: "point_eau",
        motif: "identifiant manquant",
        type: "point_eau",
      }),
    };
  }
  const position = normaliserPosition(point.position);
  if (position === null) {
    return {
      refus: Object.freeze({
        id,
        motif: "position manquante",
        type: "point_eau",
      }),
    };
  }
  const hors = motifHorsEmprise(position);
  if (hors !== null) {
    return { refus: Object.freeze({ id, motif: hors, type: "point_eau" }) };
  }
  const sentierIds = point.sentierIds ?? [];
  if (sentierIds.length === 0) {
    return {
      refus: Object.freeze({
        id,
        motif: "sentier manquant",
        type: "point_eau",
      }),
    };
  }
  const refusRattachement = verifierRattachementsPointEau(
    id,
    position,
    sentierIds,
    { tracesParSentier, distanceMax },
  );
  if (refusRattachement !== null) {
    return { refus: refusRattachement };
  }
  return { admis: point };
}
