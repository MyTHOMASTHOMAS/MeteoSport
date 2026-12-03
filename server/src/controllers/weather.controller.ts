/**
 * [SRV-CTL-006] Contrôleur des prévisions météo sur 3 jours d'une zone
 * (`SPEC-METEO-03`, `SPEC-METEO-06`, `ADR-005`) : valide l'identifiant de zone,
 * vérifie son existence dans le découpage météo injecté le cas échéant, puis
 * délègue la lecture datée avec fraîcheur à `ServiceLectureMeteo`.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import { schemaParametresZone } from "@meteosport/shared/schemas/weather.schema.js";

import type { ServiceLectureMeteo } from "../services/meteo/weather-read.service.js";
import type { DecoupageMeteo } from "../types/app-config.types.js";
import {
  ErreurIntrouvable,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";

/** Message renvoyé lorsque l'identifiant de zone est absent du découpage. */
const MESSAGE_ZONE_INTROUVABLE = "Zone météo introuvable.";

/** Dépendances injectées du contrôleur météo. */
export interface DependancesControleurMeteo {
  /** Service de lecture du cache météo avec évaluation de fraîcheur. */
  readonly serviceLectureMeteo: Pick<ServiceLectureMeteo, "lirePrevisionsZone">;
  /** Découpage météo courant permettant de rejeter en `404` les zones inconnues. */
  readonly decoupageMeteo?: DecoupageMeteo;
}

/** Gestionnaires Express exposés par le contrôleur météo. */
export interface ControleurMeteo {
  /** `GET /api/meteo/zones/:id/previsions` — prévisions sur 3 jours d'une zone. */
  readonly lirePrevisionsZone: RequestHandler;
}

/**
 * Construit l'ensemble des identifiants de zones reconnus par le découpage.
 *
 * @param decoupageMeteo - Découpage météo validé, ou `undefined`.
 * @returns Ensemble figé des identifiants connus, ou `undefined` si non fourni.
 */
function indexerZonesConnues(
  decoupageMeteo: DecoupageMeteo | undefined,
): ReadonlySet<string> | undefined {
  if (decoupageMeteo === undefined) {
    return undefined;
  }
  const ids = new Set<string>();
  for (const zone of decoupageMeteo.features) {
    ids.add(zone.properties.identifiant);
    if (zone.id !== undefined) {
      ids.add(zone.id);
    }
  }
  return ids;
}

/**
 * Enveloppe un gestionnaire asynchrone afin de transmettre tout rejet à `next`.
 *
 * @param gestionnaire - Fonction asynchrone Express.
 * @returns Un `RequestHandler` synchrone conforme à ESLint `no-misused-promises`.
 */
function envelopperAsync(
  gestionnaire: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    void gestionnaire(req, res).catch(next);
  };
}

/**
 * Crée le contrôleur des prévisions météo par zone (`SRV-CTL-006`).
 *
 * @param dependances - Service de lecture météo et découpage éventuel.
 * @returns Les gestionnaires Express du contrôleur météo.
 */
export function creerControleurMeteo(
  dependances: DependancesControleurMeteo,
): ControleurMeteo {
  const { serviceLectureMeteo, decoupageMeteo } = dependances;
  const zonesConnues = indexerZonesConnues(decoupageMeteo);

  const lirePrevisionsZone = envelopperAsync(async (req, res) => {
    const params = schemaParametresZone.safeParse(req.params as unknown);
    if (!params.success) {
      const motif = params.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const zoneId = params.data.id;
    if (zonesConnues !== undefined && !zonesConnues.has(zoneId)) {
      throw new ErreurIntrouvable(MESSAGE_ZONE_INTROUVABLE);
    }

    const previsions = await serviceLectureMeteo.lirePrevisionsZone(zoneId);
    res.status(200).json(previsions);
  });

  return Object.freeze({
    lirePrevisionsZone,
  });
}
