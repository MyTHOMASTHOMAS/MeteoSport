/**
 * @pendingAudit Sous-module extrait de `weather-collection-vigilances.service.ts`
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes et `CC <= 10`) : persistance
 * multi-zones et bascule par secteur lorsque la source de vigilances ne renvoie
 * qu'une zone par appel.
 *
 * @packageDocumentation
 */
import { jourReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type { AppConfig } from "../../types/app-config.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type {
  ReponseSourceDatee,
  SecteurCollecte,
} from "../../types/weather-source.types.js";
import type {
  EntreeRegistreSource,
  ServiceRegistreSources,
} from "./source-registry.service.js";
import {
  finirPanneCollecte,
  signalerPanneCollecte,
} from "./weather-collection-outage.service.js";
import {
  extraireVigilancesZone,
  persisterReponseCollecte,
  resoudreMajLe,
  resoudreNatureDate,
} from "./weather-collection-persist.service.js";

/** Contexte partagé avec les helpers par secteur des vigilances. */
export interface ContexteSecteurVigilances {
  readonly accesBdd: AccesBdd;
  readonly depot: DepotMeteo;
  readonly registre: ServiceRegistreSources;
  readonly configValidee: Partial<AppConfig> | undefined;
  readonly entree: EntreeRegistreSource;
  readonly cibles: readonly SecteurCollecte[];
  readonly maintenant: Readonly<Date>;
}

/**
 * Analyse une erreur levée par un connecteur source.
 *
 * @param erreur - Erreur capturée lors de la collecte.
 * @returns Indicateur de quota refusé, heure de reprise éventuelle et message.
 */
export function analyserEchecSource(erreur: unknown): {
  readonly isQuotaRefuse: boolean;
  readonly heureRepriseMs: number | null;
  readonly message: string;
} {
  const obj =
    erreur !== null && typeof erreur === "object"
      ? (erreur as Record<string, unknown>)
      : null;
  const code = typeof obj?.code === "string" ? obj.code.toLowerCase() : "";
  const repriseRaw = obj?.heureReprise;
  const repriseMs =
    typeof repriseRaw === "string" ? Date.parse(repriseRaw) : Number.NaN;
  return {
    isQuotaRefuse: code === "quota_refuse",
    heureRepriseMs: Number.isFinite(repriseMs) ? repriseMs : null,
    message:
      erreur instanceof Error ? erreur.message : "Erreur de collecte source",
  };
}

async function enregistrerUnSecteurVigilance(
  ctx: Readonly<ContexteSecteurVigilances>,
  secteur: SecteurCollecte,
  precedente: Date | null,
  reponse: ReponseSourceDatee,
): Promise<void> {
  const majLe = resoudreMajLe(reponse, ctx.maintenant);
  if (precedente === null || majLe.getTime() >= precedente.getTime()) {
    await persisterReponseCollecte({
      depot: ctx.depot,
      typeDonnee: ctx.entree.typeDonnee,
      sourceId: ctx.entree.id,
      secteur,
      reponse,
      majLe,
      natureDate: resoudreNatureDate(reponse),
    });
  }
  await finirPanneCollecte(ctx.depot, ctx.entree.id, secteur.id);
}

/**
 * Collecte les vigilances secteur par secteur à partir de `departIndex`.
 *
 * @param ctx - Contexte partagé de la passe de collecte.
 * @param dernieresMaj - Dernières dates de mise à jour par secteur.
 * @param departIndex - Indice du premier secteur à collecter.
 * @returns Bilan des appels, mises à jour et échecs.
 */
export async function collecterVigilancesParSecteur(
  ctx: Readonly<ContexteSecteurVigilances>,
  dernieresMaj: ReadonlyMap<string, Date | null>,
  departIndex: number,
): Promise<{
  readonly appelsEffectues: number;
  readonly misesAJour: number;
  readonly ignores: number;
  readonly echecs: number;
}> {
  const { depot, entree, cibles, maintenant } = ctx;
  let appelsEffectues = 0;
  let misesAJour = 0;
  let echecs = 0;
  for (let i = departIndex; i < cibles.length; i += 1) {
    const secteur = cibles[i]!;
    await depot.incrementerCompteurAppels(entree.id, jourReunion(maintenant));
    appelsEffectues += 1;
    try {
      const rep = await entree.source.collecter(secteur);
      await enregistrerUnSecteurVigilance(
        ctx,
        secteur,
        dernieresMaj.get(secteur.id) ?? null,
        rep,
      );
      misesAJour += 1;
    } catch (err) {
      const echec = analyserEchecSource(err);
      await signalerPanneCollecte({
        accesBdd: ctx.accesBdd,
        depot,
        registre: ctx.registre,
        configValidee: ctx.configValidee,
        entree,
        secteur,
        maintenant,
        isQuotaRefuse: echec.isQuotaRefuse,
      });
      echecs += 1;
    }
  }
  return { appelsEffectues, misesAJour, ignores: 0, echecs };
}

/**
 * Persiste la réponse de vigilances pour toutes les zones couvertes, sinon boucle.
 *
 * @param ctx - Contexte partagé de la passe de collecte.
 * @param dernieresMaj - Dernières dates de mise à jour par secteur.
 * @param reponse - Réponse brute collectée sur le premier secteur.
 * @returns Nombre de secteurs mis à jour.
 */
export async function persisterVigilancesZones(
  ctx: Readonly<ContexteSecteurVigilances>,
  dernieresMaj: ReadonlyMap<string, Date | null>,
  reponse: ReponseSourceDatee,
): Promise<number> {
  const couvertesMulti =
    ctx.cibles.length > 1 &&
    ctx.cibles
      .slice(1)
      .some(
        (s) => (extraireVigilancesZone(reponse.donnees, s.id)?.length ?? 0) > 0,
      );
  const aPersister = couvertesMulti ? ctx.cibles : ctx.cibles.slice(0, 1);
  for (const secteur of aPersister) {
    await enregistrerUnSecteurVigilance(
      ctx,
      secteur,
      dernieresMaj.get(secteur.id) ?? null,
      reponse,
    );
  }
  if (!couvertesMulti && ctx.cibles.length > 1) {
    const suite = await collecterVigilancesParSecteur(ctx, dernieresMaj, 1);
    return 1 + suite.appelsEffectues;
  }
  return 1;
}
