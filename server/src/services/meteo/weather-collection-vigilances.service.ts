/**
 * @pendingAudit Sous-module extrait de `weather-collection.service.ts`
 * (SRV-SVC-021) pour respecter `SPEC-ARCH-07` : collecte unique par passage
 * d'un flux de vigilances multi-zones (`ADR-005`, `CASE-METEO-46`) et gestion
 * du blocage par plafond de quota (`P-16`).
 *
 * @packageDocumentation
 */
import { jourReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type { AppConfig } from "../../types/app-config.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type { SecteurCollecte } from "../../types/weather-source.types.js";
import type {
  EntreeRegistreSource,
  ServiceRegistreSources,
} from "./source-registry.service.js";
import { signalerPanneCollecte } from "./weather-collection-outage.service.js";
import {
  aQuotaDisponible,
  estCollecteDue,
  lireDerniereMajSecteur,
  listerSourcesPartagees,
  resoudrePlafondQuotidien,
} from "./weather-collection-quota.service.js";
import {
  analyserEchecSource,
  collecterVigilancesParSecteur,
  persisterVigilancesZones,
} from "./weather-collection-vigilances-secteur.service.js";

export { analyserEchecSource } from "./weather-collection-vigilances-secteur.service.js";

/** Contexte d'exécution d'une collecte vigilances multi-zones. */
export interface ContexteCollecteVigilances {
  readonly accesBdd: AccesBdd;
  readonly depot: DepotMeteo;
  readonly registre: ServiceRegistreSources;
  readonly configValidee: Partial<AppConfig> | undefined;
  readonly parametres: Readonly<Record<string, unknown>> | undefined;
  readonly journaliseur: Journaliseur | undefined;
  readonly suspensionsMs: Map<string, number>;
  readonly entree: EntreeRegistreSource;
  readonly cibles: readonly SecteurCollecte[];
  readonly maintenant: Readonly<Date>;
}

/** Bilan partiel d'une source sur un passage. */
export interface BilanPassageSource {
  readonly appelsEffectues: number;
  readonly misesAJour: number;
  readonly ignores: number;
  readonly echecs: number;
}

/**
 * Calcule le prochain minuit à La Réunion (UTC+4) en millisecondes UTC.
 *
 * @param maintenant - Instant de référence.
 * @returns Horodatage Epoch en millisecondes du prochain minuit local.
 */
export function prochainMinuitReunionMs(maintenant: Readonly<Date>): number {
  const jour = jourReunion(maintenant);
  return Date.parse(`${jour}T00:00:00.000+04:00`) + 24 * 3_600_000;
}

async function lireDernieresMajZones(
  accesBdd: AccesBdd,
  entree: EntreeRegistreSource,
  cibles: readonly SecteurCollecte[],
): Promise<Map<string, Date | null>> {
  const resultat = new Map<string, Date | null>();
  for (const secteur of cibles) {
    const maj = await lireDerniereMajSecteur(
      accesBdd,
      entree.typeDonnee,
      entree.id,
      secteur.id,
    );
    resultat.set(secteur.id, maj);
  }
  return resultat;
}

async function signalerEchecVigilances(
  ctx: Readonly<ContexteCollecteVigilances>,
  erreur: unknown,
): Promise<void> {
  const echec = analyserEchecSource(erreur);
  for (const secteur of ctx.cibles) {
    await signalerPanneCollecte({
      accesBdd: ctx.accesBdd,
      depot: ctx.depot,
      registre: ctx.registre,
      configValidee: ctx.configValidee,
      entree: ctx.entree,
      secteur,
      maintenant: ctx.maintenant,
      isQuotaRefuse: echec.isQuotaRefuse,
    });
  }
  if (echec.isQuotaRefuse) {
    const jusquaMs =
      echec.heureRepriseMs ?? prochainMinuitReunionMs(ctx.maintenant);
    for (const idSource of listerSourcesPartagees(ctx.entree)) {
      ctx.suspensionsMs.set(idSource, jusquaMs);
    }
  }
  ctx.journaliseur?.warn(
    { sourceId: ctx.entree.id, erreur: echec.message },
    "Échec de collecte des vigilances",
  );
}

function estEchecSecteurUnique(
  echec: Readonly<{
    readonly isQuotaRefuse: boolean;
    readonly message: string;
  }>,
  cibles: readonly SecteurCollecte[],
): boolean {
  return (
    !echec.isQuotaRefuse &&
    cibles.length > 1 &&
    echec.message.includes(cibles[0]!.id)
  );
}

/**
 * Exécute la collecte d'une source de vigilances en un seul appel réseau pour
 * l'ensemble des zones cibles (`CASE-METEO-46`).
 *
 * @param ctx - Contexte de collecte.
 * @returns Bilan d'appels, mises à jour, ignorés et échecs.
 */
export async function collecterVigilancesGroupees(
  ctx: Readonly<ContexteCollecteVigilances>,
): Promise<BilanPassageSource> {
  const { entree, cibles, depot, maintenant } = ctx;
  if (cibles.length === 0) {
    return { appelsEffectues: 0, misesAJour: 0, ignores: 0, echecs: 0 };
  }
  const dernieresMaj = await lireDernieresMajZones(
    ctx.accesBdd,
    entree,
    cibles,
  );
  const due = cibles.some((s) =>
    estCollecteDue(
      dernieresMaj.get(s.id) ?? null,
      entree.frequenceMiseAJourHeures,
      maintenant,
    ),
  );
  if (!due) {
    return {
      appelsEffectues: 0,
      misesAJour: 0,
      ignores: cibles.length,
      echecs: 0,
    };
  }
  const plafond = resoudrePlafondQuotidien(
    entree,
    ctx.configValidee,
    ctx.parametres,
  );
  if (!(await aQuotaDisponible(entree, depot, plafond, maintenant))) {
    for (const secteur of cibles) {
      await depot.signalerPlafondAtteint?.({
        source: entree.id,
        typeDonnee: entree.typeDonnee,
        secteurId: secteur.id,
        depuis: new Date(maintenant.getTime()),
      });
    }
    return {
      appelsEffectues: 0,
      misesAJour: 0,
      ignores: cibles.length,
      echecs: 0,
    };
  }
  await depot.incrementerCompteurAppels(entree.id, jourReunion(maintenant));
  try {
    const reponse = await entree.source.collecter(cibles[0]!);
    const appelsEffectues = await persisterVigilancesZones(
      ctx,
      dernieresMaj,
      reponse,
    );
    return { appelsEffectues, misesAJour: 1, ignores: 0, echecs: 0 };
  } catch (erreur) {
    const echec = analyserEchecSource(erreur);
    if (estEchecSecteurUnique(echec, cibles)) {
      await signalerPanneCollecte({
        accesBdd: ctx.accesBdd,
        depot: ctx.depot,
        registre: ctx.registre,
        configValidee: ctx.configValidee,
        entree,
        secteur: cibles[0]!,
        maintenant,
        isQuotaRefuse: false,
      });
      const reste = await collecterVigilancesParSecteur(ctx, dernieresMaj, 1);
      return {
        appelsEffectues: 1 + reste.appelsEffectues,
        misesAJour: reste.misesAJour,
        ignores: 0,
        echecs: 1 + reste.echecs,
      };
    }
    await signalerEchecVigilances(ctx, erreur);
    return { appelsEffectues: 1, misesAJour: 0, ignores: 0, echecs: 1 };
  }
}
