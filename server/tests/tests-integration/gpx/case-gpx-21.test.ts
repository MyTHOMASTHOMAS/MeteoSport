/**
 * CASE-GPX-21 — Session expirée : aucun fichier, tracé validé perdu
 * (SPEC-GPX-02 AC-10, R-16, SPEC-AUTH-02, ADR-010 pt 2, ADR-011 pts 2, 6).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : deux `creerClientTest` (appareils A et B) pour
 * Julien ; durée d'inactivité lue dans les paramètres ; expiration via
 * colonne `expire` + `vi.setSystemTime` (ADR-011 §6), sans attente réelle.
 * Hors portée : expiration à la validation (`CASE-AUTH-14`), UI connexion
 * (`CASE-AUTH-74`), perte à la déconnexion volontaire (ADR-010 pt 2).
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js` (signature-server-src.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - Routes GPX `POST /api/gpx/validation`, `GET /api/gpx/telechargement`
 *   ← SRV-CTL-009 ; `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - Tracé validé rangé en session uniquement (SRV-TYP-015, ADR-010 pt 2)
 * - Constantes SHD-CST-004 ; helpers ADR-011 + `alignerExpirationSessions`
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
  vi,
} from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { alignerExpirationSessions } from "../../helpers/aligner-expiration-sessions.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Dernière activité A et B — validation (Données CASE, La Réunion). */
const INSTANT_VALIDATION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Durée d'inactivité fixée par les paramètres du test (7 jours). */
const DUREE_INACTIVITE_JOURS = 7;
const MINUTE_MS = 60_000;
const JOUR_MS = 24 * 60 * MINUTE_MS;

const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_TELECHARGEMENT = "/api/gpx/telechargement";

const ID_S1 = "gpx21-sentier-s1";
const ID_S2 = "gpx21-sentier-s2";
const ID_J_POSSESSION = "gpx21-jonction-la-possession";
const ID_J_J1 = "gpx21-jonction-j1";
const ID_J_MAFATE = "gpx21-jonction-mafate";

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
  ecrire?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
  definir?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
};

type ReponseTelechargement = {
  readonly statut: number;
  readonly texte: string;
};

function geoJsonLineString(
  points: readonly { readonly lon: number; readonly lat: number }[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  });
}

function lireIssueValidation(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  if (typeof e.issue === "string") {
    return e.issue;
  }
  if (typeof e.statut === "string") {
    return e.statut;
  }
  return undefined;
}

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return t.includes("<gpx") || t.includes("<trk") || t.includes("<?xml");
}

function inviteReconnecter(texte: string): boolean {
  return /reconnect|se\s+connecter|session\s+expir/i.test(texte);
}

function inviteValiderTrace(texte: string): boolean {
  return /valid(er|ation).*trac[eé]|trac[eé].*valid/i.test(texte);
}

async function lireDureeInactiviteMs(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  dependances: Record<string, unknown>,
): Promise<number> {
  const cles = Object.freeze([
    "duree_inactivite_session_jours",
    "session.duree_inactivite_jours",
    "auth.duree_inactivite_jours",
    "session.maxAge_jours",
    "duree_inactivite_session_ms",
    "session.duree_inactivite_ms",
  ]);

  const candidats: unknown[] = [
    dependances.dureeInactiviteSessionMs,
    dependances.dureeInactiviteSessionJours,
    (dependances.configSession as { dureeInactiviteJours?: unknown } | undefined)
      ?.dureeInactiviteJours,
    (dependances.configSession as { maxAgeMs?: unknown } | undefined)?.maxAgeMs,
  ];

  if (serviceParametres) {
    const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
    if (lecteur) {
      for (const cle of cles) {
        candidats.push(await lecteur.call(serviceParametres, cle));
      }
    }
  }

  for (const cle of cles) {
    try {
      const resultat = await accesBdd.query(
        `SELECT valeur FROM parametres WHERE cle = $1 OR code = $1 OR nom = $1 LIMIT 1`,
        [cle],
      );
      candidats.push(resultat.rows[0]?.valeur);
    } catch {
      // table absente en phase rouge : on continue sur les autres sources
    }
  }

  for (const brut of candidats) {
    if (brut === null || brut === undefined) {
      continue;
    }
    const objet =
      typeof brut === "object" && brut !== null && "valeur" in (brut as object)
        ? (brut as { valeur: unknown }).valeur
        : brut;
    const nombre =
      typeof objet === "number"
        ? objet
        : typeof objet === "string"
          ? Number(objet)
          : Number.NaN;
    if (!Number.isFinite(nombre) || nombre <= 0) {
      continue;
    }
    if (nombre <= 366) {
      return nombre * JOUR_MS;
    }
    return nombre;
  }

  throw new Error(
    "durée d'inactivité de session introuvable dans les paramètres du test",
  );
}

describe("CASE-GPX-21 — session expirée : aucun fichier, tracé perdu", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let instantCourant: Date;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;
  let dependances: Record<string, unknown>;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_VALIDATION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };

    dependances = (await creerDependancesTest({
      horloge,
      dureeInactiviteSessionJours: DUREE_INACTIVITE_JOURS,
      configSession: Object.freeze({
        dureeInactiviteJours: DUREE_INACTIVITE_JOURS,
      }),
    })) as Record<string, unknown>;

    accesBdd = dependances.accesBdd as AccesBdd;
    serviceParametres = dependances.serviceParametres as
      | ServiceParametresTest
      | undefined;

    const ecrivain = serviceParametres?.ecrire ?? serviceParametres?.definir;
    if (ecrivain && serviceParametres) {
      await ecrivain.call(
        serviceParametres,
        "duree_inactivite_session_jours",
        DUREE_INACTIVITE_JOURS,
      );
    }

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    instantCourant = new Date(INSTANT_VALIDATION_ISO);
    vi.setSystemTime(instantCourant);
    await reinitialiserBaseTest(accesBdd);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  async function preparerReferentiels(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'La Possession', $2, $3),
         ($4, 'J1', $5, $6),
         ($7, 'Mafate', $8, $9)`,
      [
        ID_J_POSSESSION,
        PT_POSSESSION.lat,
        PT_POSSESSION.lon,
        ID_J_J1,
        PT_J1.lat,
        PT_J1.lon,
        ID_J_MAFATE,
        PT_MAFATE.lat,
        PT_MAFATE.lon,
      ],
    );
    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
       ) VALUES
         ($1, 'S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
         ($5, 'S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326))`,
      [
        ID_S1,
        ID_J_POSSESSION,
        ID_J_J1,
        geoJsonLineString([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        ID_J_MAFATE,
        geoJsonLineString([PT_J1, PT_S2_M, PT_MAFATE]),
      ],
    );
    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3)`,
      [ID_S1, ETAT_SENTIER_OUVERT, INSTANT_VALIDATION_ISO, ID_S2],
    );
  }

  async function inscrireJulien(): Promise<void> {
    const clientSetup = creerClientTest(adresse);
    const inscription = await clientSetup.fetch(CHEMIN_INSCRIPTION, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(inscription.status).toBeGreaterThanOrEqual(200);
    expect(inscription.status).toBeLessThan(300);
  }

  async function connecter(client: ClientTest): Promise<void> {
    const connexion = await client.fetch(CHEMIN_CONNEXION, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  async function rechercherEtValiderPossessionMafate(
    client: ClientTest,
  ): Promise<void> {
    const recherche = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_POSSESSION.lat,
          longitude: PT_POSSESSION.lon,
          libelle: "La Possession",
        },
        arrivee: {
          latitude: PT_MAFATE.lat,
          longitude: PT_MAFATE.lon,
          libelle: "Mafate",
        },
        heureDepart: INSTANT_VALIDATION_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        deniveleAccepte: 1500,
      }),
    });
    expect(recherche.status).toBe(200);

    const validation = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: TYPE_TRAJET_CHOISI }),
    });
    expect(validation.status).toBe(200);
    expect(lireIssueValidation(await validation.json())).toMatch(/valid/i);
  }

  async function telecharger(
    client: ClientTest,
  ): Promise<ReponseTelechargement> {
    const reponse = await client.fetch(CHEMIN_TELECHARGEMENT, { method: "GET" });
    return {
      statut: reponse.status,
      texte: await reponse.text(),
    };
  }

  it("test_CASE_GPX_21_session_expiree_aucun_fichier_trace_perdu", async () => {
    await preparerReferentiels();

    // Étant donné — durée d'inactivité fixée / lue (7 jours → 10 080 min)
    const dureeMs = await lireDureeInactiviteMs(
      serviceParametres,
      accesBdd,
      dependances,
    );
    expect(dureeMs).toBe(DUREE_INACTIVITE_JOURS * JOUR_MS);
    expect(dureeMs / MINUTE_MS).toBe(10_080);

    const instantValidation = new Date(INSTANT_VALIDATION_ISO);
    const instantA = new Date(instantValidation.getTime() + dureeMs - MINUTE_MS);
    const instantB = new Date(instantValidation.getTime() + dureeMs + MINUTE_MS);
    // Contrôle des dates CASE (22/01/2027 09:59 et 10:01 La Réunion)
    expect(instantA.toISOString()).toBe(
      new Date("2027-01-22T09:59:00.000+04:00").toISOString(),
    );
    expect(instantB.toISOString()).toBe(
      new Date("2027-01-22T10:01:00.000+04:00").toISOString(),
    );

    await inscrireJulien();

    // Julien connecté sur A et B à 10h00 — même tracé validé, aucune activité ensuite
    const clientA = creerClientTest(adresse);
    const clientB = creerClientTest(adresse);

    await connecter(clientA);
    await rechercherEtValiderPossessionMafate(clientA);

    await connecter(clientB);
    await rechercherEtValiderPossessionMafate(clientB);

    // Aligne expire = dernière activité + durée (ADR-011 §6) — pas de DELETE
    await alignerExpirationSessions(accesBdd, {
      maintenant: horloge.maintenant(),
      dureeMs,
    });

    // Quand — A demande le fichier 1 minute avant l'échéance (10 079 min)
    avancerHorloge(instantA);
    const dlA = await telecharger(clientA);
    // Alors — le fichier est remis
    expect(dlA.statut).toBe(200);
    expect(estContenuGpx(dlA.texte)).toBe(true);

    // Quand — B demande le fichier 1 minute après l'échéance (10 081 min)
    avancerHorloge(instantB);
    const dlBExpire = await telecharger(clientB);
    // Alors — aucun fichier ; invitation à se reconnecter (R-16)
    // (CASE : pas de code HTTP inventé — seulement refus + message)
    expect(estContenuGpx(dlBExpire.texte)).toBe(false);
    expect(
      dlBExpire.statut < 200 || dlBExpire.statut >= 300,
      "téléchargement session expirée doit être refusé",
    ).toBe(true);
    expect(inviteReconnecter(dlBExpire.texte)).toBe(true);

    // Quand — Julien se reconnecte sur B et redemande le fichier
    await connecter(clientB);
    const dlBApres = await telecharger(clientB);
    // Alors — aucun fichier (tracé validé perdu avec la session) ; invitation à valider
    expect(estContenuGpx(dlBApres.texte)).toBe(false);
    expect(dlBApres.statut).not.toBe(200);
    expect(inviteValiderTrace(dlBApres.texte)).toBe(true);
  });
});
