/**
 * @pendingAudit Sous-module extrait de `trail-itinerary-builder.helper.ts`
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes) : résolution des zones
 * traversées et construction des sentiers d'itinéraire avec état et alertes.
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  type SensPassage,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  NATURE_DATE_PRODUCTEUR,
  SECTEUR_SENTIER,
  TYPE_DONNEE_ETAT_SENTIER,
} from "@meteosport/shared/constants/weather.constants.js";
import type { DateDonnee } from "@meteosport/shared/types/common.types.js";
import type { SentierItineraire } from "@meteosport/shared/types/itinerary.types.js";

import {
  decouperAreteParZones,
  zonePrincipale,
  type ZoneMeteo,
} from "../../domain/meteo/index.js";
import {
  evaluerEtatSentier,
  passagesDeclencheurs,
  type PassageDeclencheur,
  type PassageTrajet,
} from "../../domain/trail/index.js";
import type { ForcageStocke } from "../../types/admin-repository.types.js";
import type { SentierStocke } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { ServiceAlertes } from "../admin/alert.service.js";
import { ajouterMessagePanne } from "../meteo/weather-read-format.service.js";
import type { PassageMeteoEvalue } from "../calc/itinerary-assessment.service.js";
import type { GrapheSentiersEnMemoire } from "../referential/trail-graph.service.js";
import { evaluerCriteresCumulSentier } from "./trail-criteria-cumul.service.js";
import {
  evaluerCriteresSentierSurPassages,
  meteoDuPassage,
} from "./trail-itinerary-mapper.service.js";

/**
 * Résout la zone principale de chaque sentier traversé et le nom des zones.
 *
 * @param passages - Passages.
 * @param sentiersParId - Sentiers par id.
 * @param zonesMeteo - Zones meteo.
 * @param obtenirGrapheEnMemoire - Obtenir graphe en memoire.
 * @returns Valeur de type `{ readonly zoneParSentier: ReadonlyMap<string, string>; readonly nomsZone: ReadonlyMap<string, string>; }`.
 */
export function resoudreZonesParSentier(
  passages: readonly PassageTrajet[],
  sentiersParId: ReadonlyMap<string, SentierStocke>,
  zonesMeteo: readonly ZoneMeteo[] = [],
  obtenirGrapheEnMemoire?: () => GrapheSentiersEnMemoire | null,
): {
  readonly zoneParSentier: ReadonlyMap<string, string>;
  readonly nomsZone: ReadonlyMap<string, string>;
} {
  const nomsZone = new Map(zonesMeteo.map((z) => [z.identifiant, z.nom]));
  const grapheMem = obtenirGrapheEnMemoire?.() ?? null;
  const zoneParSentier = new Map<string, string>();

  if (grapheMem) {
    for (const arete of grapheMem.aretes) {
      const z = zonePrincipale(arete.tronconsParZone);
      if (z) {
        zoneParSentier.set(arete.sentierId, z);
      }
    }
  }

  for (const p of passages) {
    if (zoneParSentier.has(p.sentierId) || zonesMeteo.length === 0) {
      continue;
    }
    const s = sentiersParId.get(p.sentierId);
    const coords = (s?.trace.coordinates ?? []) as readonly (readonly [
      number,
      number,
      number,
    ])[];
    const points = coords.map(([lon, lat, alt]) => ({
      longitude: lon,
      latitude: lat,
      altitude: alt,
    }));
    if (points.length >= 2) {
      const decoup = decouperAreteParZones({ points, zones: zonesMeteo });
      const principale = zonePrincipale(decoup.parties);
      if (principale) {
        zoneParSentier.set(p.sentierId, principale);
      }
    }
  }

  return { zoneParSentier, nomsZone };
}

function mapperRegleEtat(
  libelle: string,
  dateDonnee: DateDonnee | null,
  declencheur?: PassageDeclencheur,
) {
  return {
    code: libelle,
    libelle,
    sens: declencheur?.sens ?? null,
    heurePassage: declencheur?.heurePassage ?? null,
    dateDonnee,
  };
}

/** Passage d'un sentier et sa météo évaluée sur un créneau horaire. */
type PassageEvalue = {
  readonly passage: PassageTrajet;
  readonly meteo: PassageMeteoEvalue | undefined;
};

/**
 * Regroupe les passages par sentier, dans l'ordre du trajet : sens empruntés
 * et créneaux horaires évalués de chaque passage (R-03 : zone × heure).
 *
 * @param passages - Passages du trajet.
 * @param evaluationPassages - Météo évaluée par tronçon.
 * @returns Ordre des sentiers, sens et passages par sentier.
 */
function regrouperPassages(
  passages: readonly PassageTrajet[],
  evaluationPassages: readonly PassageMeteoEvalue[],
): {
  readonly ordreIds: readonly string[];
  readonly sensParId: ReadonlyMap<string, Set<SensPassage>>;
  readonly passagesParSentier: ReadonlyMap<string, PassageEvalue[]>;
} {
  const ordreIds: string[] = [];
  const sensParId = new Map<string, Set<SensPassage>>();
  const passagesParSentier = new Map<string, PassageEvalue[]>();
  passages.forEach((p, idx) => {
    if (!sensParId.has(p.sentierId)) {
      ordreIds.push(p.sentierId);
      sensParId.set(p.sentierId, new Set());
      passagesParSentier.set(p.sentierId, []);
    }
    sensParId
      .get(p.sentierId)!
      .add(
        p.sens === SENS_PASSAGE_RETOUR
          ? SENS_PASSAGE_RETOUR
          : SENS_PASSAGE_ALLER,
      );
    const parties = meteoDuPassage(evaluationPassages, p.sentierId, idx);
    const liste = passagesParSentier.get(p.sentierId)!;
    if (parties.length === 0) {
      liste.push({ passage: p, meteo: undefined });
    }
    for (const meteo of parties) {
      liste.push({ passage: p, meteo });
    }
  });
  return { ordreIds, sensParId, passagesParSentier };
}

/**
 * Évalue l'état et les alertes de chaque sentier emprunté (`SPEC-TRAIL-05`).
 *
 * @param params - Params.
 * @returns Valeur de type `Promise<readonly SentierItineraire[]>`.
 */
export async function construireSentiersItineraire(params: {
  readonly passages: readonly PassageTrajet[];
  readonly sentiersParId: ReadonlyMap<string, SentierStocke>;
  readonly forcagesTous: readonly ForcageStocke[];
  readonly alertesMap: Awaited<
    ReturnType<ServiceAlertes["listerAlertesEnCoursActivites"]>
  >;
  readonly depotMeteo: Pick<
    DepotMeteo,
    "lireEtatsSentier" | "lireHistoriquePluies" | "estEnPanne"
  >;
  readonly maintenant: Date;
  readonly dateDepart: Date;
  readonly evaluationPassages?: readonly PassageMeteoEvalue[];
  /** Zone principale de chaque sentier (critères de cumul sans zone). */
  readonly zoneParSentier?: ReadonlyMap<string, string>;
}): Promise<readonly SentierItineraire[]> {
  const { ordreIds, sensParId, passagesParSentier } = regrouperPassages(
    params.passages,
    params.evaluationPassages ?? [],
  );

  const resultat: SentierItineraire[] = [];
  for (const id of ordreIds) {
    const stocke = params.sentiersParId.get(id);
    const infosEtat = await params.depotMeteo.lireEtatsSentier(id);
    const isEtatEnPanne =
      (await params.depotMeteo.estEnPanne?.("etat_sentiers", id)) ?? false;
    const forcagesSentier = params.forcagesTous.filter(
      (f) => f.sentierId === id,
    );
    const alertesAffichees = params.alertesMap.get(id)?.alertes ?? [];
    const fActif = forcagesSentier.find(
      (f) =>
        f.retireLe === null &&
        (f.expireLe === null ||
          f.expireLe.getTime() > params.maintenant.getTime()),
    );
    const issuesCriteres = [
      ...evaluerCriteresSentierSurPassages(
        stocke?.criteresSecurite ?? [],
        passagesParSentier.get(id) ?? [],
      ),
      ...(await evaluerCriteresCumulSentier({
        criteres: stocke?.criteresSecurite ?? [],
        depotMeteo: params.depotMeteo,
        zoneSentier: params.zoneParSentier?.get(id),
        maintenant: params.maintenant,
        sens: sensParId.get(id)?.has(SENS_PASSAGE_ALLER)
          ? SENS_PASSAGE_ALLER
          : SENS_PASSAGE_RETOUR,
      })),
    ];

    const declencheurs = passagesDeclencheurs(issuesCriteres);
    const evalEtat = evaluerEtatSentier({
      sentierId: id,
      sentier: {
        id,
        nom: stocke?.nom ?? id,
        dansPanelPilote: stocke?.estPanelPilote ?? false,
        criteres: stocke?.criteresSecurite ?? [],
      },
      informationsEtat: infosEtat.map((i) => ({
        source: i.source,
        etat: i.etat,
        date: i.majLe,
      })),
      forcage: fActif
        ? {
            etat: fActif.etatForce,
            debut: fActif.poseLe,
            fin: fActif.expireLe,
            retireLe: fActif.retireLe,
          }
        : undefined,
      issuesCriteres,
      alertes: alertesAffichees.map((a) => ({
        id: a.id,
        contenu: a.contenu,
        debut: a.debut,
        expireLe: a.expireLe,
      })),
      instant: params.maintenant,
      heureDepart: params.dateDepart,
    });
    const sens = [...(sensParId.get(id) ?? [SENS_PASSAGE_ALLER])];
    resultat.push({
      id,
      nom: stocke?.nom ?? id,
      cotation: stocke?.cotationOfficielle ?? null,
      estPilote: stocke?.estPanelPilote ?? false,
      passages: sens,
      etat: {
        etat: evalEtat.etat,
        miseAJour: evalEtat.dateInfoEtat
          ? { date: evalEtat.dateInfoEtat, nature: NATURE_DATE_PRODUCTEUR }
          : null,
        libelle: evalEtat.libelleEtat,
        aucuneInformation: evalEtat.disponibleParDefaut,
        forcage: fActif
          ? { etat: fActif.etatForce, depuis: fActif.poseLe.toISOString() }
          : null,
        reglesDeclenchees: evalEtat.reglesDeclenchees.map((r) =>
          mapperRegleEtat(
            r,
            evalEtat.dateInfoEtat
              ? { date: evalEtat.dateInfoEtat, nature: NATURE_DATE_PRODUCTEUR }
              : null,
            declencheurs.get(r),
          ),
        ),
        reglesNonEvaluables: evalEtat.reglesNonEvaluables.map((r) =>
          mapperRegleEtat(r, null),
        ),
        alerte: evalEtat.alertes[0] ?? null,
        message: ajouterMessagePanne(
          evalEtat.message ?? null,
          isEtatEnPanne,
          TYPE_DONNEE_ETAT_SENTIER,
          { type: SECTEUR_SENTIER, nom: stocke?.nom ?? id },
        ),
      },
      alertes: [...alertesAffichees],
    });
  }
  return resultat;
}
