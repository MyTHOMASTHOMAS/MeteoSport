/**
 * Détection et signalement non bloquant des références à des zones météo
 * absentes du découpage (`SPEC-METEO-02` AC-5, `ADR-003` point 9).
 *
 * @pendingAudit Découpe de `startup-config.service.ts` (SRV-SVC-001) pour
 * le plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import {
  listerReferencesZonesAbsentes,
  type ReferenceZoneAbsente,
} from "../../domain/referential/index.js";
import { creerReferentialRepository } from "../../libs/db/referential.repository.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type {
  CritereSecuriteStocke,
  SentierStocke,
  SpotStocke,
} from "../../types/referential-repository.types.js";

import { rapportReferencesOrphelines } from "./startup-config-zones.service.js";

/**
 * Charge spots / sentiers et liste les références orphelines.
 *
 * @param accesBdd - Accès BDD (pool complet requis pour le dépôt).
 * @param zonesActives - Identifiants du découpage actif.
 * @returns Les références orphelines figées.
 */
export async function detecterReferencesOrphelines(
  accesBdd: AccesBdd | Pick<AccesBdd, "query">,
  zonesActives: readonly string[],
): Promise<readonly ReferenceZoneAbsente[]> {
  if (
    !("transaction" in accesBdd) ||
    typeof accesBdd.transaction !== "function"
  ) {
    return Object.freeze([]);
  }
  const depot = creerReferentialRepository({ accesBdd });
  const [sentiers, spots] = await Promise.all([
    depot.listerSentiers(),
    depot.listerSpots(),
  ]);
  return listerReferencesZonesAbsentes({
    zonesActives,
    sentiers: sentiersVersImport(sentiers),
    spots: spotsVersImport(spots),
  });
}

/**
 * Signale les références orphelines (journal structuré + rapport fichier).
 *
 * @param deps - Journaliseur et lecteur.
 * @param references - Références détectées.
 * @param dossierRapports - Dossier d'écriture des rapports.
 * @returns Promesse résolue une fois le signalement effectué.
 */
export async function signalerOrphelines(
  deps: {
    readonly journaliseur?: Journaliseur;
    readonly lecteurDonnees: LecteurDonneesDemarrage;
  },
  references: readonly ReferenceZoneAbsente[],
  dossierRapports: string,
): Promise<void> {
  if (references.length === 0) {
    return;
  }
  const rapport = rapportReferencesOrphelines(references);
  deps.journaliseur?.warn(
    {
      ...rapport,
      spots: references.map((r) => r.spotId).filter(Boolean),
      criteres: references.map((r) => r.critereId).filter(Boolean),
      zones: references.map((r) => r.zoneId),
    },
    "Zones météo référencées absentes du découpage (signalement non bloquant)",
  );
  try {
    await deps.lecteurDonnees.ecrireRapport(
      `${dossierRapports}/zones-references-orphelines.json`,
      rapport,
    );
  } catch {
    deps.journaliseur?.warn(
      "Impossible d'écrire le rapport des zones météo orphelines.",
    );
  }
}

/**
 * Adapte les sentiers stockés à l'entrée du moteur de références.
 *
 * @param sentiers - Sentiers lus en base.
 * @returns Forme attendue par `listerReferencesZonesAbsentes`.
 */
function sentiersVersImport(sentiers: readonly SentierStocke[]): readonly {
  readonly id: string;
  readonly criteres?: readonly {
    readonly id: string;
    readonly zoneId: string | null;
    readonly sentierId?: string;
  }[];
}[] {
  return Object.freeze(
    sentiers.map((sentier) =>
      Object.freeze({
        id: sentier.id,
        criteres: criteresVersImport(sentier.id, sentier.criteresSecurite),
      }),
    ),
  );
}

/**
 * Adapte les critères stockés.
 *
 * @param sentierId - Sentier porteur.
 * @param criteres - Critères en base.
 * @returns Critères pour le moteur.
 */
function criteresVersImport(
  sentierId: string,
  criteres: readonly CritereSecuriteStocke[],
): readonly {
  readonly id: string;
  readonly zoneId: string | null;
  readonly sentierId: string;
}[] {
  return Object.freeze(
    criteres.map((critere) =>
      Object.freeze({
        id: critere.id,
        zoneId: critere.zoneId,
        sentierId,
      }),
    ),
  );
}

/**
 * Adapte les spots stockés.
 *
 * @param spots - Spots lus en base.
 * @returns Forme attendue par le moteur.
 */
function spotsVersImport(spots: readonly SpotStocke[]): readonly {
  readonly id: string;
  readonly secteurPluieZoneId: string | null;
}[] {
  return Object.freeze(
    spots.map((spot) =>
      Object.freeze({
        id: spot.id,
        secteurPluieZoneId: spot.secteurPluieZoneId,
      }),
    ),
  );
}
