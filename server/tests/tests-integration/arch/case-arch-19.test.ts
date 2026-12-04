/**
 * CASE-ARCH-19 — Effet sans recompilation d'une limite de quota externalisée
 * après réinstanciation (SPEC-ARCH-05 AC-4, REQ-102, ADR-003, ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : pas de persistance multi-redémarrage ni UI SPEC-METEO-06
 * (→ CASE-ARCH-37).
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md`)
 * - `creerServiceCollecteMeteo` ←
 *   `server/src/services/meteo/weather-collection.service.ts` (SRV-SVC-021,
 *   `signature-server-services.md`) — contrôle quota avant appel
 * - Adaptateur HTTP observé ← `SRV-LIB-019` open-meteo-forecast.provider
 *   + `SRV-LIB-018` http-json (`signature-server-libs.md`) ; compteur
 *   `SRV-LIB-014` source-quota.repository
 * - `AppConfig` / `configValidee` ← `server/src/types/app-config.types.ts`
 *   (SRV-TYP-014) ; plafonds techniques dans config (ADR-003 hors UI admin)
 * - Ports sources ← `SRV-TYP-008` weather-source.types
 *   (`signature-server-fondations.md`)
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001)
 * Helpers hors inventaire (ADR-011) : `creerClientTest`,
 * `creerDependancesTest`, `reinitialiserBaseTest` ← `server/tests/helpers/`
 * Observation réseau : `msw` (ADR-011 §8).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { creerApplication } from "../../../src/app.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import type { AppConfig } from "../../../src/types/app-config.types.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6, TZ=UTC). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Données CASE — plafonds techniques successifs. */
const QUOTA_MAX_INITIAL = 3;
const QUOTA_MAX_APRES = 1;

/**
 * Source technique observée (Open-Meteo Forecast, ADR-005).
 * Clé alignée sur `quotas.<source>.plafond_jour` (ADR-005) / `quotaMax` (CASE).
 */
const SOURCE_OBSERVEE = "openMeteoForecast";

/** Zone de collecte pour solliciter l'adaptateur derrière msw. */
const ZONE_COLLECTE = "ZONE-ARCH19-QUOTA";

/** URL Open-Meteo Forecast interceptée (ADR-005 / SRV-LIB-019). */
const URL_OPEN_METEO_FORECAST = "https://api.open-meteo.com";

/** Résultat attendu calculé à la main (CASE-ARCH-19). */
const RESULTAT_ATTENDU = Object.freeze({
  appelsHttpApresPremierSousQuota1: 0,
});

type DependancesApplication = {
  horloge: Horloge;
  configValidee: AppConfig;
  registreSources: unknown;
  transportCourriel: unknown;
  journaliseur: unknown;
  clientIA: unknown;
  validateurXsdGpx: unknown;
  accesBdd: AccesBdd;
  [cle: string]: unknown;
};

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return (
    typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
  );
}

/**
 * Injecte `quotaMax` / `plafond_jour` dans la config technique figée
 * (paramètres techniques hors UI admin, ADR-003 / SPEC-ARCH-05 AC-4).
 */
function configAvecQuotaMax(
  configBase: AppConfig,
  quotaMax: number,
): AppConfig {
  const clone = structuredClone(configBase) as unknown as Record<
    string,
    unknown
  >;
  const quotasExistants = estEnregistrement(clone.quotas)
    ? { ...clone.quotas }
    : {};
  const sourceExistante = estEnregistrement(quotasExistants[SOURCE_OBSERVEE])
    ? { ...quotasExistants[SOURCE_OBSERVEE] }
    : {};

  quotasExistants[SOURCE_OBSERVEE] = Object.freeze({
    ...sourceExistante,
    quotaMax,
    plafond_jour: quotaMax,
  });
  clone.quotas = Object.freeze(quotasExistants);

  return Object.freeze(clone) as unknown as AppConfig;
}

/** Compteur HTTP sortants observés via msw (Données CASE). */
let compteurHttpSortants = 0;

const gardeReseauMsw = setupServer(
  http.get(`${URL_OPEN_METEO_FORECAST}/v1/forecast`, () => {
    compteurHttpSortants += 1;
    return HttpResponse.json(
      Object.freeze({
        latitude: -21.1,
        longitude: 55.3,
        hourly: Object.freeze({
          time: Object.freeze([INSTANT_FIXE]),
          precipitation: Object.freeze([0]),
          temperature_2m: Object.freeze([24]),
          wind_speed_10m: Object.freeze([5]),
          wind_direction_10m: Object.freeze([90]),
          wind_gusts_10m: Object.freeze([8]),
        }),
      }),
    );
  }),
  http.get(`${URL_OPEN_METEO_FORECAST}/*`, () => {
    compteurHttpSortants += 1;
    return HttpResponse.json(Object.freeze({ ok: true }));
  }),
);

async function demarrerHttp(
  dependances: DependancesApplication,
): Promise<{ adresse: string; fermer: () => Promise<void>; serveur: Server }> {
  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;
  return {
    adresse: `http://127.0.0.1:${port}`,
    serveur,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      }),
  };
}

/**
 * Sollicite le connecteur via le service de collecte (SRV-SVC-021) :
 * contrôle du quota avant appel HTTP réel (adaptateur derrière msw).
 * Ne simule pas la garde de quota elle-même.
 */
async function solliciterCollecte(
  dependances: DependancesApplication,
): Promise<void> {
  const service = creerServiceCollecteMeteo({
    horloge: dependances.horloge,
    configValidee: dependances.configValidee,
    registreSources: dependances.registreSources as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["registreSources"],
    accesBdd: dependances.accesBdd,
    journaliseur: dependances.journaliseur as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["journaliseur"],
  });

  if (typeof service.collecterMaintenant === "function") {
    await service.collecterMaintenant();
    return;
  }
  if (typeof service.collecter === "function") {
    await service.collecter();
    return;
  }
  if (typeof service.collecterZone === "function") {
    await service.collecterZone(ZONE_COLLECTE);
    return;
  }
  if (typeof service.collecterSource === "function") {
    await service.collecterSource(SOURCE_OBSERVEE, ZONE_COLLECTE);
    return;
  }

  throw new Error(
    "Service de collecte météo : aucune méthode de sollicitation exposée",
  );
}

describe("CASE-ARCH-19 — plafond de quota technique après creerApplication", () => {
  let horloge: Horloge;
  let configBase: AppConfig;
  let accesBdd: AccesBdd;
  let fermerServeur: (() => Promise<void>) | undefined;

  beforeAll(() => {
    /**
     * Garde réseau : erreur sur toute requête sortante imprévue, sauf le
     * serveur Express local (sinon le `fetch` de test vers 127.0.0.1 est rejeté).
     */
    gardeReseauMsw.listen({
      onUnhandledRequest(request, print) {
        try {
          const { hostname } = new URL(request.url);
          if (hostname === "127.0.0.1" || hostname === "localhost") {
            return;
          }
        } catch {
          // URL non parseable → laisser print.error
        }
        print.error();
      },
    });
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependancesBase = creerDependancesTest({
      horloge,
      adaptateursHttpReels: true,
    }) as unknown as DependancesApplication;
    configBase = dependancesBase.configValidee;
    accesBdd = dependancesBase.accesBdd;
  });

  afterAll(async () => {
    if (fermerServeur) {
      await fermerServeur();
    }
    gardeReseauMsw.close();
  });

  beforeEach(async () => {
    compteurHttpSortants = 0;
    gardeReseauMsw.resetHandlers();
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined;
    }
    await reinitialiserBaseTest(accesBdd);
  });

  afterEach(() => {
    gardeReseauMsw.resetHandlers();
  });

  it("test_CASE_ARCH_19_externalized_quota_limit_effect", async () => {
    // Étant donné — config technique initiale quotaMax = 3 (Données)
    const configInitiale = configAvecQuotaMax(configBase, QUOTA_MAX_INITIAL);
    expect(
      (
        configInitiale as unknown as {
          quotas: Record<string, { quotaMax: number }>;
        }
      ).quotas[SOURCE_OBSERVEE]!.quotaMax,
    ).toBe(QUOTA_MAX_INITIAL);

    const dependancesInitiales = creerDependancesTest({
      horloge,
      configValidee: configInitiale,
      adaptateursHttpReels: true,
    }) as unknown as DependancesApplication;

    const httpInitial = await demarrerHttp(dependancesInitiales);
    fermerServeur = httpInitial.fermer;

    // Smoke : instance vivante
    const clientInitial = creerClientTest(httpInitial.adresse);
    const santeInitiale = await clientInitial.fetch("/api/sante", {
      method: "GET",
    });
    expect(santeInitiale.status).toBeLessThan(500);

    // Baseline sous quotaMax = 3 : au moins 2 appels HTTP sortants doivent
    // passer (échoue si un plafond codé en dur à 1 ignore la config technique).
    compteurHttpSortants = 0;
    await solliciterCollecte(dependancesInitiales);
    await solliciterCollecte(dependancesInitiales);
    expect(
      compteurHttpSortants,
      "sous quotaMax=3, au moins 2 appels HTTP doivent être émis",
    ).toBeGreaterThanOrEqual(2);
    expect(compteurHttpSortants).toBeLessThanOrEqual(QUOTA_MAX_INITIAL);

    await fermerServeur();
    fermerServeur = undefined;

    // Quand — nouveau plafond quotaMax = 1 + réinstanciation creerApplication
    compteurHttpSortants = 0;
    await reinitialiserBaseTest(accesBdd);

    const configApres = configAvecQuotaMax(configBase, QUOTA_MAX_APRES);
    expect(
      (
        configApres as unknown as {
          quotas: Record<string, { quotaMax: number }>;
        }
      ).quotas[SOURCE_OBSERVEE]!.quotaMax,
    ).toBe(QUOTA_MAX_APRES);
    expect(configApres).not.toEqual(configInitiale);

    const dependancesApres = creerDependancesTest({
      horloge,
      configValidee: configApres,
      adaptateursHttpReels: true,
    }) as unknown as DependancesApplication;

    const httpApres = await demarrerHttp(dependancesApres);
    fermerServeur = httpApres.fermer;

    // Premier appel externe consommé sous quotaMax = 1
    await solliciterCollecte(dependancesApres);
    const httpApresPremierAppel = compteurHttpSortants;
    expect(httpApresPremierAppel).toBe(1);

    // Sollicitations suivantes : aucun appel HTTP au-delà de 1
    await solliciterCollecte(dependancesApres);
    await solliciterCollecte(dependancesApres);

    const appelsHttpApresLePremier =
      compteurHttpSortants - httpApresPremierAppel;

    // Alors — 0 appel HTTP sortant après le 1er (Résultat attendu)
    expect(appelsHttpApresLePremier).toBe(
      RESULTAT_ATTENDU.appelsHttpApresPremierSousQuota1,
    );
    expect(compteurHttpSortants).toBe(QUOTA_MAX_APRES);

    // Comportement changé sans recompilation : le même connecteur respecte
    // le nouveau plafond injecté via configValidee après creerApplication.
    expect(
      (
        dependancesApres.configValidee as unknown as {
          quotas: Record<string, { quotaMax: number }>;
        }
      ).quotas[SOURCE_OBSERVEE]!.quotaMax,
    ).toBe(QUOTA_MAX_APRES);
  });
});
