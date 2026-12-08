/**
 * CASE-PECHE-01 — Recommandation de spots jour même : créneau sur place,
 * distance, alertes, vigilances et dates de mise à jour
 * (REQ-025, R-18, R-19, REQ-104) — SPEC-PECHE-01 AC-1..AC-8
 * (+ couverture opérationnelle SPEC-PECHE-02 AC-9 via 401).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 8-9, 14) : `creerApplication` +
 * `Horloge.maintenant()` + `SourceSimulee` + `db-test` (TZ=UTC) ;
 * route `POST /api/peche/recommandation` (`SRV-CTL-007` / `SRV-RTE-005` /
 * `SRV-SVC-031`) ; schémas `SHD-SCH-009` / `SHD-SCH-012` ; alertes
 * `SRV-DOM-024` ; vigilance / fraîcheur via sources simulées.
 * Hors portée : classement critères `CASE-PECHE-02`, fiche spot
 * `CASE-PECHE-03`, CRUD alertes `CASE-ADMIN-03`/`04`.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (TZ=UTC, Indian/Reunion). */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";
const DATE_JOUR_MEME = "2026-06-15";

const ZONE_OUEST_COTIER = "OUEST-COTIER";

/** Point de départ Saint-Paul (Données CASE). */
const SAINT_PAUL = Object.freeze({
  latitude: -21.0097,
  longitude: 55.2706,
});

const KM_PAR_DEG_LAT = 111;

function decalerNord(
  origine: { latitude: number; longitude: number },
  km: number,
): Readonly<{ latitude: number; longitude: number }> {
  return Object.freeze({
    latitude: origine.latitude + km / KM_PAR_DEG_LAT,
    longitude: origine.longitude,
  });
}

function decalerSud(
  origine: { latitude: number; longitude: number },
  km: number,
): Readonly<{ latitude: number; longitude: number }> {
  return decalerNord(origine, -km);
}

function decalerEst(
  origine: { latitude: number; longitude: number },
  km: number,
): Readonly<{ latitude: number; longitude: number }> {
  const cosLat = Math.cos((origine.latitude * Math.PI) / 180);
  return Object.freeze({
    latitude: origine.latitude,
    longitude: origine.longitude + km / (KM_PAR_DEG_LAT * cosLat),
  });
}

function uuidTest(cle: string): string {
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < cle.length; i += 1) {
    const code = cle.charCodeAt(i);
    h[0] = Math.imul((h[0] ?? 0) ^ code, 0x01000193) >>> 0;
    h[1] = Math.imul((h[1] ?? 0) ^ (code + i), 0x85ebca6b) >>> 0;
    h[2] = Math.imul((h[2] ?? 0) ^ (code * 31 + i), 0xc2b2ae35) >>> 0;
    h[3] = Math.imul((h[3] ?? 0) ^ (code * 131 + i + 7), 0x27d4eb2f) >>> 0;
  }
  const hex = h.map((n) => n.toString(16).padStart(8, "0")).join("");
  const variante = ((Number.parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

const ID_SP1 = uuidTest("peche01-spot-sp1-boucan");
const ID_SP2 = uuidTest("peche01-spot-sp2-saint-leu");
const ID_SP3 = uuidTest("peche01-spot-sp3-manapany");
const ID_SP_HORS = uuidTest("peche01-spot-sp-hors-maurice");

/** Distances approximatives Données CASE (~6 / ~22 / ~65 km). */
const DIST_SP1_KM = 6;
const DIST_SP2_KM = 22;
const DIST_SP3_KM = 65;

const POS_SP1 = decalerNord(SAINT_PAUL, DIST_SP1_KM);
const POS_SP2 = decalerSud(SAINT_PAUL, DIST_SP2_KM);
/**
 * SP3 à ~65 km dans l'emprise de La Réunion : 40 km au sud puis le reste
 * vers l'est (√(65² − 40²) ≈ 51 km). Un décalage de 65 km plein est sortait
 * de l'emprise (longitude > 55,85) et excluait SP3 comme un spot hors île.
 */
const POS_SP3 = decalerEst(
  decalerSud(SAINT_PAUL, 40),
  Math.sqrt(DIST_SP3_KM ** 2 - 40 ** 2),
);
/** Maurice — hors emprise La Réunion (cas limite 2). */
const POS_SP_HORS = Object.freeze({ latitude: -20.1609, longitude: 57.5012 });

const NOM_SP1 = "Boucan";
const NOM_SP2 = "Saint-Leu";
const NOM_SP3 = "Manapany";
const NOM_SP_HORS = "Maurice";

/** Alerte littoral SP1 (Données / Gherkin). */
const TEXTE_ALERTE_SP1 =
  "Risque requin / Réserve naturelle marine — Vérifiez la réglementation locale sur place";
const INVITATION_FRAGMENT = "réglementation locale";

/** Dates MAJ nominales (Données CASE). */
const MAJ_METEO_ISO = "2026-06-15T08:00:00.000+04:00";
const MAJ_MARINES_ISO = "2026-06-15T07:30:00.000+04:00";
const MAJ_VIGILANCES_ISO = "2026-06-15T08:30:00.000+04:00";

/** Dates MAJ dégradées (cas limite 6 / AC-5). */
const MAJ_METEO_PERIMEE_ISO = "2026-06-14T20:00:00.000+04:00";

/** Pondération distance injectée pour le test (REQ-025, ADR-008 — en attente recette). */
const PONDERATION_DISTANCE = 1;

const CHEMIN_RECOMMANDATION = "/api/peche/recommandation";

/** Créneau A : durée seule → calage à l'heure courante [09:00 ; 11:00[. */
const CORPS_CRENEAU_A = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: null,
});

/**
 * Créneau B : heureDebut 15:00, trajet estimé 35 min non déduit
 * → [15:00 ; 17:00[ sur place (AC-2).
 */
const CORPS_CRENEAU_B = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: "15:00",
});

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.peche01@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.peche01@exemple.re",
  motDePasse: "Mafate-2025",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

function creerSourceSimulee(id: string): SourceSimulee {
  return {
    id,
    repondre(_d, _date) {
      /* état consommé via registreSources / cache seed */
    },
    etreEnPanne(_derniereDate = null) {
      /* panne */
    },
    atteindreQuota() {
      /* quota */
    },
  };
}

function assertCorpsMessageSeul(corps: unknown): void {
  expect(corps).toEqual({ message: expect.any(String) as unknown });
  const enregistre = corps as { message: string };
  expect(Object.keys(enregistre)).toEqual(["message"]);
  expect(enregistre.message.length).toBeGreaterThan(0);
}

function collecterNoeuds(valeur: unknown, acc: unknown[] = []): unknown[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  acc.push(valeur);
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterNoeuds(element, acc);
    }
  } else if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterNoeuds(contenu, acc);
    }
  }
  return acc;
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(contenu, acc);
    }
  }
  return acc;
}

function texteAgrege(corps: unknown): string {
  return collecterChaines(corps).join("\n");
}

function lireChamp(corps: unknown, ...cles: string[]): unknown {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  for (const cle of cles) {
    if (cle in enregistre) {
      return enregistre[cle];
    }
  }
  return undefined;
}

function extraireListeSpots(corps: unknown): Record<string, unknown>[] {
  if (corps === null || typeof corps !== "object") {
    return [];
  }
  const enregistre = corps as Record<string, unknown>;
  const candidats = [
    enregistre.spots,
    enregistre.recommandation,
    enregistre.items,
    enregistre.data,
  ];
  for (const candidat of candidats) {
    if (Array.isArray(candidat)) {
      return candidat.filter(
        (element): element is Record<string, unknown> =>
          element !== null &&
          typeof element === "object" &&
          !Array.isArray(element),
      );
    }
  }
  return [];
}

function trouverSpot(
  corps: unknown,
  spotId: string,
  nom?: string,
): Record<string, unknown> | undefined {
  for (const spot of extraireListeSpots(corps)) {
    const id =
      spot.id ?? spot.spotId ?? spot.identifiant ?? spot.spot_id ?? spot.code;
    if (String(id) === spotId) {
      return spot;
    }
    if (nom !== undefined) {
      const nomSpot = spot.nom ?? spot.name ?? spot.libelle;
      if (String(nomSpot) === nom) {
        return spot;
      }
    }
  }
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const id =
      enregistre.id ??
      enregistre.spotId ??
      enregistre.identifiant ??
      enregistre.spot_id;
    if (String(id) === spotId) {
      return enregistre;
    }
  }
  return undefined;
}

function compterOccurrencesSpot(
  corps: unknown,
  spotId: string,
  nom: string,
): number {
  let compte = 0;
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const id =
      enregistre.id ??
      enregistre.spotId ??
      enregistre.identifiant ??
      enregistre.spot_id;
    const nomSpot = enregistre.nom ?? enregistre.name ?? enregistre.libelle;
    if (String(id) === spotId || String(nomSpot) === nom) {
      compte += 1;
    }
  }
  return compte;
}

function extraireListeAlertes(conteneur: unknown): Record<string, unknown>[] {
  if (Array.isArray(conteneur)) {
    return conteneur.filter(
      (element): element is Record<string, unknown> =>
        element !== null &&
        typeof element === "object" &&
        !Array.isArray(element),
    );
  }
  if (conteneur !== null && typeof conteneur === "object") {
    const enregistre = conteneur as Record<string, unknown>;
    const candidats = [
      enregistre.alertes,
      enregistre.alerte,
      enregistre.items,
      enregistre.data,
    ];
    for (const candidat of candidats) {
      if (Array.isArray(candidat)) {
        return candidat.filter(
          (element): element is Record<string, unknown> =>
            element !== null &&
            typeof element === "object" &&
            !Array.isArray(element),
        );
      }
    }
  }
  return [];
}

function presenceInvitationReglementaire(corps: unknown): boolean {
  if (
    texteAgrege(corps).toLocaleLowerCase("fr-FR").includes(INVITATION_FRAGMENT)
  ) {
    return true;
  }
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const candidats = [
      enregistre.invitationReglementationLocale,
      enregistre.invitationReglementaire,
      enregistre.invitationLittoral,
      enregistre.invitation_reglementation_locale,
    ];
    for (const candidat of candidats) {
      if (candidat === true) {
        return true;
      }
      if (typeof candidat === "string" && candidat.length > 0) {
        return true;
      }
    }
  }
  return false;
}

function lireDistanceKm(spot: Record<string, unknown>): number | undefined {
  const brut =
    spot.distanceKm ??
    spot.distance_km ??
    spot.distanceMetres ??
    spot.distance ??
    spot.distanceDepuisDepart;
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut > 200 ? brut / 1000 : brut;
  }
  if (typeof brut === "string" && brut.trim().length > 0) {
    const parse = Number.parseFloat(brut);
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
}

function lireScore(spot: Record<string, unknown>): number | undefined {
  const brut = spot.score ?? spot.note ?? spot.scorePeche ?? spot.score_peche;
  return typeof brut === "number" && Number.isFinite(brut) ? brut : undefined;
}

function lireDateEvaluee(corps: unknown): string | undefined {
  const brut = lireChamp(
    corps,
    "date",
    "dateEvaluee",
    "date_evaluee",
    "jour",
    "jourEvalue",
  );
  if (typeof brut === "string") {
    return brut.slice(0, 10);
  }
  const creneau = lireChamp(corps, "creneau", "fenetre", "fenetreEvaluee");
  if (creneau !== null && typeof creneau === "object") {
    const dateCreneau = lireChamp(
      creneau,
      "date",
      "jour",
      "dateEvaluee",
      "debut",
    );
    if (typeof dateCreneau === "string") {
      return dateCreneau.slice(0, 10);
    }
  }
  return undefined;
}

function lireFenetreCreneau(
  corps: unknown,
): { debut: string; fin: string } | undefined {
  const creneau = lireChamp(
    corps,
    "creneau",
    "fenetre",
    "fenetreEvaluee",
    "creneauEvalue",
  );
  if (creneau === null || typeof creneau !== "object") {
    return undefined;
  }
  const enregistre = creneau as Record<string, unknown>;
  const debutBrut =
    enregistre.debut ??
    enregistre.heureDebut ??
    enregistre.debutLocal ??
    enregistre.start ??
    // Contrat partagé `schemaCreneau` : instants ISO à l'heure de La Réunion.
    enregistre.debutIso;
  const finBrut =
    enregistre.fin ??
    enregistre.heureFin ??
    enregistre.finLocal ??
    enregistre.end ??
    enregistre.finIso;
  if (typeof debutBrut !== "string" || typeof finBrut !== "string") {
    return undefined;
  }
  const normaliserHeure = (valeur: string): string => {
    const match = valeur.match(/(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : valeur;
  };
  return {
    debut: normaliserHeure(debutBrut),
    fin: normaliserHeure(finBrut),
  };
}

function lireDureeMinutes(corps: unknown): number | undefined {
  const brut = lireChamp(
    corps,
    "dureeMinutes",
    "duree_minutes",
    "dureeSurPlace",
    "duree",
  );
  if (typeof brut === "number") {
    return brut;
  }
  const creneau = lireChamp(corps, "creneau", "fenetre", "fenetreEvaluee");
  if (creneau !== null && typeof creneau === "object") {
    const duree = lireChamp(
      creneau,
      "dureeMinutes",
      "duree_minutes",
      "dureeSurPlace",
      "duree",
    );
    return typeof duree === "number" ? duree : undefined;
  }
  return undefined;
}

function lireDateMiseAJour(
  conteneur: unknown,
  ...cles: string[]
): string | null | undefined {
  if (conteneur === null || typeof conteneur !== "object") {
    return undefined;
  }
  const enregistre = conteneur as Record<string, unknown>;
  for (const cle of cles) {
    if (cle in enregistre) {
      const valeur = enregistre[cle];
      if (valeur === null) {
        return null;
      }
      if (typeof valeur === "string") {
        return valeur;
      }
    }
  }
  const nested = [
    enregistre.meteo,
    enregistre.marines,
    enregistre.vigilances,
    enregistre.datesMiseAJour,
    enregistre.dates_mise_a_jour,
  ];
  for (const candidat of nested) {
    if (candidat !== null && typeof candidat === "object") {
      const trouve = lireDateMiseAJour(candidat, ...cles);
      if (trouve !== undefined) {
        return trouve;
      }
    }
  }
  return undefined;
}

function normaliserIsoPourComparaison(iso: string): string {
  // Les chaînes non datées de la réponse (noms, messages) restent telles quelles.
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString();
}

function assertDateProche(obtenue: string, attendueIso: string): void {
  expect(normaliserIsoPourComparaison(obtenue)).toBe(
    normaliserIsoPourComparaison(attendueIso),
  );
}

function presenceStatutSansVigilanceConfirme(corps: unknown): boolean {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  return (
    texte.includes("sans vigilance") ||
    texte.includes("aucune vigilance") ||
    texte.includes("pas de vigilance")
  );
}

function alertePrioritaireR19Presente(spot: Record<string, unknown>): boolean {
  const alertes = extraireListeAlertes(spot);
  for (const alerte of alertes) {
    const texte = texteAgrege(alerte).toLocaleLowerCase("fr-FR");
    const niveau = enTexte(
      alerte.niveau ?? alerte.niveauVigilance ?? alerte.priorite ?? "",
    ).toLocaleLowerCase("fr-FR");
    const type = enTexte(
      alerte.type ?? alerte.code ?? alerte.origine ?? "",
    ).toLocaleLowerCase("fr-FR");
    if (
      niveau.includes("orange") ||
      type.includes("r-19") ||
      type.includes("r19") ||
      type.includes("vigilance") ||
      texte.includes("vigilance") ||
      texte.includes("orange") ||
      alerte.prioritaire === true ||
      alerte.alertePrioritaire === true ||
      alerte.r19 === true
    ) {
      return true;
    }
  }
  const texteSpot = texteAgrege(spot).toLocaleLowerCase("fr-FR");
  return (
    texteSpot.includes("vigilance") &&
    (texteSpot.includes("orange") ||
      texteSpot.includes("r-19") ||
      texteSpot.includes("majeure"))
  );
}

let adresse: string;
let fermerServeur: () => Promise<void>;
let accesBdd: AccesBdd;
let horloge: Horloge;
let sourceMeteo: SourceSimulee;
let sourceMarines: SourceSimulee;
let sourceVigilances: SourceSimulee;

function configurerSourcesNominales(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_OUEST_COTIER]: Object.freeze({
          ventKmh: 15,
          pluieMm: 0,
        }),
      }),
    }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: Object.freeze({ houleM: 0.8, maree: "montante" }),
        [ID_SP2]: Object.freeze({ houleM: 1.0, maree: "descendante" }),
        [ID_SP3]: Object.freeze({ houleM: 0.6, maree: "etale" }),
      }),
    }),
    MAJ_MARINES_ISO,
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "orange",
          zoneId: ZONE_OUEST_COTIER,
          majeure: true,
        }),
      ]),
    }),
    MAJ_VIGILANCES_ISO,
  );
}

/** Cas limite 6 / AC-5 — météo périmée, marine SP3 jamais reçue, vigilance indisponible. */
function configurerSourcesDegradees(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_OUEST_COTIER]: Object.freeze({
          ventKmh: 15,
          pluieMm: 0,
          perimee: true,
        }),
      }),
    }),
    MAJ_METEO_PERIMEE_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: Object.freeze({ houleM: 0.8, maree: "montante" }),
        [ID_SP2]: Object.freeze({ houleM: 1.0, maree: "descendante" }),
        // SP3 : jamais reçu → dateMiseAJour = null (Données)
      }),
    }),
    MAJ_MARINES_ISO,
  );
  sourceVigilances.etreEnPanne(null);
}

async function preparerReferentielComplet(): Promise<void> {
  const sources: ReadonlyArray<readonly [string, string, string]> = [
    ["open-meteo-forecast", "Open-Meteo", "Prévisions horaires"],
    ["open-meteo-marine", "Open-Meteo", "Données marines"],
    ["meteo-france-vigilance", "Météo-France", "Vigilances officielles"],
    ["openMeteoForecast", "Open-Meteo", "Prévisions horaires"],
    ["openMeteoMarine", "Open-Meteo", "Données marines"],
    ["meteoFranceVigilance", "Météo-France", "Vigilances officielles"],
  ];
  for (const [code, producteur, donneesFournies] of sources) {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       )
       VALUES ($1, $2, $3, 'horaire', 'configurable', 'licence ouverte', 'source officielle test')
       ON CONFLICT (code_source) DO NOTHING`,
      [code, producteur, donneesFournies],
    );
  }

  await accesBdd.query(
    `INSERT INTO zone_meteo (
       zone_id, nom, type_zone, emprise, altitude_min, altitude_max
     ) VALUES (
       $1, $1, 'commune',
       ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.15 -21.45, 56.00 -21.45, 56.00 -20.80, 55.15 -20.80, 55.15 -21.45)))'), 4326),
       NULL, NULL
     )
     ON CONFLICT (zone_id) DO NOTHING`,
    [ZONE_OUEST_COTIER],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'spot_peche', $2, $9::timestamptz),
       ($3, 'spot_peche', $4, $9::timestamptz),
       ($5, 'spot_peche', $6, $9::timestamptz),
       ($7, 'spot_peche', $8, $9::timestamptz)`,
    [
      ID_SP1,
      NOM_SP1,
      ID_SP2,
      NOM_SP2,
      ID_SP3,
      NOM_SP3,
      ID_SP_HORS,
      NOM_SP_HORS,
      INSTANT_FIXE_ISO,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (
       id, type_activite, position, commune, secteur_pluie_zone_id
     ) VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 5), 4326), 'Saint-Paul', $13),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 5), 4326), 'Saint-Leu', $13),
       ($7, 'spot_peche', ST_SetSRID(ST_MakePoint($8, $9, 5), 4326), 'Petite-Île', $13),
       ($10, 'spot_peche', ST_SetSRID(ST_MakePoint($11, $12, 5), 4326), NULL, NULL)`,
    [
      ID_SP1,
      POS_SP1.longitude,
      POS_SP1.latitude,
      ID_SP2,
      POS_SP2.longitude,
      POS_SP2.latitude,
      ID_SP3,
      POS_SP3.longitude,
      POS_SP3.latitude,
      ID_SP_HORS,
      POS_SP_HORS.longitude,
      POS_SP_HORS.latitude,
      ZONE_OUEST_COTIER,
    ],
  );

  const placeholdersSerie: string[] = [];
  const valeursSerie: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_JOUR_MEME}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, number]> = [
      ["vent", 15],
      ["pluie", 0],
      ["temperature", 25],
      ["ensoleillement", 700],
    ];
    for (const [typeDonnee, valeur] of entrees) {
      const idx = valeursSerie.length;
      placeholdersSerie.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}::timestamptz)`,
      );
      valeursSerie.push(
        ZONE_OUEST_COTIER,
        creneauIso,
        typeDonnee,
        valeur,
        "open-meteo-forecast",
        MAJ_METEO_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le
     ) VALUES ${placeholdersSerie.join(", ")}
     ON CONFLICT (zone_id, creneau, type_donnee) DO NOTHING`,
    valeursSerie,
  );

  const placeholdersMarines: string[] = [];
  const valeursMarines: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_JOUR_MEME}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const spotsMarines: ReadonlyArray<
      readonly [string, number, number, number]
    > = [
      [ID_SP1, 0.8, 15, 0.6],
      [ID_SP2, 1.0, 15, 0.4],
      [ID_SP3, 0.6, 15, 0.5],
    ];
    for (const [spotId, houle, vent, hauteurMaree] of spotsMarines) {
      const idx = valeursMarines.length;
      placeholdersMarines.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}, $${idx + 7}::timestamptz)`,
      );
      valeursMarines.push(
        spotId,
        creneauIso,
        houle,
        vent,
        hauteurMaree,
        "open-meteo-marine",
        MAJ_MARINES_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO donnees_marines (
       spot_id, creneau, houle, vent, hauteur_maree, source, maj_le
     ) VALUES ${placeholdersMarines.join(", ")}
     ON CONFLICT (spot_id, creneau) DO NOTHING`,
    valeursMarines,
  );

  // Vigilance officielle majeure « orange » sur la zone de SP2 (Gherkin).
  await accesBdd.query(
    `INSERT INTO vigilance (
       id, zone_id, niveau, debut, fin, source, maj_le
     ) VALUES ($1, $2, 'orange', $3::timestamptz, NULL, 'meteo-france-vigilance', $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      uuidTest("peche01-vigilance-ouest-cotier"),
      ZONE_OUEST_COTIER,
      MAJ_VIGILANCES_ISO,
    ],
  );
}

async function creerAlerteLittoralSp1(
  clientAdmin: ClientTest,
): Promise<string> {
  const reponse = await clientAdmin.fetch("/api/admin/alertes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      activiteIds: [ID_SP1],
      expireLe: null,
      contenu: TEXTE_ALERTE_SP1,
    }),
  });
  expect(reponse.status).toBeLessThan(400);
  const corps = (await reponse.json()) as Record<string, unknown>;
  const id = corps.id ?? corps.alerteId ?? corps.identifiant;
  expect(id).toBeDefined();
  return String(id);
}

async function viderSpotsLaReunion(): Promise<void> {
  const ids = [ID_SP1, ID_SP2, ID_SP3, ID_SP_HORS];
  await accesBdd.query(
    `DELETE FROM donnees_marines WHERE spot_id = ANY($1::uuid[])`,
    [ids],
  );
  await accesBdd.query(
    `DELETE FROM alerte_activite WHERE activite_id = ANY($1::uuid[])`,
    [ids],
  );
  await accesBdd.query(
    `DELETE FROM alias_source WHERE activite_id = ANY($1::uuid[])`,
    [ids],
  );
  await accesBdd.query(`DELETE FROM spot_peche WHERE id = ANY($1::uuid[])`, [
    ids,
  ]);
  await accesBdd.query(`DELETE FROM activite WHERE id = ANY($1::uuid[])`, [
    ids,
  ]);
}

describe("CASE-PECHE-01 — recommandation créneau distance alertes dates et accès", () => {
  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesNominales();

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        marines: sourceMarines,
        vigilances: sourceVigilances,
      },
      parametresMetier: Object.freeze({
        fuseau: FUSEAU_REUNION,
        "peche.ponderation_distance": PONDERATION_DISTANCE,
      }),
      // Seules les zones du découpage courant sont lues : celui du test
      // couvre les trois spots de La Réunion dans `OUEST-COTIER`.
      decoupageMeteo: decoupageRectangles([
        {
          identifiant: ZONE_OUEST_COTIER,
          emprise: [55.2, -21.4, 55.85, -20.85],
        },
      ]),
    });

    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    configurerSourcesNominales();
  });

  async function postRecommandation(
    client: ClientTest,
    corps: unknown,
  ): Promise<{ statut: number; enTetes: Headers; corps: unknown }> {
    const reponse = await client.fetch(CHEMIN_RECOMMANDATION, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    const texte = await reponse.text();
    let parse: unknown = null;
    if (texte.length > 0) {
      try {
        parse = JSON.parse(texte) as unknown;
      } catch {
        parse = texte;
      }
    }
    return { statut: reponse.status, enTetes: reponse.headers, corps: parse };
  }

  async function creerCompte(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["peche", "trail"],
      }),
    });
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRoleAdmin(identifiant: string): Promise<void> {
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      ["administrateur", identifiant],
    );
  }

  async function preparerComptesConnectes(): Promise<{
    clientUtilisateur: ClientTest;
    clientAdmin: ClientTest;
  }> {
    const clientUtilisateur = creerClientTest(adresse);
    const clientAdmin = creerClientTest(adresse);
    await creerCompte(clientUtilisateur, COMPTE_UTILISATEUR);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRoleAdmin(COMPTE_ADMIN.identifiant);
    await connecter(clientUtilisateur, COMPTE_UTILISATEUR);
    await connecter(clientAdmin, COMPTE_ADMIN);
    return { clientUtilisateur, clientAdmin };
  }

  it("test_CASE_PECHE_01_recommandation_creneau_distance_alertes_dates_et_acces", async () => {
    await preparerReferentielComplet();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();
    await creerAlerteLittoralSp1(clientAdmin);

    // ========== AC-8 (+ SPEC-PECHE-02 AC-9) — anonyme R-16 ==========
    const clientAnonyme = creerClientTest(adresse);
    const reponseAnonyme = await postRecommandation(
      clientAnonyme,
      CORPS_CRENEAU_A,
    );
    expect(reponseAnonyme.statut).toBe(401);
    assertCorpsMessageSeul(reponseAnonyme.corps);
    expect(reponseAnonyme.enTetes.get("Clear-Site-Data")).toBe('"cache"');
    expect(extraireListeSpots(reponseAnonyme.corps)).toEqual([]);
    expect(
      lireChamp(reponseAnonyme.corps, "recommandation", "spots"),
    ).toBeUndefined();

    // ========== AC-1 / AC-2 — Créneau A (défaut heure courante) ==========
    const reponseA = await postRecommandation(
      clientUtilisateur,
      CORPS_CRENEAU_A,
    );
    expect(reponseA.statut).toBe(200);
    expect(lireDateEvaluee(reponseA.corps)).toBe(DATE_JOUR_MEME);
    const fenetreA = lireFenetreCreneau(reponseA.corps);
    expect(fenetreA).toEqual({ debut: "09:00", fin: "11:00" });
    expect(lireDureeMinutes(reponseA.corps)).toBe(120);

    // ========== AC-3 — Spots La Réunion + distance sans filtre dur ==========
    const spotSp1 = trouverSpot(reponseA.corps, ID_SP1, NOM_SP1);
    const spotSp2 = trouverSpot(reponseA.corps, ID_SP2, NOM_SP2);
    const spotSp3 = trouverSpot(reponseA.corps, ID_SP3, NOM_SP3);
    expect(spotSp1).toBeDefined();
    expect(spotSp2).toBeDefined();
    expect(spotSp3).toBeDefined();
    expect(
      compterOccurrencesSpot(reponseA.corps, ID_SP_HORS, NOM_SP_HORS),
    ).toBe(0);

    const dist1 = lireDistanceKm(spotSp1!);
    const dist2 = lireDistanceKm(spotSp2!);
    const dist3 = lireDistanceKm(spotSp3!);
    expect(dist1).toBeDefined();
    expect(dist2).toBeDefined();
    expect(dist3).toBeDefined();
    expect(dist1!).toBeGreaterThan(0);
    expect(dist1!).toBeLessThan(10);
    expect(dist2!).toBeGreaterThan(15);
    expect(dist2!).toBeLessThan(30);
    expect(dist3!).toBeGreaterThan(55);
    expect(dist3!).toBeLessThan(75);

    const score1 = lireScore(spotSp1!);
    const score3 = lireScore(spotSp3!);
    if (score1 !== undefined && score3 !== undefined) {
      // Distance influant le score (pondération injectée) — SP3 ~65 km pénalisé vs SP1 ~6 km
      expect(score1).not.toBe(score3);
    } else {
      const critereDistance = texteAgrege(reponseA.corps).toLocaleLowerCase(
        "fr-FR",
      );
      expect(critereDistance.includes("distance") || dist1 !== dist3).toBe(
        true,
      );
    }

    // ========== AC-4 — Alertes littoral SP1 + invitation ; SP3 sans alerte ==========
    const alertesSp1 = extraireListeAlertes(spotSp1!);
    expect(alertesSp1.length).toBeGreaterThan(0);
    expect(
      texteAgrege(spotSp1!).includes("requin") ||
        texteAgrege(spotSp1!).includes("Réserve") ||
        texteAgrege(spotSp1!).includes("Reserve"),
    ).toBe(true);
    expect(presenceInvitationReglementaire(spotSp1!)).toBe(true);

    const alertesSp3 = extraireListeAlertes(spotSp3!);
    expect(alertesSp3).toEqual([]);

    // ========== AC-6 — SP2 alerte prioritaire R-19 (orange) ==========
    expect(alertePrioritaireR19Presente(spotSp2!)).toBe(true);

    // ========== AC-5 — Dates MAJ nominales ==========
    const dateMeteo = lireDateMiseAJour(
      reponseA.corps,
      "dateMiseAJourMeteo",
      "date_mise_a_jour_meteo",
      "dateMiseAJour",
      "date_mise_a_jour",
      "meteoDateMiseAJour",
    );
    const dateMarines = lireDateMiseAJour(
      reponseA.corps,
      "dateMiseAJourMarines",
      "date_mise_a_jour_marines",
      "dateMiseAJourMarine",
      "marinesDateMiseAJour",
    );
    const dateVigilances = lireDateMiseAJour(
      reponseA.corps,
      "dateMiseAJourVigilances",
      "date_mise_a_jour_vigilances",
      "vigilancesDateMiseAJour",
      "dateMiseAJourVigilance",
    );

    // Les dates peuvent être au niveau global ou par spot / secteur
    const datesAgregees = collecterChaines(reponseA.corps);
    const contientMeteo = datesAgregees.some(
      (c) =>
        normaliserIsoPourComparaison(c) ===
        normaliserIsoPourComparaison(MAJ_METEO_ISO),
    );
    const contientMarines = datesAgregees.some(
      (c) =>
        normaliserIsoPourComparaison(c) ===
        normaliserIsoPourComparaison(MAJ_MARINES_ISO),
    );
    const contientVigilances = datesAgregees.some(
      (c) =>
        normaliserIsoPourComparaison(c) ===
        normaliserIsoPourComparaison(MAJ_VIGILANCES_ISO),
    );

    if (typeof dateMeteo === "string") {
      assertDateProche(dateMeteo, MAJ_METEO_ISO);
    } else {
      expect(contientMeteo).toBe(true);
    }
    if (typeof dateMarines === "string") {
      assertDateProche(dateMarines, MAJ_MARINES_ISO);
    } else {
      expect(contientMarines).toBe(true);
    }
    if (typeof dateVigilances === "string") {
      assertDateProche(dateVigilances, MAJ_VIGILANCES_ISO);
    } else {
      expect(contientVigilances).toBe(true);
    }

    // ========== AC-1 / AC-2 — Créneau B (15:00, trajet 35 min non déduit) ==========
    const reponseB = await postRecommandation(
      clientUtilisateur,
      CORPS_CRENEAU_B,
    );
    expect(reponseB.statut).toBe(200);
    expect(lireDateEvaluee(reponseB.corps)).toBe(DATE_JOUR_MEME);
    const fenetreB = lireFenetreCreneau(reponseB.corps);
    expect(fenetreB).toEqual({ debut: "15:00", fin: "17:00" });
    expect(lireDureeMinutes(reponseB.corps)).toBe(120);
    // Trajet 35 min non amputé : fenêtre reste 2 h (pas [15:35 ; 17:35[ ni [14:25 ; 16:25[)
    expect(fenetreB?.debut).not.toBe("15:35");
    expect(fenetreB?.debut).not.toBe("14:25");

    // ========== AC-5 dégradé (cas limite 6) ==========
    configurerSourcesDegradees();
    await accesBdd.query(`DELETE FROM donnees_marines WHERE spot_id = $1`, [
      ID_SP3,
    ]);
    await accesBdd.query(
      `UPDATE serie_meteo
       SET maj_le = $1::timestamptz
       WHERE zone_id = $2`,
      [MAJ_METEO_PERIMEE_ISO, ZONE_OUEST_COTIER],
    );

    const reponseDegradee = await postRecommandation(
      clientUtilisateur,
      CORPS_CRENEAU_A,
    );
    expect(reponseDegradee.statut).toBe(200);

    const datesDegradees = collecterChaines(reponseDegradee.corps);
    const contientPerimee = datesDegradees.some(
      (c) =>
        normaliserIsoPourComparaison(c) ===
        normaliserIsoPourComparaison(MAJ_METEO_PERIMEE_ISO),
    );
    expect(contientPerimee).toBe(true);

    const spotSp3Degrade = trouverSpot(reponseDegradee.corps, ID_SP3, NOM_SP3);
    expect(spotSp3Degrade).toBeDefined();
    const dateMarineSp3 = lireDateMiseAJour(
      spotSp3Degrade!,
      "dateMiseAJourMarines",
      "date_mise_a_jour_marines",
      "dateMiseAJourMarine",
      "dateMiseAJour",
      "date_mise_a_jour",
      "marinesDateMiseAJour",
    );
    // Jamais reçue → null, aucune date inventée
    expect(dateMarineSp3 === null || dateMarineSp3 === undefined).toBe(true);
    if (dateMarineSp3 === undefined) {
      const marineNestee = lireChamp(
        spotSp3Degrade!,
        "marines",
        "donneesMarines",
        "marine",
      );
      if (marineNestee !== null && typeof marineNestee === "object") {
        const dateNested = lireDateMiseAJour(
          marineNestee,
          "dateMiseAJour",
          "date_mise_a_jour",
        );
        expect(dateNested).toBeNull();
      }
    }

    // Vigilance indisponible → aucun statut « sans vigilance » confirmé
    expect(presenceStatutSansVigilanceConfirme(reponseDegradee.corps)).toBe(
      false,
    );

    // ========== AC-7 — Référentiel vide (cas limite 3) ==========
    await viderSpotsLaReunion();
    const reponseVide = await postRecommandation(
      clientUtilisateur,
      CORPS_CRENEAU_A,
    );
    expect(reponseVide.statut).toBe(200);
    expect(extraireListeSpots(reponseVide.corps)).toEqual([]);
    const messageVide = lireChamp(reponseVide.corps, "message");
    expect(typeof messageVide).toBe("string");
    expect((messageVide as string).length).toBeGreaterThan(0);
    expect(compterOccurrencesSpot(reponseVide.corps, ID_SP1, NOM_SP1)).toBe(0);
    expect(compterOccurrencesSpot(reponseVide.corps, ID_SP2, NOM_SP2)).toBe(0);
    expect(compterOccurrencesSpot(reponseVide.corps, ID_SP3, NOM_SP3)).toBe(0);
    expect(
      compterOccurrencesSpot(reponseVide.corps, ID_SP_HORS, NOM_SP_HORS),
    ).toBe(0);
  });
});
