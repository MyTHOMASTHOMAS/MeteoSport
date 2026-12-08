/**
 * @pendingAudit Sous-module extrait de `route-suggestion.service.ts` pour
 * respecter `SPEC-ARCH-07` (`<= 300` lignes, `CC <= 10`) : extraction des
 * paramètres métier (`TRAIL.paliers_vma`, `suggestion.plage_duree.*`,
 * `vma.defaut_kmh`, `vitesse.facteur_vma`) et adaptation vers le compléteur de
 * trajet conseillé.
 *
 * @packageDocumentation
 */
import type {
  CriteresRecherche,
  DemandeSuggestion,
} from "@meteosport/shared/types/trail-search.types.js";

import type { ParametresSuggestion } from "../../domain/trail/index.js";

const MINUTES_PAR_HEURE = 60;
const CLE_PLAGE_DUREE_PREFIXE = "suggestion.plage_duree.";
const CLE_PLAGE_MIN_SUFFIXE = "_min_min";
const CLE_PLAGE_MAX_SUFFIXE = "_max_min";

function normaliserCleNiveau(valeur: string): string {
  return valeur.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function lireNombre(
  jeu: Readonly<Record<string, unknown>>,
  cles: readonly string[],
): number | undefined {
  for (const cle of cles) {
    const val = jeu[cle];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
  }
  return undefined;
}

function lirePlagesDureeExplicites(
  jeu: Readonly<Record<string, unknown>>,
): Map<string, { min?: number; max?: number }> {
  const carte = new Map<string, { min?: number; max?: number }>();
  for (const [cle, valeur] of Object.entries(jeu)) {
    if (
      !cle.startsWith(CLE_PLAGE_DUREE_PREFIXE) ||
      typeof valeur !== "number" ||
      !Number.isFinite(valeur)
    ) {
      continue;
    }
    const reste = cle.slice(CLE_PLAGE_DUREE_PREFIXE.length);
    if (reste.endsWith(CLE_PLAGE_MIN_SUFFIXE)) {
      const niv = normaliserCleNiveau(
        reste.slice(0, -CLE_PLAGE_MIN_SUFFIXE.length),
      );
      const courant = carte.get(niv) ?? {};
      carte.set(niv, { ...courant, min: valeur });
    } else if (reste.endsWith(CLE_PLAGE_MAX_SUFFIXE)) {
      const niv = normaliserCleNiveau(
        reste.slice(0, -CLE_PLAGE_MAX_SUFFIXE.length),
      );
      const courant = carte.get(niv) ?? {};
      carte.set(niv, { ...courant, max: valeur });
    }
  }
  return carte;
}

/**
 * Extrait les paliers VMA, allures et plages de durée depuis le jeu de
 * paramètres courant (`ADR-003`).
 *
 * @complexityExemption Fusion paliers VMA officiels et surcharges de plages par niveau
 * @param jeu - Paramètres résolus par `ServiceParametres`.
 * @returns Paramètres prêts pour `suggererTrace`, ou `undefined` si absents.
 */
export function extraireParametresSuggestion(
  jeu: Readonly<Record<string, unknown>> | undefined,
): ParametresSuggestion | undefined {
  if (!jeu) {
    return undefined;
  }
  const paliersBruts = jeu["TRAIL.paliers_vma"];
  const plagesExplicites = lirePlagesDureeExplicites(jeu);
  const vmaDefaut = lireNombre(jeu, ["vma.defaut_kmh", "CALC.vma_defaut_kmh"]);
  const facteurVma = lireNombre(jeu, ["vitesse.facteur_vma"]);
  const pourcentageAllureRandonnee =
    facteurVma !== undefined
      ? facteurVma <= 1
        ? facteurVma * 100
        : facteurVma
      : lireNombre(jeu, ["CALC.pourcentage_vma_allure_randonnee"]);
  const pourcentageAllureTrail = lireNombre(jeu, [
    "CALC.pourcentage_vma_allure_trail",
  ]);

  if (
    !Array.isArray(paliersBruts) &&
    plagesExplicites.size === 0 &&
    vmaDefaut === undefined &&
    pourcentageAllureRandonnee === undefined
  ) {
    return undefined;
  }

  const paliersVma: {
    readonly identifiant: string;
    readonly vminInclusive: number;
    readonly vmaxExclusive: number;
  }[] = [];
  const plagesDureeParNiveau: {
    readonly niveau: string;
    readonly dureeMinMinutes: number;
    readonly dureeMaxMinutes: number;
  }[] = [];
  const niveauxAjoutes = new Set<string>();

  if (Array.isArray(paliersBruts)) {
    for (const item of paliersBruts) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const p = item as Record<string, unknown>;
      if (typeof p["identifiant"] !== "string") {
        continue;
      }
      const cleNiv = normaliserCleNiveau(p["identifiant"]);
      const surcharge = plagesExplicites.get(cleNiv);
      paliersVma.push({
        identifiant: p["identifiant"],
        vminInclusive: Number(p["min"] ?? 0),
        vmaxExclusive: Number(p["max"] ?? 25),
      });
      plagesDureeParNiveau.push({
        niveau: p["identifiant"],
        dureeMinMinutes:
          surcharge?.min ??
          Number(p["dureeCibleMinH"] ?? 1) * MINUTES_PAR_HEURE,
        dureeMaxMinutes:
          surcharge?.max ??
          Number(p["dureeCibleMaxH"] ?? 8) * MINUTES_PAR_HEURE,
      });
      niveauxAjoutes.add(cleNiv);
    }
  }

  for (const [niv, bornes] of plagesExplicites.entries()) {
    if (niveauxAjoutes.has(niv)) {
      continue;
    }
    plagesDureeParNiveau.push({
      niveau: niv,
      dureeMinMinutes: bornes.min ?? 0,
      dureeMaxMinutes: bornes.max ?? Number.POSITIVE_INFINITY,
    });
  }

  return {
    paliersVma,
    plagesDureeParNiveau,
    pourcentageAllureRandonnee,
    pourcentageAllureTrail,
    vmaDefaut,
  };
}

/**
 * Construit des critères compatibles avec le compléteur de trajet conseillé
 * à partir d'une demande de suggestion.
 *
 * @param demande - Demande de suggestion validée.
 * @returns Critères utilisables par `CompleteurConseil`.
 */
export function construireCriteresConseilDepuisSuggestion(
  demande: DemandeSuggestion,
): CriteresRecherche {
  return {
    depart: demande.depart,
    arrivee: demande.depart,
    heureDepart: demande.heureDepart,
    heureModifiee: demande.heureModifiee,
    typeSortie: demande.typeSortie,
    deniveleAccepte: demande.deniveleAccepte ?? 0,
    difficulteMaximale: demande.difficulteMaximale,
  };
}
