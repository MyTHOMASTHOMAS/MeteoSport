/**
 * CASE-ARCH-13 — Découplage par injection de dépendances (server/src/types/)
 * et substituabilité des connecteurs en test (SPEC-ARCH-04 AC-1, ADR-011 pt 2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` → `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md` ; pas `routes/app.routes.ts` du libellé CASE)
 * - ports N0 → `server/src/types/*` (SRV-TYP-001..014,
 *   `signature-server-fondations.md`) : Horloge, journaliseur, accesBdd,
 *   registreSources (weather-source), transportCourriel, clientIA,
 *   validateurXsdGpx, configValidee
 * Helpers hors inventaire (ADR-011) : `creerClientTest`, `creerDependancesTest`,
 * `reinitialiserBaseTest` sous `server/tests/helpers/`.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { setupServer } from "msw/node";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/**
 * 8 ports obligatoires injectés via `creerApplication(dependances)`
 * (Données CASE / ADR-011 point 2). Identifiants sans diacritique pour le code ;
 * `configValidee` ≡ `configValidée` du CASE.
 */
const PORTS_OBLIGATOIRES = Object.freeze([
  "horloge",
  "configValidee",
  "registreSources",
  "transportCourriel",
  "journaliseur",
  "clientIA",
  "validateurXsdGpx",
  "accesBdd",
] as const);

type NomPortObligatoire = (typeof PORTS_OBLIGATOIRES)[number];

/**
 * Endpoints obligatoires exercés (minimum Données CASE).
 * Chemins METEO / GPX / AUTH alignés sur la matrice
 * `signature-server-controllers.md` §4.1 ; `/api/sante` exigé par le CASE
 * et ADR-006 (sonde absente de l'inventaire signatures à ce jour).
 */
const ENDPOINTS_OBLIGATOIRES = Object.freeze({
  sante: Object.freeze({ methode: "GET", chemin: "/api/sante" }),
  auth: Object.freeze({ methode: "POST", chemin: "/api/auth/connexion" }),
  meteo: Object.freeze({
    methode: "GET",
    chemin: "/api/meteo/zones/ZONE-TEST-ARCH-13/previsions",
  }),
  gpx: Object.freeze({ methode: "POST", chemin: "/api/gpx/validation" }),
});

const COMPTE_TEST = Object.freeze({
  identifiant: "arch13.ioc@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Résultat attendu calculé à la main (CASE-ARCH-13). */
const RESULTAT_ATTENDU = Object.freeze({
  appelsReseauExternesReels: 0,
  portsSubstituesObserves: 8,
  contournementsEnvHorsLibs: 0,
});

type CompteurPort = { appels: number };

type DependancesApplication = Record<NomPortObligatoire, unknown> & {
  accesBdd: {
    query: (texte: string, valeurs?: readonly unknown[]) => Promise<unknown>;
  };
};

/**
 * Instrumente un port : tout accès (lecture de propriété ou appel de méthode)
 * incrémente le compteur (observation « consommé » du CASE).
 * Couvre aussi `configValidee` (objet de données figées SRV-TYP-014, sans méthodes).
 */
function instrumenterPort<T extends object>(
  port: T,
  compteur: CompteurPort,
): T {
  // Copie non gelée : un Proxy sur un port Object.freeze doit renvoyer la
  // valeur exacte de chaque propriété (invariant), donc sans enveloppe.
  return new Proxy(
    { ...port },
    {
      get(cible, prop, receveur) {
        compteur.appels += 1;
        const valeur = Reflect.get(cible, prop, receveur);
        if (typeof valeur === "function") {
          return (...args: unknown[]) => {
            compteur.appels += 1;
            return (valeur as (...a: unknown[]) => unknown).apply(cible, args);
          };
        }
        return valeur;
      },
    },
  );
}

function compterPortsObserves(
  compteurs: Record<NomPortObligatoire, CompteurPort>,
): number {
  return PORTS_OBLIGATOIRES.filter((nom) => compteurs[nom].appels > 0).length;
}

/**
 * Garde réseau MSW : toute requête sortante imprévue → erreur
 * (`onUnhandledRequest: 'error'`, Données CASE).
 * Les appels vers le serveur Express local (127.0.0.1 / localhost) sont
 * contournés — sinon la garde rejette aussi le `fetch` de test (faux négatif).
 */
const gardeReseauMsw = setupServer();

function estUrlServeurLocal(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === "127.0.0.1" || hostname === "localhost";
  } catch {
    return false;
  }
}

describe("CASE-ARCH-13 — inversion de contrôle et doubles de test", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let dependancesInstrumentees: DependancesApplication;
  let compteurs: Record<NomPortObligatoire, CompteurPort>;
  let horloge: Horloge;
  let accesEnvPendantEndpoints: number;
  let requetesExternesNonStubbees: number;
  let envOriginal: NodeJS.ProcessEnv;

  beforeAll(async () => {
    requetesExternesNonStubbees = 0;
    gardeReseauMsw.listen({
      onUnhandledRequest(request, print) {
        if (estUrlServeurLocal(request.url)) {
          return;
        }
        requetesExternesNonStubbees += 1;
        print.error();
      },
    });

    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };

    const dependancesBase = creerDependancesTest({
      horloge,
    }) as DependancesApplication;

    for (const nom of PORTS_OBLIGATOIRES) {
      expect(
        dependancesBase[nom],
        `port obligatoire manquant dans le jeu de doubles : ${nom}`,
      ).toBeDefined();
    }

    compteurs = {} as Record<NomPortObligatoire, CompteurPort>;
    const instrumentees = {} as Record<NomPortObligatoire, unknown>;
    for (const nom of PORTS_OBLIGATOIRES) {
      compteurs[nom] = { appels: 0 };
      const port = dependancesBase[nom];
      instrumentees[nom] =
        port !== null && typeof port === "object"
          ? instrumenterPort(port, compteurs[nom])
          : port;
    }

    dependancesInstrumentees = {
      ...dependancesBase,
      ...instrumentees,
    } as DependancesApplication;

    const application = creerApplication(
      dependancesInstrumentees as unknown as Parameters<
        typeof creerApplication
      >[0],
    );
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
    gardeReseauMsw.close();
  });

  beforeEach(async () => {
    for (const nom of PORTS_OBLIGATOIRES) {
      compteurs[nom].appels = 0;
    }
    accesEnvPendantEndpoints = 0;
    requetesExternesNonStubbees = 0;
    await reinitialiserBaseTest(dependancesInstrumentees.accesBdd);
  });

  afterEach(() => {
    gardeReseauMsw.resetHandlers();
  });

  function demarrerSurveillanceEnv(): void {
    envOriginal = process.env;
    accesEnvPendantEndpoints = 0;
    process.env = new Proxy(envOriginal, {
      get(cible, prop, receveur) {
        accesEnvPendantEndpoints += 1;
        return Reflect.get(cible, prop, receveur) as unknown;
      },
      set(cible, prop, valeur, receveur) {
        accesEnvPendantEndpoints += 1;
        return Reflect.set(cible, prop, valeur, receveur);
      },
    });
  }

  function arreterSurveillanceEnv(): void {
    process.env = envOriginal;
  }

  async function preparerCompteConnectable(
    client: ReturnType<typeof creerClientTest>,
  ): Promise<void> {
    // Préparation hors assertions métier CASE (permet POST /api/auth/connexion).
    await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_TEST.identifiant,
        motDePasse: COMPTE_TEST.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
  }

  it("test_CASE_ARCH_13_dependency_inversion_and_test_doubles", async () => {
    // Échec si un port obligatoire est omis à l'injection (revue CASE).
    for (const nomOmis of PORTS_OBLIGATOIRES) {
      const incomplet = { ...dependancesInstrumentees } as Record<
        string,
        unknown
      >;
      delete incomplet[nomOmis];
      expect(() =>
        creerApplication(
          incomplet as unknown as Parameters<typeof creerApplication>[0],
        ),
      ).toThrow();
    }

    const client = creerClientTest(adresse);
    await preparerCompteConnectable(creerClientTest(adresse));

    demarrerSurveillanceEnv();
    try {
      // 1) GET /api/sante
      await client.fetch(ENDPOINTS_OBLIGATOIRES.sante.chemin, {
        method: ENDPOINTS_OBLIGATOIRES.sante.methode,
      });

      // 2) POST /api/auth/connexion (session)
      await client.fetch(ENDPOINTS_OBLIGATOIRES.auth.chemin, {
        method: ENDPOINTS_OBLIGATOIRES.auth.methode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifiant: COMPTE_TEST.identifiant,
          motDePasse: COMPTE_TEST.motDePasse,
        }),
      });

      // 3) Route métier METEO
      await client.fetch(ENDPOINTS_OBLIGATOIRES.meteo.chemin, {
        method: ENDPOINTS_OBLIGATOIRES.meteo.methode,
      });

      // 4) Route validation/génération GPX
      await client.fetch(ENDPOINTS_OBLIGATOIRES.gpx.chemin, {
        method: ENDPOINTS_OBLIGATOIRES.gpx.methode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          typeSortie: "aller-simple",
          allerRetour: false,
        }),
      });
    } finally {
      arreterSurveillanceEnv();
    }

    // Résultat attendu — 0 appel Internet réel (garde MSW).
    expect(requetesExternesNonStubbees).toBe(
      RESULTAT_ATTENDU.appelsReseauExternesReels,
    );

    // Résultat attendu — 8 / 8 ports substitués et observés (spy/compteur).
    const portsObserves = compterPortsObserves(compteurs);
    expect(portsObserves).toBe(RESULTAT_ATTENDU.portsSubstituesObserves);
    for (const nom of PORTS_OBLIGATOIRES) {
      expect(
        compteurs[nom].appels,
        `port ignoré (non consommé) : ${nom}`,
      ).toBeGreaterThan(0);
    }

    // Résultat attendu — 0 accès process.env hors Composition Root / libs/
    // pendant l'exercice des endpoints (config déjà injectée).
    expect(accesEnvPendantEndpoints).toBe(
      RESULTAT_ATTENDU.contournementsEnvHorsLibs,
    );
  });
});
