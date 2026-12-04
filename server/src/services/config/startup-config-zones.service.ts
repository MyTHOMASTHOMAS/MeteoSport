/**
 * Conversion du découpage GeoJSON validé vers `ZoneMeteo` et motifs de
 * chevauchement / signalement (`SPEC-METEO-02` AC-3 et AC-5).
 *
 * @pendingAudit Découpe de `startup-config.service.ts` (SRV-SVC-001) pour
 * le plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import type { DecoupageMeteoValide } from "../../config/weather-zones.config.js";
import type {
  PaireZonesChevauchement,
  ZoneMeteo,
} from "../../domain/meteo/index.js";
import type { ReferenceZoneAbsente } from "../../domain/referential/index.js";
import type { DecoupageMeteo } from "../../types/app-config.types.js";

/**
 * Convertit une feature validée en zone métier pour le moteur de chevauchement.
 *
 * @param feature - Zone GeoJSON validée.
 * @returns La zone figée.
 */
export function zoneMeteoDepuisFeature(
  feature: DecoupageMeteoValide["features"][number],
): ZoneMeteo {
  return Object.freeze({
    identifiant: feature.properties.identifiant,
    nom: feature.properties.nom,
    type: feature.properties.type,
    emprise: feature.geometry,
    altitudeMin: feature.properties.altitudeMin ?? null,
    altitudeMax: feature.properties.altitudeMax ?? null,
  });
}

/**
 * Convertit le découpage validé en liste de zones métier.
 *
 * @param decoupage - FeatureCollection validée.
 * @returns Les zones figées.
 */
export function zonesDepuisDecoupage(
  decoupage: DecoupageMeteoValide,
): readonly ZoneMeteo[] {
  return Object.freeze(decoupage.features.map(zoneMeteoDepuisFeature));
}

/**
 * Fige le découpage technique pour `AppConfig`.
 *
 * @param decoupage - Découpage validé par Zod.
 * @returns Le découpage figé.
 */
export function figerDecoupage(
  decoupage: DecoupageMeteoValide,
): DecoupageMeteo {
  return Object.freeze({
    type: "FeatureCollection" as const,
    features: Object.freeze(
      decoupage.features.map((feature) =>
        Object.freeze({
          type: "Feature" as const,
          id: feature.id,
          properties: Object.freeze({
            identifiant: feature.properties.identifiant,
            nom: feature.properties.nom,
            type: feature.properties.type,
            altitudeMin: feature.properties.altitudeMin ?? null,
            altitudeMax: feature.properties.altitudeMax ?? null,
          }),
          geometry: feature.geometry,
        }),
      ),
    ),
  });
}

/**
 * Construit le motif de refus pour des zones qui se chevauchent.
 *
 * @param paires - Paires détectées.
 * @returns Le motif nommant les zones.
 */
export function motifChevauchement(
  paires: readonly PaireZonesChevauchement[],
): string {
  const details = paires
    .map((paire) => `« ${paire.zoneIdA} » et « ${paire.zoneIdB} »`)
    .join(", ");
  return `Découpage météo invalide : zones qui se chevauchent : ${details}.`;
}

/**
 * Sérialise les références orphelines pour le journal et le rapport.
 *
 * @param references - Références à une zone absente.
 * @returns Un objet structuré figé.
 */
export function rapportReferencesOrphelines(
  references: readonly ReferenceZoneAbsente[],
): Readonly<Record<string, unknown>> {
  return Object.freeze({
    type: "zones-meteo-references-orphelines",
    nombre: references.length,
    elements: Object.freeze(
      references.map((reference) =>
        Object.freeze({
          zoneId: reference.zoneId,
          spotId: reference.spotId ?? null,
          critereId: reference.critereId ?? null,
          sentierId: reference.sentierId ?? null,
        }),
      ),
    ),
  });
}
