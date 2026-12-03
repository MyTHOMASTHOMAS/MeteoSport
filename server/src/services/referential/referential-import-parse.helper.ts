/**
 * Normalisation d'un sentier brut issu d'un fichier d'import JSON vers l'entrée
 * attendue par le domaine (`SentierImportBrut`).
 *
 * @pendingAudit Sous-module extrait de `referential-import.service.ts` (SRV-SVC-016)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-services.md`.
 *
 * @packageDocumentation
 */
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

import type {
  CritereImportBrut,
  SentierImportBrut,
} from "../../domain/referential/index.js";

/** Lit un champ chaîne depuis un objet inconnu. */
function lireChaine(
  objet: Readonly<Record<string, unknown>>,
  cle: string,
): string | undefined {
  const val = objet[cle];
  return typeof val === "string" ? val : undefined;
}

/** Convertit un tracé brut (`LineString` GeoJSON ou tableau) en `SentierImportBrut["trace"]`. */
function extraireTraceBrut(
  trace: unknown,
): SentierImportBrut["trace"] | undefined {
  if (Array.isArray(trace)) {
    return trace as readonly Coordonnee3d[];
  }
  if (
    trace !== null &&
    typeof trace === "object" &&
    Array.isArray((trace as { coordinates?: unknown }).coordinates)
  ) {
    return (trace as { coordinates: readonly Coordonnee3d[] }).coordinates;
  }
  return undefined;
}

function collecterJonctionIdsSentier(
  rec: Readonly<Record<string, unknown>>,
  jDep: string | undefined,
  jArr: string | undefined,
): readonly string[] | undefined {
  const jonctionIds: string[] = Array.isArray(rec["jonctionIds"])
    ? rec["jonctionIds"].filter((j): j is string => typeof j === "string")
    : [];
  if (jDep !== undefined && !jonctionIds.includes(jDep)) {
    jonctionIds.push(jDep);
  }
  if (jArr !== undefined && !jonctionIds.includes(jArr)) {
    jonctionIds.push(jArr);
  }
  return jonctionIds.length > 0 ? jonctionIds : undefined;
}

function extraireCriteresBrutsSentier(
  rec: Readonly<Record<string, unknown>>,
): readonly CritereImportBrut[] | undefined {
  if (Array.isArray(rec["criteresSecurite"])) {
    return rec["criteresSecurite"] as readonly CritereImportBrut[];
  }
  return Array.isArray(rec["criteres"])
    ? (rec["criteres"] as readonly CritereImportBrut[])
    : undefined;
}

/**
 * Convertit un sentier brut issu du JSON en entrée de contrôle domaine.
 *
 * @param brut - Objet sentier brut.
 * @returns Entrée normalisée pour `controlerImport`.
 */
export function versSentierImportBrut(brut: unknown): SentierImportBrut {
  if (brut === null || typeof brut !== "object") {
    return {};
  }
  const rec = brut as Readonly<Record<string, unknown>>;
  const jDep = lireChaine(rec, "jonctionDepartId");
  const jArr = lireChaine(rec, "jonctionArriveeId");
  return {
    id: lireChaine(rec, "id"),
    nom: lireChaine(rec, "nom"),
    cotationOfficielle: lireChaine(rec, "cotationOfficielle"),
    trace: extraireTraceBrut(rec["trace"]),
    estPanelPilote:
      typeof rec["estPanelPilote"] === "boolean"
        ? rec["estPanelPilote"]
        : undefined,
    criteresSecurite: extraireCriteresBrutsSentier(rec),
    aliasSource: lireChaine(rec, "aliasSource"),
    aliases: Array.isArray(rec["aliases"])
      ? rec["aliases"].filter((a): a is string => typeof a === "string")
      : undefined,
    jonctionDepartId: jDep,
    jonctionArriveeId: jArr,
    jonctionIds: collecterJonctionIdsSentier(rec, jDep, jArr),
  };
}
