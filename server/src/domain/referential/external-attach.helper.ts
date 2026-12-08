/**
 * Rattachement pur de données externes (état sentier, données marines) aux
 * éléments du référentiel par identifiant, alias ou position
 * (`SPEC-REF-06`, `R-07`, `REQ-104`, `ADR-007`).
 *
 * @pendingAudit Sous-module du domaine `referential/` (SRV-DOM-017/019) pour
 * le rattachement SPEC-REF-06 ; plafond 300 lignes (`SPEC-ARCH-07`) ; à
 * inscrire à l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
  type EtatFraicheur,
} from "@meteosport/shared/constants/weather.constants.js";

import { normaliserPosition } from "./import-check-geometry.helper.js";
import type {
  DonneeMarineExterne,
  ElementReferentielRattache,
  EntreeRattachementExterne,
  InformationEtatExterne,
  RattachementEtatSentier,
  RattachementMarineSpot,
  ResultatRattachementExterne,
} from "./external-attach.types.js";

export type {
  DonneeMarineExterne,
  ElementReferentielRattache,
  EntreeRattachementExterne,
  InformationEtatExterne,
  RattachementEtatSentier,
  RattachementMarineSpot,
  ResultatRattachementExterne,
} from "./external-attach.types.js";

/**
 * Résout un élément par identifiant interne ou alias (jamais par nom).
 *
 * @param elements - Référentiel.
 * @param cle - Identifiant ou alias.
 * @returns L'élément, ou `undefined`.
 */
function resoudreParIdOuAlias(
  elements: readonly ElementReferentielRattache[],
  cle: string,
): ElementReferentielRattache | undefined {
  const direct = elements.find((e) => e.id === cle);
  if (direct !== undefined) {
    return direct;
  }
  return elements.find((e) => (e.aliases ?? []).includes(cle));
}

/**
 * Évalue localement la fraîcheur d'une donnée marine sans importer `domain/meteo/`.
 *
 * @param dateMaj - Date ISO producteur.
 * @param ageMaxHeures - Âge maximal admis (heures).
 * @param instant - Instant de référence injecté.
 * @returns État de fraîcheur.
 */
function evaluerFraicheurMarine(
  dateMaj: string | null,
  ageMaxHeures: number,
  instant: string | Readonly<Date>,
): EtatFraicheur {
  if (dateMaj === null || dateMaj === "") {
    return ETAT_FRAICHEUR_INDISPONIBLE;
  }
  const dateSource = new Date(dateMaj);
  const maintenant = instant instanceof Date ? instant : new Date(instant);
  if (
    Number.isNaN(dateSource.getTime()) ||
    Number.isNaN(maintenant.getTime())
  ) {
    return ETAT_FRAICHEUR_INDISPONIBLE;
  }
  const ageMs = maintenant.getTime() - dateSource.getTime();
  return ageMs <= ageMaxHeures * 3_600_000
    ? ETAT_FRAICHEUR_COURANTE
    : ETAT_FRAICHEUR_PERIMEE;
}

/**
 * Positions égales (mêmes coordonnées numériques).
 *
 * @param a - Première position.
 * @param b - Seconde.
 * @returns `true` si lat/lon coïncident.
 */
function positionsEgales(
  a: ElementReferentielRattache["position"],
  b: ElementReferentielRattache["position"],
): boolean {
  const na = normaliserPosition(a);
  const nb = normaliserPosition(b);
  if (na === null || nb === null) {
    return false;
  }
  return na.lat === nb.lat && na.lon === nb.lon;
}

/**
 * Construit un rattachement d'état vide.
 *
 * @param elementId - Identifiant.
 * @returns Ligne sans état.
 */
function etatVide(elementId: string): RattachementEtatSentier {
  return Object.freeze({
    sentierId: elementId,
    id: elementId,
    elementResolu: elementId,
    etat: null,
    etatRattache: null,
    etatExterne: null,
    dateInfoEtat: null,
    date: null,
  });
}

/**
 * Rattache les informations d'état aux sentiers.
 *
 * @param sentiers - Sentiers du référentiel.
 * @param infos - Informations externes.
 * @returns Rattachements (tous les sentiers, y compris sans info).
 */
function rattacherEtats(
  sentiers: readonly ElementReferentielRattache[],
  infos: readonly InformationEtatExterne[],
): readonly RattachementEtatSentier[] {
  const parId = new Map<string, RattachementEtatSentier>();
  for (const s of sentiers) {
    parId.set(s.id, etatVide(s.id));
  }
  for (const info of infos) {
    const cibles = new Set<string>();
    for (const sid of info.sentierIds ?? []) {
      if (parId.has(sid)) {
        cibles.add(sid);
      }
    }
    if (typeof info.externalRef === "string") {
      const resolu = resoudreParIdOuAlias(sentiers, info.externalRef);
      if (resolu !== undefined) {
        cibles.add(resolu.id);
      }
    }
    const etat = typeof info.etat === "string" ? info.etat : null;
    const date = typeof info.date === "string" ? info.date : null;
    for (const sid of cibles) {
      parId.set(
        sid,
        Object.freeze({
          sentierId: sid,
          id: sid,
          elementResolu: sid,
          etat,
          etatRattache: etat,
          etatExterne: etat,
          dateInfoEtat: date,
          date,
        }),
      );
    }
  }
  return Object.freeze(sentiers.map((s) => parId.get(s.id) ?? etatVide(s.id)));
}

/**
 * Rattache les données marines aux spots avec fraîcheur injectée.
 *
 * @param spots - Spots.
 * @param donnees - Lot marine.
 * @param instant - Horloge injectée.
 * @param ageMaxHeures - Âge max.
 * @returns Rattachements marine.
 */
function rattacherMarines(
  spots: readonly ElementReferentielRattache[],
  donnees: readonly DonneeMarineExterne[],
  instant: Readonly<Date> | undefined,
  ageMaxHeures: number | undefined,
): readonly RattachementMarineSpot[] {
  return Object.freeze(
    spots.map((spot) => {
      const parId = donnees.find((d) => d.spotId === spot.id);
      const parPos = donnees.find(
        (d) =>
          d.cleRattachement === "position" &&
          positionsEgales(d.position, spot.position),
      );
      const donnee = parId ?? parPos;
      if (donnee === undefined) {
        const etat = ETAT_FRAICHEUR_INDISPONIBLE;
        return Object.freeze({
          spotId: spot.id,
          id: spot.id,
          houleM: null,
          houle: null,
          valeurMarine: null,
          dateMiseAJour: null,
          etatFraicheur: etat,
          statutFraicheur: etat,
          etat,
        });
      }
      const dateMaj =
        typeof donnee.dateMiseAJour === "string" ? donnee.dateMiseAJour : null;
      const etat =
        instant !== undefined && typeof ageMaxHeures === "number"
          ? evaluerFraicheurMarine(dateMaj, ageMaxHeures, instant)
          : ETAT_FRAICHEUR_COURANTE;
      const courante = etat === ETAT_FRAICHEUR_COURANTE;
      const houle =
        courante && typeof donnee.houleM === "number" ? donnee.houleM : null;
      return Object.freeze({
        spotId: spot.id,
        id: spot.id,
        houleM: houle,
        houle,
        valeurMarine: houle,
        dateMiseAJour: dateMaj,
        etatFraicheur: etat,
        statutFraicheur: etat,
        etat,
      });
    }),
  );
}

/**
 * Rattache un lot de données externes aux éléments du référentiel.
 * La résolution ignore le nom affiché (`SPEC-REF-06` AC-3).
 *
 * @param entree - Éléments, lot et horloge/seuils injectés.
 * @returns Rattachements indexés et listés.
 */
export function rattacherDonneesExternes(
  entree: Readonly<EntreeRattachementExterne>,
): ResultatRattachementExterne {
  const sentiers = entree.sentiers ?? entree.elements ?? [];
  const spots = entree.spots ?? [];
  const modeMarine =
    entree.typeDonnee === "marine" ||
    (entree.donneesMarines !== undefined && entree.donneesMarines.length > 0);

  if (modeMarine) {
    const cibles = spots.length > 0 ? spots : (entree.elements ?? []);
    const donnees =
      entree.donneesMarines ??
      (entree.lotInformations as readonly DonneeMarineExterne[] | undefined) ??
      [];
    const marines = rattacherMarines(
      cibles,
      donnees,
      entree.instant,
      entree.ageMaxHeures,
    );
    const parSpotId = Object.freeze(
      Object.fromEntries(marines.map((m) => [m.spotId, m])),
    );
    return Object.freeze({
      rattachements: marines,
      resultats: marines,
      elements: Object.freeze([] as RattachementEtatSentier[]),
      spots: marines,
      parSentierId: Object.freeze({}),
      parSpotId,
    });
  }

  const infos =
    entree.informationsEtat ??
    (entree.lotInformations as readonly InformationEtatExterne[] | undefined) ??
    [];
  const etats = rattacherEtats(sentiers, infos);
  const parSentierId = Object.freeze(
    Object.fromEntries(etats.map((e) => [e.sentierId, e])),
  );
  return Object.freeze({
    rattachements: etats,
    resultats: etats,
    elements: etats,
    spots: Object.freeze([] as RattachementMarineSpot[]),
    parSentierId,
    parSpotId: Object.freeze({}),
  });
}
