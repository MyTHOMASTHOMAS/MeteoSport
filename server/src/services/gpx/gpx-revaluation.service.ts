/**
 * @pendingAudit Sous-module extrait des services GPX (`SRV-SVC-034`, `SRV-SVC-035`)
 * pour respecter `SPEC-ARCH-07` et éviter la duplication : relecture en base et
 * réévaluation de l'état des sentiers, du verdict, des alertes R-11 et des
 * vigilances R-19 au moment de la validation ou du téléchargement.
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  type TypeSortie,
  type TypeTrajet,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
} from "@meteosport/shared/constants/weather.constants.js";
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type {
  AlertePrioritaireValidationGpx,
  AlerteValidationGpx,
  SentierValidationGpx,
} from "../../domain/gpx/index.js";
import type { ZoneMeteo } from "../../domain/meteo/index.js";
import type { PassageTrajet, TrajetChoisi } from "../../domain/trail/index.js";
import type { DepotAdministration } from "../../types/admin-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AreteTraceValide } from "../../types/http.types.js";
import type {
  DepotReferentiel,
  SentierStocke,
} from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { ServiceAlertes } from "../admin/alert.service.js";
import type { ServiceEvaluationItineraire } from "../calc/itinerary-assessment.service.js";
import type { GrapheSentiersEnMemoire } from "../referential/trail-graph.service.js";
import {
  assemblerTrajetComplet,
  normaliserHeureDepartJourMeme,
} from "../trail/trail-itinerary-builder.service.js";

/** Dépendances communes pour réévaluer un tracé GPX. */
export interface DependancesReevaluationGpx {
  readonly horloge: Horloge;
  readonly depotReferentiel: Pick<
    DepotReferentiel,
    "lireSentier" | "listerPointsEau"
  >;
  readonly depotAdministration: Pick<
    DepotAdministration,
    "listerForcagesNonLeves"
  >;
  readonly depotMeteo: Pick<
    DepotMeteo,
    "lireEtatsSentier" | "lireVigilances" | "lireHistoriquePluies"
  > &
    Partial<Pick<DepotMeteo, "estEnPanne">>;
  readonly serviceAlertes: Pick<
    ServiceAlertes,
    "listerAlertesEnCoursActivites"
  >;
  readonly serviceEvaluation: ServiceEvaluationItineraire;
  readonly zonesMeteo?: readonly ZoneMeteo[];
  readonly obtenirGrapheEnMemoire?: () => GrapheSentiersEnMemoire | null;
  readonly echelleCotation?: readonly string[];
}

/** Résultat complet de la réévaluation d'un tracé GPX. */
export interface ResultatReevaluationGpx {
  readonly trajet: Trajet;
  readonly sentiersStockes: readonly SentierStocke[];
  readonly sentiersValidation: readonly SentierValidationGpx[];
  readonly alertesValidation: readonly AlerteValidationGpx[];
  readonly alertePrioritaire: AlertePrioritaireValidationGpx | null;
}

function construirePassagesDepuisSentier(
  sentier: SentierStocke,
  sensArete: "direct" | "inverse",
  sensPassage: typeof SENS_PASSAGE_ALLER | typeof SENS_PASSAGE_RETOUR,
): PassageTrajet {
  const coords = sentier.trace.coordinates as readonly (readonly [
    number,
    number,
    number,
  ])[];
  const ptsBruts = coords.map(([lon, lat, alt]) => ({ lon, lat, alt }));
  const estInverse = sensArete === "inverse";
  const geometrie = estInverse ? [...ptsBruts].reverse() : ptsBruts;
  const j0 = sentier.jonctionIds[0] ?? `${sentier.id}:depart`;
  const j1 = sentier.jonctionIds[1] ?? `${sentier.id}:arrivee`;
  return {
    sentierId: sentier.id,
    nomSentier: sentier.nom,
    sens: sensPassage,
    departId: estInverse ? j1 : j0,
    arriveeId: estInverse ? j0 : j1,
    longueurM: sentier.longueurMetres,
    denivelePositifM: estInverse
      ? sentier.deniveleNegatifM
      : sentier.denivelePositifM,
    deniveleNegatifM: estInverse
      ? sentier.denivelePositifM
      : sentier.deniveleNegatifM,
    cotation: sentier.cotationOfficielle,
    dansPanelPilote: sentier.estPanelPilote,
    geometrie,
  };
}

function construireTrajetChoisiDepuisAretes(
  aretes: readonly AreteTraceValide[],
  sentiersParId: ReadonlyMap<string, SentierStocke>,
  typeTrajet: TypeTrajet,
  typeSortie: TypeSortie,
): TrajetChoisi | null {
  const aller: PassageTrajet[] = [];
  for (const arete of aretes) {
    const s = sentiersParId.get(arete.sentierId);
    if (!s) {
      return null;
    }
    aller.push(
      construirePassagesDepuisSentier(s, arete.sens, SENS_PASSAGE_ALLER),
    );
  }
  const premier = aller[0];
  const dernier = aller.at(-1);
  if (!premier || !dernier) {
    return null;
  }
  const allerRetour = typeSortie === TYPE_SORTIE_ALLER_RETOUR;
  const retour: PassageTrajet[] = allerRetour
    ? [...aller].reverse().map((p) => ({
        ...p,
        sens: SENS_PASSAGE_RETOUR,
        departId: p.arriveeId,
        arriveeId: p.departId,
        denivelePositifM: p.deniveleNegatifM,
        deniveleNegatifM: p.denivelePositifM,
        geometrie: [...p.geometrie].reverse(),
      }))
    : [];
  const passages = [...aller, ...retour];
  return {
    type: typeTrajet,
    departId: premier.departId,
    arriveeId: allerRetour ? premier.departId : dernier.arriveeId,
    typeSortie,
    allerRetour,
    passages,
    longueurM: passages.reduce((acc, p) => acc + p.longueurM, 0),
    denivelePositifM: passages.reduce((acc, p) => acc + p.denivelePositifM, 0),
    deniveleNegatifM: passages.reduce((acc, p) => acc + p.deniveleNegatifM, 0),
    geometrie: passages.flatMap((p) => p.geometrie),
    horsPanelPilote: passages.some((p) => !p.dansPanelPilote),
  };
}

async function detecterVigilanceMajeure(
  zoneIds: readonly string[],
  depotMeteo: Pick<DepotMeteo, "lireVigilances">,
  maintenant: Date,
): Promise<AlertePrioritaireValidationGpx | null> {
  for (const zoneId of zoneIds) {
    const vigilances = await depotMeteo.lireVigilances(zoneId);
    const majeure = vigilances.find(
      (v) =>
        (v.niveau === VIGILANCE_ORANGE || v.niveau === VIGILANCE_ROUGE) &&
        v.debut.getTime() <= maintenant.getTime() &&
        (v.fin === null || v.fin.getTime() >= maintenant.getTime()),
    );
    if (majeure) {
      return {
        niveau: majeure.niveau,
        message: `Vigilance officielle majeure (${majeure.niveau}) en cours sur la zone ${zoneId}.`,
      };
    }
  }
  return null;
}

/**
 * Formate un instant en ISO 8601 avec décalage `+04:00` (La Réunion).
 *
 * @param instant - Instant.
 * @returns Valeur de type `string`.
 */
export function formaterIsoReunion(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const pad2 = (n: number): string => String(n).padStart(2, "0");
  return `${String(c.annee).padStart(4, "0")}-${pad2(c.mois)}-${pad2(c.jour)}T${pad2(c.heure)}:${pad2(c.minute)}:${pad2(c.seconde)}.000+04:00`;
}

/**
 * Relit les sentiers, forçages, états, météo, alertes et vigilances puis
 * réévalue le tracé à l'instant courant de l'horloge.
 *
 * @param params - Arêtes, type de trajet/sortie, heure de départ et profil.
 * @param deps - Dépôts et services injectés.
 * @returns Tracé réévalué et données prêtes pour `domain/gpx/`, ou `null` si un sentier manque.
 */
export async function reevaluerTraceGpx(
  params: Readonly<{
    readonly aretes: readonly AreteTraceValide[];
    readonly typeTrajet: TypeTrajet;
    readonly typeSortie: TypeSortie;
    readonly heureDepartIso: string;
    readonly profil?: Readonly<Record<string, unknown>> | null;
  }>,
  deps: Readonly<DependancesReevaluationGpx>,
): Promise<ResultatReevaluationGpx | null> {
  const maintenant = deps.horloge.maintenant();
  const idsUniques = [...new Set(params.aretes.map((a) => a.sentierId))];
  const lus = await Promise.all(
    idsUniques.map((id) => deps.depotReferentiel.lireSentier(id)),
  );
  const sentiersParId = new Map<string, SentierStocke>();
  for (const s of lus) {
    if (s) {
      sentiersParId.set(s.id, s);
    }
  }
  const trajetChoisi = construireTrajetChoisiDepuisAretes(
    params.aretes,
    sentiersParId,
    params.typeTrajet,
    params.typeSortie,
  );
  if (!trajetChoisi) {
    return null;
  }

  const heureDepart = normaliserHeureDepartJourMeme(
    params.heureDepartIso,
    false,
    maintenant,
  );
  const trajet = await assemblerTrajetComplet(deps, {
    trajetChoisi,
    sentiersParId,
    maintenant,
    heureDepart,
    profil: params.profil,
  });

  const zonesCouvertes = new Set<string>(trajet.zones.map((z) => z.zoneId));
  for (const z of deps.zonesMeteo ?? []) {
    zonesCouvertes.add(z.identifiant);
  }
  const alertePrioritaire = await detecterVigilanceMajeure(
    [...zonesCouvertes],
    deps.depotMeteo,
    maintenant,
  );

  const sentiersStockes = params.aretes
    .map((a) => sentiersParId.get(a.sentierId))
    .filter((s): s is SentierStocke => s !== undefined);

  const sentiersValidation: SentierValidationGpx[] = trajet.sentiers.map(
    (s) => ({
      id: s.id,
      nom: s.nom,
      etat: s.etat.etat,
    }),
  );

  const alertesValidation: AlerteValidationGpx[] = trajet.sentiers.flatMap(
    (s) =>
      s.alertes.map((a) => ({
        id: a.id,
        titre: a.contenu,
        description: a.contenu,
      })),
  );

  return {
    trajet,
    sentiersStockes,
    sentiersValidation,
    alertesValidation,
    alertePrioritaire,
  };
}
