/**
 * Fabriques de données de test conformes aux schémas partagés
 * (`schemaTrajet`, `schemaItineraire`, `schemaReponseItineraire`).
 * Chaque objet produit est validé par le schéma : un test ne peut pas
 * simuler une réponse serveur qui sortirait du contrat d'API.
 */
import {
  ALLURE_RANDONNEE,
  ETAT_SENTIER_INCONNU,
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  type EtatSentier,
  type TypeSortie,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";
import { NATURE_DATE_PRODUCTEUR } from "@meteosport/shared/constants/weather.constants.js";
import {
  AVERTISSEMENT_POINTS_EAU,
  MENTION_INDICATIF_NON_CALIBRE,
  MENTION_VERDICT_INCOMPLET,
} from "@meteosport/shared/schemas/assessment.schema.js";
import {
  MENTION_DIFFICULTE_DEDUITE,
  schemaItineraire,
  schemaTrajet,
} from "@meteosport/shared/schemas/itinerary.schema.js";
import type { CritereVerdict } from "@meteosport/shared/types/assessment.types.js";
import type {
  Contrainte,
  Itineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";

/** Instant de référence : 15/01/2027 08h00 à La Réunion. */
export const INSTANT_DEPART_DEFAUT = "2027-01-15T04:00:00.000Z";

/** Date de donnée par défaut (producteur). */
const DATE_DONNEE_DEFAUT = "2027-01-15T03:00:00.000Z";

/** Sentier emprunté, décrit par les seules valeurs utiles au test. */
export interface SentierFixture {
  readonly id: string;
  readonly nom?: string;
  readonly cotation?: string | null;
  readonly estPilote?: boolean;
  readonly etat?: EtatSentier;
  /** Libellé affiché de l'état (ex. « fermé »). */
  readonly libelleEtat?: string;
  /** Date ISO de l'information d'état, ou `null` sans information. */
  readonly miseAJour?: string | null;
  /** Contenus des alertes administrateur en cours. */
  readonly alertes?: readonly string[];
  /** Alerte d'état (ex. fermeture). */
  readonly alerteEtat?: string | null;
  readonly message?: string | null;
  readonly reglesDeclenchees?: readonly RegleFixture[];
  readonly reglesNonEvaluables?: readonly RegleFixture[];
}

/** Règle de sécurité citée par l'état d'un sentier. */
export interface RegleFixture {
  readonly code: string;
  readonly libelle: string;
  readonly sens?: "aller" | "retour" | null;
  readonly heurePassage?: string | null;
}

function creerRegle(r: RegleFixture) {
  return {
    code: r.code,
    libelle: r.libelle,
    sens: r.sens ?? null,
    heurePassage: r.heurePassage ?? null,
    dateDonnee: null,
  };
}

/** Trajet décrit par les seules valeurs utiles au test. */
export interface TrajetFixture {
  readonly type?: Trajet["type"];
  readonly typeSortie?: TypeSortie;
  readonly sentiers: readonly SentierFixture[];
  readonly longueurTotaleM?: number;
  readonly denivelePositifTotalM?: number | null;
  readonly deniveleNegatifTotalM?: number | null;
  readonly cotationGlobale?: string | null;
  readonly zones?: readonly { zoneId: string; nomZone: string }[];
  readonly avertissements?: readonly string[];
  readonly verdict?: NiveauVerdict;
  readonly criteres?: readonly CritereVerdict[];
  readonly verdictIncomplet?: boolean;
  readonly indicatifNonCalibre?: boolean;
  readonly heureDepart?: string;
  readonly dureeTotaleMinutes?: number | null;
  readonly heureArriveeEstimee?: string | null;
  readonly arriveeApresMinuit?: boolean | null;
  readonly arriveeApresCoucherSoleil?: boolean | null;
  readonly explication?: string;
  /** Points d'eau du parcours (contrat `schemaPointsEauParcours`). */
  readonly pointsEau?: unknown;
  /** Indisponibilités par secteur nommé (`schemaIndisponibiliteSecteur`). */
  readonly indisponibilites?: readonly unknown[];
}

let compteurUuid = 0;

/** UUID v4 déterministe pour les identifiants d'alerte. */
function uuidSuivant(): string {
  compteurUuid += 1;
  return `00000000-0000-4000-8000-${String(compteurUuid).padStart(12, "0")}`;
}

function creerSentier(
  sentier: SentierFixture,
  debutAlertes: string,
): Trajet["sentiers"][number] {
  const etat = sentier.etat ?? ETAT_SENTIER_INCONNU;
  const miseAJour =
    sentier.miseAJour === undefined ? DATE_DONNEE_DEFAUT : sentier.miseAJour;
  return {
    id: sentier.id,
    nom: sentier.nom ?? sentier.id,
    cotation: sentier.cotation ?? null,
    estPilote: sentier.estPilote ?? false,
    passages: [SENS_PASSAGE_ALLER],
    etat: {
      etat,
      miseAJour:
        miseAJour === null
          ? null
          : { date: miseAJour, nature: NATURE_DATE_PRODUCTEUR },
      libelle: sentier.libelleEtat ?? etat,
      aucuneInformation: miseAJour === null,
      forcage: null,
      reglesDeclenchees: (sentier.reglesDeclenchees ?? []).map(creerRegle),
      reglesNonEvaluables: (sentier.reglesNonEvaluables ?? []).map(creerRegle),
      alerte: sentier.alerteEtat ?? null,
      message: sentier.message ?? null,
    },
    alertes: (sentier.alertes ?? []).map((contenu) => ({
      id: uuidSuivant(),
      contenu,
      debut: debutAlertes,
      expireLe: null,
    })),
  };
}

function creerTroncon(
  sentier: SentierFixture,
  ordre: number,
  longueurM: number,
  heurePassage: string,
): Trajet["troncons"][number] {
  return {
    ordre,
    sentierId: sentier.id,
    sens: SENS_PASSAGE_ALLER,
    longueurM,
    denivelePositifM: null,
    deniveleNegatifM: null,
    altitudeConnue: false,
    heurePassage,
    dureeMinutes: null,
    meteo: {
      zoneId: null,
      nomZone: null,
      creneauIso: null,
      disponible: false,
      temperatureC: null,
      pluieMm: null,
      ventMoyenKmh: null,
      rafalesKmh: null,
      ensoleillement: null,
      dateDonnee: null,
      motifIndisponibilite: "hors_zone",
    },
    trace: {
      type: "LineString",
      coordinates: [
        [55.4 + ordre * 0.01, -21.0],
        [55.41 + ordre * 0.01, -21.01],
      ],
    },
  };
}

/**
 * Construit un trajet complet conforme à `schemaTrajet`.
 *
 * @param f - Valeurs utiles au test ; le reste prend une valeur neutre.
 * @returns Trajet validé par le schéma partagé.
 */
export function creerTrajet(f: TrajetFixture): Trajet {
  const heureDepart = f.heureDepart ?? INSTANT_DEPART_DEFAUT;
  const longueurTotaleM = f.longueurTotaleM ?? 1000 * f.sentiers.length;
  const longueurTroncon = longueurTotaleM / Math.max(f.sentiers.length, 1);
  const verdict = f.verdict ?? VERDICT_FAVORABLE;
  const isIncomplet = f.verdictIncomplet ?? false;
  const isIndicatif = f.indicatifNonCalibre ?? false;

  const brut = {
    type: f.type ?? TYPE_TRAJET_CHOISI,
    typeSortie: f.typeSortie ?? TYPE_SORTIE_ALLER_SIMPLE,
    sentiers: f.sentiers.map((s) => creerSentier(s, heureDepart)),
    troncons: f.sentiers.map((s, i) =>
      creerTroncon(s, i, longueurTroncon, heureDepart),
    ),
    longueurTotaleM,
    denivelePositifTotalM:
      f.denivelePositifTotalM === undefined ? null : f.denivelePositifTotalM,
    deniveleNegatifTotalM:
      f.deniveleNegatifTotalM === undefined ? null : f.deniveleNegatifTotalM,
    difficulte: {
      cotationGlobale: f.cotationGlobale ?? null,
      mention: MENTION_DIFFICULTE_DEDUITE,
      sentiersSansCotation: f.sentiers
        .filter((s) => (s.cotation ?? null) === null)
        .map((s) => s.id),
    },
    zones: f.zones ?? [],
    avertissements: f.avertissements ?? [],
    resultats: {
      temps: {
        heureDepart,
        dureeTotaleMinutes: f.dureeTotaleMinutes ?? null,
        heureArriveeEstimee: f.heureArriveeEstimee ?? null,
        allure: ALLURE_RANDONNEE,
        niveau: { code: "debutant", libelle: "Débutant", parDefaut: false },
        arriveeApresMinuit: f.arriveeApresMinuit ?? null,
        arriveeApresCoucherSoleil: f.arriveeApresCoucherSoleil ?? null,
      },
      quantites: {
        eauLitres: null,
        energieKcal: null,
        correctionChaleurAppliquee: false,
        zonesSansTemperature: [],
      },
      equipement: { elements: [], zonesSansPrevision: [] },
      pointsEau: f.pointsEau ?? {
        sourceDisponible: false,
        points: [],
        dateSource: null,
        avertissement: AVERTISSEMENT_POINTS_EAU,
        message: "Aucun point d'eau connu sur ce parcours.",
      },
      verdict: {
        valeur: verdict,
        criteres: f.criteres ?? [],
        incomplet: isIncomplet,
        mentionIncomplet: isIncomplet ? MENTION_VERDICT_INCOMPLET : null,
        indicatifNonCalibre: isIndicatif,
        mentionIndicatif: isIndicatif ? MENTION_INDICATIF_NON_CALIBRE : null,
        alertePrioritaire: null,
      },
      explicationVerdict: {
        texte: f.explication ?? "Conditions décrites par le verdict.",
        estGenereParIA: false,
      },
      explicationTrajetConseille: null,
      valeursParDefaut: [],
      indisponibilites: f.indisponibilites ?? [],
    },
  };
  return schemaTrajet.parse(brut);
}

/** Itinéraire décrit par les seules valeurs utiles au test. */
export interface ItineraireFixture {
  readonly trajetChoisi?: Trajet | null;
  readonly contraintes?: readonly Contrainte[];
  readonly parcoursProche?: Trajet | null;
  readonly trajetConseille?: Trajet | null;
  readonly messageTrajetConseille?: string | null;
  readonly jour?: string;
  readonly heureDepart?: string;
}

/**
 * Construit un itinéraire conforme à `schemaItineraire`.
 *
 * @param f - Trajets et contraintes de l'itinéraire.
 * @returns Itinéraire validé par le schéma partagé.
 */
export function creerItineraire(f: ItineraireFixture): Itineraire {
  return schemaItineraire.parse({
    jour: f.jour ?? "2027-01-15",
    heureDepart: f.heureDepart ?? INSTANT_DEPART_DEFAUT,
    trajetChoisi: f.trajetChoisi ?? null,
    contraintes: f.contraintes ?? [],
    parcoursProche: f.parcoursProche ?? null,
    trajetConseille: f.trajetConseille ?? null,
    messageTrajetConseille: f.messageTrajetConseille ?? null,
  });
}

/**
 * Corps de réponse des routes de recherche trail (`{ itineraire }`).
 *
 * @param f - Trajets et contraintes de l'itinéraire.
 * @returns Corps conforme à `schemaReponseItineraire`.
 */
export function creerReponseItineraire(f: ItineraireFixture): {
  readonly itineraire: Itineraire;
} {
  return { itineraire: creerItineraire(f) };
}
