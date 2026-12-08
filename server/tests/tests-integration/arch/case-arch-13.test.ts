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

import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type {
  ClientIaLocale,
  DemandeReformulation,
} from "../../../src/types/explanation-ai.types.js";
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

/**
 * Requêtes ajoutées pour que chaque port consommé à la requête le soit
 * réellement : courriel (réinitialisation), IA (explication d'une recherche
 * trail, IA active) et XSD (génération du fichier GPX au téléchargement).
 */
const ENDPOINTS_COMPLEMENTAIRES = Object.freeze({
  reinitialisation: Object.freeze({
    methode: "POST",
    chemin: "/api/auth/reinitialisation",
  }),
  recherche: Object.freeze({ methode: "POST", chemin: "/api/trail/recherche" }),
  telechargement: Object.freeze({
    methode: "GET",
    chemin: "/api/gpx/telechargement",
  }),
});

/**
 * Ports lus une seule fois par la Composition Root (ADR-011 pt 2) : la
 * configuration validée et le registre des sources n'ont aucun usage par
 * requête ; leur consommation s'observe pendant `creerApplication`.
 */
const PORTS_LUS_A_LA_COMPOSITION: ReadonlySet<NomPortObligatoire> = new Set([
  "configValidee",
  "registreSources",
]);

/** Mini-référentiel : un sentier S1 de A vers B, ouvert, météo connue. */
const ID_S1 = "0a13a13a-0000-4000-8000-000000000001";
const ID_J_A = "0a13a13a-0000-4000-8000-0000000000a1";
const ID_J_B = "0a13a13a-0000-4000-8000-0000000000b1";
const ZONE_SECTEUR = "arch13-zone-secteur";
const SOURCE_METEO = "open-meteo-forecast";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const PT_A = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_B = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const HEURE_DEPART = "2027-01-15T10:00:00.000+04:00";
const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T10:00:00.000+04:00",
  "2027-01-15T11:00:00.000+04:00",
  "2027-01-15T12:00:00.000+04:00",
]);
const GEOJSON_EMPRISE_REUNION = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.2, -21.4],
        [55.85, -21.4],
        [55.85, -20.85],
        [55.2, -20.85],
        [55.2, -21.4],
      ],
    ],
  ],
});

/** Double de l'IA locale : renvoie le texte type, fidèle aux faits. */
const CLIENT_IA_SIMULE: ClientIaLocale = Object.freeze({
  reformuler: (demande: DemandeReformulation): Promise<string> =>
    Promise.resolve(demande.texteType),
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
  let appelsComposition: Record<NomPortObligatoire, number>;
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

    const dependancesBase = {
      ...creerDependancesTest({ horloge, iaActive: true }),
      clientIA: CLIENT_IA_SIMULE,
    } as DependancesApplication;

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
    appelsComposition = Object.fromEntries(
      PORTS_OBLIGATOIRES.map((nom) => [nom, compteurs[nom].appels]),
    ) as Record<NomPortObligatoire, number>;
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

  /**
   * Accès imputable au code applicatif hors `libs/` : le premier cadre de pile
   * situé sous `server/src/` n'est pas dans `server/src/libs/`. Les lectures
   * des bibliothèques tierces (ex. variables `PG*` du pilote `pg` à
   * l'ouverture d'une connexion du pool) ne relèvent pas du CASE.
   */
  function estAccesHorsLibs(): boolean {
    const cadres = (new Error().stack ?? "")
      .split("\n")
      .map((ligne) => ligne.replaceAll("\\", "/"));
    const premierApplicatif = cadres.find(
      (ligne) =>
        ligne.includes("/server/src/") && !ligne.includes("/node_modules/"),
    );
    return (
      premierApplicatif !== undefined &&
      !premierApplicatif.includes("/server/src/libs/")
    );
  }

  function demarrerSurveillanceEnv(): void {
    envOriginal = process.env;
    accesEnvPendantEndpoints = 0;
    process.env = new Proxy(envOriginal, {
      get(cible, prop, receveur) {
        if (estAccesHorsLibs()) {
          accesEnvPendantEndpoints += 1;
        }
        return Reflect.get(cible, prop, receveur) as unknown;
      },
      set(cible, prop, valeur, receveur) {
        if (estAccesHorsLibs()) {
          accesEnvPendantEndpoints += 1;
        }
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

  function ligneZ(
    points: readonly { lon: number; lat: number; alt: number }[],
  ): string {
    return JSON.stringify({
      type: "LineString",
      coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
    });
  }

  /** Données minimales pour qu'une recherche trail aboutisse et s'évalue. */
  async function preparerReferentiel(): Promise<void> {
    const { accesBdd } = dependancesInstrumentees;
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ($1, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', NULL, 'CC BY 4.0', 'Source test'),
         ($2, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_METEO, SOURCE_ETATS_SENTIERS],
    );
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur ARCH 13', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', 0, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'vent', 10, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO NOTHING`,
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_FIXE],
      );
    }
    const basePluieMs =
      Math.floor(Date.parse(INSTANT_FIXE) / 3_600_000) * 3_600_000;
    for (let h = 1; h <= 48; h += 1) {
      const creneau = new Date(basePluieMs - h * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO NOTHING`,
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_FIXE],
      );
    }
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'S1', $2::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, INSTANT_FIXE],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ligneZ([PT_A, PT_B])],
    );
    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_J_A,
        PT_A.lon,
        PT_A.lat,
        PT_A.alt,
        ID_J_B,
        PT_B.lon,
        PT_B.lat,
        PT_B.alt,
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3)
       ON CONFLICT DO NOTHING`,
      [ID_J_A, ID_J_B, ID_S1],
    );
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO NOTHING`,
      [ID_S1, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_FIXE],
    );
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
    await preparerReferentiel();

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

      // 4) Recherche trail (IA active : explication reformulée par clientIA)
      const recherche = await client.fetch(
        ENDPOINTS_COMPLEMENTAIRES.recherche.chemin,
        {
          method: ENDPOINTS_COMPLEMENTAIRES.recherche.methode,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            depart: { latitude: PT_A.lat, longitude: PT_A.lon },
            arrivee: { latitude: PT_B.lat, longitude: PT_B.lon },
            heureDepart: HEURE_DEPART,
            heureModifiee: false,
            typeSortie: "aller_simple",
            deniveleAccepte: 1500,
          }),
        },
      );
      expect(recherche.status, "recherche trail").toBe(200);

      // 5) Route validation GPX du trajet choisi, puis génération du fichier
      const validation = await client.fetch(ENDPOINTS_OBLIGATOIRES.gpx.chemin, {
        method: ENDPOINTS_OBLIGATOIRES.gpx.methode,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "trajet_choisi" }),
      });
      expect(validation.status, "validation GPX").toBe(200);
      const telechargement = await client.fetch(
        ENDPOINTS_COMPLEMENTAIRES.telechargement.chemin,
        { method: ENDPOINTS_COMPLEMENTAIRES.telechargement.methode },
      );
      expect(telechargement.status, "téléchargement GPX").toBe(200);

      // 6) Réinitialisation du mot de passe (courriel via transportCourriel)
      const reinitialisation = await client.fetch(
        ENDPOINTS_COMPLEMENTAIRES.reinitialisation.chemin,
        {
          method: ENDPOINTS_COMPLEMENTAIRES.reinitialisation.methode,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ identifiant: COMPTE_TEST.identifiant }),
        },
      );
      expect(reinitialisation.status, "réinitialisation").toBeLessThan(300);
    } finally {
      arreterSurveillanceEnv();
    }

    // Résultat attendu — 0 appel Internet réel (garde MSW).
    expect(requetesExternesNonStubbees).toBe(
      RESULTAT_ATTENDU.appelsReseauExternesReels,
    );

    // Résultat attendu — 8 / 8 ports substitués et observés (spy/compteur) :
    // pendant les endpoints, ou pendant creerApplication pour les ports que
    // seule la Composition Root lit.
    const consommations = Object.fromEntries(
      PORTS_OBLIGATOIRES.map((nom) => [
        nom,
        PORTS_LUS_A_LA_COMPOSITION.has(nom)
          ? appelsComposition[nom]
          : compteurs[nom].appels,
      ]),
    ) as Record<NomPortObligatoire, number>;
    const portsObserves = PORTS_OBLIGATOIRES.filter(
      (nom) => consommations[nom] > 0,
    ).length;
    expect(portsObserves).toBe(RESULTAT_ATTENDU.portsSubstituesObserves);
    for (const nom of PORTS_OBLIGATOIRES) {
      expect(
        consommations[nom],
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
