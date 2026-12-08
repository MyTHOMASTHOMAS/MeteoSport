/**
 * @pendingAudit Sous-module d'aide pure extrait de `trail-result-page.tsx` pour respecter le plafond de 300 lignes et l'absence d'imports croisés entre `pages/` (`SPEC-ARCH-01`, `SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import type {
  Contrainte,
  Itineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import type {
  AlerteAffichee,
  PointEau,
} from "@meteosport/shared/types/referential.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

/** Propriétés optionnelles de `TrailResultPage`. */
export interface TrailResultPageProps {
  readonly resultat?: unknown;
  readonly reponse?: unknown;
  readonly trajetChoisi?: unknown;
  readonly trajetConseille?: unknown;
  readonly parcoursProche?: unknown;
  readonly messageAbsenceTrajetConseille?: unknown;
  readonly motifAbsenceTrajetConseille?: unknown;
}

/** Marqueur point d'eau compatible avec `TrailMap`. */
export interface PointEauGeoCarte {
  readonly id: string;
  readonly nom: string;
  readonly position: {
    readonly type: "Point";
    readonly coordinates: [number, number, number];
  };
}

/** Vue normalisée des données d'un résultat de recherche trail. */
export interface DonneesResultatNormalisees {
  readonly itineraire: Itineraire | null;
  readonly trajetChoisi: Trajet | null;
  readonly trajetConseille: Trajet | null;
  readonly parcoursProche: Trajet | null;
  readonly contraintes: readonly Contrainte[];
  readonly messageTrajetConseille: string | null;
  readonly passagesMeteo: unknown;
}

function asRecord(valeur: unknown): Readonly<Record<string, unknown>> | null {
  if (typeof valeur !== "object" || valeur === null) {
    return null;
  }
  return valeur as Readonly<Record<string, unknown>>;
}

function asChaine(valeur: unknown): string | null {
  return typeof valeur === "string" && valeur.trim().length > 0
    ? valeur.trim()
    : null;
}

function extraireBlocItineraire(
  brut: unknown,
): Readonly<Record<string, unknown>> | null {
  const obj = asRecord(brut);
  if (!obj) {
    return null;
  }
  const imbrique = asRecord(obj.itineraire);
  return imbrique ?? obj;
}

function normaliserContraintes(brut: unknown): readonly Contrainte[] {
  if (!Array.isArray(brut)) {
    return [];
  }
  const resultat: Contrainte[] = [];
  for (const item of brut) {
    const obj = asRecord(item);
    if (!obj) {
      continue;
    }
    const code = asChaine(obj.code) ?? asChaine(obj.contrainte);
    if (!code) {
      continue;
    }
    const val =
      typeof obj.valeurNecessaire === "number" ||
      typeof obj.valeurNecessaire === "string"
        ? obj.valeurNecessaire
        : typeof obj.deniveleMinimalNecessaireM === "number"
          ? obj.deniveleMinimalNecessaireM
          : null;
    resultat.push({
      code: code as Contrainte["code"],
      message: asChaine(obj.message) ?? code,
      valeurNecessaire: val,
    });
  }
  return resultat;
}

/**
 * Construit les lignes météo au passage à partir d'un trajet ou d'un champ brut.
 *
 * @param trajet - Trajet normalisé éventuel.
 * @param sourceBrute - Objet source brut éventuel.
 * @returns Passages météo exploitables par `WeatherTimeline`.
 */
export function construirePassagesMeteo(
  trajet: Trajet | null,
  sourceBrute: Readonly<Record<string, unknown>> | null,
): unknown {
  if (sourceBrute && Array.isArray(sourceBrute.passagesMeteo)) {
    return sourceBrute.passagesMeteo;
  }
  if (!trajet || !Array.isArray(trajet.troncons)) {
    return [];
  }
  const nomsSentiers = new Map<string, string>();
  if (Array.isArray(trajet.sentiers)) {
    for (const sentier of trajet.sentiers) {
      nomsSentiers.set(sentier.id, sentier.nom);
    }
  }
  const passages: Record<string, unknown>[] = [];
  for (const troncon of trajet.troncons) {
    const meteo = troncon.meteo;
    if (!meteo) {
      continue;
    }
    passages.push({
      ligne: troncon.ordre + 1,
      sentierId: troncon.sentierId,
      sentier: nomsSentiers.get(troncon.sentierId) ?? troncon.sentierId,
      sens: troncon.sens,
      zoneId: meteo.zoneId,
      nomZone: meteo.nomZone,
      creneauIso: meteo.creneauIso,
      heurePrevision: troncon.heurePassage,
      disponible: meteo.disponible,
      indisponible: !meteo.disponible,
      temperatureC: meteo.temperatureC,
      pluieMm: meteo.pluieMm,
      ventMoyenKmh: meteo.ventMoyenKmh,
      rafalesKmh: meteo.rafalesKmh,
      ensoleillement: meteo.ensoleillement,
      dateDonnee: meteo.dateDonnee,
      motifIndisponibilite: meteo.motifIndisponibilite,
    });
  }
  return passages;
}

/**
 * Normalise les données issues du magasin et des propriétés de compatibilité.
 *
 * @param props - Propriétés de la page résultat.
 * @param resultatMagasin - Dernier résultat stocké dans `trailSearchStore`.
 * @param hasPrioriteMagasin - Donne la priorité au magasin lorsqu'il a été mis à jour après montage.
 * @returns Données normalisées pour l'affichage.
 */
export function extraireDonneesResultat(
  props: TrailResultPageProps,
  resultatMagasin: unknown,
  hasPrioriteMagasin = false,
): DonneesResultatNormalisees {
  const blocMagasin = extraireBlocItineraire(resultatMagasin);
  const blocProps =
    extraireBlocItineraire(props.resultat) ??
    extraireBlocItineraire(props.reponse);
  const depuisMagasin = hasPrioriteMagasin && blocMagasin !== null;
  const sourceBrute = depuisMagasin ? blocMagasin : (blocProps ?? blocMagasin);

  const trajetChoisi = depuisMagasin
    ? ((sourceBrute?.trajetChoisi as Trajet | undefined) ?? null)
    : ((props.trajetChoisi as Trajet | undefined) ??
      (sourceBrute?.trajetChoisi as Trajet | undefined) ??
      null);
  const trajetConseille = depuisMagasin
    ? ((sourceBrute?.trajetConseille as Trajet | undefined) ?? null)
    : ((props.trajetConseille as Trajet | undefined) ??
      (sourceBrute?.trajetConseille as Trajet | undefined) ??
      null);
  const parcoursProche = depuisMagasin
    ? ((sourceBrute?.parcoursProche as Trajet | undefined) ?? null)
    : ((props.parcoursProche as Trajet | undefined) ??
      (sourceBrute?.parcoursProche as Trajet | undefined) ??
      null);
  const contraintes = normaliserContraintes(sourceBrute?.contraintes);
  const messageTrajetConseille =
    asChaine(props.messageAbsenceTrajetConseille) ??
    asChaine(props.motifAbsenceTrajetConseille) ??
    asChaine(sourceBrute?.messageTrajetConseille) ??
    asChaine(sourceBrute?.messageAbsenceTrajetConseille) ??
    null;

  return {
    itineraire: sourceBrute as Itineraire | null,
    trajetChoisi,
    trajetConseille,
    parcoursProche,
    contraintes,
    messageTrajetConseille,
    passagesMeteo: construirePassagesMeteo(trajetChoisi, sourceBrute),
  };
}

/**
 * Convertit des points d'eau du référentiel en marqueurs carte Leaflet.
 *
 * @param points - Liste des points d'eau.
 * @returns Liste de marqueurs pour `TrailMap`.
 */
export function versPointsEauCarte(
  points: readonly PointEau[],
): readonly PointEauGeoCarte[] {
  return points.map((point) => ({
    id: point.id,
    nom: point.nom ?? "Point d'eau indicatif",
    position: {
      type: "Point",
      coordinates: [
        point.position.lon,
        point.position.lat,
        point.position.altitude ?? 0,
      ],
    },
  }));
}

/**
 * Formate une date ISO d'arrivée estimée en heure locale de La Réunion.
 *
 * @param iso - Date ISO ou `null`.
 * @returns Chaîne `JJ/MM/AAAA à HHhMM` ou `null`.
 */
export function formaterArriveeReunion(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const c = versFuseauReunion(date);
  const jour = String(c.jour).padStart(2, "0");
  const mois = String(c.mois).padStart(2, "0");
  const heure = String(c.heure).padStart(2, "0");
  const minute = String(c.minute).padStart(2, "0");
  return `${jour}/${mois}/${c.annee} à ${heure}h${minute}`;
}

/**
 * Agrège toutes les alertes en cours portées par les sentiers d'un trajet.
 *
 * @param trajet - Trajet affiché.
 * @returns Liste dédupliquée des alertes actives.
 */
export function extraireAlertesTrajet(
  trajet: Trajet,
): readonly AlerteAffichee[] {
  if (!Array.isArray(trajet.sentiers)) {
    return [];
  }
  const vus = new Set<string>();
  const alertes: AlerteAffichee[] = [];
  for (const sentier of trajet.sentiers) {
    if (!Array.isArray(sentier.alertes)) {
      continue;
    }
    for (const alerte of sentier.alertes) {
      if (!vus.has(alerte.id)) {
        vus.add(alerte.id);
        alertes.push(alerte);
      }
    }
  }
  return alertes;
}
