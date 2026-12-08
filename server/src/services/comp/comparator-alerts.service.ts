/**
 * @pendingAudit Sous-module extrait de `comparator.service.ts` pour respecter
 * `SPEC-ARCH-07` (`<= 300` lignes) : propagation des alertes en cours (`R-11`)
 * et de l'invitation réglementaire du littoral (`REQ-027`) sur les candidats
 * évalués du comparateur (`SPEC-ADMIN-04`).
 *
 * @packageDocumentation
 */
import { TEXTE_INVITATION_REGLEMENTATION_LOCALE } from "@meteosport/shared/schemas/referential.schema.js";
import type { IndisponibiliteSecteur } from "@meteosport/shared/types/weather.types.js";
import type { AlerteAffichee } from "@meteosport/shared/types/referential.types.js";

import type { ServiceAlertes } from "../admin/alert.service.js";
import type { VigilancesFusionnees } from "./comparator-sectors.service.js";

/** Résultat de propagation des alertes pour la réponse comparateur. */
export interface AlertesComparateurResolues {
  readonly alertes: readonly AlerteAffichee[];
  readonly invitationReglementationLocale:
    typeof TEXTE_INVITATION_REGLEMENTATION_LOCALE | null;
}

function collecterAlertesIds(
  ids: readonly string[],
  carte: Awaited<ReturnType<ServiceAlertes["listerAlertesEnCoursActivites"]>>,
  parId: Map<string, AlerteAffichee>,
): boolean {
  let hasInvitation = false;
  for (const id of ids) {
    const res = carte.get(id);
    if (!res) {
      continue;
    }
    hasInvitation ||=
      res.alertes.length > 0 || res.invitationReglementationLocale !== null;
    for (const a of res.alertes) {
      parId.set(a.id, a);
    }
  }
  return hasInvitation;
}

/**
 * Collecte les alertes en cours des sentiers et spots évalués ainsi que
 * l'invitation réglementaire littorale lorsqu'un spot évalué porte une alerte.
 *
 * @param args - Identifiants évalués et service d'alertes optionnel.
 * @returns Alertes uniques triées et éventuelle invitation littorale.
 */
export async function resoudreAlertesComparateur(args: {
  readonly serviceAlertes?: Pick<
    ServiceAlertes,
    "listerAlertesEnCoursActivites"
  >;
  readonly sentierIds: readonly string[];
  readonly spotIds: readonly string[];
}): Promise<AlertesComparateurResolues> {
  if (!args.serviceAlertes) {
    return { alertes: [], invitationReglementationLocale: null };
  }
  const tousIds = [...new Set([...args.sentierIds, ...args.spotIds])];
  if (tousIds.length === 0) {
    return { alertes: [], invitationReglementationLocale: null };
  }

  const carte =
    await args.serviceAlertes.listerAlertesEnCoursActivites(tousIds);
  const parId = new Map<string, AlerteAffichee>();
  collecterAlertesIds(args.sentierIds, carte, parId);
  const aInvitationLittorale = collecterAlertesIds(args.spotIds, carte, parId);

  const alertes = [...parId.values()].sort(
    (a, b) => a.debut.localeCompare(b.debut) || a.id.localeCompare(b.id),
  );
  return {
    alertes,
    invitationReglementationLocale: aInvitationLittorale
      ? TEXTE_INVITATION_REGLEMENTATION_LOCALE
      : null,
  };
}

/**
 * Met en forme les blocs `vigilances`, `alertePrioritaire` et
 * `indisponibilites` attendus par `comparerActivites`.
 *
 * @param vigFusion - État fusionné des vigilances sur les zones proches.
 * @param indisponibilites - Indisponibilités ramenées au secteur.
 * @returns Entrées formatées pour le moteur comparateur.
 */
export function formaterEntreesMeteoComparateur(
  vigFusion: VigilancesFusionnees,
  indisponibilites: readonly IndisponibiliteSecteur[],
) {
  return {
    vigilances: {
      fraicheur: {
        etat: vigFusion.etat.fraicheur.etat,
        dateDonnee: vigFusion.etat.fraicheur.dateDonnee?.date ?? null,
        ageMinutes: null,
      },
      vigilances: vigFusion.etat.vigilances.map((v) => ({
        ...v,
        dateDonnee: v.dateDonnee.date,
      })),
      message: vigFusion.etat.message,
    },
    vigilanceMajeure: vigFusion.majeure,
    alertePrioritaire: vigFusion.alertePrioritaire
      ? {
          message: vigFusion.alertePrioritaire.message,
          vigilances: vigFusion.alertePrioritaire.vigilances.map((v) => ({
            ...v,
            dateDonnee: v.dateDonnee.date,
          })),
        }
      : null,
    indisponibilites: indisponibilites.map((ind) => ({
      ...ind,
      derniereDonnee: ind.derniereDonnee?.date ?? null,
    })),
  };
}
