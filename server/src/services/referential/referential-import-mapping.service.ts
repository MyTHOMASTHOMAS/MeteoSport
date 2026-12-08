/**
 * Conversion des rubriques d'import référentiel entre format fichier JSON,
 * entrées du domaine (`import-check.engine`) et lots de persistance (`DepotReferentiel`).
 *
 * @pendingAudit Sous-module extrait de `referential-import.service.ts` (SRV-SVC-016)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-services.md`.
 *
 * @packageDocumentation
 */
import type { LigneZ, PointZ } from "@meteosport/shared/types/common.types.js";

import type {
  CritereImportBrut,
  DetailRefusImport,
  EntreeControleImport,
  ResultatControleImport,
  SentierImportBrut,
  SpotImportBrut,
} from "../../domain/referential/index.js";

import type {
  AliasSource,
  CritereSecuriteStocke,
  LotImportReferentiel,
  RetraitReferentiel,
  SentierAEcrire,
} from "../../types/referential-repository.types.js";

/** Élément jonction brut issu de `EntreeControleImport`. */
export type JonctionImportBrute = NonNullable<
  EntreeControleImport["jonctions"]
>[number];

/** Source par défaut attribuée aux alias simples sans code de source explicite. */
const SOURCE_ALIAS_DEFAUT = "externe";

/** Indique si une position brute contient des coordonnées numériques finies. */
function aPositionValide(pos: SpotImportBrut["position"]): boolean {
  if (pos === undefined || pos === null || typeof pos !== "object") {
    return false;
  }
  const rec = pos as Readonly<Record<string, unknown>>;
  const lon = rec["lon"] ?? rec["longitude"];
  const lat = rec["lat"] ?? rec["latitude"];
  return (
    typeof lon === "number" &&
    Number.isFinite(lon) &&
    typeof lat === "number" &&
    Number.isFinite(lat)
  );
}

/** Construit un `PointZ` GeoJSON à partir d'une position brute. */
function versPointZ(pos: SpotImportBrut["position"]): PointZ {
  const rec = (pos ?? {}) as Readonly<Record<string, unknown>>;
  const lon = Number(rec["lon"] ?? rec["longitude"] ?? 0);
  const lat = Number(rec["lat"] ?? rec["latitude"] ?? 0);
  const alt =
    typeof rec["altitude"] === "number" && Number.isFinite(rec["altitude"])
      ? rec["altitude"]
      : 0;
  // Gel à l'exécution ; le type partagé (Zod) reste mutable.
  return Object.freeze({
    type: "Point" as const,
    coordinates: Object.freeze([lon, lat, alt]),
  }) as PointZ;
}

/** Construit une `LigneZ` GeoJSON à partir d'un tracé brut admis. */
function versLigneZ(trace: SentierImportBrut["trace"]): LigneZ {
  const sommets = (trace ?? []).map((p): readonly [number, number, number] => {
    if (Array.isArray(p)) {
      return Object.freeze([Number(p[0]), Number(p[1]), Number(p[2] ?? 0)]);
    }
    const obj = p as { lon: number; lat: number; altitude?: number | null };
    return Object.freeze([obj.lon, obj.lat, Number(obj.altitude ?? 0)]);
  });
  // Gel à l'exécution ; le type partagé (Zod) reste mutable.
  return Object.freeze({
    type: "LineString" as const,
    coordinates: Object.freeze(sommets),
  }) as LigneZ;
}

/** Filtre les alias non refusés d'un élément. */
function aliasRetenus(
  elementId: string,
  aliasSource: string | undefined,
  aliases: readonly string[] | undefined,
  refusAlias: ReadonlySet<string>,
): readonly AliasSource[] {
  const candidats: string[] = [];
  if (typeof aliasSource === "string" && aliasSource.length > 0) {
    candidats.push(aliasSource);
  }
  for (const a of aliases ?? []) {
    if (a.length > 0 && !candidats.includes(a)) {
      candidats.push(a);
    }
  }
  return Object.freeze(
    candidats
      .filter(
        (alias) =>
          !refusAlias.has(`${elementId}::${alias}`) &&
          !refusAlias.has(`*::${alias}`),
      )
      .map((alias) => Object.freeze({ source: SOURCE_ALIAS_DEFAUT, alias })),
  );
}

/** Convertit un critère admis en `CritereSecuriteStocke`. */
function versCritereStocke(
  c: Readonly<CritereImportBrut>,
  index: number,
  sentierId: string,
): CritereSecuriteStocke {
  const id =
    typeof c.id === "string" && c.id.length > 0
      ? c.id
      : `${sentierId}-crit-${String(index + 1)}`;
  const { id: _id, sensibilite, zoneId, valideRecette, ...reste } = c;
  return Object.freeze({
    id,
    sensibilite: typeof sensibilite === "string" ? sensibilite : "moyenne",
    condition: reste["condition"] ?? reste,
    zoneId: typeof zoneId === "string" ? zoneId : null,
    isValideRecette: typeof valideRecette === "boolean" ? valideRecette : true,
  });
}

/** Indexe les clés `elementId::alias` refusées sans bloquer l'élément porteur. */
function collecterAliasRefusesParCle(
  aliasRefuses: readonly DetailRefusImport[],
): ReadonlySet<string> {
  const refus = new Set<string>();
  for (const r of aliasRefuses) {
    const elementId =
      typeof r.type === "string" && r.type.startsWith("alias:")
        ? r.type.slice("alias:".length)
        : "";
    const cle = elementId.length > 0 ? `${elementId}::${r.id}` : `*::${r.id}`;
    refus.add(cle);
  }
  return refus;
}

/**
 * Construit le lot transactionnel prêt pour `depotImport.ecrireImport`.
 *
 * @param params - Résultat du contrôle, jonctions, retraits et horodatage.
 * @returns Lot figé conforme à `LotImportReferentiel`.
 */
export function construireLotPersistance(params: {
  readonly controle: ResultatControleImport;
  readonly jonctions: readonly JonctionImportBrute[];
  readonly retraits: readonly RetraitReferentiel[];
  readonly maintenant: Date;
}): LotImportReferentiel {
  const aliasRefusesParCle = collecterAliasRefusesParCle(
    params.controle.aliasRefuses,
  );

  const sentiers: SentierAEcrire[] = params.controle.sentiersAdmis.map((s) =>
    Object.freeze({
      id: s.id,
      nom: s.nom ?? s.id,
      cotationOfficielle: s.cotationOfficielle ?? "",
      trace: versLigneZ(s.trace),
      longueurMetres: s.longueurMetres,
      denivelePositifM: s.denivelePositifM,
      deniveleNegatifM: s.deniveleNegatifM,
      majLe: params.maintenant,
      jonctionIds: Object.freeze([...(s.jonctionIds ?? [])].sort()),
      criteresSecurite: Object.freeze(
        s.criteres.map((c, idx) => versCritereStocke(c, idx, s.id)),
      ),
      alias: aliasRetenus(s.id, s.aliasSource, s.aliases, aliasRefusesParCle),
    }),
  );
  const avecId = <T extends { readonly id?: string }>(
    liste: readonly T[],
  ): readonly (T & { readonly id: string })[] =>
    liste.filter(
      (e): e is T & { readonly id: string } => typeof e.id === "string",
    );

  return Object.freeze({
    sentiers: Object.freeze(sentiers),
    jonctions: Object.freeze(
      avecId(params.jonctions)
        .filter((j) => aPositionValide(j.position))
        .map((j) =>
          Object.freeze({
            id: j.id,
            position: versPointZ(j.position),
            sentierIds: Object.freeze(
              sentiers
                .filter((s) => s.jonctionIds.includes(j.id))
                .map((s) => s.id)
                .sort(),
            ),
          }),
        ),
    ),
    pointsEau: Object.freeze(
      avecId(params.controle.pointsEauAdmis).map((pe) =>
        Object.freeze({
          id: pe.id,
          nom: pe.nom ?? null,
          position: versPointZ(pe.position),
          sourceMajLe: instantSource(pe.dateMiseAJourSource ?? null),
          sentierIds: Object.freeze([...(pe.sentierIds ?? [])].sort()),
        }),
      ),
    ),
    spots: Object.freeze(
      avecId(params.controle.spotsAdmis).map((sp) => {
        const communeBrute = (sp as { readonly commune?: unknown }).commune;
        return Object.freeze({
          id: sp.id,
          nom: sp.nom ?? sp.id,
          position: versPointZ(sp.position),
          commune:
            typeof communeBrute === "string" && communeBrute.trim().length > 0
              ? communeBrute.trim()
              : null,
          secteurPluieZoneId:
            sp.secteurPluieZoneId ?? sp.secteurPluieId ?? null,
          majLe: params.maintenant,
          alias: aliasRetenus(
            sp.id,
            sp.aliasSource,
            sp.aliases,
            aliasRefusesParCle,
          ),
        });
      }),
    ),
    parcours: Object.freeze(
      avecId(params.controle.parcoursAdmis).map((p) =>
        Object.freeze({
          id: p.id,
          nom: p.nom ?? p.id,
          sentierIds: Object.freeze([...(p.sentierIds ?? p.sentiers ?? [])]),
        }),
      ),
    ),
    retraits: Object.freeze([...params.retraits]),
  });
}

/**
 * Date de la source d'un point d'eau importé, en instant : un jour seul
 * (`AAAA-MM-JJ`) vaut minuit, heure de La Réunion (`REQ-104`).
 *
 * @param brute - Date ou instant ISO 8601 du fichier, ou `null`.
 * @returns Instant ISO 8601 avec fuseau, ou `null`.
 */
function instantSource(brute: string | null): string | null {
  if (brute === null) {
    return null;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(brute) ? `${brute}T00:00:00+04:00` : brute;
}
