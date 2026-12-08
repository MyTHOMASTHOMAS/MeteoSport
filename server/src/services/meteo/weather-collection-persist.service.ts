/**
 * @pendingAudit Sous-module extrait de `weather-collection.service.ts`
 * (SRV-SVC-021) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * routage de la persistance datée (prévisions, marines, vigilances, état sentiers).
 *
 * @packageDocumentation
 */
import {
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
  type NatureDate,
} from "@meteosport/shared/constants/weather.constants.js";

import {
  genererUuidStable,
  genererUuidV4,
} from "../../libs/crypto/uuid.lib.js";
import type {
  CreneauMarinStocke,
  DepotMeteo,
  PointEauRecu,
  VigilanceStockee,
} from "../../types/weather-repository.types.js";
import type {
  ReponseSourceDatee,
  SecteurCollecte,
  TypeDonneeSource,
} from "../../types/weather-source.types.js";

import {
  estObjet,
  extraireTableauObjets,
  nombreFini,
  parserDateCollecte,
  persisterPrevisionsEtPluies,
  resoudreCreneauHoraire,
  tronquerHeurePleine,
} from "./weather-collection-previsions.service.js";

/**
 * Résout l'horodatage `maj_le` à persister (date producteur prioritaire,
 * sinon date de réception).
 *
 * @param reponse - Réponse datée de la source.
 * @param maintenant - Instant de repli.
 * @returns Date `maj_le` valide.
 */
export function resoudreMajLe(
  reponse: ReponseSourceDatee,
  maintenant: Readonly<Date>,
): Date {
  return (
    parserDateCollecte(reponse.dateMiseAJour) ??
    parserDateCollecte(reponse.dateReception) ??
    new Date(maintenant.getTime())
  );
}

/**
 * Résout la nature de l'horodatage `maj_le` : celle annoncée par la source,
 * sinon « producteur » si la source a daté sa donnée, « réception » sinon
 * (`SPEC-METEO-06` cas limite 6).
 *
 * @param reponse - Réponse datée de la source.
 * @returns Nature de la date à enregistrer avec `maj_le`.
 */
export function resoudreNatureDate(reponse: ReponseSourceDatee): NatureDate {
  if (reponse.natureDate === NATURE_DATE_RECEPTION) {
    return NATURE_DATE_RECEPTION;
  }
  return parserDateCollecte(reponse.dateMiseAJour) !== null
    ? NATURE_DATE_PRODUCTEUR
    : NATURE_DATE_RECEPTION;
}

/** Options de persistance d'une réponse collectée. */
export interface OptionsPersistanceCollecte {
  /** Dépôt météo. */
  readonly depot: DepotMeteo;
  /** Type de donnée livré. */
  readonly typeDonnee: TypeDonneeSource;
  /** Code de source. */
  readonly sourceId: string;
  /** Secteur collecté. */
  readonly secteur: SecteurCollecte;
  /** Réponse datée. */
  readonly reponse: ReponseSourceDatee;
  /** Horodatage effectif. */
  readonly majLe: Readonly<Date>;
  /** Nature de l'horodatage (producteur ou réception, `REQ-104`). */
  readonly natureDate: NatureDate;
}

/**
 * Persiste les données marines d'un spot (`Open-Meteo Marine` ou équivalent).
 *
 * @param options - Paramètres de persistance marine.
 * @returns Promesse résolue après écriture.
 */
async function persisterMarines(
  options: Readonly<OptionsPersistanceCollecte>,
): Promise<void> {
  const { depot, sourceId, secteur, reponse, majLe, natureDate } = options;
  const spotId = secteur.id;
  const bruts = extraireTableauObjets(reponse.donnees, [
    "creneaux",
    "creneauxMarins",
    "donneesMarines",
  ]);
  if (bruts === null || bruts.length === 0) {
    // Réponse sans créneaux : ses valeurs directes (houle du spot) valent
    // pour l'heure de la mise à jour ; absentes, elles restent nulles.
    const direct = estObjet(reponse.donnees) ? reponse.donnees : {};
    await depot.enregistrerDonneesMarines([
      {
        spotId,
        creneau: tronquerHeurePleine(majLe),
        houle: nombreFini(direct.houleM ?? direct.houle),
        vent: nombreFini(direct.ventMoyenKmh ?? direct.vent),
        hauteurMaree: nombreFini(direct.hauteurMerM ?? direct.hauteurMaree),
        source: sourceId,
        majLe,
        natureDate,
      },
    ]);
    return;
  }
  const creneaux: CreneauMarinStocke[] = [];
  for (const item of bruts) {
    const creneau = resoudreCreneauHoraire(item, majLe);
    if (creneau === null) {
      continue;
    }
    creneaux.push({
      spotId,
      creneau,
      houle: nombreFini(item.houleM ?? item.houle),
      vent: nombreFini(item.ventMoyenKmh ?? item.vent),
      hauteurMaree: nombreFini(item.hauteurMerM ?? item.hauteurMaree),
      source: sourceId,
      majLe,
      natureDate,
    });
  }
  if (creneaux.length > 0) {
    await depot.enregistrerDonneesMarines(creneaux);
  }
}

/**
 * Extrait la liste des vigilances brutes applicables à une zone donnée.
 *
 * @param brutDonnees - Charge brute reçue de la source météo.
 * @param zoneId - Identifiant de la zone ciblée.
 * @returns Liste d'objets bruts de vigilance, ou `null` si inexploitable.
 */
export function extraireVigilancesZone(
  brutDonnees: unknown,
  zoneId: string,
): readonly Record<string, unknown>[] | null {
  const donnees = estObjet(brutDonnees) ? brutDonnees : null;
  if (
    donnees !== null &&
    !Array.isArray(brutDonnees) &&
    estObjet(donnees[zoneId])
  ) {
    return [donnees[zoneId]];
  }
  const brutsTous = Array.isArray(brutDonnees)
    ? brutDonnees.filter(estObjet)
    : (extraireTableauObjets(brutDonnees, ["vigilances"]) ??
      (typeof donnees?.niveau === "string" ? [donnees] : null));
  if (brutsTous === null) {
    return null;
  }
  const aZoneExplicite = brutsTous.some(
    (v) => typeof v.zoneId === "string" || typeof v.zone === "string",
  );
  return aZoneExplicite
    ? brutsTous.filter((v) => (v.zoneId ?? v.zone) === zoneId)
    : brutsTous;
}

/**
 * Persiste les vigilances officielles d'une zone.
 *
 * @param options - Paramètres de persistance des vigilances.
 * @returns Promesse résolue après remplacement.
 */
async function persisterVigilances(
  options: Readonly<OptionsPersistanceCollecte>,
): Promise<void> {
  const { depot, sourceId, secteur, reponse, majLe, natureDate } = options;
  const zoneId = secteur.id;
  const bruts = extraireVigilancesZone(reponse.donnees, zoneId);
  const liste: VigilanceStockee[] = [];
  for (const v of bruts ?? []) {
    const debut = parserDateCollecte(v.debutUtc ?? v.debut) ?? majLe;
    const fin = parserDateCollecte(v.finUtc ?? v.fin);
    const niveau = typeof v.niveau === "string" ? v.niveau : "vert";
    liste.push({
      id: genererUuidV4(),
      zoneId,
      niveau,
      debut,
      fin: fin !== null && fin.getTime() > debut.getTime() ? fin : null,
      source: sourceId,
      majLe,
      natureDate,
    });
  }
  await depot.remplacerVigilances(zoneId, sourceId, liste);
}

/**
 * Persiste les points d'eau d'un sentier reçus d'une source externe, avec la
 * date de la source (`SPEC-REF-03` AC-4, `REQ-104`).
 *
 * @param options - Paramètres de persistance.
 * @returns Promesse résolue après écriture.
 */
async function persisterPointsEau(
  options: Readonly<OptionsPersistanceCollecte>,
): Promise<void> {
  const { depot, sourceId, secteur, reponse, majLe } = options;
  const bruts = extraireTableauObjets(reponse.donnees, ["points", "pointsEau"]);
  if (bruts === null || depot.enregistrerPointsEauSource === undefined) {
    return;
  }
  const points: PointEauRecu[] = [];
  for (const item of bruts) {
    const latitude = nombreFini(item.latitude);
    const longitude = nombreFini(item.longitude);
    if (
      typeof item.id !== "string" ||
      latitude === null ||
      longitude === null
    ) {
      continue;
    }
    points.push({
      // Même source et même identifiant : même point d'eau mis à jour.
      id: genererUuidStable(`${sourceId}:${item.id}`),
      nom: typeof item.nom === "string" ? item.nom : null,
      latitude,
      longitude,
      altitude: nombreFini(item.altitude),
    });
  }
  if (points.length > 0) {
    await depot.enregistrerPointsEauSource(secteur.id, points, majLe);
  }
}

async function persisterEtatSentierCollecte(
  options: Readonly<OptionsPersistanceCollecte>,
): Promise<void> {
  const { depot, sourceId, secteur, reponse, majLe, natureDate } = options;
  const obj = estObjet(reponse.donnees) ? reponse.donnees : null;
  if (obj === null) {
    return;
  }
  const etat =
    obj.etat === "ouvert" || obj.etat === "ferme"
      ? obj.etat
      : obj.ok === true
        ? "ouvert"
        : null;
  if (etat === null) {
    return;
  }
  await depot.enregistrerEtatSentier({
    sentierId: secteur.id,
    source: sourceId,
    etat,
    majLe,
    natureDate,
  });
}

/**
 * Persiste une réponse datée dans le dépôt météo selon le type de donnée.
 *
 * @param options - Dépôt, type de donnée, source, secteur, réponse et date.
 * @returns Promesse résolue après persistance.
 */
export async function persisterReponseCollecte(
  options: Readonly<OptionsPersistanceCollecte>,
): Promise<void> {
  const { depot, typeDonnee, sourceId, secteur, reponse, majLe, natureDate } =
    options;
  if (typeDonnee === "previsions") {
    await persisterPrevisionsEtPluies({
      depot,
      sourceId,
      zoneId: secteur.id,
      reponse,
      majLe,
      natureDate,
    });
    return;
  }
  if (typeDonnee === "marines") {
    await persisterMarines(options);
    return;
  }
  if (typeDonnee === "vigilances") {
    await persisterVigilances(options);
    return;
  }
  if (typeDonnee === "points_eau") {
    await persisterPointsEau(options);
    return;
  }
  if (typeDonnee === "etat_sentiers") {
    await persisterEtatSentierCollecte(options);
  }
}
