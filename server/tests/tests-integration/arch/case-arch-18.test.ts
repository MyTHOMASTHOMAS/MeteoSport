/**
 * CASE-ARCH-18 — Signalement non bloquant au démarrage des spots ou critères
 * désignant une zone météo retirée (SPEC-ARCH-05 AC-3, REQ-108, SPEC-METEO-02,
 * ADR-003, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md`)
 * - `chargerConfigurationDemarrage` ←
 *   `server/src/services/config/startup-config.service.ts` (SRV-SVC-001,
 *   `signature-server-services.md`) — signalement via `SRV-DOM-018`
 *   `zone-reference.engine.ts` (`signature-server-domain.md`)
 * - Port `LecteurDonneesDemarrage` ← `server/src/types/file-store.types.ts`
 *   (SRV-TYP-013, `signature-server-fondations.md`)
 * - Port `Journaliseur` ← `server/src/types/logger.types.ts` (SRV-TYP-002) ;
 *   impl. prod `SRV-LIB-003` (`signature-server-libs.md`)
 * - GeoJSON découpage ← SRV-CFG-003 (`signature-server-config.md`) ;
 *   référentiels spots/critères ← SRV-LIB-011
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001)
 * Helpers hors inventaire (ADR-011) : `creerClientTest`,
 * `creerDependancesTest`, `reinitialiserBaseTest` ← `server/tests/helpers/`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { creerApplication } from "../../../src/app.js";
import { chargerConfigurationDemarrage } from "../../../src/services/config/startup-config.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { Journaliseur } from "../../../src/types/logger.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6, TZ=UTC). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Zone retirée du découpage (Données CASE — littéral). */
const ZONE_RETIREE = "zone-cirque-sud";

/** Zone restante dans le GeoJSON valide (découpage sans la zone retirée). */
const ZONE_RESTANTE = "zone-cirque-nord";

/**
 * Identifiants des 2 références orphelines (Données : 1 spot + 1 critère).
 * Insérés en base `db-test` avant démarrage ; doivent apparaître dans le journal.
 */
const ID_SPOT_ORPHELIN = "spot-peche-cirque-sud-arch18";
const ID_CRITERE_ORPHELIN = "critere-pilote-cirque-sud-arch18";

/** Résultat attendu calculé à la main (CASE-ARCH-18). */
const RESULTAT_ATTENDU = Object.freeze({
  demarrageReussiNonBloquant: true,
  elementsSignalesDansJournal: 2,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<unknown>;
};

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

type ResultatDemarrage =
  | { ok: true; config?: unknown; signalements?: unknown }
  | { ok: false; motif: string }
  | unknown;

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function extraireMotif(erreur: unknown): string {
  if (typeof erreur === "string") {
    return erreur;
  }
  if (erreur instanceof Error) {
    return erreur.message;
  }
  if (estEnregistrement(erreur) && typeof erreur.motif === "string") {
    return erreur.motif;
  }
  if (estEnregistrement(erreur) && typeof erreur.message === "string") {
    return erreur.message;
  }
  return String(erreur);
}

type PolygoneGeoJson = {
  type: "Polygon";
  coordinates: number[][][];
};

type FeatureZoneGeoJson = {
  type: "Feature";
  id: string;
  properties: Record<string, unknown>;
  geometry: PolygoneGeoJson;
};

type FeatureCollectionGeoJson = {
  type: "FeatureCollection";
  features: FeatureZoneGeoJson[];
};

function polygoneCarre(
  xMin: number,
  yMin: number,
  xMax: number,
  yMax: number,
): PolygoneGeoJson {
  return {
    type: "Polygon",
    coordinates: [
      [
        [xMin, yMin],
        [xMax, yMin],
        [xMax, yMax],
        [xMin, yMax],
        [xMin, yMin],
      ],
    ],
  };
}

function featureZone(
  identifiant: string,
  geometry: PolygoneGeoJson,
): FeatureZoneGeoJson {
  return {
    type: "Feature",
    id: identifiant,
    properties: Object.freeze({
      identifiant,
      nom: identifiant,
      type: "commune",
    }),
    geometry,
  };
}

/** GeoJSON valide **sans** `zone-cirque-sud` (Données CASE). */
function decoupageSansZoneRetiree(): FeatureCollectionGeoJson {
  return {
    type: "FeatureCollection",
    features: [
      featureZone(ZONE_RESTANTE, polygoneCarre(55.2, -21.2, 55.35, -21.05)),
    ],
  };
}

function creerLecteurDemarrage(
  decoupageGeoJson: FeatureCollectionGeoJson,
): LecteurDonneesDemarrage {
  const geojson = structuredClone(decoupageGeoJson);
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-arch18-valide-pour-tests",
    COOKIE_SECURE: "false",
    LOG_LEVEL: "info",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_MODEL: "stub",
    IA_ACTIVE: "false",
    METEO_FRANCE_API_KEY: "stub-mf",
    CHEMIN_DECOUPAGE_METEO: "server/data/weather-zones.geojson",
  });

  return {
    lireEnvironnementBrut: () => ({ ...env }),
    lireFichierTexte: async (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return JSON.stringify(geojson);
      }
      return "{}";
    },
    lireFichierJson: async (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return structuredClone(geojson);
      }
      return {};
    },
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

/**
 * Journaliseur mémoire (port SRV-TYP-002) — canal vérifié Données CASE
 * (flux pino ADR-004 / ADR-011).
 */
function creerJournaliseurMemoire(journal: EntreeJournal[]): Journaliseur {
  const enregistrer =
    (niveau: string) =>
    (
      champsOuMessage: unknown,
      messageEventuel?: string,
      ...reste: unknown[]
    ): void => {
      let champs: Record<string, unknown> = {};
      let message = "";
      if (typeof champsOuMessage === "string") {
        message = champsOuMessage;
      } else if (estEnregistrement(champsOuMessage)) {
        champs = { ...champsOuMessage };
        message =
          typeof messageEventuel === "string"
            ? messageEventuel
            : typeof champs.msg === "string"
              ? champs.msg
              : typeof champs.message === "string"
                ? champs.message
                : "";
      } else if (typeof messageEventuel === "string") {
        message = messageEventuel;
      }
      const texteBrut = [
        message,
        JSON.stringify(champs),
        ...reste.map((v) => String(v)),
      ].join(" ");
      journal.push({ niveau, message, champs, texteBrut });
    };

  return {
    fatal: enregistrer("fatal"),
    error: enregistrer("error"),
    warn: enregistrer("warn"),
    info: enregistrer("info"),
    debug: enregistrer("debug"),
    trace: enregistrer("trace"),
    child: () => creerJournaliseurMemoire(journal),
  } as Journaliseur;
}

async function tenterChargementConfiguration(options: {
  lecteur: LecteurDonneesDemarrage;
  accesBdd: AccesBdd;
  journaliseur: Journaliseur;
}): Promise<{ accepte: boolean; motif: string }> {
  try {
    const resultat = (await chargerConfigurationDemarrage({
      lecteurDonnees: options.lecteur,
      accesBdd: options.accesBdd,
      journaliseur: options.journaliseur,
    })) as ResultatDemarrage;

    if (
      estEnregistrement(resultat) &&
      "ok" in resultat &&
      resultat.ok === false
    ) {
      return { accepte: false, motif: extraireMotif(resultat) };
    }
    return { accepte: true, motif: "" };
  } catch (erreur: unknown) {
    return { accepte: false, motif: extraireMotif(erreur) };
  }
}

function journalMentionneIdentifiant(
  journal: readonly EntreeJournal[],
  identifiant: string,
): boolean {
  return journal.some((entree) => {
    if (entree.texteBrut.includes(identifiant)) {
      return true;
    }
    const serialise = JSON.stringify(entree.champs);
    return serialise.includes(identifiant);
  });
}

function compterElementsOrphelinsSignales(
  journal: readonly EntreeJournal[],
): number {
  const spot = journalMentionneIdentifiant(journal, ID_SPOT_ORPHELIN);
  const critere = journalMentionneIdentifiant(journal, ID_CRITERE_ORPHELIN);
  return Number(spot) + Number(critere);
}

/**
 * Insère en `db-test` le spot et le critère pilote référençant la zone retirée
 * (référentiels SRV-LIB-011 / critères de sécurité panel pilote).
 */
async function insererReferencesOrphelines(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO spots (id, nom, zone_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET zone_id = EXCLUDED.zone_id`,
    [ID_SPOT_ORPHELIN, "Spot pêche Cirque Sud ARCH-18", ZONE_RETIREE],
  );

  await accesBdd.query(
    `INSERT INTO criteres_securite_sentiers (id, zone_id, sentier_pilote)
     VALUES ($1, $2, TRUE)
     ON CONFLICT (id) DO UPDATE SET zone_id = EXCLUDED.zone_id`,
    [ID_CRITERE_ORPHELIN, ZONE_RETIREE],
  );
}

describe("CASE-ARCH-18 — signalement non bloquant zone météo retirée", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let adresse: string;
  let fermerServeur: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd as AccesBdd;
  });

  beforeEach(async () => {
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined;
    }
    await reinitialiserBaseTest(accesBdd);
  });

  afterAll(async () => {
    if (fermerServeur) {
      await fermerServeur();
    }
  });

  it("test_CASE_ARCH_18_orphaned_zone_startup_warning", async () => {
    // Étant donné — 1 spot + 1 critère pilote référençant zone-cirque-sud
    await insererReferencesOrphelines(accesBdd);

    const journal: EntreeJournal[] = [];
    const journaliseur = creerJournaliseurMemoire(journal);
    const lecteur = creerLecteurDemarrage(decoupageSansZoneRetiree());

    // Quand — démarrage avec GeoJSON ne contenant plus zone-cirque-sud
    const demarrage = await tenterChargementConfiguration({
      lecteur,
      accesBdd,
      journaliseur,
    });

    // Alors — démarrage réussi sans exception bloquante
    expect(demarrage.accepte).toBe(true);
    expect(demarrage.motif).toBe("");

    // Serveur prêt et sain (Résultat attendu : non bloquant)
    const dependances = (await creerDependancesTest({
      horloge,
      journaliseur,
    })) as Record<string, unknown>;
    dependances.accesBdd = accesBdd;
    dependances.journaliseur = journaliseur;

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

    const client = creerClientTest(adresse);
    const sante = await client.fetch("/api/sante", { method: "GET" });
    expect(sante.status).toBeLessThan(500);
    expect(sante.status).toBe(200);

    // Et — journal structuré liste explicitement spot + critère orphelins
    //     référençant zone-cirque-sud (canal pino mémoire, Données CASE)
    expect(journal.length).toBeGreaterThan(0);
    expect(journalMentionneIdentifiant(journal, ZONE_RETIREE)).toBe(true);
    expect(journalMentionneIdentifiant(journal, ID_SPOT_ORPHELIN)).toBe(true);
    expect(journalMentionneIdentifiant(journal, ID_CRITERE_ORPHELIN)).toBe(
      true,
    );

    const elementsSignales = compterElementsOrphelinsSignales(journal);
    expect(elementsSignales).toBe(
      RESULTAT_ATTENDU.elementsSignalesDansJournal,
    );

    expect(demarrage.accepte).toBe(
      RESULTAT_ATTENDU.demarrageReussiNonBloquant,
    );
  });
});
