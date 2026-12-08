/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` (à homologuer
 * dans `tdd/docs/signature/`).
 * Critères de pêche sans source gratuite, déduits du registre des sources
 * retenues (`SPEC-METEO-01` AC-4, `REQ-024`, `ADR-005`) : un critère dont
 * aucune source retenue ne livre la donnée est retiré et signalé, jamais
 * remplacé par une valeur inventée.
 *
 * @packageDocumentation
 */
import {
  CRITERE_CLARTE,
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_PLUIE,
  CRITERE_SOLUNAIRE,
  CRITERE_VENT,
  CRITERES_PECHE,
  type CriterePeche,
} from "@meteosport/shared/constants/fishing.constants.js";

import type { SourceExterne } from "../../types/weather-source.types.js";
import type { ServiceRegistreSources } from "../meteo/source-registry.service.js";

/**
 * Critères couverts par une source selon les types de données qu'elle livre.
 * La source de prévisions fournit le vent et la pluie (`ADR-005`) ; une
 * source « marines » sans précision fournit la houle et la marée, sinon
 * seulement celle qu'elle déclare. Le solunaire est calculé sans source ; la
 * clarté de l'eau est une estimation, hors du décompte des critères retirés.
 *
 * @param types - Types de données livrés par la source.
 * @returns Les critères couverts.
 */
function criteresCouverts(types: readonly string[]): readonly CriterePeche[] {
  const couverts: CriterePeche[] = [];
  if (types.includes("previsions")) {
    couverts.push(CRITERE_VENT, CRITERE_PLUIE);
  }
  const houle = types.includes("houle");
  const maree = types.includes("maree");
  if (houle || maree) {
    if (houle) couverts.push(CRITERE_HOULE);
    if (maree) couverts.push(CRITERE_MAREE);
  } else if (types.includes("marines")) {
    couverts.push(CRITERE_HOULE, CRITERE_MAREE);
  }
  return couverts;
}

/**
 * Liste les types de données de chaque source du registre.
 *
 * @param registre - Registre des sources retenues ou liste de connecteurs.
 * @returns Les types de données, source par source.
 */
function typesParSource(
  registre: ServiceRegistreSources | readonly SourceExterne[],
): readonly (readonly string[])[] {
  if ("lister" in registre && typeof registre.lister === "function") {
    return registre.lister().map((e) => [e.typeDonnee, ...e.typesDonnees]);
  }
  return (registre as readonly SourceExterne[]).map((s) => [s.typeDonnee]);
}

/**
 * Déduit les critères de pêche sans source gratuite retenue. Un registre
 * vide (aucune source déclarée, données déjà en base) ne retire rien : seul
 * un registre renseigné permet de constater l'absence d'une source.
 *
 * @param registre - Registre des sources retenues ou liste de connecteurs.
 * @returns Les critères retirés, dans l'ordre de `CRITERES_PECHE`.
 */
export function criteresPecheSansSource(
  registre: ServiceRegistreSources | readonly SourceExterne[],
): readonly CriterePeche[] {
  const sources = typesParSource(registre);
  if (sources.length === 0) {
    return Object.freeze([]);
  }
  const couverts = new Set<CriterePeche>(
    sources.flatMap((types) => criteresCouverts(types)),
  );
  couverts.add(CRITERE_SOLUNAIRE);
  couverts.add(CRITERE_CLARTE);
  return Object.freeze(CRITERES_PECHE.filter((c) => !couverts.has(c)));
}
