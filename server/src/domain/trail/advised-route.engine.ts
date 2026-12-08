/**
 * [SRV-DOM-048] Déclenchement, filtrage et classement du trajet conseillé
 * parmi les 3 parcours du panel pilote (`SPEC-TRAIL-07`, `REQ-008`, `REQ-023`,
 * `R-02`, `R-05`, `R-06`, `R-11`, `R-19`).
 *
 * @packageDocumentation
 */
import {
  alertesActivesPourSentiers,
  analyserDeclenchement,
  distanceHaversineM,
  evaluerAdmissibiliteCandidat,
  resoudreTypeSortie,
} from "./advised-route.helper.js";
import type {
  CandidatEcarte,
  CandidatTrajetConseille,
  EntreeTrajetConseille,
} from "./advised-route.types.js";

export type {
  CandidatEcarte,
  CandidatTrajetConseille,
  EntreeTrajetConseille,
  PassageTrajetConseille,
  PointGeoSimple,
} from "./advised-route.types.js";

/** Libellé indicatif lorsque le sentier désactivé est hors panel pilote. */
export const MESSAGE_HORS_PANEL =
  "trajet conseillé non disponible pour ce parcours" as const;

/** Libellé indicatif lorsqu'aucun candidat du panel pilote n'est valide. */
export const MESSAGE_AUCUN_CANDIDAT =
  "aucun trajet conseillé disponible" as const;

/** Trajet conseillé sélectionné avec ses métadonnées de classement. */
export type TrajetConseilleSelectionne = CandidatTrajetConseille &
  Readonly<{
    parcoursId: string;
    typeSortie: string;
    verdict: string;
    alertes: readonly unknown[];
    avertissementARisque: boolean;
  }>;

/** Résultat du moteur `choisirTrajetConseille`. */
export type ResultatTrajetConseille = Readonly<{
  declenche: boolean;
  issue:
    | "aucun_sentier_desactive"
    | "non_disponible_parcours"
    | "aucun_trajet_conseille"
    | "trajet_conseille";
  typeMessage: "non_disponible_parcours" | "aucun_trajet_conseille" | null;
  message: string | null;
  trajetConseille: TrajetConseilleSelectionne | null;
  verdict: string | null;
  avertissementARisque: boolean;
  alertes: readonly unknown[];
  candidatsEcartes: readonly CandidatEcarte[];
  trace: Readonly<{ candidatsEcartes: readonly CandidatEcarte[] }>;
}>;

const RANG_VERDICT: Readonly<Record<string, number>> = {
  favorable: 0,
  defavorable: 1,
  a_risque: 2,
};

function rangVerdict(verdict: unknown): number {
  if (typeof verdict !== "string") return 1;
  return RANG_VERDICT[verdict] ?? 1;
}

function conserveDepartEtArrivee(
  candidat: CandidatTrajetConseille,
  entree: EntreeTrajetConseille,
): boolean {
  const depChoisi = entree.trajetChoisi.departId;
  const arrChoisi = entree.trajetChoisi.arriveeId;
  if (!depChoisi || !arrChoisi) return false;
  return candidat.departId === depChoisi && candidat.arriveeId === arrChoisi;
}

function distanceDepartCandidat(
  candidat: CandidatTrajetConseille,
  entree: EntreeTrajetConseille,
): number {
  if (candidat.distanceDepartVolOiseauM !== undefined) {
    return candidat.distanceDepartVolOiseauM;
  }
  const ref = entree.pointDepartSaisi ?? entree.trajetChoisi.depart;
  return distanceHaversineM(ref, candidat.positionDepart ?? candidat.depart);
}

type CandidatEvalue = Readonly<{
  candidat: CandidatTrajetConseille;
  rangVerdict: number;
  conserveExtremites: boolean;
  sansAlerte: boolean;
  distanceM: number;
  alertes: readonly unknown[];
}>;

function comparerCandidats(a: CandidatEvalue, b: CandidatEvalue): number {
  if (a.rangVerdict !== b.rangVerdict) {
    return a.rangVerdict - b.rangVerdict;
  }
  if (a.conserveExtremites !== b.conserveExtremites) {
    return a.conserveExtremites ? -1 : 1;
  }
  if (a.sansAlerte !== b.sansAlerte) {
    return a.sansAlerte ? -1 : 1;
  }
  if (a.distanceM !== b.distanceM) {
    return a.distanceM - b.distanceM;
  }
  const idA = a.candidat.parcoursId ?? a.candidat.id ?? "";
  const idB = b.candidat.parcoursId ?? b.candidat.id ?? "";
  return idA.localeCompare(idB);
}

/**
 * Motif d'écartement d'un candidat admissible battu par le retenu : premier
 * critère de départage qui les sépare (ordre de `comparerCandidats`).
 *
 * @param perdant - Candidat écarté.
 * @param retenu - Candidat retenu.
 * @returns Code du motif.
 */
function motifDepartage(
  perdant: CandidatEvalue,
  retenu: CandidatEvalue,
): string {
  if (perdant.rangVerdict !== retenu.rangVerdict) return "verdict_inferieur";
  if (perdant.conserveExtremites !== retenu.conserveExtremites) {
    return "extremites_non_conservees";
  }
  if (perdant.sansAlerte !== retenu.sansAlerte) return "alerte_active";
  if (perdant.distanceM !== retenu.distanceM) return "distance_superieure";
  return "egalite_identifiant";
}

/**
 * Résultat sans trajet conseillé (non déclenché, hors panel, aucun candidat).
 *
 * @param params - Déclenchement, issue, message et candidats écartés.
 * @returns Résultat figé.
 */
function resultatSansTrajet(params: {
  readonly declenche: boolean;
  readonly issue: string;
  readonly message: string | null;
  readonly candidatsEcartes: readonly CandidatEcarte[];
}): ResultatTrajetConseille {
  return Object.freeze({
    declenche: params.declenche,
    issue: params.issue,
    typeMessage: params.message === null ? null : params.issue,
    message: params.message,
    trajetConseille: null,
    verdict: null,
    avertissementARisque: false,
    alertes: Object.freeze([]),
    candidatsEcartes: params.candidatsEcartes,
    trace: Object.freeze({ candidatsEcartes: params.candidatsEcartes }),
  }) as ResultatTrajetConseille;
}

/**
 * Écartement tracé d'un candidat non admissible (sentier et sens si connus).
 *
 * @param candidat - Candidat écarté.
 * @param evaluation - Motif et localisation de l'indisponibilité.
 * @returns Entrée figée.
 */
function ecartNonAdmissible(
  candidat: CandidatTrajetConseille,
  evaluation: Readonly<{
    motif: string;
    sentierId?: string;
    sens?: string | null;
  }>,
): CandidatEcarte {
  return Object.freeze({
    parcoursId: candidat.parcoursId ?? candidat.id ?? "",
    nom: candidat.nom ?? null,
    motif: evaluation.motif,
    ...(evaluation.sentierId === undefined
      ? {}
      : { sentierId: evaluation.sentierId, sens: evaluation.sens ?? null }),
  });
}

/**
 * Évalue les candidats du panel : admissibles classés selon les règles fixes,
 * et candidats écartés (non admissibles ou battus) triés par identifiant.
 *
 * @param entree - Entrée du moteur.
 * @param sentiersDesactives - Sentiers désactivés du trajet choisi.
 * @returns Candidats classés et écartés.
 */
function classerCandidats(
  entree: EntreeTrajetConseille,
  sentiersDesactives: ReturnType<
    typeof analyserDeclenchement
  >["sentiersDesactives"],
): {
  readonly meilleur: CandidatEvalue | undefined;
  readonly candidatsEcartes: readonly CandidatEcarte[];
} {
  const admissibles: CandidatEvalue[] = [];
  const ecartes: CandidatEcarte[] = [];
  for (const candidat of entree.candidats ?? []) {
    // R-06 / REQ-023 : un parcours hors panel pilote n'est jamais un candidat ;
    // il n'apparaît donc ni dans le résultat ni dans la trace.
    if (candidat.horsPanel === true || candidat.dansPanelPilote === false) {
      continue;
    }
    const evaluation = evaluerAdmissibiliteCandidat(
      candidat,
      entree,
      sentiersDesactives,
    );
    if (!evaluation.admissible) {
      ecartes.push(ecartNonAdmissible(candidat, evaluation));
      continue;
    }
    const ids =
      candidat.sentierIds ?? (candidat.sentierId ? [candidat.sentierId] : []);
    const alertes = alertesActivesPourSentiers(entree, ids, candidat.alertes);
    admissibles.push({
      candidat,
      rangVerdict: rangVerdict(candidat.verdict),
      conserveExtremites: conserveDepartEtArrivee(candidat, entree),
      sansAlerte: alertes.length === 0,
      distanceM: distanceDepartCandidat(candidat, entree),
      alertes,
    });
  }
  const [meilleur, ...perdants] = [...admissibles].sort(comparerCandidats);
  for (const perdant of perdants) {
    ecartes.push(
      Object.freeze({
        parcoursId: perdant.candidat.parcoursId ?? perdant.candidat.id ?? "",
        nom: perdant.candidat.nom ?? null,
        motif: motifDepartage(perdant, meilleur!),
      }),
    );
  }
  return {
    meilleur,
    candidatsEcartes: Object.freeze(
      [...ecartes].sort((a, b) => a.parcoursId.localeCompare(b.parcoursId)),
    ),
  };
}

/**
 * Détermine si un trajet conseillé est déclenché et sélectionne le meilleur
 * candidat du panel pilote selon les règles fixes de `SPEC-TRAIL-07`.
 *
 * @param entree - Trajet choisi, filtres, états, alertes et candidats du panel.
 * @returns Trajet conseillé retenu ou message d'absence/indisponibilité.
 */
export function choisirTrajetConseille(
  entree: EntreeTrajetConseille,
): ResultatTrajetConseille {
  const { aSentierDesactive, dansPanelPilote, sentiersDesactives } =
    analyserDeclenchement(entree);
  const aucun: readonly CandidatEcarte[] = Object.freeze([]);
  if (!aSentierDesactive) {
    return resultatSansTrajet({
      declenche: false,
      issue: "aucun_sentier_desactive",
      message: null,
      candidatsEcartes: aucun,
    });
  }
  if (!dansPanelPilote) {
    return resultatSansTrajet({
      declenche: true,
      issue: "non_disponible_parcours",
      message: MESSAGE_HORS_PANEL,
      candidatsEcartes: aucun,
    });
  }
  const { meilleur, candidatsEcartes } = classerCandidats(
    entree,
    sentiersDesactives,
  );
  if (meilleur === undefined) {
    return resultatSansTrajet({
      declenche: true,
      issue: "aucun_trajet_conseille",
      message: MESSAGE_AUCUN_CANDIDAT,
      candidatsEcartes,
    });
  }
  const trace = Object.freeze({ candidatsEcartes });

  const verdict =
    typeof meilleur.candidat.verdict === "string"
      ? meilleur.candidat.verdict
      : "favorable";
  const avertissementARisque = verdict === "a_risque";
  const typeSortie = resoudreTypeSortie(entree);
  const parcoursId = meilleur.candidat.parcoursId ?? meilleur.candidat.id ?? "";

  const trajetConseille: TrajetConseilleSelectionne = Object.freeze({
    ...meilleur.candidat,
    parcoursId,
    typeSortie,
    verdict,
    alertes: meilleur.alertes,
    avertissementARisque,
  });

  return Object.freeze({
    declenche: true,
    issue: "trajet_conseille",
    typeMessage: null,
    message: avertissementARisque
      ? "Avertissement : trajet conseillé jugé à risque"
      : null,
    trajetConseille,
    verdict,
    avertissementARisque,
    alertes: meilleur.alertes,
    candidatsEcartes,
    trace,
  });
}
