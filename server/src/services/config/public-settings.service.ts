/**
 * [SRV-SVC-004] Réglages publics d'affichage pour le frontend
 * (`SPEC-ARCH-06`, `SPEC-METEO-01`, `ADR-005`, `ADR-006`) : fonds de carte
 * (adresse des tuiles, attribution, zoom maximal) et mentions des sources.
 *
 * Les fonds sont des paramètres techniques injectés (surchargeables) ; les
 * mentions sont dérivées du catalogue des sources (`config/`).
 *
 * @packageDocumentation
 */
import { schemaReglagesAffichage } from "@meteosport/shared/schemas/public-settings.schema.js";
import type {
  FondCarte,
  MentionSource,
  ReglagesAffichage,
} from "@meteosport/shared/types/public-settings.types.js";

import {
  CODE_SOURCE_IGN_SENTIERS,
  CODE_SOURCE_METEO_FRANCE_VIGILANCE,
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
  CODE_SOURCE_OPENSTREETMAP,
  MENTION_AUCUNE,
  listerFichesSources,
} from "../../config/index.js";

/** Dépendances injectées des réglages publics. */
export interface DependancesReglagesPublics {
  /** Fonds de carte techniques (sinon défauts ADR-006). */
  readonly fondsCarte?: readonly FondCarte[];
  /** Mentions additionnelles ou de remplacement. */
  readonly mentionsSources?: readonly MentionSource[];
}

/** API du service de réglages publics. */
export interface ServiceReglagesPublics {
  /**
   * Lit les réglages d'affichage validés et figés.
   *
   * @returns Fonds de carte et mentions des sources.
   * @throws {Error} Si la composition injectée est invalide au schéma.
   */
  readonly lire: () => ReglagesAffichage;
}

/**
 * Fonds de carte par défaut (`ADR-006`) : Plan IGN v2 et OpenStreetMap
 * (démonstration locale). Surjectables via injection sans recompiler.
 */
export const FONDS_CARTE_DEFAUT: readonly FondCarte[] = Object.freeze([
  Object.freeze({
    code: "ign-plan-v2",
    libelle: "Plan IGN",
    urlTuiles:
      "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
    attribution: "© IGN",
    zoomMax: 19,
    parDefaut: true,
  }),
  Object.freeze({
    code: "openstreetmap",
    libelle: "OpenStreetMap",
    urlTuiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© contributeurs OpenStreetMap",
    zoomMax: 19,
    parDefaut: false,
  }),
]);

/** Codes de sources dont la mention doit apparaître côté UI. */
const CODES_MENTIONS_AFFICHEES = Object.freeze([
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
  CODE_SOURCE_METEO_FRANCE_VIGILANCE,
  CODE_SOURCE_OPENSTREETMAP,
  CODE_SOURCE_IGN_SENTIERS,
]);

/**
 * Construit les mentions à partir du catalogue des sources.
 *
 * @returns Les mentions figées (hors « aucune »).
 */
export function construireMentionsSources(): readonly MentionSource[] {
  const fiches = listerFichesSources();
  const mentions: MentionSource[] = [];
  for (const code of CODES_MENTIONS_AFFICHEES) {
    const fiche = fiches.find((f) => f.id === code);
    if (fiche === undefined) {
      continue;
    }
    if (fiche.mentionAAfficher === MENTION_AUCUNE) {
      continue;
    }
    mentions.push(
      Object.freeze({
        source: normaliserCodeSource(fiche.id),
        libelle: fiche.producteur,
        licence: extraireLicence(fiche.conditionsUtilisation),
        url: null,
      }),
    );
  }
  return Object.freeze(mentions);
}

/**
 * Normalise un identifiant de source en code kebab-case admissible.
 *
 * @param id - Identifiant catalogue.
 * @returns Code compatible schéma.
 */
function normaliserCodeSource(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Extrait une étiquette de licence courte depuis les conditions d'utilisation.
 *
 * @param conditions - Texte libre du catalogue.
 * @returns Libellé de licence (tronqué à 100 caractères).
 */
function extraireLicence(conditions: string): string {
  const motifs = [
    /CC BY 4\.0/i,
    /Licence Ouverte(?: Etalab(?: 2\.0)?)?/i,
    /ODbL/i,
  ];
  for (const motif of motifs) {
    const trouve = conditions.match(motif);
    if (trouve?.[0] !== undefined) {
      return trouve[0].slice(0, 100);
    }
  }
  return conditions.trim().slice(0, 100) || "voir conditions";
}

/**
 * Crée le service des réglages publics d'affichage.
 *
 * @param dependances - Fonds et mentions injectés (optionnels).
 * @returns Le service figé.
 * @throws {Error} Si les réglages composés sont invalides.
 */
export function creerServiceReglagesPublics(
  dependances: DependancesReglagesPublics = {},
): ServiceReglagesPublics {
  const fondsCarte = dependances.fondsCarte ?? FONDS_CARTE_DEFAUT;
  const mentionsSources =
    dependances.mentionsSources ?? construireMentionsSources();
  const analyse = schemaReglagesAffichage.safeParse({
    fondsCarte,
    mentionsSources,
  });
  if (!analyse.success) {
    const detail = analyse.error.issues.map((i) => i.message).join(" ; ");
    throw new Error(`Réglages publics invalides : ${detail}.`);
  }
  // Gel à l'exécution ; le type partagé (Zod) reste mutable.
  const reglages = Object.freeze({
    fondsCarte: Object.freeze(
      analyse.data.fondsCarte.map((fond) => Object.freeze({ ...fond })),
    ),
    mentionsSources: Object.freeze(
      analyse.data.mentionsSources.map((m) => Object.freeze({ ...m })),
    ),
  }) as ReglagesAffichage;

  return Object.freeze({
    lire: (): ReglagesAffichage => reglages,
  });
}
