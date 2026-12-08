/**
 * @pendingAudit Sous-module extrait de `track-validation.service.ts` (`SRV-SVC-034`)
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes par fichier) : sélection du trajet
 * candidat, extraction des arêtes orientées et mapping du rappel de validation.
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  TYPE_PARCOURS_PROCHE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
  type TypeTrajet,
} from "@meteosport/shared/constants/trail.constants.js";
import type { RappelValidation } from "@meteosport/shared/types/gpx.types.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";
import type { AlertePrioritaire } from "@meteosport/shared/types/weather.types.js";
import {
  NATURE_DATE_PRODUCTEUR,
  VIGILANCE_ROUGE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";

import type {
  AlertePrioritaireValidationGpx,
  RappelValidationGpx,
} from "../../domain/gpx/index.js";
import type { AreteTraceValide } from "../../types/http.types.js";
import type { SentierStocke } from "../../types/referential-repository.types.js";
import type { DependancesReevaluationGpx } from "./gpx-revaluation.service.js";
import type { DerniereRechercheSession } from "../../types/gpx-session.types.js";

/**
 * Sélectionne le trajet candidat dans la dernière recherche en session.
 *
 * @param type - Type.
 * @param recherche - Recherche.
 * @returns Valeur de type `Trajet | null`.
 */
export function selectionnerTrajetCandidat(
  type: TypeTrajet,
  recherche: DerniereRechercheSession | null | undefined,
): Trajet | null {
  if (!recherche) {
    return null;
  }
  if (type === TYPE_TRAJET_CHOISI) {
    return recherche.trajetChoisi;
  }
  if (type === TYPE_TRAJET_CONSEILLE) {
    return recherche.trajetConseille;
  }
  if (type === TYPE_PARCOURS_PROCHE) {
    return recherche.parcoursProche;
  }
  return null;
}

function distanceCarreCoord(
  a: readonly number[],
  b: readonly number[],
): number {
  const dx = (a[0] ?? 0) - (b[0] ?? 0);
  const dy = (a[1] ?? 0) - (b[1] ?? 0);
  return dx * dx + dy * dy;
}

function determinerSensArete(
  coordsTroncon: readonly (readonly number[])[],
  sentier: SentierStocke | null,
): "direct" | "inverse" {
  const debutTroncon = coordsTroncon[0];
  const coordsSentier = sentier?.trace.coordinates;
  if (!debutTroncon || !coordsSentier || coordsSentier.length < 2) {
    return "direct";
  }
  const debutSentier = coordsSentier[0];
  const finSentier = coordsSentier.at(-1);
  if (!debutSentier || !finSentier) {
    return "direct";
  }
  const dDebut = distanceCarreCoord(debutTroncon, debutSentier);
  const dFin = distanceCarreCoord(debutTroncon, finSentier);
  return dDebut <= dFin ? "direct" : "inverse";
}

/**
 * Extrait la suite dédoublonnée des arêtes orientées du trajet.
 *
 * @param trajet - Trajet.
 * @param lireSentier - Lire sentier.
 * @returns Valeur de type `Promise<readonly AreteTraceValide[]>`.
 */
export async function extraireAretesOrientees(
  trajet: Trajet,
  lireSentier: DependancesReevaluationGpx["depotReferentiel"]["lireSentier"],
): Promise<readonly AreteTraceValide[]> {
  const tronconsAller = trajet.troncons.filter(
    (t) => t.sens === SENS_PASSAGE_ALLER,
  );
  const sourceTroncons =
    tronconsAller.length > 0 ? tronconsAller : trajet.troncons;
  const aretes: AreteTraceValide[] = [];
  for (const troncon of sourceTroncons) {
    if (aretes.at(-1)?.sentierId === troncon.sentierId) {
      continue;
    }
    const sentier = await lireSentier(troncon.sentierId);
    const sens = determinerSensArete(troncon.trace.coordinates, sentier);
    aretes.push({ sentierId: troncon.sentierId, sens });
  }
  return aretes;
}

function mapperAlertePrioritaire(
  alerte: AlertePrioritaireValidationGpx | null,
  dateDonnee: string,
): AlertePrioritaire | null {
  if (!alerte) {
    return null;
  }
  const niveau: NiveauVigilance =
    alerte.niveau === VIGILANCE_ROUGE ? VIGILANCE_ROUGE : "orange";
  return {
    message: alerte.message,
    vigilances: [
      {
        zoneId: null,
        commune: null,
        niveau,
        phenomene: null,
        majeure: true,
        dateDonnee: {
          date: dateDonnee,
          nature: NATURE_DATE_PRODUCTEUR,
        },
      },
    ],
  };
}

/**
 * Convertit un rappel domaine en rappel conforme au contrat HTTP partagé.
 *
 * @param rappel - Rappel.
 * @param trajet - Trajet.
 * @param dateDonnee - Date donnee.
 * @returns Valeur de type `RappelValidation`.
 */
export function mapperRappelContrat(
  rappel: RappelValidationGpx,
  trajet: Trajet,
  dateDonnee: string,
): RappelValidation {
  return {
    verdict: rappel.verdict,
    sentiersDesactives: [...rappel.sentiersDesactives],
    sentiersEtatInconnu: [...rappel.sentiersEtatInconnu],
    alertes: trajet.sentiers.flatMap((s) => s.alertes),
    alertePrioritaire: mapperAlertePrioritaire(
      rappel.alertePrioritaire,
      dateDonnee,
    ),
    message: rappel.message,
  };
}

const MOTIF_UUID_POINT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extraireNomPoint(
  point: CriteresRecherche["depart"] | undefined,
): string | null {
  if (!point) {
    return null;
  }
  if (point.type === "position") {
    const libelle = point.libelle?.trim();
    return libelle ? libelle : null;
  }
  const identifiant = point.id.trim();
  if (!identifiant || MOTIF_UUID_POINT.test(identifiant)) {
    return null;
  }
  return identifiant;
}

function extraireBorneNomSentier(
  nom: string | undefined,
  cote: "debut" | "fin",
  repli: string,
): string {
  const propre = nom?.trim();
  if (!propre) {
    return repli;
  }
  const parties = propre
    .split("→")
    .map((partie) => partie.trim())
    .filter((partie) => partie.length > 0);
  if (parties.length >= 2) {
    return (cote === "debut" ? parties[0] : parties.at(-1)) ?? repli;
  }
  return propre;
}

/**
 * Construit les libellés de départ, d'arrivée et de parcours pour le tracé.
 *
 * @param type - Type.
 * @param recherche - Recherche.
 * @param trajet - Trajet.
 * @returns Valeur de type `{ readonly nomDepart: string; readonly nomArrivee: string; readonly nomParcours: string; }`.
 */
export function construireLibellesParcours(
  type: TypeTrajet,
  recherche: DerniereRechercheSession,
  trajet: Trajet,
): {
  readonly nomDepart: string;
  readonly nomArrivee: string;
  readonly nomParcours: string;
} {
  const criteres = recherche.criteres as Partial<CriteresRecherche>;
  const departNomme = extraireNomPoint(criteres.depart);
  const arriveeNommee = extraireNomPoint(criteres.arrivee);
  if (type === TYPE_TRAJET_CHOISI && departNomme && arriveeNommee) {
    return {
      nomDepart: departNomme,
      nomArrivee: arriveeNommee,
      nomParcours: `${departNomme} → ${arriveeNommee}`,
    };
  }
  const nomDepart = extraireBorneNomSentier(
    trajet.sentiers[0]?.nom,
    "debut",
    "depart",
  );
  const nomArrivee = extraireBorneNomSentier(
    trajet.sentiers.at(-1)?.nom,
    "fin",
    "arrivee",
  );
  return {
    nomDepart,
    nomArrivee,
    nomParcours: `${nomDepart} → ${nomArrivee}`,
  };
}
