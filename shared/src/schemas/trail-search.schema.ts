/**
 * [SHD-SCH-005] Schémas des demandes trail : critères de la recherche
 * départ → arrivée, suggestion par distance ou par niveau, ajustement du
 * trajet choisi et filtres du trajet conseillé (`SPEC-TRAIL-01`,
 * `SPEC-TRAIL-02`, `SPEC-TRAIL-04`, `SPEC-TRAIL-07`, `R-18`, contrainte 4,
 * `ADR-007`).
 *
 * Toute date transmise est ignorée (clé retirée) : la recherche porte
 * toujours sur le jour même (`R-18`). Le contrôle « heure modifiée déjà
 * passée » relève du service, qui détient l'horloge (`SPEC-ARCH-02`).
 * Un point de départ ou d'arrivée est soit un point d'accès du référentiel
 * (`departId`, prioritaire), soit un point saisi dans l'emprise de La Réunion.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
  MODES_RECHERCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPES_SORTIE,
} from "../constants/trail.constants.js";
import {
  schemaDateHeureIso,
  schemaIdentifiantReferentiel,
} from "./common.schema.js";
import {
  memePoint,
  normaliserPoint,
  schemaPointBrut,
} from "./trail-point.schema.js";

export { schemaPointRecherche } from "./trail-point.schema.js";

/** Longueur maximale d'une cotation (MPD `sentier.cotation VARCHAR(50)`). */
const LONGUEUR_MAX_COTATION = 50;

/** Longueur maximale d'un code de niveau (palier paramétré). */
const LONGUEUR_MAX_NIVEAU = 50;

/** Nombre de mètres par kilomètre. */
const METRES_PAR_KM = 1000;

/** Dénivelé positif cumulé accepté sur toute la sortie, en mètres, strictement positif. */
const schemaDenivele = z
  .number({
    required_error: "Le dénivelé accepté est obligatoire.",
    invalid_type_error: "Le dénivelé accepté doit être un nombre.",
  })
  .finite()
  .positive({ message: "Le dénivelé accepté doit être strictement positif." });

/** Difficulté maximale facultative, exprimée dans l'échelle de cotation officielle. */
const schemaDifficulteMaximale = z
  .string()
  .trim()
  .min(1)
  .max(LONGUEUR_MAX_COTATION)
  .nullable()
  .default(null);

/** Champs communs aux deux modes ; l'heure de départ est ISO avec fuseau (cas limite 3 bis). */
const formeCommune = {
  depart: schemaPointBrut.optional(),
  departId: schemaIdentifiantReferentiel.optional(),
  heureDepart: schemaDateHeureIso,
  heureModifiee: z.boolean().default(false),
  difficulteMaximale: schemaDifficulteMaximale,
};

/** Forme brute des critères départ → arrivée. */
const schemaCriteresBruts = z.object({
  ...formeCommune,
  arrivee: schemaPointBrut.optional(),
  arriveeId: schemaIdentifiantReferentiel.optional(),
  typeSortie: z.enum(TYPES_SORTIE),
  deniveleAccepte: schemaDenivele,
});

/** Critères bruts validés. */
type CriteresBruts = z.infer<typeof schemaCriteresBruts>;

/**
 * Normalise des critères bruts : départ et arrivée obligatoires, distincts
 * en aller simple (`SPEC-TRAIL-01` cas limites 1 et 2).
 *
 * @param brut - Critères bruts validés.
 * @param contexte - Contexte de raffinement Zod recevant les refus.
 * @returns Les critères normalisés, ou `z.NEVER` après signalement d'un refus.
 */
function normaliserCriteres(
  brut: Readonly<CriteresBruts>,
  contexte: z.RefinementCtx,
) {
  const depart = normaliserPoint(brut.departId, brut.depart);
  const arrivee = normaliserPoint(brut.arriveeId, brut.arrivee);
  if (depart === null || arrivee === null) {
    contexte.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le départ et l'arrivée sont obligatoires.",
      path: [depart === null ? "depart" : "arrivee"],
    });
    return z.NEVER;
  }
  if (
    brut.typeSortie === TYPE_SORTIE_ALLER_SIMPLE &&
    memePoint(depart, arrivee)
  ) {
    contexte.addIssue({
      code: z.ZodIssueCode.custom,
      message:
        "Départ identique à l'arrivée : choisissez l'aller-retour ou un autre point d'arrivée.",
      path: ["arrivee"],
    });
    return z.NEVER;
  }
  return {
    depart,
    arrivee,
    heureDepart: brut.heureDepart,
    heureModifiee: brut.heureModifiee,
    typeSortie: brut.typeSortie,
    deniveleAccepte: brut.deniveleAccepte,
    difficulteMaximale: brut.difficulteMaximale,
  };
}

/**
 * Critères de la recherche départ → arrivée (`POST /api/trail/recherche`),
 * normalisés : départ et arrivée obligatoires, distincts en aller simple.
 */
export const schemaCriteresRecherche =
  schemaCriteresBruts.transform(normaliserCriteres);

/** Borne de distance en kilomètres, strictement positive. */
const schemaDistanceKm = z
  .number({ invalid_type_error: "La distance doit être un nombre." })
  .finite()
  .positive({ message: "La distance doit être strictement positive." });

/** Forme brute d'une demande de suggestion. */
const schemaSuggestionBrute = z.object({
  ...formeCommune,
  typeSortie: z.enum(TYPES_SORTIE).default(TYPE_SORTIE_ALLER_SIMPLE),
  mode: z.enum(MODES_RECHERCHE),
  distanceKm: schemaDistanceKm.optional(),
  distanceMinKm: schemaDistanceKm.optional(),
  distanceMaxKm: schemaDistanceKm.optional(),
  niveauSouhaite: z.string().trim().min(1).max(LONGUEUR_MAX_NIVEAU).optional(),
  deniveleAccepte: schemaDenivele.nullable().default(null),
});

/** Forme brute validée d'une suggestion. */
type SuggestionBrute = z.infer<typeof schemaSuggestionBrute>;

/**
 * Plage de distance en mètres : bornes min–max, ou distance unique
 * (plage réduite à une valeur, la plus proche étant proposée sinon).
 *
 * @param brut - Demande brute validée.
 * @returns La plage `[min, max]` en mètres, ou un message de refus.
 */
function plageDistance(
  brut: Readonly<SuggestionBrute>,
): { readonly minM: number; readonly maxM: number } | string {
  const hasBornes =
    brut.distanceMinKm !== undefined || brut.distanceMaxKm !== undefined;
  if (brut.distanceKm !== undefined && hasBornes) {
    return "Saisissez une distance unique ou une plage, pas les deux.";
  }
  if (brut.distanceKm !== undefined) {
    const metres = brut.distanceKm * METRES_PAR_KM;
    return { minM: metres, maxM: metres };
  }
  if (brut.distanceMinKm === undefined || brut.distanceMaxKm === undefined) {
    return "Les deux bornes de distance sont obligatoires.";
  }
  if (brut.distanceMinKm > brut.distanceMaxKm) {
    return "La distance minimale dépasse la distance maximale.";
  }
  return {
    minM: brut.distanceMinKm * METRES_PAR_KM,
    maxM: brut.distanceMaxKm * METRES_PAR_KM,
  };
}

/**
 * Critère propre au mode : plage de distance ou niveau souhaité, jamais les
 * deux (`SPEC-TRAIL-04` cas limite 4).
 *
 * @param brut - Demande brute validée.
 * @returns Le critère du mode, ou un message de refus.
 */
function critereDuMode(brut: Readonly<SuggestionBrute>):
  | {
      readonly mode: "distance";
      readonly distanceMinM: number;
      readonly distanceMaxM: number;
    }
  | { readonly mode: "niveau"; readonly niveauSouhaite: string }
  | string {
  const hasDistanceSaisie =
    brut.distanceKm !== undefined ||
    brut.distanceMinKm !== undefined ||
    brut.distanceMaxKm !== undefined;
  if (hasDistanceSaisie && brut.niveauSouhaite !== undefined) {
    return "Choisissez une distance ou un niveau, pas les deux.";
  }
  if (brut.mode === MODE_RECHERCHE_NIVEAU) {
    return brut.niveauSouhaite === undefined
      ? "Le niveau souhaité est obligatoire."
      : { mode: MODE_RECHERCHE_NIVEAU, niveauSouhaite: brut.niveauSouhaite };
  }
  const plage = plageDistance(brut);
  return typeof plage === "string"
    ? plage
    : {
        mode: MODE_RECHERCHE_DISTANCE,
        distanceMinM: plage.minM,
        distanceMaxM: plage.maxM,
      };
}

/**
 * Demande de suggestion par distance ou par niveau (`POST /api/trail/suggestion`),
 * normalisée : départ obligatoire, critère du mode exclusif.
 */
export const schemaDemandeSuggestion = schemaSuggestionBrute.transform(
  (brut, contexte) => {
    const depart = normaliserPoint(brut.departId, brut.depart);
    const critere = critereDuMode(brut);
    if (depart === null) {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le départ est obligatoire.",
        path: ["depart"],
      });
      return z.NEVER;
    }
    if (typeof critere === "string") {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        message: critere,
        path: ["mode"],
      });
      return z.NEVER;
    }
    return {
      depart,
      heureDepart: brut.heureDepart,
      heureModifiee: brut.heureModifiee,
      typeSortie: brut.typeSortie,
      deniveleAccepte: brut.deniveleAccepte,
      difficulteMaximale: brut.difficulteMaximale,
      critere,
    };
  },
);

/**
 * Demande d'ajustement du trajet choisi (`POST /api/trail/ajustement`) :
 * critères de la recherche et remplacement d'un sentier par un autre du
 * référentiel (`SPEC-TRAIL-02` AC-4, AC-5).
 */
export const schemaDemandeAjustement = schemaCriteresBruts
  .extend({
    sentierRemplaceId: schemaIdentifiantReferentiel,
    sentierRemplacantId: schemaIdentifiantReferentiel,
  })
  .refine(
    (demande) => demande.sentierRemplaceId !== demande.sentierRemplacantId,
    {
      message: "Le sentier de remplacement doit différer du sentier remplacé.",
      path: ["sentierRemplacantId"],
    },
  )
  .transform((demande, contexte) => ({
    criteres: normaliserCriteres(demande, contexte),
    sentierRemplaceId: demande.sentierRemplaceId,
    sentierRemplacantId: demande.sentierRemplacantId,
  }));

/**
 * Filtres du trajet conseillé (`SPEC-TRAIL-07` AC-3) : type de sortie,
 * dénivelé accepté et difficulté maximale s'ils sont saisis. La plage de
 * distance ou de durée du mode suggestion n'en fait pas partie (AC-11).
 */
export const schemaFiltresTrajetConseille = z.object({
  typeSortie: z.enum(TYPES_SORTIE),
  deniveleAccepte: schemaDenivele.nullable(),
  difficulteMaximale: schemaDifficulteMaximale,
});

/**
 * Demande du trajet conseillé (`POST /api/trail/trajet-conseille`) : mêmes
 * critères que la recherche départ → arrivée.
 */
export const schemaDemandeTrajetConseille = schemaCriteresRecherche;
