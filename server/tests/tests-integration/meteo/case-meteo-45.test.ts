/**
 * CASE-METEO-45 — Réponses et erreurs de chaque connecteur
 * (SPEC-METEO-06 AC-3 connecteurs, cas limite 8 ; REQ-103, R-07 ;
 * P-18 ; ADR-005, ADR-011 points 2, 6, 8).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration adaptateurs : vrai code HTTP des connecteurs
 * (`SRV-LIB-018` + `SRV-LIB-019..021`) derrière `msw` ; registre lu
 * dans l'application ; délai max 5 s simulé (horloge), sans Internet.
 *
 * Frontière : sans date → METEO-44 ; essais collecte → METEO-05 ;
 * arrêt après refus → METEO-35 ; panne app → METEO-27/46 ; autres
 * zones → METEO-28 ; reprise absente/incorrecte hors cas.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerHttpJson` ← SRV-LIB-018
 * - `creerOpenMeteoForecastProvider` ← SRV-LIB-019
 * - `creerOpenMeteoMarineProvider` ← SRV-LIB-020
 * - `creerMeteoFranceVigilanceProvider` ← SRV-LIB-021
 *   (`signature-server-libs.md`)
 * - Port `SourceExterne` ← SRV-TYP-008 (`signature-server-fondations.md`)
 * - `Horloge` ← SRV-TYP-001
 * - Registre ← SRV-SVC-020 via `creerDependancesTest`
 * - Fixtures ← `server/tests/fixtures/sources/<source>/` (ADR-011 §8)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";

import { creerHttpJson } from "../../../src/libs/sources/http-json.lib.js";
import { creerOpenMeteoForecastProvider } from "../../../src/libs/sources/open-meteo-forecast.provider.js";
import { creerOpenMeteoMarineProvider } from "../../../src/libs/sources/open-meteo-marine.provider.js";
import { creerMeteoFranceVigilanceProvider } from "../../../src/libs/sources/meteo-france-vigilance.provider.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const INSTANT = `${JOUR}T08:00:00.000${FUSEAU}`;
const REPRISE_09H = `${JOUR}T09:00:00.000${FUSEAU}`;
const REPRISE_1130 = `${JOUR}T11:30:00.000${FUSEAU}`;
/** Reprise n°9 / n°10 en UTC — Résultat attendu. */
const REPRISE_09H_UTC = "2027-01-15T05:00:00.000Z";
const REPRISE_1130_UTC = "2027-01-15T07:30:00.000Z";

const DELAI_MAX_MS = 5_000;

const LAT = -21.1;
const LON = 55.3;
const ID_ZONE = "cote-ouest";
const NOM_ZONE = "Côte Ouest";
const ID_SPOT = "spot-temoin";
const NOM_SPOT = "Spot Témoin";

const URL_FORECAST = "https://api.open-meteo.com";
const URL_MARINE = "https://marine-api.open-meteo.com";
const URL_VIGILANCE = "https://public-api.meteofrance.fr";

const CLE_VIGILANCE_TEST = "stub-mf-meteo45";

const RACINE_FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../fixtures/sources",
);

type TypeEchec =
  "source_en_erreur" | "delai_depasse" | "reponse_illisible" | "quota_refuse";

type ScenarioEchec = {
  readonly n: number;
  readonly libelle: string;
  readonly resultat: TypeEchec;
  readonly repriseIso: string | null;
  /** Si false : scénario sauté avec justification format. */
  readonly applicable: boolean;
  readonly justificationSkip?: string;
};

/**
 * Valeurs lues à la main dans `reponse-normale.json` (avant le connecteur).
 * Heures converties en UTC (08h00 Réunion = 04h00Z).
 */
const VALEURS_ATTENDUES = Object.freeze({
  openMeteoForecast: Object.freeze({
    element: NOM_ZONE,
    creneauUtc: "2027-01-15T04:00:00.000Z",
    temperatureC: 24,
    uniteTemperature: "°C",
    pluieMm: 0,
    unitePluie: "mm",
    ventMoyenKmh: 10,
    uniteVent: "km/h",
    rafalesKmh: 16,
    ensoleillementS: 1800,
    uniteEnsoleillement: "s",
    /** Mesure facultative pour copie null. */
    mesureFacultative: "sunshine_duration" as const,
  }),
  openMeteoMarine: Object.freeze({
    element: NOM_SPOT,
    creneauUtc: "2027-01-15T04:00:00.000Z",
    houleM: 1.2,
    uniteHoule: "m",
    directionHouleDeg: 130,
    periodeHouleS: 9.0,
    hauteurMerM: 0.8,
    uniteHauteurMer: "m",
    mesureFacultative: "sea_level_height_msl" as const,
  }),
  meteoFranceVigilance: Object.freeze({
    element: NOM_ZONE,
    debutUtc: "2027-01-14T20:00:00.000Z",
    finUtc: "2027-01-15T20:00:00.000Z",
    niveau: "vert",
    colorId: 1,
    phenomene: "vent",
    /** Pas de mesure facultative nullable typique → skip copie null. */
    mesureFacultative: null,
  }),
});

type IdConnecteur = keyof typeof VALEURS_ATTENDUES;

type MetaConnecteur = {
  readonly idRegistre: IdConnecteur;
  readonly dossierFixture: string;
  readonly urls: readonly string[];
  readonly champObligatoire: string;
  readonly champNumerique: string;
  /** Retry-After documenté (HTTP) — n° 9 et 10 applicables. */
  readonly supporteRetryAfter: boolean;
  readonly aNombreObligatoire: boolean;
};

const CONNECTEURS_PREVUS: readonly MetaConnecteur[] = Object.freeze([
  Object.freeze({
    idRegistre: "openMeteoForecast" as const,
    dossierFixture: "open-meteo-forecast",
    urls: Object.freeze([`${URL_FORECAST}/v1/forecast`, `${URL_FORECAST}/*`]),
    champObligatoire: "hourly",
    champNumerique: "temperature_2m",
    supporteRetryAfter: true,
    aNombreObligatoire: true,
  }),
  Object.freeze({
    idRegistre: "openMeteoMarine" as const,
    dossierFixture: "open-meteo-marine",
    urls: Object.freeze([`${URL_MARINE}/v1/marine`, `${URL_MARINE}/*`]),
    champObligatoire: "hourly",
    champNumerique: "wave_height",
    supporteRetryAfter: true,
    aNombreObligatoire: true,
  }),
  Object.freeze({
    idRegistre: "meteoFranceVigilance" as const,
    dossierFixture: "meteo-france-vigilance",
    urls: Object.freeze([
      `${URL_VIGILANCE}/v1/vigilance/outremer`,
      `${URL_VIGILANCE}/*`,
    ]),
    champObligatoire: "periods",
    champNumerique: "color_id",
    supporteRetryAfter: true,
    aNombreObligatoire: true,
  }),
]);

type ModeMsw =
  | { kind: "normale" }
  | { kind: "normale_null" }
  | { kind: "status"; status: number; headers?: Record<string, string> }
  | { kind: "timeout" }
  | { kind: "coupure" }
  | { kind: "json_incomplet" }
  | { kind: "champ_absent" }
  | { kind: "nombre_texte" };

type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
  avancerMs: (ms: number) => void;
};

type ControleMsw = {
  mode: ModeMsw;
  meta: MetaConnecteur | null;
  compteurDemandes: number;
};

const controle: ControleMsw = {
  mode: { kind: "normale" },
  meta: null,
  compteurDemandes: 0,
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function creerHorlogePilotable(iso: string): HorlogePilotable {
  let instant = new Date(iso);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (v) => {
      instant = new Date(v);
    },
    avancerMs: (ms) => {
      instant = new Date(instant.getTime() + ms);
    },
  };
}

function lireJson(dossier: string, fichier: string): unknown {
  const chemin = join(RACINE_FIXTURES, dossier, fichier);
  return gelerProfond(JSON.parse(readFileSync(chemin, "utf8")) as unknown);
}

function cloneMutable(valeur: unknown): Record<string, unknown> {
  return JSON.parse(JSON.stringify(valeur)) as Record<string, unknown>;
}

function corpsSelonMode(meta: MetaConnecteur): unknown {
  const normale = lireJson(meta.dossierFixture, "reponse-normale.json");
  const mode = controle.mode;

  if (mode.kind === "normale") return normale;

  if (mode.kind === "normale_null") {
    const copie = cloneMutable(normale);
    const attendu = VALEURS_ATTENDUES[meta.idRegistre];
    const champ = attendu.mesureFacultative;
    if (champ && meta.idRegistre !== "meteoFranceVigilance") {
      const hourly = copie.hourly as Record<string, unknown>;
      const arr = hourly[champ] as unknown[];
      // Index du créneau 08h00 : forecast=3, marine=2.
      const idx = meta.idRegistre === "openMeteoForecast" ? 3 : 2;
      arr[idx] = null;
    }
    return gelerProfond(copie);
  }

  if (mode.kind === "json_incomplet") {
    return "{"; // corps tronqué, pas un JSON complet
  }

  if (mode.kind === "champ_absent") {
    const copie = cloneMutable(normale);
    delete copie[meta.champObligatoire];
    return gelerProfond(copie);
  }

  if (mode.kind === "nombre_texte") {
    const copie = cloneMutable(normale);
    if (meta.idRegistre === "meteoFranceVigilance") {
      const periods = copie.periods as Record<string, unknown>[];
      const tl = (periods[0]!.timelaps as Record<string, unknown>[])[0]!;
      tl[meta.champNumerique] = "un";
    } else {
      const hourly = copie.hourly as Record<string, unknown>;
      const arr = hourly[meta.champNumerique] as unknown[];
      arr[0] = "pas-un-nombre";
    }
    return gelerProfond(copie);
  }

  return normale;
}

async function repondrePourMeta(
  meta: MetaConnecteur,
): Promise<Response | undefined> {
  controle.compteurDemandes += 1;
  const mode = controle.mode;

  if (mode.kind === "timeout") {
    // Ne résout jamais dans le délai ; l'horloge / fake timers tranchent.
    await delay("infinite");
    return undefined;
  }

  if (mode.kind === "coupure") {
    return HttpResponse.error();
  }

  if (mode.kind === "status") {
    return HttpResponse.json(
      { erreur: `status ${mode.status}` },
      { status: mode.status, headers: mode.headers },
    );
  }

  if (mode.kind === "json_incomplet") {
    return new HttpResponse("{", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  return HttpResponse.json(
    corpsSelonMode(meta) as Parameters<typeof HttpResponse.json>[0],
  );
}

const gardeReseauMsw = setupServer(
  http.get(`${URL_FORECAST}/v1/forecast`, async () => {
    const meta = CONNECTEURS_PREVUS[0]!;
    return repondrePourMeta(meta);
  }),
  http.get(`${URL_FORECAST}/*`, async () => {
    return repondrePourMeta(CONNECTEURS_PREVUS[0]!);
  }),
  http.get(`${URL_MARINE}/v1/marine`, async () => {
    return repondrePourMeta(CONNECTEURS_PREVUS[1]!);
  }),
  http.get(`${URL_MARINE}/*`, async () => {
    return repondrePourMeta(CONNECTEURS_PREVUS[1]!);
  }),
  http.get(`${URL_VIGILANCE}/v1/vigilance/outremer`, async () => {
    return repondrePourMeta(CONNECTEURS_PREVUS[2]!);
  }),
  http.get(`${URL_VIGILANCE}/*`, async () => {
    return repondrePourMeta(CONNECTEURS_PREVUS[2]!);
  }),
);

function scenariosPour(meta: MetaConnecteur): ScenarioEchec[] {
  const communs: ScenarioEchec[] = [
    {
      n: 1,
      libelle: "erreur 500",
      resultat: "source_en_erreur",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 2,
      libelle: "erreur 503",
      resultat: "source_en_erreur",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 3,
      libelle: "délai dépassé",
      resultat: "delai_depasse",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 4,
      libelle: "connexion interrompue",
      resultat: "source_en_erreur",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 5,
      libelle: "JSON incomplet",
      resultat: "reponse_illisible",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 6,
      libelle: "champ obligatoire absent",
      resultat: "reponse_illisible",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 7,
      libelle: "valeur numérique texte",
      resultat: "reponse_illisible",
      repriseIso: null,
      applicable: meta.aNombreObligatoire,
      justificationSkip: meta.aNombreObligatoire
        ? undefined
        : "aucun nombre obligatoire dans le format de cette source",
    },
    {
      n: 8,
      libelle: "quota sans reprise",
      resultat: "quota_refuse",
      repriseIso: null,
      applicable: true,
    },
    {
      n: 9,
      libelle: "quota Retry-After 3600 s",
      resultat: "quota_refuse",
      repriseIso: REPRISE_09H,
      applicable: meta.supporteRetryAfter,
      justificationSkip: meta.supporteRetryAfter
        ? undefined
        : "heure de reprise absente du format documenté de la source",
    },
    {
      n: 10,
      libelle: "quota Retry-After date 11h30",
      resultat: "quota_refuse",
      repriseIso: REPRISE_1130,
      applicable: meta.supporteRetryAfter,
      justificationSkip: meta.supporteRetryAfter
        ? undefined
        : "heure de reprise absente du format documenté de la source",
    },
  ];
  return communs;
}

function appliquerScenario(scenario: ScenarioEchec): void {
  switch (scenario.n) {
    case 1:
      controle.mode = { kind: "status", status: 500 };
      break;
    case 2:
      controle.mode = { kind: "status", status: 503 };
      break;
    case 3:
      controle.mode = { kind: "timeout" };
      break;
    case 4:
      controle.mode = { kind: "coupure" };
      break;
    case 5:
      controle.mode = { kind: "json_incomplet" };
      break;
    case 6:
      controle.mode = { kind: "champ_absent" };
      break;
    case 7:
      controle.mode = { kind: "nombre_texte" };
      break;
    case 8:
      controle.mode = { kind: "status", status: 429 };
      break;
    case 9:
      controle.mode = {
        kind: "status",
        status: 429,
        headers: { "Retry-After": "3600" },
      };
      break;
    case 10:
      controle.mode = {
        kind: "status",
        status: 429,
        headers: {
          "Retry-After": "Thu, 15 Jan 2027 07:30:00 GMT",
        },
      };
      break;
    default:
      controle.mode = { kind: "normale" };
  }
}

function idsDepuisRegistre(registre: unknown): string[] {
  if (Array.isArray(registre)) {
    return registre
      .map((s) => {
        if (s && typeof s === "object") {
          const o = s as Record<string, unknown>;
          return enTexte(o.id ?? o.identifiant ?? o.code ?? "");
        }
        return String(s);
      })
      .filter((id) => id.length > 0);
  }
  if (registre && typeof registre === "object") {
    const o = registre as Record<string, unknown>;
    if (typeof o.lister === "function") {
      return idsDepuisRegistre((o.lister as () => unknown)());
    }
    if (Array.isArray(o.sources)) return idsDepuisRegistre(o.sources);
    return Object.keys(o);
  }
  return [];
}

function metaPourId(id: string): MetaConnecteur | undefined {
  const n = id.toLowerCase().replace(/[^a-z0-9]/g, "");
  return CONNECTEURS_PREVUS.find((m) => {
    const cible = m.idRegistre.toLowerCase().replace(/[^a-z0-9]/g, "");
    return (
      n === cible ||
      n.includes(cible) ||
      (cible.includes("forecast") && n.includes("forecast")) ||
      (cible.includes("marine") && n.includes("marine")) ||
      (cible.includes("vigilance") && n.includes("vigilance"))
    );
  });
}

function creerConnecteur(
  meta: MetaConnecteur,
  horloge: Horloge,
): SourceExterne {
  const httpJson = creerHttpJson({
    horloge,
    delaiMaxMs: DELAI_MAX_MS,
  });

  if (meta.idRegistre === "openMeteoForecast") {
    return creerOpenMeteoForecastProvider({
      httpJson,
      horloge,
      baseUrl: URL_FORECAST,
    });
  }
  if (meta.idRegistre === "openMeteoMarine") {
    return creerOpenMeteoMarineProvider({
      httpJson,
      horloge,
      baseUrl: URL_MARINE,
    });
  }
  return creerMeteoFranceVigilanceProvider({
    httpJson,
    horloge,
    baseUrl: URL_VIGILANCE,
    cleApi: CLE_VIGILANCE_TEST,
  });
}

async function collecter(
  source: SourceExterne,
  meta: MetaConnecteur,
): Promise<unknown> {
  const secteur =
    meta.idRegistre === "openMeteoMarine"
      ? {
          type: "spot",
          id: ID_SPOT,
          nom: NOM_SPOT,
          latitude: LAT,
          longitude: LON,
        }
      : {
          type: "zone",
          id: ID_ZONE,
          nom: NOM_ZONE,
          latitude: LAT,
          longitude: LON,
        };

  if (typeof source.collecter === "function") {
    return source.collecter(
      secteur as unknown as Parameters<typeof source.collecter>[0],
    );
  }
  if (typeof (source as { fetch?: unknown }).fetch === "function") {
    return (
      source as unknown as { fetch: (s: unknown) => Promise<unknown> }
    ).fetch(secteur);
  }
  throw new Error(`connecteur ${meta.idRegistre} : pas de méthode collecter`);
}

function commeObjet(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return null;
}

function texteSerre(v: unknown): string {
  return JSON.stringify(v ?? null);
}

function typeEchecDe(resultat: unknown): TypeEchec | null {
  const o = commeObjet(resultat);
  if (!o) {
    // Exception typée ?
    return null;
  }
  const code = enTexte(
    o.code ?? o.type ?? o.kind ?? o.statut ?? o.echec ?? "",
  ).toLowerCase();
  const t = texteSerre(o).toLowerCase();

  if (
    code.includes("quota") ||
    t.includes("quota_refuse") ||
    t.includes('"quota"')
  ) {
    return "quota_refuse";
  }
  if (
    code.includes("delai") ||
    code.includes("timeout") ||
    t.includes("delai_depasse") ||
    t.includes("timeout")
  ) {
    return "delai_depasse";
  }
  if (
    code.includes("illisible") ||
    code.includes("parse") ||
    t.includes("reponse_illisible") ||
    t.includes("illisible")
  ) {
    return "reponse_illisible";
  }
  if (
    code.includes("erreur") ||
    code.includes("error") ||
    code.includes("panne") ||
    t.includes("source_en_erreur")
  ) {
    return "source_en_erreur";
  }
  return null;
}

function estEchec(resultat: unknown): boolean {
  return typeEchecDe(resultat) !== null || resultat instanceof Error;
}

function extraireEchec(
  resultat: unknown,
  erreur: unknown,
): {
  type: TypeEchec | null;
  corps: unknown;
} {
  if (erreur !== undefined && erreur !== null) {
    const depuisErr = typeEchecDe(erreur);
    if (depuisErr) return { type: depuisErr, corps: erreur };
    if (erreur instanceof Error) {
      const t = erreur.message.toLowerCase();
      if (/timeout|délai|delai/.test(t)) {
        return { type: "delai_depasse", corps: erreur };
      }
      if (/illisible|json|parse/.test(t)) {
        return { type: "reponse_illisible", corps: erreur };
      }
      if (/quota|429/.test(t)) {
        return { type: "quota_refuse", corps: erreur };
      }
      return { type: "source_en_erreur", corps: erreur };
    }
  }
  return { type: typeEchecDe(resultat), corps: resultat };
}

function assertPasDeValeurNiDate(corps: unknown, ctx: string): void {
  const t = texteSerre(corps).toLowerCase();
  // Pas de valeur métier inventée (0, ancienne température, houle…).
  expect(
    /"temperaturec"\s*:\s*-?\d|"houlem"\s*:\s*-?\d|"niveau"\s*:\s*"vert"/.test(
      t,
    ),
    `${ctx} : aucune valeur métier`,
  ).toBe(false);
  expect(
    /"datemiseajour"\s*:\s*"[^"]+"|"datemaj"\s*:\s*"[^"]+"/.test(t) &&
      !/"datemiseajour"\s*:\s*null/.test(t),
    `${ctx} : aucune date de mise à jour`,
  ).toBe(false);
}

function heureRepriseDe(corps: unknown): string | null {
  const o = commeObjet(corps);
  if (!o) return null;
  const candidats = [
    o.heureReprise,
    o.repriseA,
    o.retryAfter,
    o.repriseIso,
    (o.quota as { reprise?: unknown } | undefined)?.reprise,
  ];
  for (const c of candidats) {
    if (typeof c === "string" && c.trim()) return c;
    if (c instanceof Date) return c.toISOString();
  }
  return null;
}

/**
 * Mesure du créneau qui commence à l'instant UTC donné.
 *
 * @param resultat - Résultat du connecteur.
 * @param debutUtc - Début du créneau (préfixe ISO UTC).
 * @param champ - Mesure lue.
 * @returns La valeur, `null` si absente, `undefined` sans ce créneau.
 */
function mesureDuCreneau(
  resultat: unknown,
  debutUtc: string,
  champ: string,
): unknown {
  if (resultat === null || typeof resultat !== "object") {
    return undefined;
  }
  const o = resultat as Record<string, unknown>;
  if (typeof o.creneauUtc === "string" && o.creneauUtc.startsWith(debutUtc)) {
    return o[champ];
  }
  for (const enfant of Object.values(o)) {
    const v = mesureDuCreneau(enfant, debutUtc, champ);
    if (v !== undefined) {
      return v;
    }
  }
  return undefined;
}

function assertSuccesNormal(
  resultat: unknown,
  meta: MetaConnecteur,
  options?: { mesureAbsente?: string },
): void {
  expect(estEchec(resultat), `${meta.idRegistre} succès`).toBe(false);
  const t = texteSerre(resultat);
  const attendu = VALEURS_ATTENDUES[meta.idRegistre];

  expect(
    t.includes(attendu.element) || t.includes(ID_ZONE) || t.includes(ID_SPOT),
  ).toBe(true);

  if (meta.idRegistre === "openMeteoForecast") {
    const a = VALEURS_ATTENDUES.openMeteoForecast;
    expect(t).toMatch(/24/);
    expect(t).toMatch(/°C|celsius|temperature/i);
    expect(t).toMatch(/km\/h|vent/i);
    expect(t).toMatch(/mm/);
    // Heure en UTC (04:00Z), pas 08:00 locale seule sans indication.
    expect(t).toMatch(/2027-01-15T04:00|04:00:00\.000Z|T04:00/);
    expect(t.includes(String(a.rafalesKmh))).toBe(true);
    if (options?.mesureAbsente === "sunshine_duration") {
      expect(
        /ensoleillement|sunshine/.test(t.toLowerCase()) &&
          (/absent|null|indisponible|manquante/.test(t.toLowerCase()) ||
            /"ensoleillements"\s*:\s*null|"sunshine"\s*:\s*null/.test(
              t.toLowerCase(),
            )),
        "ensoleillement absent signalé (pas 0 inventé)",
      ).toBe(true);
      // Seul le créneau de 08h00 (04h00 UTC) a perdu sa mesure : les 0 des
      // heures de nuit sont de vraies valeurs de la réponse.
      expect(
        mesureDuCreneau(resultat, "2027-01-15T04:00", "ensoleillementS"),
        "pas de 0 de remplacement",
      ).toBeNull();
    } else {
      expect(t.includes(String(a.ensoleillementS))).toBe(true);
    }
  }

  if (meta.idRegistre === "openMeteoMarine") {
    const a = VALEURS_ATTENDUES.openMeteoMarine;
    expect(t).toMatch(/1[,.]2/);
    expect(t).toMatch(/\bm\b|houle|wave/i);
    expect(t).toMatch(/2027-01-15T04:00|04:00:00\.000Z|T04:00/);
    expect(t.includes(String(a.periodeHouleS)) || t.includes("9")).toBe(true);
    if (options?.mesureAbsente === "sea_level_height_msl") {
      expect(
        /hauteur|sea_level|mar[eé]e/.test(t.toLowerCase()) &&
          (/absent|null|indisponible|manquante|estimation/.test(
            t.toLowerCase(),
          ) ||
            /"hauteurmerm"\s*:\s*null/.test(t.toLowerCase())),
        "hauteur mer absente signalée",
      ).toBe(true);
      // Créneau neutralisé de 08h00 (04h00 UTC) : null, jamais 0 ; les
      // autres hauteurs (0,4 m…) sont de vraies valeurs.
      expect(
        mesureDuCreneau(resultat, "2027-01-15T04:00", "hauteurMerM"),
        "pas de 0 de remplacement",
      ).toBeNull();
    }
  }

  if (meta.idRegistre === "meteoFranceVigilance") {
    const a = VALEURS_ATTENDUES.meteoFranceVigilance;
    expect(t.toLowerCase()).toMatch(/vert|color_id.:1|niveau.:.?1|vigilance/);
    expect(t.toLowerCase()).toMatch(/vent/);
    // Bornes période en UTC (00h00 +04 → 20h00Z veille / jour).
    expect(t).toMatch(/2027-01-14T20:00|20:00:00\.000Z|T20:00/);
    void a;
  }
}

describe("CASE-METEO-45 — réponses et erreurs de chaque connecteur", () => {
  beforeAll(() => {
    gardeReseauMsw.listen({
      onUnhandledRequest(request, print) {
        try {
          const { hostname } = new URL(request.url);
          if (hostname === "127.0.0.1" || hostname === "localhost") {
            return;
          }
        } catch {
          /* print.error */
        }
        print.error();
      },
    });
  });

  afterAll(() => {
    gardeReseauMsw.close();
  });

  afterEach(() => {
    controle.mode = { kind: "normale" };
    controle.meta = null;
    controle.compteurDemandes = 0;
    vi.useRealTimers();
  });

  it("test_CASE_METEO_45_reponses_et_erreurs_de_chaque_connecteur", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const horlogeRegistre = creerHorlogePilotable(INSTANT);
    const deps = creerDependancesTest({
      horloge: horlogeRegistre,
      adaptateursHttpReels: true,
      // Les trois connecteurs de l'ADR-005, vigilances comprises.
      vigilancesMeteoFrance: true,
    });
    const ids = idsDepuisRegistre(
      (deps as { registreSources?: unknown }).registreSources,
    );
    expect(ids.length, "N ≥ 3").toBeGreaterThanOrEqual(3);

    const metas: MetaConnecteur[] = [];
    for (const id of ids) {
      const meta = metaPourId(id);
      expect(meta, `connecteur « ${id} » sans scénario / fixture`).toBeTruthy();
      expect(() =>
        lireJson(meta!.dossierFixture, "reponse-normale.json"),
      ).not.toThrow();
      metas.push(meta!);
    }
    expect(metas.length).toBe(ids.length);

    for (const meta of metas) {
      controle.meta = meta;
      const scenarios = scenariosPour(meta);
      const communs = scenarios.filter(
        (s) => s.applicable && [1, 2, 3, 4, 5, 6, 8].includes(s.n),
      );
      expect(communs.length, `${meta.idRegistre} : 7 échecs communs`).toBe(7);

      const horloge = creerHorlogePilotable(INSTANT);
      const source = creerConnecteur(meta, horloge);

      // ── Réponse normale ──────────────────────────────────────────
      controle.mode = { kind: "normale" };
      controle.compteurDemandes = 0;
      const ok = await collecter(source, meta);
      expect(controle.compteurDemandes, "1 demande").toBe(1);
      assertSuccesNormal(ok, meta);

      // Copie avec mesure facultative null (si le format le permet).
      const mesure = VALEURS_ATTENDUES[meta.idRegistre].mesureFacultative;
      if (mesure) {
        controle.mode = { kind: "normale_null" };
        controle.compteurDemandes = 0;
        const okNull = await collecter(source, meta);
        expect(controle.compteurDemandes).toBe(1);
        assertSuccesNormal(okNull, meta, { mesureAbsente: mesure });
      }

      // ── Dix échecs (ou sous-ensemble justifié) ───────────────────
      for (const scenario of scenarios) {
        if (!scenario.applicable) {
          expect(
            scenario.justificationSkip,
            `n° ${scenario.n} skip justifié`,
          ).toBeTruthy();
          continue;
        }

        appliquerScenario(scenario);
        controle.compteurDemandes = 0;
        horloge.fixer(INSTANT);

        let resultat: unknown;
        let erreur: unknown;
        if (scenario.n === 3) {
          // Délai max 5 s simulé : fake timers + horloge injectée.
          vi.useFakeTimers({ shouldAdvanceTime: false });
          const promesse = collecter(source, meta).then(
            (r) => {
              resultat = r;
            },
            (e: unknown) => {
              erreur = e;
            },
          );
          await vi.advanceTimersByTimeAsync(DELAI_MAX_MS);
          horloge.avancerMs(DELAI_MAX_MS);
          await promesse;
          vi.useRealTimers();
        } else {
          try {
            resultat = await collecter(source, meta);
          } catch (e) {
            erreur = e;
          }
        }

        expect(
          controle.compteurDemandes,
          `${meta.idRegistre} n° ${scenario.n} : 1 demande`,
        ).toBe(1);

        const { type, corps } = extraireEchec(resultat, erreur);
        expect(
          type,
          `${meta.idRegistre} n° ${scenario.n} (${scenario.libelle}) → ${scenario.resultat}`,
        ).toBe(scenario.resultat);

        // Types d'échec distincts (pas de confusion).
        const typesDistincts = new Set(
          scenarios.filter((s) => s.applicable).map((s) => s.resultat),
        );
        expect(typesDistincts.size).toBeGreaterThanOrEqual(4);

        assertPasDeValeurNiDate(corps, `${meta.idRegistre} n° ${scenario.n}`);

        const reprise = heureRepriseDe(corps);
        if (scenario.repriseIso === null) {
          expect(
            reprise,
            `${meta.idRegistre} n° ${scenario.n} : pas de reprise inventée`,
          ).toBeFalsy();
        } else if (scenario.n === 9) {
          expect(reprise).toBeTruthy();
          expect(
            reprise!.includes("09:00") ||
              reprise!.includes("05:00") ||
              reprise === REPRISE_09H ||
              reprise === REPRISE_09H_UTC,
            `n° 9 reprise 09h00 (UTC 05h00)`,
          ).toBe(true);
        } else if (scenario.n === 10) {
          expect(reprise).toBeTruthy();
          expect(
            reprise!.includes("11:30") ||
              reprise!.includes("07:30") ||
              reprise === REPRISE_1130 ||
              reprise === REPRISE_1130_UTC,
            `n° 10 reprise 11h30 (UTC 07h30)`,
          ).toBe(true);
        }

        // L'échec n'arrête pas l'application : nouvel essai réussi ensuite.
        controle.mode = { kind: "normale" };
        controle.compteurDemandes = 0;
        horloge.fixer(INSTANT);
        const apres = await collecter(source, meta);
        expect(controle.compteurDemandes).toBe(1);
        assertSuccesNormal(apres, meta);
        // Pas l'ancienne valeur d'un échec (déjà sans valeur) — succès franc.
        expect(estEchec(apres)).toBe(false);
      }
    }
  });
});
