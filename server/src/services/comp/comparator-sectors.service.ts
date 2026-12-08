/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` (à homologuer
 * dans `tdd/docs/signature/`).
 * Sous-module du service comparateur [SRV-SVC-033] extrait pour respecter
 * `SPEC-ARCH-07` (plafond de 300 lignes) : restitution des vigilances et des
 * indisponibilités au niveau du secteur météo (`SPEC-COMP-01`, décision du
 * 30/11/2026 : messages `R-07` sans sentier ni spot nommé).
 *
 * @packageDocumentation
 */
import {
  SECTEUR_SPOT,
  SECTEUR_ZONE,
} from "@meteosport/shared/constants/weather.constants.js";
import type {
  AlertePrioritaire,
  EtatVigilances,
  IndisponibiliteSecteur,
} from "@meteosport/shared/types/weather.types.js";

import { formulerMessageIndisponibilite } from "../../domain/meteo/index.js";
import {
  construireEtatVigilances,
  dedoublonnerIndisponibilites,
  type VigilancesZoneResolvees,
} from "../peche/fishing-data.service.js";
import { formaterIsoReunion } from "../peche/fishing-geo.service.js";

/** Nom du secteur d'un spot situé hors de toute zone météo. */
const SECTEUR_SANS_ZONE = "secteur sans zone météo";

/** Vigilances fusionnées de toutes les zones des candidats évalués. */
export interface VigilancesFusionnees {
  readonly etat: EtatVigilances;
  readonly alertePrioritaire: AlertePrioritaire | null;
  readonly majeure: boolean;
}

/**
 * Fusionne les vigilances des zones des candidats : la première zone en
 * vigilance majeure l'emporte (`R-19`), sinon la première zone lue.
 *
 * @param zones - Vigilances résolues par zone.
 * @returns L'état fusionné et l'éventuelle alerte prioritaire.
 */
export function fusionnerVigilances(
  zones: readonly VigilancesZoneResolvees[],
): VigilancesFusionnees {
  const premiere = zones[0];
  if (!premiere) {
    return {
      etat: {
        fraicheur: { etat: "indisponible", dateDonnee: null },
        vigilances: [],
        message: null,
      },
      alertePrioritaire: null,
      majeure: false,
    };
  }
  const alerteMajeure = zones.find((z) => z.majeure)?.alertePrioritaire ?? null;
  const zoneRef = zones.find((z) => z.majeure) ?? premiere;
  return {
    etat: construireEtatVigilances(zoneRef),
    alertePrioritaire: alerteMajeure,
    majeure: alerteMajeure !== null,
  };
}

/**
 * Ramène au secteur météo de son spot une indisponibilité signalée par spot
 * (données marines) : le comparateur ne nomme aucun spot (`SPEC-COMP-01`).
 *
 * @param indisponibilite - Indisponibilité d'origine.
 * @param zoneParSpot - Zone météo de chaque spot évalué.
 * @returns L'indisponibilité au niveau de la zone.
 */
function ramenerAuSecteur(
  indisponibilite: IndisponibiliteSecteur,
  zoneParSpot: ReadonlyMap<string, string | null>,
): IndisponibiliteSecteur {
  if (indisponibilite.secteur.type !== SECTEUR_SPOT) {
    return indisponibilite;
  }
  const zone = zoneParSpot.get(indisponibilite.secteur.id ?? "") ?? null;
  const nom = zone ?? SECTEUR_SANS_ZONE;
  return {
    ...indisponibilite,
    secteur: { type: SECTEUR_ZONE, id: zone, nom, portion: null },
    message: formulerMessageIndisponibilite({
      typeDonnee: indisponibilite.typeDonnee,
      secteur: { type: SECTEUR_ZONE, nom },
      motif: indisponibilite.motif,
    }),
  };
}

function normaliserDateReunion(
  dateIso: string | null | undefined,
): string | null {
  if (!dateIso) {
    return null;
  }
  const parsed = new Date(dateIso);
  return Number.isNaN(parsed.getTime()) ? dateIso : formaterIsoReunion(parsed);
}

function formaterDateIndisponibilite(
  indisponibilite: IndisponibiliteSecteur,
): IndisponibiliteSecteur {
  if (!indisponibilite.derniereDonnee) {
    return indisponibilite;
  }
  return {
    ...indisponibilite,
    derniereDonnee: {
      ...indisponibilite.derniereDonnee,
      date:
        normaliserDateReunion(indisponibilite.derniereDonnee.date) ??
        indisponibilite.derniereDonnee.date,
    },
  };
}

/**
 * Restitue les indisponibilités du comparateur par secteur météo, sans
 * doublon.
 *
 * @param liste - Indisponibilités des sentiers et des spots évalués.
 * @param zoneParSpot - Zone météo de chaque spot évalué.
 * @returns Les indisponibilités par zone.
 */
export function indisponibilitesParSecteur(
  liste: readonly IndisponibiliteSecteur[],
  zoneParSpot: ReadonlyMap<string, string | null>,
): readonly IndisponibiliteSecteur[] {
  return dedoublonnerIndisponibilites(
    liste.map((item) =>
      formaterDateIndisponibilite(ramenerAuSecteur(item, zoneParSpot)),
    ),
  );
}
