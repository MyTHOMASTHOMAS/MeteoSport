/**
 * CASE-ARCH-37 — Respect effectif d'un plafond de quota en exécution
 * (persistance compteur + 2ᵉ redémarrage + signalement SPEC-METEO-06 / R-07)
 * (SPEC-ARCH-11 AC-3, REQ-102, Contrainte 3, ADR-003, ADR-005, ADR-011 §2 bis).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière avec CASE-ARCH-19 : ici persistance multi-redémarrage +
 * signalement API ; pas le seul scénario « plafond config → creerApplication ».
 * Hors portée : licences → CASE-ARCH-36 ; démo parcours → CASE-ARCH-35.
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002)
 * - `creerServiceCollecteMeteo` ← `server/src/services/meteo/weather-collection.service.ts`
 *   (SRV-SVC-021) via point d'entrée services/meteo
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001)
 * - `AppConfig` ← types config validée
 * - compteur quotas ← `server/src/libs/db/source-quota.repository.ts` (SRV-LIB-014)
 *   / port `weather-repository.types.ts` (SRV-TYP-006)
 * - prévisions API ← `GET /api/meteo/zones/:id/previsions` (SRV-CTL-006)
 * - schéma indisponibilités ← `shared/src/schemas/weather.schema.ts` (SHD-SCH-008)
 * - Open-Meteo Forecast ← SRV-LIB-019 (adaptateur derrière msw)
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

/** Instant fixe — même jour pour les 2 redémarrages (Horloge, ADR-011 pt 6). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Plafond configuré (Données CASE : 1 appel / jour). */
const QUOTA_MAX = 1;

/** Source observée (ADR-005 / Open-Meteo Forecast, SRV-LIB-019). */
const SOURCE_OBSERVEE = "openMeteoForecast";
/** Code catalogue (`source.code_source`) : clé de `compteur_appels`. */
const CODE_SOURCE_OBSERVEE = "open-meteo-forecast";

/** Zone sollicitée pour collecte + lecture API. */
/**
 * Zone du découpage `server/data/weather-zones.geojson` : la route des
 * prévisions répond 404 pour une zone absente du découpage configuré.
 */
const ZONE_COLLECTE = "Z-NORD-BAS";

/** URL Open-Meteo Forecast interceptée (msw). */
const URL_OPEN_METEO_FORECAST = "https://api.open-meteo.com";

/**
 * Compte de session pour route authentifiée (harnais d'intégration,
 * même approche que CASE-ARCH-13 — hors Données métier du CASE).
 */
const COMPTE_TEST = Object.freeze({
  identifiant: "arch37.quota@exemple.re",
  motDePasse: "Sentier-2026",
});

/**
 * Motifs d'indisponibilité sectorielle (SPEC-METEO-06 / R-07) —
 * pas de valeur inventée.
 */
const MOTIFS_INDISPONIBILITE = Object.freeze([
  /indisponible/i,
  /source\s+(indisponible|coupée|inaccessible)/i,
  /quota/i,
  /non\s+disponible/i,
  /périm/i,
]);

/** Résultat attendu calculé à la main (CASE-ARCH-37). */
const RESULTAT_ATTENDU = Object.freeze({
  requetesHttpApresPlafond: 0,
  compteurMinApres2eRedemarrage: QUOTA_MAX,
  valeursMeteoInventees: 0,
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

/** Compteur HTTP sortants observés via msw (Résultat attendu). */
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
 * Sollicite SRV-SVC-021 (collecte) — ne simule pas la garde de quota.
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

/**
 * Pré-insère les sources externes attendues dans `source` (FK de `compteur_appels`).
 */
async function preparerSourcesReferentiel(accesBdd: AccesBdd): Promise<void> {
  const sources: ReadonlyArray<readonly [string, string, string]> = [
    [SOURCE_OBSERVEE, "Open-Meteo", "Prévisions horaires"],
    ["openMeteoMarine", "Open-Meteo", "Données marines"],
    ["meteoFranceVigilance", "Météo-France", "Vigilances officielles"],
    ["open-meteo-forecast", "Open-Meteo", "Prévisions horaires"],
    ["open-meteo-marine", "Open-Meteo", "Données marines"],
    ["meteo-france-vigilance", "Météo-France", "Vigilances officielles"],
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
}

/**
 * Lecture du compteur quotidien persisté (SRV-LIB-014 / SRV-TYP-006)
 * sur db-test — ne fabrique pas la valeur métier.
 */
async function lireCompteurQuotaQuotidien(
  accesBdd: AccesBdd,
  source: string,
  jourIso: string,
): Promise<number> {
  const jour = jourIso.slice(0, 10);
  const brut = await accesBdd.query(
    `SELECT nombre AS c
       FROM compteur_appels
      WHERE source = $1 AND jour = $2::date`,
    [source, jour],
  );
  const lignes = Array.isArray(brut)
    ? brut
    : estEnregistrement(brut) && Array.isArray(brut.rows)
      ? brut.rows
      : [];
  const premiere: unknown = lignes[0];
  if (estEnregistrement(premiere) && typeof premiere.c === "number") {
    return premiere.c;
  }
  if (
    estEnregistrement(premiere) &&
    typeof premiere.c === "string" &&
    premiere.c.trim() !== ""
  ) {
    return Number(premiere.c);
  }

  throw new Error(
    `Compteur quotidien introuvable pour source=${source} jour=${jour} (SRV-LIB-014)`,
  );
}

/**
 * Compte les valeurs météo numériques inventées dans une réponse d'indisponibilité
 * (R-07 : pas d'extrapolation).
 */
function compterValeursInventees(corps: unknown): number {
  if (!estEnregistrement(corps)) {
    return 0;
  }

  const texte = JSON.stringify(corps);
  const signaleIndisponibilite = MOTIFS_INDISPONIBILITE.some((m) =>
    m.test(texte),
  );

  // Données en cache datées : autorisées si horodatage / fraîcheur présents.
  const aCacheDate =
    /mise[_ ]?a[_ ]?jour|updatedAt|dateProducteur|recu[_ ]?le|freshness/i.test(
      texte,
    );

  if (signaleIndisponibilite && !aCacheDate) {
    const numeriquesSuspects = [
      ...texte.matchAll(
        /"(?:temperature|precipitation|wind_speed|rafales|pluie|temp)[^"]*"\s*:\s*(-?\d+(?:\.\d+)?)/gi,
      ),
    ];
    return numeriquesSuspects.length;
  }

  if (signaleIndisponibilite || aCacheDate) {
    return 0;
  }

  // Ni message d'indisponibilité ni cache daté alors que le quota bloque :
  // toute valeur numérique météo est traitée comme inventée.
  const numeriques = [
    ...texte.matchAll(
      /"(?:temperature|precipitation|wind_speed|rafales|pluie|temp)[^"]*"\s*:\s*(-?\d+(?:\.\d+)?)/gi,
    ),
  ];
  return numeriques.length;
}

describe("CASE-ARCH-37 — quota runtime persisté après 2ᵉ redémarrage", () => {
  let horloge: Horloge;
  let configAvecPlafond: AppConfig;
  let accesBdd: AccesBdd;
  let fermerServeur: (() => Promise<void>) | undefined;

  beforeAll(() => {
    gardeReseauMsw.listen({
      onUnhandledRequest(request, print) {
        try {
          const { hostname } = new URL(request.url);
          if (hostname === "127.0.0.1" || hostname === "localhost") {
            return;
          }
        } catch {
          // laisser print.error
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
    configAvecPlafond = configAvecQuotaMax(
      dependancesBase.configValidee,
      QUOTA_MAX,
    );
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
    // Une seule réinit en début de scénario — pas entre les redémarrages.
    await reinitialiserBaseTest(accesBdd);
    await preparerSourcesReferentiel(accesBdd);
  });

  afterEach(() => {
    gardeReseauMsw.resetHandlers();
  });

  it("test_CASE_ARCH_37_runtime_quota_cap_persisted_after_restart", async () => {
    // Étant donné — limite 1 appel/jour + source interceptée par msw
    expect(
      (
        configAvecPlafond as unknown as {
          quotas: Record<string, { quotaMax: number }>;
        }
      ).quotas[SOURCE_OBSERVEE]!.quotaMax,
    ).toBe(QUOTA_MAX);

    const dependances1 = creerDependancesTest({
      horloge,
      configValidee: configAvecPlafond,
      adaptateursHttpReels: true,
      accesBdd,
    }) as unknown as DependancesApplication;

    const http1 = await demarrerHttp(dependances1);
    fermerServeur = http1.fermer;

    const client1 = creerClientTest(http1.adresse);
    const sante = await client1.fetch("/api/sante", { method: "GET" });
    expect(sante.status).toBeLessThan(500);

    // Quand — première collecte consomme le quota (1 / 1)
    compteurHttpSortants = 0;
    await solliciterCollecte(dependances1);
    expect(compteurHttpSortants, "1er appel consomme le plafond").toBe(
      QUOTA_MAX,
    );

    const compteurApresCollecte = await lireCompteurQuotaQuotidien(
      accesBdd,
      CODE_SOURCE_OBSERVEE,
      INSTANT_FIXE,
    );
    expect(compteurApresCollecte).toBeGreaterThanOrEqual(QUOTA_MAX);

    // Collecte suivante avant redémarrage : 0 HTTP sortant
    const httpAvantRedemarrages = compteurHttpSortants;
    await solliciterCollecte(dependances1);
    expect(compteurHttpSortants - httpAvantRedemarrages).toBe(
      RESULTAT_ATTENDU.requetesHttpApresPlafond,
    );

    await fermerServeur();
    fermerServeur = undefined;
    // Pas de TRUNCATE ici : le compteur doit survivre (Données CASE).

    // --- 1er redémarrage le même jour (Horloge figée) ---
    const dependances2 = creerDependancesTest({
      horloge,
      configValidee: configAvecPlafond,
      adaptateursHttpReels: true,
      accesBdd,
    }) as unknown as DependancesApplication;

    const http2 = await demarrerHttp(dependances2);
    fermerServeur = http2.fermer;

    const compteurApres1erRedemarrage = await lireCompteurQuotaQuotidien(
      accesBdd,
      CODE_SOURCE_OBSERVEE,
      INSTANT_FIXE,
    );
    expect(
      compteurApres1erRedemarrage,
      "compteur relu après 1er redémarrage",
    ).toBeGreaterThanOrEqual(RESULTAT_ATTENDU.compteurMinApres2eRedemarrage);

    compteurHttpSortants = 0;
    await solliciterCollecte(dependances2);
    expect(
      compteurHttpSortants,
      "aucun HTTP sortant après 1er redémarrage (garde quota)",
    ).toBe(RESULTAT_ATTENDU.requetesHttpApresPlafond);

    await fermerServeur();
    fermerServeur = undefined;

    // --- 2ᵉ redémarrage le même jour ---
    const dependances3 = creerDependancesTest({
      horloge,
      configValidee: configAvecPlafond,
      adaptateursHttpReels: true,
      accesBdd,
    }) as unknown as DependancesApplication;

    const http3 = await demarrerHttp(dependances3);
    fermerServeur = http3.fermer;

    const compteurApres2eRedemarrage = await lireCompteurQuotaQuotidien(
      accesBdd,
      CODE_SOURCE_OBSERVEE,
      INSTANT_FIXE,
    );
    expect(
      compteurApres2eRedemarrage,
      "compteur quotidien ≥ plafond après 2ᵉ redémarrage (db-test)",
    ).toBeGreaterThanOrEqual(RESULTAT_ATTENDU.compteurMinApres2eRedemarrage);

    compteurHttpSortants = 0;
    await solliciterCollecte(dependances3);
    await solliciterCollecte(dependances3);
    expect(
      compteurHttpSortants,
      "0 requête HTTP sortante post-2ᵉ redémarrage (msw)",
    ).toBe(RESULTAT_ATTENDU.requetesHttpApresPlafond);

    // Et — réponse API conforme SPEC-METEO-06 / R-07 (pas de valeur inventée)
    const client3 = creerClientTest(http3.adresse);
    const inscription = await client3.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          identifiant: COMPTE_TEST.identifiant,
          motDePasse: COMPTE_TEST.motDePasse,
          attestationAge: true,
          acceptationCgu: true,
          consentement: true,
          classementSports: Object.freeze(["trail", "peche"]),
        }),
      ),
    });
    expect(inscription.status).toBeLessThan(500);

    const connexion = await client3.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          identifiant: COMPTE_TEST.identifiant,
          motDePasse: COMPTE_TEST.motDePasse,
        }),
      ),
    });
    expect(connexion.status).toBeLessThan(500);

    const reponsePrevisions = await client3.fetch(
      `/api/meteo/zones/${encodeURIComponent(ZONE_COLLECTE)}/previsions`,
      { method: "GET" },
    );
    expect(reponsePrevisions.status).toBeLessThan(500);

    const corps = await reponsePrevisions.json();
    const texteCorps = JSON.stringify(corps);
    const signaleOuCache =
      MOTIFS_INDISPONIBILITE.some((m) => m.test(texteCorps)) ||
      /mise[_ ]?a[_ ]?jour|updatedAt|dateProducteur|freshness/i.test(
        texteCorps,
      );
    expect(
      signaleOuCache,
      "corps API : cache daté ou message SPEC-METEO-06 / R-07",
    ).toBe(true);

    const inventees = compterValeursInventees(corps);
    expect(
      inventees,
      "valeurs météo inventées après blocage quota (R-07)",
    ).toBe(RESULTAT_ATTENDU.valeursMeteoInventees);

    // Fiche manuelle Docker (hors db-test) : complément ADR-011 §2 bis —
    // non automatisée ici (comme CASE-GPX-18).
  });
});
