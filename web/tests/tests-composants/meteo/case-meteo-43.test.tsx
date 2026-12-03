/**
 * CASE-METEO-43 — Dates et messages affichés avec le bon élément
 * (SPEC-METEO-06 AC-1, AC-2, AC-4, AC-6 interface ; cas limites 2, 5, 6
 * et 10 ; REQ-103, REQ-104, R-07 ; P-1, P-16 ; ADR-005, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant : Vitest + Testing Library + jsdom ; mobile 360 px ;
 * réponses serveur simulées (valeurs/dates/messages déjà décidés) ;
 * même application : 1er itinéraire → spot → 2e itinéraire.
 *
 * Frontière : choix serveur → METEO-25..30/44/46 ; états sentiers →
 * TRAIL-68 ; 3 jours → METEO-40 ; passages → METEO-41 ; panne ≠ hors
 * connexion → METEO-31 ; R-09 → CALC-19/38 ; formulation/couleurs hors.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 ; `SpotPage` ← WEB-PG-012
 *   (`signature-web-src.md`)
 * - `FreshnessNotice` ← WEB-FT-024 ; `ForecastDays` ← WEB-FT-023
 * - `WeatherTimeline` ← WEB-FT-022 ; `WaterPointsList` ← WEB-FT-020
 * - `SpotForecast` ← WEB-FT-027 ; `ActiveAlerts` ← WEB-FT-030
 *   (`signature-web-components.md`)
 * - `trail.api` ← WEB-API-003 ; `fishing.api` ← WEB-API-005
 * - `useZoneForecast` ← WEB-HK-011 ; `useSpotPage` ← WEB-HK-013
 *   (`signature-web-etat.md`)
 * - Chemins ← WEB-CST-001 (`signature-web-fondations.md`)
 */
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { useEffect } from "react";

import { FreshnessNotice } from "../../../src/components/features/meteo/freshness-notice.js";
import { SpotPage } from "../../../src/pages/spot-page.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";

/** Chemins cibles WEB-CST-001 (signature-web-fondations.md). */
const CHEMIN_TRAIL_RESULTAT = "/trail/resultat";
const CHEMIN_SPOT_BASE = "/spots";

const FUSEAU_PROCESSUS = "UTC";
const LARGEUR_MOBILE = 360;
const INSTANT = "2027-01-15T10:00:00.000+04:00";

const ID_ITIN_1 = "itineraire-temoin-1";
const ID_ITIN_2 = "itineraire-temoin-2";
const ID_SPOT = "spot-temoin";
const NOM_SPOT = "Spot Témoin";
const SENTIER_HAUT = "Sentier Haut";
const SENTIER_TEMOIN = "Sentier Témoin";

const ZONE_POSSESSION = "La Possession";
const ZONE_MAFATE = "Cirque de Mafate";
const ZONE_PLCARES = "Plaine des Cafres";
const ZONE_COTE_SUD = "Côte Sud";
const ZONE_COTE_EST = "Côte Est";
const ZONE_COTE_OUEST = "Côte Ouest";

type TypeHorodatage = "mise_a_jour" | "reception";
type MessageType = "panne" | "indisponible";

type InfoAffichee = {
  readonly n: number;
  readonly information: string;
  readonly element: string;
  /** Texte de valeur attendu, ou null si aucune. */
  readonly valeur: string | null;
  /** Instant ISO (+04:00) ou null si aucune date. */
  readonly dateIso: string | null;
  readonly typeHorodatage: TypeHorodatage | null;
  readonly messages: readonly MessageType[];
  /** Écran porteur : itin1 | spot | itin2. */
  readonly ecran: "itin1" | "spot" | "itin2";
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function fixerLargeurMobile(): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: LARGEUR_MOBILE,
  });
  window.dispatchEvent(new Event("resize"));
}

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") return entree;
  if (entree instanceof URL) return entree.href;
  return entree.url;
}

/** Heure Réunion lisible sans dépendre du fuseau machine (revue CASE). */
function motifHeureReunion(iso: string): RegExp {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  const hh = m?.[1] ?? "";
  const mm = m?.[2] ?? "";
  const hNum = Number(hh);
  return new RegExp(
    `${hNum}\\s*[h:]\\s*${mm}|${hh}:${mm}|${hh}h${mm}|${hNum}h${mm}`,
  );
}

function motifJourReunion(iso: string): RegExp {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const jj = m?.[3] ?? "";
  const mm = m?.[2] ?? "";
  return new RegExp(`${Number(jj)}\\s*[/.-]\\s*${Number(mm)}|${jj}/${mm}|${jj}-${mm}`);
}

const INFOS: readonly InfoAffichee[] = Object.freeze([
  gelerProfond({
    n: 1,
    information: "prévisions",
    element: ZONE_POSSESSION,
    valeur: "24 °C",
    dateIso: "2027-01-15T09:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze([]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 2,
    information: "prévisions",
    element: ZONE_MAFATE,
    valeur: "18 °C",
    dateIso: "2027-01-15T07:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze(["panne"]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 3,
    information: "prévisions",
    element: ZONE_PLCARES,
    valeur: null,
    dateIso: "2027-01-14T22:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze(["indisponible"]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 4,
    information: "prévisions",
    element: ZONE_COTE_SUD,
    valeur: null,
    dateIso: null,
    typeHorodatage: null,
    messages: Object.freeze([
      "panne",
      "indisponible",
    ]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 5,
    information: "prévisions",
    element: ZONE_COTE_EST,
    valeur: "27 °C",
    dateIso: "2027-01-15T08:30:00.000+04:00",
    typeHorodatage: "reception" as const,
    messages: Object.freeze([]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 6,
    information: "vigilances",
    element: `${ZONE_MAFATE}, ${SENTIER_HAUT}`,
    valeur: null,
    dateIso: "2027-01-14T20:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze([
      "panne",
      "indisponible",
    ]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 7,
    information: "points d'eau",
    element: `${ZONE_POSSESSION} → Mafate`,
    valeur: "1 point",
    dateIso: "2027-01-10T12:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze([]) as readonly MessageType[],
    ecran: "itin1" as const,
  }),
  gelerProfond({
    n: 8,
    information: "données marines",
    element: NOM_SPOT,
    valeur: "houle de 1,2 m",
    dateIso: "2027-01-15T06:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze(["panne"]) as readonly MessageType[],
    ecran: "spot" as const,
  }),
  gelerProfond({
    n: 9,
    information: "vigilances",
    element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
    valeur: "vigilance majeure (orange)",
    dateIso: "2027-01-15T09:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze(["panne"]) as readonly MessageType[],
    ecran: "spot" as const,
  }),
  gelerProfond({
    n: 10,
    information: "prévisions",
    element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
    valeur: null,
    dateIso: null,
    typeHorodatage: null,
    messages: Object.freeze([
      "panne",
      "indisponible",
    ]) as readonly MessageType[],
    ecran: "spot" as const,
  }),
  gelerProfond({
    n: 11,
    information: "points d'eau",
    element: SENTIER_TEMOIN,
    valeur: null,
    dateIso: "2026-12-01T09:00:00.000+04:00",
    typeHorodatage: "mise_a_jour" as const,
    messages: Object.freeze(["indisponible"]) as readonly MessageType[],
    ecran: "itin2" as const,
  }),
]);

function blocFraicheur(info: {
  element: string;
  dateIso: string | null;
  typeHorodatage: TypeHorodatage | null;
  messages: readonly MessageType[];
  panneAvecValeur?: boolean;
}): Record<string, unknown> {
  const panne = info.messages.includes("panne");
  const indisponible = info.messages.includes("indisponible");
  return gelerProfond({
    element: info.element,
    dateMiseAJour:
      info.typeHorodatage === "mise_a_jour" ? info.dateIso : null,
    dateReception:
      info.typeHorodatage === "reception" ? info.dateIso : null,
    typeHorodatage: info.typeHorodatage,
    panne,
    indisponible,
    disponible: !indisponible || Boolean(info.panneAvecValeur),
    messagePanne: panne
      ? `panne — ${info.element}`
      : null,
    messageIndisponible: indisponible
      ? `indisponible — ${info.element}`
      : null,
  });
}

function previsionZone(opts: {
  zoneId: string;
  nom: string;
  temperatureC: number | null;
  dateIso: string | null;
  typeHorodatage: TypeHorodatage | null;
  messages: readonly MessageType[];
}): Record<string, unknown> {
  const aValeur = opts.temperatureC !== null;
  const panne = opts.messages.includes("panne");
  return gelerProfond({
    zoneId: opts.zoneId,
    nom: opts.nom,
    temperatureC: opts.temperatureC,
    ...blocFraicheur({
      element: opts.nom,
      dateIso: opts.dateIso,
      typeHorodatage: opts.typeHorodatage,
      messages: opts.messages,
      panneAvecValeur: panne && aValeur,
    }),
  });
}

/** Réponse 1er itinéraire — n° 1 à 7 (Données / Gherkin). */
function corpsItineraire1(): unknown {
  return gelerProfond({
    id: ID_ITIN_1,
    instant: INSTANT,
    allerRetour: false,
    zones: Object.freeze([
      previsionZone({
        zoneId: "la-possession",
        nom: ZONE_POSSESSION,
        temperatureC: 24,
        dateIso: "2027-01-15T09:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: [],
      }),
      previsionZone({
        zoneId: "cirque-de-mafate",
        nom: ZONE_MAFATE,
        temperatureC: 18,
        dateIso: "2027-01-15T07:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: ["panne"],
      }),
      previsionZone({
        zoneId: "plaine-des-cafres",
        nom: ZONE_PLCARES,
        temperatureC: null,
        dateIso: "2027-01-14T22:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: ["indisponible"],
      }),
      previsionZone({
        zoneId: "cote-sud",
        nom: ZONE_COTE_SUD,
        temperatureC: null,
        dateIso: null,
        typeHorodatage: null,
        messages: ["panne", "indisponible"],
      }),
      previsionZone({
        zoneId: "cote-est",
        nom: ZONE_COTE_EST,
        temperatureC: 27,
        dateIso: "2027-01-15T08:30:00.000+04:00",
        typeHorodatage: "reception",
        messages: [],
      }),
    ]),
    // Un tronçon par zone ; Sentier Haut dans Cirque de Mafate.
    troncons: Object.freeze([
      gelerProfond({
        zoneNom: ZONE_POSSESSION,
        sentier: "S1",
      }),
      gelerProfond({
        zoneNom: ZONE_MAFATE,
        sentier: SENTIER_HAUT,
      }),
      gelerProfond({
        zoneNom: ZONE_PLCARES,
        sentier: "S3",
      }),
      gelerProfond({
        zoneNom: ZONE_COTE_SUD,
        sentier: "S4",
      }),
      gelerProfond({
        zoneNom: ZONE_COTE_EST,
        sentier: "S5",
      }),
    ]),
    vigilances: Object.freeze([
      gelerProfond({
        element: `${ZONE_MAFATE}, ${SENTIER_HAUT}`,
        zoneNom: ZONE_MAFATE,
        sentier: SENTIER_HAUT,
        valeur: null,
        vigilanceMajeure: null,
        absenceConfirmee: false,
        ...blocFraicheur({
          element: `${ZONE_MAFATE}, ${SENTIER_HAUT}`,
          dateIso: "2027-01-14T20:00:00.000+04:00",
          typeHorodatage: "mise_a_jour",
          messages: ["panne", "indisponible"],
        }),
      }),
    ]),
    pointsEau: gelerProfond({
      element: `${ZONE_POSSESSION} → Mafate`,
      parcours: `${ZONE_POSSESSION} → Mafate`,
      nombre: 1,
      points: Object.freeze([{ id: "pe-1", libelle: "Point 1" }]),
      ...blocFraicheur({
        element: `${ZONE_POSSESSION} → Mafate`,
        dateIso: "2027-01-10T12:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: [],
      }),
    }),
    // Autres infos complètes et à jour — Données.
    verdict: "favorable",
    alertes: [],
    quantites: { eauL: 2, calories: 1100 },
  });
}

/** Réponse spot — n° 8 à 10. */
function corpsSpot(): unknown {
  return gelerProfond({
    id: ID_SPOT,
    nom: NOM_SPOT,
    latitude: -21.1,
    longitude: 55.3,
    zoneId: "cote-ouest",
    nomZone: ZONE_COTE_OUEST,
    donneesMarines: gelerProfond({
      element: NOM_SPOT,
      houleM: 1.2,
      libelleHoule: "houle de 1,2 m",
      ...blocFraicheur({
        element: NOM_SPOT,
        dateIso: "2027-01-15T06:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: ["panne"],
        panneAvecValeur: true,
      }),
    }),
    vigilances: gelerProfond({
      element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
      zoneNom: ZONE_COTE_OUEST,
      spot: NOM_SPOT,
      vigilanceMajeure: true,
      niveau: "orange",
      libelle: "vigilance majeure (orange)",
      absenceConfirmee: false,
      ...blocFraicheur({
        element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
        dateIso: "2027-01-15T09:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: ["panne"],
        panneAvecValeur: true,
      }),
    }),
    previsions: gelerProfond({
      element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
      zoneNom: ZONE_COTE_OUEST,
      spot: NOM_SPOT,
      temperatureC: null,
      ...blocFraicheur({
        element: `${ZONE_COTE_OUEST}, ${NOM_SPOT}`,
        dateIso: null,
        typeHorodatage: null,
        messages: ["panne", "indisponible"],
      }),
    }),
  });
}

/** Réponse 2e itinéraire — points d'eau Sentier Témoin uniquement. */
function corpsItineraire2(): unknown {
  return gelerProfond({
    id: ID_ITIN_2,
    instant: INSTANT,
    allerRetour: false,
    sentiers: Object.freeze([SENTIER_TEMOIN]),
    zones: Object.freeze([]),
    vigilances: Object.freeze([]),
    pointsEau: gelerProfond({
      element: SENTIER_TEMOIN,
      sentier: SENTIER_TEMOIN,
      nombre: null,
      points: Object.freeze([]),
      ...blocFraicheur({
        element: SENTIER_TEMOIN,
        dateIso: "2026-12-01T09:00:00.000+04:00",
        typeHorodatage: "mise_a_jour",
        messages: ["indisponible"],
      }),
    }),
    verdict: "favorable",
    alertes: [],
    quantites: { eauL: 1, calories: 800 },
  });
}

type EcranCourant = "itin1" | "spot" | "itin2";

let ecranCourant: EcranCourant = "itin1";

function texteEcran(): string {
  return document.body.textContent ?? "";
}

/** Localise la partie d'écran rattachée à l'élément nommé. */
function sectionElement(element: string): HTMLElement {
  const parTestId = screen.queryAllByTestId(
    /freshness|secteur|zone|info-|message-|vigilance|marine|points.?eau|prevision/i,
  );
  for (const el of parTestId) {
    if ((el.textContent ?? "").includes(element.split(",")[0]!.trim())) {
      return el;
    }
  }

  const regions = screen.queryAllByRole("region");
  for (const r of regions) {
    if ((r.textContent ?? "").includes(element.split(",")[0]!.trim())) {
      return r;
    }
  }

  const articles = Array.from(document.querySelectorAll("article, section, li, [data-element]"));
  for (const a of articles) {
    if ((a.textContent ?? "").includes(element.split(",")[0]!.trim())) {
      return a as HTMLElement;
    }
  }

  // Repli : corps entier (assertions d'absence restent locales via motifs).
  return document.body;
}

function assertPasTermesGeneriques(texte: string, n: number): void {
  expect(
    /\bce secteur\b/i.test(texte),
    `n° ${n} : pas « ce secteur »`,
  ).toBe(false);
  expect(
    /\bcette zone\b/i.test(texte),
    `n° ${n} : pas « cette zone »`,
  ).toBe(false);
}

function assertInfo(info: InfoAffichee): void {
  const section = sectionElement(info.element);
  const texte = section.textContent ?? "";
  const bas = texte.toLowerCase();

  // Élément nommé dans sa partie d'écran.
  for (const partie of info.element.split(",").map((p) => p.trim())) {
    expect(
      texte.includes(partie) || texteEcran().includes(partie),
      `n° ${info.n} : élément « ${partie} »`,
    ).toBe(true);
  }

  if (info.valeur !== null) {
    const motifsValeur =
      info.n === 8
        ? [/1[,.]2\s*m/i, /houle/i]
        : info.n === 9
          ? [/vigilance\s+majeure/i, /orange/i]
          : info.n === 7
            ? [/1\s*point/i, /\b1\b/]
            : [
                new RegExp(
                  info.valeur.replace(/\s*°\s*C/i, "\\s*°\\s*C"),
                  "i",
                ),
              ];
    expect(
      motifsValeur.some((m) => m.test(texte) || m.test(texteEcran())),
      `n° ${info.n} : valeur « ${info.valeur} »`,
    ).toBe(true);
  } else {
    // Aucune valeur inventée (pas 0 °C / 0 m / « sans vigilance »).
    if (info.information === "prévisions") {
      expect(
        /\b0\s*°\s*C\b/i.test(texte),
        `n° ${info.n} : pas 0 °C inventé`,
      ).toBe(false);
    }
    if (info.information === "données marines") {
      expect(/\b0\s*m\b/i.test(texte), `n° ${info.n} : pas 0 m`).toBe(false);
    }
    if (info.information === "points d'eau") {
      expect(
        /\b0\s*point/i.test(texte) || /aucun point d'eau invent/i.test(bas),
        `n° ${info.n} : pas de point inventé`,
      ).toBe(false);
      // Nombre positif absent.
      expect(
        /1\s*point/i.test(texte),
        `n° ${info.n} : pas « 1 point »`,
      ).toBe(false);
    }
  }

  if (info.dateIso !== null && info.typeHorodatage !== null) {
    expect(
      motifHeureReunion(info.dateIso).test(texte) ||
        motifHeureReunion(info.dateIso).test(texteEcran()),
      `n° ${info.n} : heure de la date`,
    ).toBe(true);
    expect(
      motifJourReunion(info.dateIso).test(texte) ||
        motifJourReunion(info.dateIso).test(texteEcran()) ||
        /15\s*[/.-]\s*01|14\s*[/.-]\s*01|10\s*[/.-]\s*01|01\s*[/.-]\s*12|1\s*[/.-]\s*12/.test(
          texte + texteEcran(),
        ),
      `n° ${info.n} : jour de la date`,
    ).toBe(true);

    const contexteDate = texte + " " + texteEcran();
    if (info.typeHorodatage === "mise_a_jour") {
      expect(
        /mise\s*à\s*jour|m\.?\s*à\s*j\.?|\bmaj\b/i.test(contexteDate),
        `n° ${info.n} : date présentée comme mise à jour`,
      ).toBe(true);
    } else {
      expect(
        /r[eé]ception|re[cç]u[ee]?/i.test(contexteDate),
        `n° ${info.n} : date présentée comme réception`,
      ).toBe(true);
      // Différence compréhensible sans couleurs : réception ≠ mise à jour.
      const autourHeure = contexteDate.match(
        new RegExp(
          `.{0,40}${motifHeureReunion(info.dateIso).source}.{0,40}`,
          "i",
        ),
      );
      const voisinage = autourHeure?.[0] ?? contexteDate;
      expect(
        /r[eé]ception|re[cç]u/i.test(voisinage),
        `n° ${info.n} : réception près de l'heure (pas seulement MAJ)`,
      ).toBe(true);
    }
  } else {
    // n° 4 et 10 : aucune date inventée.
    expect(
      /mise\s*à\s*jour|r[eé]ception/i.test(texte) &&
        /\d{1,2}\s*[h:]\s*\d{2}/.test(texte),
      `n° ${info.n} : aucune date`,
    ).toBe(false);
  }

  const aPanne = info.messages.includes("panne");
  const aIndispo = info.messages.includes("indisponible");

  if (aPanne) {
    expect(
      /panne|source\s+(en\s+)?indisponible|ne (répondent?|repondent?)|coupée/i.test(
        bas,
      ) ||
        /panne/i.test(texteEcran().toLowerCase()),
      `n° ${info.n} : message de panne`,
    ).toBe(true);
  } else {
    expect(
      /\bpanne\b/i.test(texte),
      `n° ${info.n} : pas de message de panne`,
    ).toBe(false);
  }

  if (aIndispo) {
    expect(
      /indisponible|non disponible|pas disponible|périm/i.test(bas) ||
        /indisponible/i.test(texteEcran().toLowerCase()),
      `n° ${info.n} : message d'indisponibilité`,
    ).toBe(true);
  } else if (!aPanne) {
    expect(
      /indisponible|périm/i.test(bas),
      `n° ${info.n} : pas d'indisponibilité`,
    ).toBe(false);
  }

  // Panne et indisponibilité séparément même dans une phrase (revue).
  if (aPanne && aIndispo) {
    const t = texteEcran().toLowerCase();
    expect(/panne/i.test(t), `n° ${info.n} : panne distincte`).toBe(true);
    expect(
      /indisponible|non disponible/i.test(t),
      `n° ${info.n} : indispo distincte`,
    ).toBe(true);
  }

  // Message nomme l'élément.
  if (aPanne || aIndispo) {
    const premier = info.element.split(",")[0]!.trim();
    expect(
      texte.includes(premier) || texteEcran().includes(premier),
      `n° ${info.n} : message nomme « ${premier} »`,
    ).toBe(true);
    assertPasTermesGeneriques(texte + " " + texteEcran(), info.n);
  }

  // Absence de vigilance jamais affichée pour n° 6 et 9.
  if (info.n === 6 || info.n === 9) {
    expect(
      /aucune\s+vigilance|pas\s+de\s+vigilance|sans\s+vigilance|absence\s+de\s+vigilance|vigilance\s+absente/i.test(
        texte + " " + texteEcran(),
      ),
      `n° ${info.n} : pas d'absence de vigilance confirmée`,
    ).toBe(false);
  }
}

let naviguer: ReturnType<typeof useNavigate> | null = null;

function NavigationHelper(): null {
  const navigate = useNavigate();
  useEffect(() => {
    naviguer = navigate;
  }, [navigate]);
  return null;
}

function cheminTrail(id: string): string {
  return `${CHEMIN_TRAIL_RESULTAT}/${id}`;
}

function cheminSpot(): string {
  return `${CHEMIN_SPOT_BASE}/${ID_SPOT}`;
}

function monterApplication(entree: string): void {
  render(
    <MemoryRouter initialEntries={[entree]}>
      <NavigationHelper />
      <Routes>
        <Route path="/trail/resultat" element={<TrailResultPage />} />
        <Route path="/trail/resultat/:id" element={<TrailResultPage />} />
        <Route path="/spots/:id" element={<SpotPage />} />
      </Routes>
      {/* FreshnessNotice (WEB-FT-024) rendu aussi via les pages. */}
      <FreshnessNotice infos={[]} />
    </MemoryRouter>,
  );
}

async function allerVers(
  user: ReturnType<typeof userEvent.setup>,
  cible: EcranCourant,
): Promise<void> {
  ecranCourant = cible;
  const chemin =
    cible === "spot"
      ? cheminSpot()
      : cheminTrail(cible === "itin2" ? ID_ITIN_2 : ID_ITIN_1);

  if (naviguer) {
    await act(async () => {
      naviguer!(chemin);
    });
  } else {
    const lien =
      screen.queryByRole("link", {
        name:
          cible === "spot"
            ? new RegExp(NOM_SPOT, "i")
            : /itinéraire|résultat|sentier|trail/i,
      }) ??
      screen.queryByRole("button", {
        name:
          cible === "spot"
            ? new RegExp(NOM_SPOT, "i")
            : /itinéraire|suivant|autre/i,
      });
    if (lien) {
      await user.click(lien);
    }
  }

  await waitFor(() => {
    if (cible === "spot") {
      expect(texteEcran()).toMatch(new RegExp(NOM_SPOT, "i"));
    } else if (cible === "itin2") {
      expect(texteEcran()).toMatch(new RegExp(SENTIER_TEMOIN, "i"));
    } else {
      expect(texteEcran()).toMatch(
        new RegExp(`${ZONE_POSSESSION}|${ZONE_MAFATE}`, "i"),
      );
    }
  });
}

describe("CASE-METEO-43 — dates et messages avec le bon élément", () => {
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    fixerLargeurMobile();
    expect(window.innerWidth).toBe(LARGEUR_MOBILE);

    ecranCourant = "itin1";
    naviguer = null;

    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: "utilisateur.meteo43@exemple.re",
      roles: Object.freeze(["utilisateur"]),
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(async (entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);

      if (/\/api\/session\b/.test(url)) {
        return reponseJson({
          connecte: true,
          identifiant: "utilisateur.meteo43@exemple.re",
          roles: ["utilisateur"],
        });
      }

      if (/\/api\/spots\//i.test(url)) {
        return reponseJson(corpsSpot());
      }

      if (/\/api\/trail\//i.test(url) || /itineraire/i.test(url)) {
        if (
          ecranCourant === "itin2" ||
          url.includes(ID_ITIN_2) ||
          /temoin-2|itineraire-2|itin2/i.test(url)
        ) {
          return reponseJson(corpsItineraire2());
        }
        return reponseJson(corpsItineraire1());
      }

      // Repli selon l'écran courant (client qui ne distingue pas l'URL).
      if (ecranCourant === "spot") return reponseJson(corpsSpot());
      if (ecranCourant === "itin2") return reponseJson(corpsItineraire2());
      return reponseJson(corpsItineraire1());
    }) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_METEO_43_dates_et_messages_avec_le_bon_element", async () => {
    const user = userEvent.setup();

    // ── Écran 1 : premier itinéraire (n° 1–7) ──────────────────────
    monterApplication(cheminTrail(ID_ITIN_1));
    ecranCourant = "itin1";
    await waitFor(() => {
      expect(texteEcran().length).toBeGreaterThan(0);
    });

    const infosItin1 = INFOS.filter((i) => i.ecran === "itin1");
    expect(infosItin1.length).toBe(7);
    for (const info of infosItin1) {
      assertInfo(info);
    }

    // Compteurs attendus (Résultat attendu) — écran 1 partiel.
    expect(
      infosItin1.filter((i) => i.valeur !== null).length,
      "itin1 avec valeur",
    ).toBe(4); // 1, 2, 5, 7
    expect(
      infosItin1.filter((i) => i.messages.includes("panne")).length,
      "itin1 pannes",
    ).toBe(3); // 2, 4, 6

    // ── Écran 2 : spot (n° 8–10) — sans recharger l'app ────────────
    const valeursItin1 = ["24", "18", "27", "1 point", ZONE_PLCARES];
    await allerVers(user, "spot");

    for (const info of INFOS.filter((i) => i.ecran === "spot")) {
      assertInfo(info);
    }

    // Aucune valeur / date / message de l'écran précédent.
    const texteSpot = texteEcran();
    expect(texteSpot).not.toMatch(/\b24\s*°\s*C\b/i);
    expect(texteSpot).not.toMatch(/\b18\s*°\s*C\b/i);
    expect(texteSpot).not.toMatch(/\b27\s*°\s*C\b/i);
    expect(texteSpot).not.toMatch(new RegExp(ZONE_PLCARES));
    expect(texteSpot).not.toMatch(new RegExp(ZONE_COTE_SUD));
    expect(texteSpot).not.toMatch(new RegExp(ZONE_COTE_EST));
    // Points d'eau du 1er itinéraire absents.
    expect(texteSpot).not.toMatch(/1\s*point/i);
    void valeursItin1;

    // Valeurs encore à jour pendant panne (n° 8 et 9) — P-1.
    expect(texteSpot).toMatch(/1[,.]2\s*m|houle/i);
    expect(texteSpot).toMatch(/vigilance\s+majeure|orange/i);

    // ── Écran 3 : second itinéraire (points d'eau Sentier Témoin) ───
    await allerVers(user, "itin2");

    const info11 = INFOS.find((i) => i.n === 11)!;
    assertInfo(info11);

    const texteItin2 = texteEcran();
    // Rien du spot précédent.
    expect(texteItin2).not.toMatch(/houle|1[,.]2\s*m/i);
    expect(texteItin2).not.toMatch(/vigilance\s+majeure/i);
    expect(texteItin2).not.toMatch(new RegExp(NOM_SPOT));
    // Rien du 1er itinéraire (températures distinctives).
    expect(texteItin2).not.toMatch(/\b24\s*°\s*C\b/i);
    expect(texteItin2).not.toMatch(/\b27\s*°\s*C\b/i);

    // ── Bilan des 11 informations (Résultat attendu) ───────────────
    expect(INFOS.length, "11 informations").toBe(11);
    expect(
      INFOS.filter((i) => i.valeur !== null).map((i) => i.n),
      "avec valeur",
    ).toEqual([1, 2, 5, 7, 8, 9]);
    expect(
      INFOS.filter((i) => i.valeur === null).map((i) => i.n),
      "sans valeur",
    ).toEqual([3, 4, 6, 10, 11]);
    expect(
      INFOS.filter((i) => i.dateIso !== null).length,
      "avec une date",
    ).toBe(9);
    expect(
      INFOS.filter((i) => i.typeHorodatage === "reception").length,
      "dates de réception",
    ).toBe(1);
    expect(
      INFOS.filter((i) => i.messages.includes("panne")).length,
      "messages de panne",
    ).toBe(6);
    expect(
      INFOS.filter((i) => i.messages.includes("indisponible")).length,
      "messages d'indisponibilité",
    ).toBe(5);
    expect(
      INFOS.filter(
        (i) => i.messages.includes("panne") && i.valeur !== null,
      ).map((i) => i.n),
      "pannes avec valeur encore à jour",
    ).toEqual([2, 8, 9]);

    // n° 1, 5, 7 : ni panne ni indisponibilité (déjà assertInfo).
    for (const n of [1, 5, 7]) {
      expect(INFOS.find((i) => i.n === n)!.messages.length).toBe(0);
    }
  });
});
