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

  if (!aSentierDesactive) {
    return Object.freeze({
      declenche: false,
      issue: "aucun_sentier_desactive",
      typeMessage: null,
      message: null,
      trajetConseille: null,
      verdict: null,
      avertissementARisque: false,
      alertes: Object.freeze([]),
      candidatsEcartes: Object.freeze([]),
      trace: Object.freeze({ candidatsEcartes: Object.freeze([]) }),
    });
  }

  if (!dansPanelPilote) {
    return Object.freeze({
      declenche: true,
      issue: "non_disponible_parcours",
      typeMessage: "non_disponible_parcours",
      message: MESSAGE_HORS_PANEL,
      trajetConseille: null,
      verdict: null,
      avertissementARisque: false,
      alertes: Object.freeze([]),
      candidatsEcartes: Object.freeze([]),
      trace: Object.freeze({ candidatsEcartes: Object.freeze([]) }),
    });
  }

  const candidatsBruts = entree.candidats ?? [];
  const admissibles: CandidatEvalue[] = [];
  const ecartes: CandidatEcarte[] = [];

  for (const candidat of candidatsBruts) {
    const evalAdmissibilite = evaluerAdmissibiliteCandidat(
      candidat,
      entree,
      sentiersDesactives,
    );
    if (!evalAdmissibilite.admissible) {
      ecartes.push(
        Object.freeze({
          parcoursId: candidat.parcoursId ?? candidat.id ?? "",
          nom: candidat.nom ?? null,
          motif: evalAdmissibilite.motif,
        }),
      );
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

  const candidatsEcartes = Object.freeze(
    [...ecartes].sort((a, b) => a.parcoursId.localeCompare(b.parcoursId)),
  );
  const trace = Object.freeze({ candidatsEcartes });

  if (admissibles.length === 0) {
    return Object.freeze({
      declenche: true,
      issue: "aucun_trajet_conseille",
      typeMessage: "aucun_trajet_conseille",
      message: MESSAGE_AUCUN_CANDIDAT,
      trajetConseille: null,
      verdict: null,
      avertissementARisque: false,
      alertes: Object.freeze([]),
      candidatsEcartes,
      trace,
    });
  }

  const meilleur = [...admissibles].sort(comparerCandidats)[0]!;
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
