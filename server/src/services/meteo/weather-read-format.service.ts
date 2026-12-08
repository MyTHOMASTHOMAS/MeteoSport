/**
 * @pendingAudit Sous-module extrait de `weather-read.service.ts`
 * (SRV-SVC-023) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * lecture des seuils de fraîcheur, regroupement horaire des séries et
 * formulation des messages d'indisponibilité par secteur.
 *
 * @packageDocumentation
 */
import type { DepotMeteo } from '../../types/weather-repository.types.js';
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  TYPE_DONNEE_ENSOLEILLEMENT,
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_RAFALES,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_VENT,
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
  type EtatFraicheur,
  type MotifIndisponibiliteMeteo,
  type NatureDate,
} from '@meteosport/shared/constants/weather.constants.js';
import { heureReunion, jourReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { creerServiceParametres } from '../config/parameters.service.js';

import {
  formulerMessageIndisponibilite,
  formulerMessagePanne,
  type EntreeMessageIndisponibilite,
  type ResultatFraicheur,
  type SecteurMessage,
} from '../../domain/meteo/index.js';
import type { Horloge } from '../../types/clock.types.js';
import type { AccesBdd } from '../../types/database.types.js';
import type { PrevisionHoraireStockee } from '../../types/weather-repository.types.js';

/** Fournisseur de paramètres : service S0 ou snapshot clé-valeur. */
export type SourceParametresLecture =
  | {
      readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
    }
  | Readonly<Record<string, unknown>>;

/**
 * Résout le jeu de paramètres courant.
 *
 * @param parametres - Fournisseur ou snapshot.
 * @param accesBdd - Accès BDD de repli.
 * @param horloge - Horloge injectée.
 * @returns Le dictionnaire de paramètres.
 */
export async function lireParametresLecture(
  parametres: SourceParametresLecture | undefined,
  accesBdd: AccesBdd | undefined,
  horloge: Horloge,
): Promise<Readonly<Record<string, unknown>>> {
  if (parametres !== undefined) {
    const candidat = parametres as {
      readonly lireJeuCourant?: () => Promise<Readonly<Record<string, unknown>>>;
    };
    return typeof candidat.lireJeuCourant === 'function' ? candidat.lireJeuCourant() : parametres;
  }
  if (accesBdd !== undefined) {
    return creerServiceParametres({ accesBdd, horloge }).lireJeuCourant();
  }
  return {};
}

/**
 * Lit un seuil numérique positif parmi plusieurs clés candidates.
 *
 * @param jeu - Paramètres courants.
 * @param cles - Clés ordonnées par priorité.
 * @param defaut - Valeur de repli si aucune clé valide n'est trouvée.
 * @returns Le seuil retenu.
 */
export function lireSeuilHeures(
  jeu: Readonly<Record<string, unknown>>,
  cles: readonly string[],
  defaut: number,
): number {
  for (const cle of cles) {
    const v = jeu[cle];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      return v;
    }
  }
  return defaut;
}

/**
 * Lit le nom lisible d'une zone depuis `zone_meteo`, avec repli sur `zoneId`.
 *
 * @param accesBdd - Accès BDD optionnel.
 * @param zoneId - Identifiant de zone.
 * @returns Nom de la zone.
 */
export async function lireNomZone(accesBdd: AccesBdd | undefined, zoneId: string): Promise<string> {
  if (accesBdd === undefined) {
    return zoneId;
  }
  const r = await accesBdd.query<{ nom: string }>(`SELECT nom FROM zone_meteo WHERE zone_id = $1`, [
    zoneId,
  ]);
  return r.rows[0]?.nom ?? zoneId;
}

interface CreneauMutable {
  debutIso: string;
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
  ensoleillement: number | null;
}

/**
 * Applique une mesure horaire sur l'accumulateur de créneau.
 *
 * @param entree - Accumulateur mutable du créneau.
 * @param ligne - Ligne `serie_meteo`.
 */
function appliquerMesureCreneau(
  entree: CreneauMutable,
  ligne: Readonly<PrevisionHoraireStockee>,
): void {
  switch (ligne.typeDonnee) {
    case TYPE_DONNEE_TEMPERATURE:
      entree.temperatureC = ligne.valeur;
      return;
    case TYPE_DONNEE_PLUIE:
      entree.pluieMm = ligne.valeur;
      return;
    case TYPE_DONNEE_VENT:
      entree.ventMoyenKmh = ligne.valeur;
      return;
    case TYPE_DONNEE_RAFALES:
      entree.rafalesKmh = ligne.valeur;
      return;
    case TYPE_DONNEE_ENSOLEILLEMENT:
      entree.ensoleillement = ligne.valeur;
      return;
    default:
      return;
  }
}

/**
 * Regroupe les lignes plates de `serie_meteo` par créneau horaire et calcule
 * la date de mise à jour la plus récente.
 *
 * @param lignes - Lignes stockées en base.
 * @returns Créneaux groupés et dernière `majLe`.
 */
export function grouperPrevisionsParCreneau(lignes: readonly PrevisionHoraireStockee[]): {
  readonly heures: readonly Record<string, unknown>[];
  readonly derniereMaj: Date | null;
} {
  const parCreneau = new Map<number, CreneauMutable>();
  let derniereMaj: Date | null = null;

  for (const l of lignes) {
    const ms = l.creneau.getTime();
    let entree = parCreneau.get(ms);
    if (entree === undefined) {
      entree = {
        // Heure de La Réunion, comme les créneaux de la page d'un spot.
        debutIso: `${jourReunion(l.creneau)}T${heureReunion(l.creneau)}:00.000+04:00`,
        temperatureC: null,
        pluieMm: null,
        ventMoyenKmh: null,
        rafalesKmh: null,
        ensoleillement: null,
      };
      parCreneau.set(ms, entree);
    }
    appliquerMesureCreneau(entree, l);
    if (derniereMaj === null || l.majLe.getTime() > derniereMaj.getTime()) {
      derniereMaj = l.majLe;
    }
  }

  const heures = [...parCreneau.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => Object.freeze(v));
  return { heures: Object.freeze(heures), derniereMaj };
}

/**
 * Retourne la date `majLe` la plus récente d'une liste d'objets datés.
 *
 * @param items - Éléments portant `majLe`.
 * @returns Date la plus récente ou `null`.
 */
export function maxMajLe(items: readonly { readonly majLe: Date }[]): Date | null {
  let max: Date | null = null;
  for (const item of items) {
    if (max === null || item.majLe.getTime() > max.getTime()) {
      max = item.majLe;
    }
  }
  return max;
}

/**
 * Dates à passer à `evaluerFraicheur` : la plus récente `majLe`, placée en
 * date producteur ou en date de réception selon la nature enregistrée avec
 * elle (`SPEC-METEO-06` cas limite 6, `REQ-104`).
 *
 * @param items - Éléments portant `majLe` et, éventuellement, sa nature.
 * @returns Date producteur ou date de réception (l'autre à `null`).
 */
export function datesFraicheur(
  items: readonly {
    readonly majLe: Date;
    readonly natureDate?: NatureDate;
  }[],
): {
  readonly dateMiseAJourSource: Date | null;
  readonly dateReception: Date | null;
} {
  let plusRecent: (typeof items)[number] | null = null;
  for (const item of items) {
    if (plusRecent === null || item.majLe.getTime() > plusRecent.majLe.getTime()) {
      plusRecent = item;
    }
  }
  if (plusRecent === null) {
    return { dateMiseAJourSource: null, dateReception: null };
  }
  return plusRecent.natureDate === NATURE_DATE_RECEPTION
    ? { dateMiseAJourSource: null, dateReception: plusRecent.majLe }
    : { dateMiseAJourSource: plusRecent.majLe, dateReception: null };
}

/**
 * Extrait l'état de fraîcheur d'un résultat typé.
 *
 * @param fraicheur - Résultat de fraîcheur.
 * @returns État de fraîcheur.
 */
export function etatDeFraicheur(fraicheur: ResultatFraicheur): EtatFraicheur {
  const obj = fraicheur as unknown as { readonly etat?: EtatFraicheur };
  return obj.etat ?? ETAT_FRAICHEUR_INDISPONIBLE;
}

/**
 * Convertit un état de fraîcheur non courant en message nommé par secteur.
 *
 * @param etat - État de fraîcheur (`perimee` ou `indisponible`).
 * @param typeDonnee - Type de donnée externe.
 * @param secteur - Secteur nommé.
 * @returns Le message d'indisponibilité, ou `null` si la donnée est courante.
 */
export function messageSelonFraicheur(
  etat: EtatFraicheur,
  typeDonnee: EntreeMessageIndisponibilite['typeDonnee'],
  secteur: Readonly<SecteurMessage>,
): string | null {
  if (etat === ETAT_FRAICHEUR_COURANTE) {
    return null;
  }
  const motif: MotifIndisponibiliteMeteo =
    etat === ETAT_FRAICHEUR_PERIMEE ? MOTIF_METEO_PERIMEE : MOTIF_METEO_SOURCE_INDISPONIBLE;
  return formulerMessageIndisponibilite({ typeDonnee, secteur, motif });
}

/**
 * Ajoute au message d'une lecture celui d'une source en panne (`P-18`).
 *
 * @param message - Message d'indisponibilité éventuel.
 * @param isEnPanne - `true` si une source de ce type est en panne pour l'élément.
 * @param typeDonnee - Type de donnée.
 * @param secteur - Élément nommé.
 * @returns Message complété, ou le message reçu sans panne.
 */
export function ajouterMessagePanne(
  message: string | null,
  isEnPanne: boolean,
  typeDonnee: EntreeMessageIndisponibilite['typeDonnee'],
  secteur: Readonly<SecteurMessage>,
): string | null {
  if (!isEnPanne) {
    return message;
  }
  const panne = formulerMessagePanne(typeDonnee, secteur);
  return message === null ? panne : `${message} ${panne}`;
}

/**
 * Nature de la date la plus récente d'une série (`REQ-104`).
 *
 * @param items - Éléments portant `majLe` et, éventuellement, sa nature.
 * @returns `reception` si la donnée la plus récente n'était pas datée par sa source.
 */
export function natureDerniereMaj(
  items: readonly {
    readonly majLe: Date;
    readonly natureDate?: NatureDate;
  }[],
): NatureDate {
  return datesFraicheur(items).dateReception !== null
    ? NATURE_DATE_RECEPTION
    : NATURE_DATE_PRODUCTEUR;
}

/** Zone réduite à ce qu'il faut pour la nommer. */
export type ZoneNommee = Readonly<{ identifiant: string; nom: string }>;

/**
 * Donne le nom affiché d'une zone météo.
 *
 * @param zoneId - Identifiant de zone.
 * @param zones - Découpage connu.
 * @returns Nom de la zone, ou son identifiant à défaut.
 */
export function nommerZone(zoneId: string, zones: readonly ZoneNommee[]): string {
  return zones.find((z) => z.identifiant === zoneId)?.nom ?? zoneId;
}

/**
 * Rassemble les zones configurées et stockées pour pouvoir les nommer.
 *
 * @param zonesConfig - Zones lues au démarrage.
 * @param depotMeteo - Dépôt météo.
 * @returns Zones connues, la configuration en tête.
 */
export async function chargerZonesNommees(
  zonesConfig: readonly ZoneNommee[],
  depotMeteo: Partial<Pick<DepotMeteo, 'lireZonesMeteo'>>,
): Promise<readonly ZoneNommee[]> {
  const stockees = (await depotMeteo.lireZonesMeteo?.()) ?? [];
  return [...zonesConfig, ...stockees.map((z) => ({ identifiant: z.zoneId, nom: z.nom }))];
}
