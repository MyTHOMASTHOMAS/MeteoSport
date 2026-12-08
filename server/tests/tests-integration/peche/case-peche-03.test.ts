/**
 * CASE-PECHE-03 — Fiche spot : prévisions 3 jours, données marines,
 * alertes littoral, vigilance R-19 et garde d'accès
 * (REQ-031, REQ-104, R-19) — SPEC-PECHE-03 AC-1..AC-8.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 8-9, 14) : `creerApplication` +
 * `Horloge.maintenant()` + `SourceSimulee` + `db-test` (TZ=UTC) ;
 * route `GET /api/spots/:id` (`SRV-CTL-007` / `SRV-SVC-032`) ;
 * schémas `SHD-SCH-009` / `SHD-SCH-012` ; alertes `SRV-DOM-024`.
 * Hors portée : recommandation `CASE-PECHE-01`, critères `CASE-PECHE-02`,
 * prévisions zone hors fiche `CASE-METEO-11`..`15`.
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

/** Horloge CASE : 2026-06-15T10:00:00+04:00 (TZ=UTC, Indian/Reunion). */
const INSTANT_FIXE_ISO = "2026-06-15T10:00:00.000+04:00";
/** Horloge avancée pour péremption des prévisions (état alterné 4). */
const INSTANT_AVANCE_ISO = "2026-06-16T12:00:00.000+04:00";

const JOURS_HORIZON = Object.freeze([
  "2026-06-15",
  "2026-06-16",
  "2026-06-17",
] as const);
const JOURS_HISTORIQUE_INTERNE = Object.freeze([
  "2026-06-13",
  "2026-06-14",
] as const);

const ZONE_OUEST_COTIER = "OUEST-COTIER";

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

const ID_SP1 = uuidTest("peche03-spot-sp1-boucan");
const ID_SP3 = uuidTest("peche03-spot-sp3-manapany");
const ID_SP_HORS = uuidTest("peche03-spot-sp-hors-maurice");
const ID_INEXISTANT = uuidTest("spot-inexistant");
const ID_VIGILANCE_OUEST_COTIER = uuidTest("peche03-vigilance-ouest-cotier");

const NOM_SP1 = "Boucan";
const NOM_SP3 = "Manapany";
const NOM_SP_HORS = "Maurice";

/** Position précise SP1 (Boucan / OUEST-COTIER) — La Réunion. */
const POS_SP1 = Object.freeze({ latitude: -21.0278, longitude: 55.2264 });
/** SP3 Manapany — La Réunion, 0 alerte. */
const POS_SP3 = Object.freeze({ latitude: -21.3725, longitude: 55.565 });
/** Maurice — hors emprise La Réunion (AC-6). */
const POS_SP_HORS = Object.freeze({ latitude: -20.1609, longitude: 57.5012 });

/** Alerte littorale SP1 (Données / Gherkin AC-3). */
const TEXTE_ALERTE_SP1 =
  "Réserve naturelle marine — Vérifiez la réglementation locale sur place";
const INVITATION_FRAGMENT = "réglementation locale";

/** Dates MAJ nominales (Données CASE). */
const MAJ_METEO_ISO = "2026-06-15T09:00:00.000+04:00";
const MAJ_MARINES_ISO = "2026-06-15T09:00:00.000+04:00";
const MAJ_VIGILANCES_ISO = "2026-06-15T09:00:00.000+04:00";

const CHEMIN_SPOT = (id: string): string => `/api/spots/${id}`;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.peche03@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.peche03@exemple.re",
  motDePasse: "Mafate-2025",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

type DependancesPeche03 = {
  accesBdd: AccesBdd;
  registreSources: {
    meteo: SourceSimulee;
    marines: SourceSimulee;
    vigilances: SourceSimulee;
  };
  parametresMetier: Record<string, unknown>;
  catalogueSources?: Record<string, { sourceGratuite: boolean }>;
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

/** Créneaux horaires 00:00..23:00 (Données CASE). */
function genererCreneauxHoraires(): ReadonlyArray<{
  heure: string;
  temperatureC: number;
  ventKmh: number;
}> {
  const creneaux: { heure: string; temperatureC: number; ventKmh: number }[] =
    [];
  for (let h = 0; h < 24; h += 1) {
    const heure = `${String(h).padStart(2, "0")}:00`;
    creneaux.push(
      Object.freeze({
        heure,
        temperatureC: 22 + (h % 6),
        ventKmh: 10 + (h % 5),
      }),
    );
  }
  return Object.freeze(creneaux);
}

const CRENEAUX_HORAIRES = genererCreneauxHoraires();

function payloadPrevisions3Jours(): Readonly<{
  jours: ReadonlyArray<{
    date: string;
    creneaux: typeof CRENEAUX_HORAIRES;
    resumeJour: Readonly<{ temperatureMaxC: number; ventMaxKmh: number }>;
  }>;
}> {
  return Object.freeze({
    jours: Object.freeze(
      JOURS_HORIZON.map((date) =>
        Object.freeze({
          date,
          creneaux: CRENEAUX_HORAIRES,
          resumeJour: Object.freeze({
            temperatureMaxC: 28,
            ventMaxKmh: 18,
          }),
        }),
      ),
    ),
  });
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
    enregistre.previsions,
    enregistre.marines,
    enregistre.donneesMarines,
    enregistre.vigilances,
    enregistre.vigilance,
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
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toISOString();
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

function alertePrioritaireR19Presente(corps: unknown): boolean {
  const alertes = extraireListeAlertes(corps);
  for (const alerte of alertes) {
    const texte = texteAgrege(alerte).toLocaleLowerCase("fr-FR");
    const niveau = enTexte(
      alerte.niveau ?? alerte.niveauVigilance ?? alerte.priorite ?? "",
    ).toLocaleLowerCase("fr-FR");
    const type = enTexte(
      alerte.type ?? alerte.code ?? alerte.origine ?? "",
    ).toLocaleLowerCase("fr-FR");
    if (
      niveau.includes("rouge") ||
      type.includes("r-19") ||
      type.includes("r19") ||
      type.includes("vigilance") ||
      texte.includes("vigilance") ||
      texte.includes("rouge") ||
      alerte.prioritaire === true ||
      alerte.alertePrioritaire === true ||
      alerte.r19 === true
    ) {
      return true;
    }
  }
  const texteCorps = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  return (
    texteCorps.includes("vigilance") &&
    (texteCorps.includes("rouge") ||
      texteCorps.includes("r-19") ||
      texteCorps.includes("majeure"))
  );
}

function lireSortieFavorableAutorisee(corps: unknown): boolean | undefined {
  const brut = lireChamp(
    corps,
    "sortieFavorableAutorisee",
    "sortie_favorable_autorisee",
    "sortieFavorable",
    "favorable",
  );
  if (typeof brut === "boolean") {
    return brut;
  }
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const candidats = [
      enregistre.sortieFavorableAutorisee,
      enregistre.sortie_favorable_autorisee,
      enregistre.sortieFavorable,
    ];
    for (const candidat of candidats) {
      if (typeof candidat === "boolean") {
        return candidat;
      }
    }
  }
  return undefined;
}

function mentionNonFavorablePresente(corps: unknown): boolean {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  return (
    texte.includes("non favorable") ||
    texte.includes("aucune sortie") ||
    texte.includes("pas favorable") ||
    texte.includes("défavorable") ||
    texte.includes("defavorable") ||
    lireSortieFavorableAutorisee(corps) === false
  );
}

/**
 * Extrait les jours de prévisions exposés (AC-1).
 * Cherche tableaux `previsions` / `jours` / `forecast` avec `date`/`jour`.
 */
function extraireJoursPrevisions(corps: unknown): string[] {
  const dates = new Set<string>();

  const ajouterSiJour = (valeur: unknown): void => {
    if (typeof valeur !== "string") {
      return;
    }
    const jour = valeur.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(jour)) {
      dates.add(jour);
    }
  };

  const conteneursCandidats: unknown[] = [];
  if (corps !== null && typeof corps === "object") {
    const enregistre = corps as Record<string, unknown>;
    conteneursCandidats.push(
      enregistre.previsions,
      enregistre.forecast,
      enregistre.jours,
      enregistre.meteo,
      enregistre.previsionsMeteo,
    );
  }

  for (const conteneur of conteneursCandidats) {
    if (Array.isArray(conteneur)) {
      for (const element of conteneur) {
        if (element !== null && typeof element === "object") {
          const jour = lireChamp(element, "date", "jour", "jourLocal", "day");
          ajouterSiJour(jour);
        }
      }
    } else if (conteneur !== null && typeof conteneur === "object") {
      const nested = conteneur as Record<string, unknown>;
      const jours = nested.jours ?? nested.days ?? nested.items;
      if (Array.isArray(jours)) {
        for (const element of jours) {
          if (element !== null && typeof element === "object") {
            ajouterSiJour(
              lireChamp(element, "date", "jour", "jourLocal", "day"),
            );
          }
        }
      }
    }
  }

  // Repli : dates ISO présentes dans les nœuds de prévision (hors MAJ / historique interne)
  if (dates.size === 0) {
    for (const noeud of collecterNoeuds(corps)) {
      if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
        continue;
      }
      const enregistre = noeud as Record<string, unknown>;
      if (
        "creneaux" in enregistre ||
        "heures" in enregistre ||
        "hourly" in enregistre ||
        "resumeJour" in enregistre ||
        "parJour" in enregistre
      ) {
        ajouterSiJour(
          lireChamp(enregistre, "date", "jour", "jourLocal", "day"),
        );
      }
    }
  }

  return [...dates].sort();
}

/**
 * Heures affichées pour un jour donné (format HH:MM).
 */
function extraireHeuresPourJour(corps: unknown, jour: string): string[] {
  const heures = new Set<string>();

  const normaliserHeure = (valeur: unknown): string | undefined => {
    if (typeof valeur === "number" && Number.isFinite(valeur)) {
      return `${String(Math.trunc(valeur)).padStart(2, "0")}:00`;
    }
    if (typeof valeur !== "string") {
      return undefined;
    }
    const match = valeur.match(/(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : undefined;
  };

  const traiterCreneaux = (creneaux: unknown): void => {
    if (!Array.isArray(creneaux)) {
      return;
    }
    for (const creneau of creneaux) {
      if (creneau === null || typeof creneau !== "object") {
        continue;
      }
      const enregistre = creneau as Record<string, unknown>;
      const heure =
        normaliserHeure(
          enregistre.heure ??
            enregistre.hour ??
            enregistre.debut ??
            enregistre.time ??
            enregistre.horaire ??
            // Contrat partagé des créneaux horaires : heure de La Réunion.
            enregistre.heureLocale,
        ) ??
        (() => {
          const iso =
            typeof enregistre.dateHeure === "string"
              ? enregistre.dateHeure
              : typeof enregistre.timestamp === "string"
                ? enregistre.timestamp
                : undefined;
          if (iso === undefined) {
            return undefined;
          }
          if (!iso.startsWith(jour) && !iso.includes(jour)) {
            return undefined;
          }
          return normaliserHeure(iso);
        })();
      if (heure !== undefined) {
        heures.add(heure);
      }
    }
  };

  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const dateNoeud = lireChamp(enregistre, "date", "jour", "jourLocal", "day");
    if (typeof dateNoeud === "string" && dateNoeud.slice(0, 10) === jour) {
      traiterCreneaux(
        enregistre.creneaux ??
          enregistre.heures ??
          enregistre.hourly ??
          enregistre.parHeure,
      );
    }
  }

  // Repli : heures ISO datées du jour dans tout le JSON
  if (heures.size === 0) {
    for (const chaine of collecterChaines(corps)) {
      if (!chaine.includes(jour)) {
        continue;
      }
      const match = chaine.match(/T(\d{2}):(\d{2})/);
      if (match) {
        heures.add(`${match[1]}:${match[2]}`);
      }
    }
  }

  return [...heures].sort();
}

function presenceProprieteHistoriqueCumule(corps: unknown): boolean {
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const cles = Object.keys(noeud as Record<string, unknown>).map((c) =>
      c.toLocaleLowerCase("fr-FR"),
    );
    if (
      cles.some(
        (c) =>
          c.includes("historique") ||
          c === "history" ||
          c.includes("cumul_historique") ||
          c.includes("historique_meteo"),
      )
    ) {
      return true;
    }
  }
  return false;
}

function presenceDateHistoriqueExposee(corps: unknown): boolean {
  const chaines = collecterChaines(corps);
  return JOURS_HISTORIQUE_INTERNE.some((jour) =>
    chaines.some((c) => c.includes(jour)),
  );
}

function marineIndisponibleSansSource(corps: unknown): boolean {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  const motifSansSource =
    texte.includes("sans source") ||
    texte.includes("source gratuite") ||
    texte.includes("indisponible");
  const marine = lireChamp(
    corps,
    "marines",
    "donneesMarines",
    "marine",
    "donnees_marines",
  );
  if (marine !== null && typeof marine === "object") {
    const enregistre = marine as Record<string, unknown>;
    if (
      enregistre.disponible === false ||
      enregistre.indisponible === true ||
      enregistre.sansSource === true ||
      enregistre.sansSourceGratuite === true
    ) {
      return true;
    }
    const motif = enTexte(
      enregistre.motif ?? enregistre.message ?? enregistre.raison ?? "",
    ).toLocaleLowerCase("fr-FR");
    if (
      motif.includes("sans source") ||
      motif.includes("source gratuite") ||
      motif.includes("indisponible")
    ) {
      return true;
    }
  }
  return (
    motifSansSource && (texte.includes("marine") || texte.includes("houle"))
  );
}

function signalementVigilanceIndisponible(corps: unknown): boolean {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  const vigilance = lireChamp(
    corps,
    "vigilances",
    "vigilance",
    "vigilanceOfficielle",
  );
  if (vigilance !== null && typeof vigilance === "object") {
    const enregistre = vigilance as Record<string, unknown>;
    if (
      enregistre.disponible === false ||
      enregistre.indisponible === true ||
      enregistre.perimee === true ||
      enregistre.statut === "indisponible" ||
      enregistre.statut === "perimee"
    ) {
      return true;
    }
  }
  return (
    (texte.includes("vigilance") || texte.includes("indisponib")) &&
    (texte.includes("indisponib") ||
      texte.includes("périm") ||
      texte.includes("perim") ||
      texte.includes("unavailable") ||
      texte.includes("source"))
  );
}

function compterPrevisionsExposees(corps: unknown): number {
  const jours = extraireJoursPrevisions(corps);
  if (jours.length > 0) {
    return jours.length;
  }
  const previsions = lireChamp(
    corps,
    "previsions",
    "forecast",
    "previsionsMeteo",
  );
  if (Array.isArray(previsions)) {
    return previsions.length;
  }
  return 0;
}

let adresse: string;
let fermerServeur: () => Promise<void>;
let accesBdd: AccesBdd;
let instantCourantIso: string;
let horloge: Horloge;
let sourceMeteo: SourceSimulee;
let sourceMarines: SourceSimulee;
let sourceVigilances: SourceSimulee;
let dependancesCourantes: DependancesPeche03 & Record<string, unknown>;

function configurerSourcesNominalesVerte(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_OUEST_COTIER]: payloadPrevisions3Jours(),
      }),
    }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: Object.freeze({ houleM: 0.8, maree: "montante" }),
        [ID_SP3]: Object.freeze({ houleM: 0.6, maree: "etale" }),
      }),
    }),
    MAJ_MARINES_ISO,
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "verte",
          zoneId: ZONE_OUEST_COTIER,
          majeure: false,
        }),
      ]),
    }),
    MAJ_VIGILANCES_ISO,
  );
}

function configurerVigilanceRouge(): void {
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "rouge",
          zoneId: ZONE_OUEST_COTIER,
          majeure: true,
        }),
      ]),
    }),
    MAJ_VIGILANCES_ISO,
  );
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
       ($1, 'spot_peche', $2, $7::timestamptz),
       ($3, 'spot_peche', $4, $7::timestamptz),
       ($5, 'spot_peche', $6, $7::timestamptz)`,
    [
      ID_SP1,
      NOM_SP1,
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
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 5), 4326), 'Saint-Paul', $10),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 5), 4326), 'Petite-Île', $10),
       ($7, 'spot_peche', ST_SetSRID(ST_MakePoint($8, $9, 5), 4326), NULL, NULL)`,
    [
      ID_SP1,
      POS_SP1.longitude,
      POS_SP1.latitude,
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
  for (const jour of JOURS_HORIZON) {
    for (let h = 0; h < 24; h += 1) {
      const creneauIso = `${jour}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
      const entrees: ReadonlyArray<readonly [string, number]> = [
        ["temperature", 22 + (h % 6)],
        ["vent", 10 + (h % 5)],
        ["pluie", 0],
        ["ensoleillement", 600],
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
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le
     ) VALUES ${placeholdersSerie.join(", ")}
     ON CONFLICT (zone_id, creneau, type_donnee) DO NOTHING`,
    valeursSerie,
  );

  // Historique interne uniquement (AC-2) — ne doit jamais remonter dans GET /api/spots/:id
  for (const jour of JOURS_HISTORIQUE_INTERNE) {
    const creneauIso = `${jour}T12:00:00.000+04:00`;
    await accesBdd.query(
      `INSERT INTO historique_pluie (
         zone_id, creneau, hauteur, source, maj_le
       ) VALUES ($1, $2::timestamptz, $3, $4, $2::timestamptz)
       ON CONFLICT (zone_id, creneau) DO NOTHING`,
      [ZONE_OUEST_COTIER, creneauIso, 12.5, "open-meteo-forecast"],
    );
  }

  const placeholdersMarines: string[] = [];
  const valeursMarines: unknown[] = [];
  for (const jour of JOURS_HORIZON) {
    for (let h = 0; h < 24; h += 1) {
      const creneauIso = `${jour}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
      const spotsMarines: ReadonlyArray<
        readonly [string, number, number, number]
      > = [
        [ID_SP1, 0.8, 12, 0.7],
        [ID_SP3, 0.6, 12, 0.5],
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
  }
  await accesBdd.query(
    `INSERT INTO donnees_marines (
       spot_id, creneau, houle, vent, hauteur_maree, source, maj_le
     ) VALUES ${placeholdersMarines.join(", ")}
     ON CONFLICT (spot_id, creneau) DO NOTHING`,
    valeursMarines,
  );

  await accesBdd.query(
    `INSERT INTO vigilance (
       id, zone_id, niveau, debut, fin, source, maj_le
     ) VALUES ($1, $2, $3, $4::timestamptz, NULL, $5, $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_VIGILANCE_OUEST_COTIER,
      ZONE_OUEST_COTIER,
      "verte",
      MAJ_VIGILANCES_ISO,
      "meteo-france-vigilance",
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

describe("CASE-PECHE-03 — consultation spot prévisions 3 jours alertes vigilance et accès", () => {
  beforeAll(async () => {
    instantCourantIso = INSTANT_FIXE_ISO;
    horloge = {
      maintenant: () => new Date(instantCourantIso),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesNominalesVerte();

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        marines: sourceMarines,
        vigilances: sourceVigilances,
      },
      parametresMetier: Object.freeze({
        fuseau: FUSEAU_REUNION,
      }),
      // Seules les zones du découpage courant sont lues : celui du test
      // couvre les spots de La Réunion dans `OUEST-COTIER`.
      decoupageMeteo: decoupageRectangles([
        {
          identifiant: ZONE_OUEST_COTIER,
          emprise: [55.2, -21.4, 55.85, -20.85],
        },
      ]),
    });

    dependancesCourantes = dependances as unknown as DependancesPeche03 &
      Record<string, unknown>;
    accesBdd = dependancesCourantes.accesBdd;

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
    instantCourantIso = INSTANT_FIXE_ISO;
    await reinitialiserBaseTest(accesBdd);
    dependancesCourantes.catalogueSources = undefined;
    configurerSourcesNominalesVerte();
  });

  async function getSpot(
    client: ClientTest,
    spotId: string,
  ): Promise<{ statut: number; enTetes: Headers; corps: unknown }> {
    const reponse = await client.fetch(CHEMIN_SPOT(spotId), {
      method: "GET",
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

  it("test_CASE_PECHE_03_consultation_spot_previsions_3_jours_alertes_vigilance_et_acces", async () => {
    await preparerReferentielComplet();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();
    await creerAlerteLittoralSp1(clientAdmin);

    // ========== AC-7 — Anonyme R-16 (cas limite 7) ==========
    const clientAnonyme = creerClientTest(adresse);
    const reponseAnonyme = await getSpot(clientAnonyme, ID_SP1);
    expect(reponseAnonyme.statut).toBe(401);
    assertCorpsMessageSeul(reponseAnonyme.corps);
    expect(reponseAnonyme.enTetes.get("Clear-Site-Data")).toBe('"cache"');
    expect(compterPrevisionsExposees(reponseAnonyme.corps)).toBe(0);

    // ========== AC-6 — Spot inexistant / hors La Réunion (cas limite 6) ==========
    const reponseInexistant = await getSpot(clientUtilisateur, ID_INEXISTANT);
    expect(reponseInexistant.statut).toBe(404);
    assertCorpsMessageSeul(reponseInexistant.corps);
    expect(compterPrevisionsExposees(reponseInexistant.corps)).toBe(0);

    const reponseHors = await getSpot(clientUtilisateur, ID_SP_HORS);
    expect(reponseHors.statut).toBe(404);
    assertCorpsMessageSeul(reponseHors.corps);
    expect(compterPrevisionsExposees(reponseHors.corps)).toBe(0);

    // ========== Scénario nominal — GET /api/spots/SP1 ==========
    const reponseSp1 = await getSpot(clientUtilisateur, ID_SP1);
    expect(reponseSp1.statut).toBe(200);

    // AC-1 — Horizon exact J..J+2 heure par heure et par jour
    const joursExposes = extraireJoursPrevisions(reponseSp1.corps);
    expect(joursExposes).toEqual([...JOURS_HORIZON]);

    const heuresJourMeme = extraireHeuresPourJour(
      reponseSp1.corps,
      JOURS_HORIZON[0],
    );
    // Cas limite 3 — créneaux < 10:00 omis (08:00, 09:00 absents)
    expect(heuresJourMeme).not.toContain("08:00");
    expect(heuresJourMeme).not.toContain("09:00");
    expect(heuresJourMeme.every((h) => h >= "10:00")).toBe(true);
    // Au moins un créneau ≥ 10:00 présent
    expect(heuresJourMeme.some((h) => h >= "10:00")).toBe(true);

    // Présence des résumés / créneaux pour J+1 et J+2 (par jour)
    for (const jour of JOURS_HORIZON.slice(1)) {
      const heures = extraireHeuresPourJour(reponseSp1.corps, jour);
      expect(heures.length).toBeGreaterThan(0);
    }

    // AC-2 — Aucun historique météo exposé (dates < 2026-06-15, pas de propriété cumulée)
    expect(presenceDateHistoriqueExposee(reponseSp1.corps)).toBe(false);
    expect(presenceProprieteHistoriqueCumule(reponseSp1.corps)).toBe(false);
    expect(joursExposes.every((j) => j >= JOURS_HORIZON[0])).toBe(true);

    // AC-3 — Alertes littoral SP1 + invitation réglementaire
    const alertesSp1 = extraireListeAlertes(reponseSp1.corps);
    expect(alertesSp1.length).toBeGreaterThan(0);
    expect(
      texteAgrege(reponseSp1.corps).includes("Réserve") ||
        texteAgrege(reponseSp1.corps).includes("Reserve") ||
        texteAgrege(reponseSp1.corps).includes("marine"),
    ).toBe(true);
    expect(presenceInvitationReglementaire(reponseSp1.corps)).toBe(true);

    // Cas limite 2 — SP3 Manapany sans alerte → alertes = []
    const reponseSp3 = await getSpot(clientUtilisateur, ID_SP3);
    expect(reponseSp3.statut).toBe(200);
    expect(extraireListeAlertes(reponseSp3.corps)).toEqual([]);

    // AC-4 — Dates MAJ exactes météo, marines, vigilances (nominal)
    const dateMeteo = lireDateMiseAJour(
      reponseSp1.corps,
      "dateMiseAJourMeteo",
      "date_mise_a_jour_meteo",
      "dateMiseAJour",
      "date_mise_a_jour",
      "meteoDateMiseAJour",
    );
    const dateMarines = lireDateMiseAJour(
      reponseSp1.corps,
      "dateMiseAJourMarines",
      "date_mise_a_jour_marines",
      "dateMiseAJourMarine",
      "marinesDateMiseAJour",
    );
    const dateVigilances = lireDateMiseAJour(
      reponseSp1.corps,
      "dateMiseAJourVigilances",
      "date_mise_a_jour_vigilances",
      "vigilancesDateMiseAJour",
      "dateMiseAJourVigilance",
    );

    const datesAgregees = collecterChaines(reponseSp1.corps);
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

    // ========== AC-5 — Vigilance officielle majeure rouge (cas limite 4) ==========
    configurerVigilanceRouge();
    await accesBdd.query(
      `UPDATE vigilance
       SET niveau = $1, maj_le = $2::timestamptz
       WHERE zone_id = $3`,
      ["rouge", MAJ_VIGILANCES_ISO, ZONE_OUEST_COTIER],
    );

    const reponseRouge = await getSpot(clientUtilisateur, ID_SP1);
    expect(reponseRouge.statut).toBe(200);
    expect(alertePrioritaireR19Presente(reponseRouge.corps)).toBe(true);
    expect(mentionNonFavorablePresente(reponseRouge.corps)).toBe(true);
    const sortieFavorable = lireSortieFavorableAutorisee(reponseRouge.corps);
    if (sortieFavorable !== undefined) {
      expect(sortieFavorable).toBe(false);
    }

    // ========== AC-4 / AC-8 — Source marine retirée (sans source gratuite) ==========
    // Restaure vigilance verte pour isoler le sous-cas marine
    configurerSourcesNominalesVerte();
    await accesBdd.query(
      `UPDATE vigilance
       SET niveau = $1, maj_le = $2::timestamptz
       WHERE zone_id = $3`,
      ["verte", MAJ_VIGILANCES_ISO, ZONE_OUEST_COTIER],
    );

    dependancesCourantes.catalogueSources = Object.freeze({
      marines: Object.freeze({ sourceGratuite: false }),
      marine: Object.freeze({ sourceGratuite: false }),
      houle: Object.freeze({ sourceGratuite: false }),
      "open-meteo-marine": Object.freeze({ sourceGratuite: false }),
    });

    const reponseSansMarine = await getSpot(clientUtilisateur, ID_SP1);
    expect(reponseSansMarine.statut).toBe(200);
    expect(marineIndisponibleSansSource(reponseSansMarine.corps)).toBe(true);

    // ========== AC-4 / AC-8 — Prévisions périmées + vigilance indisponible (cas limite 5) ==========
    dependancesCourantes.catalogueSources = undefined;
    configurerSourcesNominalesVerte();
    // Horloge avancée → péremption réelle (ADR-011 pt 10)
    instantCourantIso = INSTANT_AVANCE_ISO;
    sourceVigilances.etreEnPanne(null);
    await accesBdd.query(`DELETE FROM vigilance WHERE zone_id = $1`, [
      ZONE_OUEST_COTIER,
    ]);

    const reponsePerimee = await getSpot(clientUtilisateur, ID_SP1);
    expect(reponsePerimee.statut).toBe(200);

    // Dernière date connue météo (jamais inventée) ou signalement
    const dateMeteoPerimee = lireDateMiseAJour(
      reponsePerimee.corps,
      "dateMiseAJourMeteo",
      "date_mise_a_jour_meteo",
      "dateMiseAJour",
      "date_mise_a_jour",
      "meteoDateMiseAJour",
    );
    const datesPerimees = collecterChaines(reponsePerimee.corps);
    const contientDerniereConnue = datesPerimees.some(
      (c) =>
        normaliserIsoPourComparaison(c) ===
        normaliserIsoPourComparaison(MAJ_METEO_ISO),
    );
    if (typeof dateMeteoPerimee === "string") {
      assertDateProche(dateMeteoPerimee, MAJ_METEO_ISO);
    } else if (dateMeteoPerimee === null) {
      // null autorisé si aucune donnée antérieure — ici on a une dernière connue
      // donc on accepte null seulement si le signalement explicite est présent
      expect(
        texteAgrege(reponsePerimee.corps)
          .toLocaleLowerCase("fr-FR")
          .includes("indisponib") ||
          texteAgrege(reponsePerimee.corps)
            .toLocaleLowerCase("fr-FR")
            .includes("périm") ||
          texteAgrege(reponsePerimee.corps)
            .toLocaleLowerCase("fr-FR")
            .includes("perim"),
      ).toBe(true);
    } else {
      expect(contientDerniereConnue).toBe(true);
    }

    // Vigilance indisponible → date null, signalement SPEC-METEO-06, jamais « sans vigilance »
    const dateVigilancePerimee = lireDateMiseAJour(
      reponsePerimee.corps,
      "dateMiseAJourVigilances",
      "date_mise_a_jour_vigilances",
      "vigilancesDateMiseAJour",
      "dateMiseAJourVigilance",
      "dateMiseAJour",
    );
    expect(
      dateVigilancePerimee === null ||
        dateVigilancePerimee === undefined ||
        signalementVigilanceIndisponible(reponsePerimee.corps),
    ).toBe(true);
    expect(signalementVigilanceIndisponible(reponsePerimee.corps)).toBe(true);
    expect(presenceStatutSansVigilanceConfirme(reponsePerimee.corps)).toBe(
      false,
    );

    // Remise horloge pour clôture déterministe
    instantCourantIso = INSTANT_FIXE_ISO;
  });
});
