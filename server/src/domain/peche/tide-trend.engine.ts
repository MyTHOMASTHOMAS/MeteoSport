/**
 * [SRV-DOM-051] Déduction de la tendance de la marée (`montante`,
 * `descendante`, `etale`) à partir des hauteurs modélisées (`SPEC-PECHE-02`,
 * `ADR-005`, `ADR-008`).
 *
 * Présentée explicitement comme une estimation.
 *
 * @packageDocumentation
 */

import {
  TENDANCE_MAREE_DESCENDANTE,
  TENDANCE_MAREE_ETALE,
  TENDANCE_MAREE_MONTANTE,
  type TendanceMaree,
} from "@meteosport/shared/constants/fishing.constants.js";

/** Point horaire de hauteur de marée modélisée. */
export interface PointHauteurMaree {
  /** Heure locale (`HH:MM`) ou horodatage ISO 8601. */
  readonly heure: string;
  /** Hauteur d'eau modélisée en mètres. */
  readonly hauteurM: number;
}

/** Entrée de calcul de la tendance de marée. */
export interface EntreeTendanceMaree {
  /** Série ordonnée ou non de hauteurs modélisées. */
  readonly hauteurs: readonly PointHauteurMaree[];
  /** Horodatage de référence injecté (`SPEC-ARCH-02`). */
  readonly heureReference?: string | null;
  /** Seuil minimal d'écart (m) sous lequel la marée est jugée étale. */
  readonly seuilEtaleM?: number;
}

/** Résultat déterministe de la tendance de marée. */
export interface ResultatTendanceMaree {
  /** `true` si la tendance a pu être estimée, `false` sinon. */
  readonly disponible: boolean;
  /** Tendance estimée (`montante`, `descendante`, `etale`) ou `null`. */
  readonly tendance: TendanceMaree | null;
  /** Nature : `"estimation"` ou `"indisponible"`. */
  readonly nature: "estimation" | "indisponible";
  /** Toujours `true`. */
  readonly estimation: true;
  /** Écart de hauteur mesuré sur la fenêtre (m), ou `null`. */
  readonly deltaM: number | null;
  /** Explication lisible pour l'utilisateur. */
  readonly explication: string;
}

const SEUIL_ETALE_DEFAUT_M = 0.05;

function extraireMinutes(heure: string): number | null {
  const matchHm = /^(\d{2}):(\d{2})$/u.exec(heure.trim());
  if (matchHm !== null) {
    const h = Number(matchHm[1]);
    const m = Number(matchHm[2]);
    return h * 60 + m;
  }
  const ts = Date.parse(heure);
  if (!Number.isNaN(ts)) {
    return ts;
  }
  return null;
}

function trierHauteurs(
  hauteurs: readonly PointHauteurMaree[],
): readonly PointHauteurMaree[] {
  const valides = hauteurs.filter(
    (p) =>
      typeof p.hauteurM === "number" &&
      Number.isFinite(p.hauteurM) &&
      typeof p.heure === "string" &&
      p.heure.trim().length > 0,
  );
  return [...valides].sort((a, b) => {
    const ta = extraireMinutes(a.heure);
    const tb = extraireMinutes(b.heure);
    if (ta !== null && tb !== null && ta !== tb) {
      return ta - tb;
    }
    return a.heure.localeCompare(b.heure, "fr");
  });
}

function libelleTendance(tendance: TendanceMaree): string {
  if (tendance === TENDANCE_MAREE_MONTANTE) {
    return "montante";
  }
  if (tendance === TENDANCE_MAREE_DESCENDANTE) {
    return "descendante";
  }
  return "étale";
}

/**
 * Déduit la tendance de la marée (`montante`, `descendante`, `etale`) à partir
 * des hauteurs modélisées, présentée comme une estimation (`SRV-DOM-051`).
 *
 * @param entree - Hauteurs modélisées, heure de référence et seuil d'étale.
 * @returns Tendance estimée ou état indisponible si moins de deux points valides.
 */
export function evaluerTendanceMaree(
  entree: Readonly<EntreeTendanceMaree>,
): ResultatTendanceMaree {
  const serie = trierHauteurs(entree.hauteurs);
  const premier = serie[0];
  const dernier = serie[serie.length - 1];
  if (serie.length < 2 || premier === undefined || dernier === undefined) {
    return Object.freeze({
      disponible: false,
      tendance: null,
      nature: "indisponible" as const,
      estimation: true as const,
      deltaM: null,
      explication:
        "Tendance de marée indisponible (hauteurs modélisées insuffisantes).",
    });
  }
  const seuil = entree.seuilEtaleM ?? SEUIL_ETALE_DEFAUT_M;
  const deltaM = Number((dernier.hauteurM - premier.hauteurM).toFixed(3));
  let tendance: TendanceMaree = TENDANCE_MAREE_ETALE;
  if (deltaM > seuil) {
    tendance = TENDANCE_MAREE_MONTANTE;
  } else if (deltaM < -seuil) {
    tendance = TENDANCE_MAREE_DESCENDANTE;
  }
  return Object.freeze({
    disponible: true,
    tendance,
    nature: "estimation" as const,
    estimation: true as const,
    deltaM,
    explication: `Tendance de marée ${libelleTendance(tendance)} (estimation d'après les hauteurs modélisées).`,
  });
}
