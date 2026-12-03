/**
 * CASE-GPX-04 — Toute modification après validation annule la validation
 * (SPEC-GPX-01 AC-4, REQ-011, cas limite 11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge` ; validation/téléchargement `SRV-CTL-009` ; annulation via
 * routes `TRAIL` `SRV-CTL-004` (jamais en écrivant la session).
 * Hors portée : refus générique sans tracé (`CASE-GPX-02`), relecture état
 * (`CASE-GPX-06`/`14`), recalcul trajet conseillé (`TRAIL`), UI store.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Départ de la recherche validée — Données CASE : 16/01/2027 à 06h00. */
const HEURE_DEPART_06H_ISO = "2027-01-16T06:00:00.000+04:00";
/** Nouvelle heure — situations 3 et 4 : 07h00. */
const HEURE_DEPART_07H_ISO = "2027-01-16T07:00:00.000+04:00";
/** Heure de la validation — Données CASE : 15/01/2027 à 20h00 (La Réunion). */
const INSTANT_VALIDATION_ISO = "2027-01-15T20:00:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const ID_S1 = "gpx04-sentier-s1";
const ID_S2 = "gpx04-sentier-s2";
const ID_S3 = "gpx04-sentier-s3";
const ID_S6 = "gpx04-sentier-s6";
const ID_J_POSSESSION = "gpx04-jonction-la-possession";
const ID_J_J1 = "gpx04-jonction-j1";
const ID_J_MAFATE = "gpx04-jonction-mafate";
const ID_J_ALT = "gpx04-jonction-alt";
const ID_CRITERE_RADIER = "gpx04-critere-radier-s2";

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });
const PT_S3_M = Object.freeze({ lon: 55.3520, lat: -20.9550 });
const PT_S6_M = Object.freeze({ lon: 55.3400, lat: -20.9280 });
const PT_ALT = Object.freeze({ lon: 55.3450, lat: -20.9250 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly annulationAttendue: boolean;
  readonly action: "ajustement_s2_s3" | "ajustement_s1_s6" | "heure_07h" | "aller_retour" | "recherche_memes_criteres" | "suggestion_distance" | "consultations";
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "ajustement_s2_s3",
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    annulationAttendue: true,
    action: "ajustement_s1_s6",
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "heure_07h",
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    annulationAttendue: true,
    action: "heure_07h",
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "aller_retour",
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "recherche_memes_criteres",
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "suggestion_distance",
  }),
  Object.freeze({
    n: 8,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: false,
    action: "consultations",
  }),
]);

const CORPS_RECHERCHE_BASE = Object.freeze({
  depart: Object.freeze({
    latitude: PT_POSSESSION.lat,
    longitude: PT_POSSESSION.lon,
    libelle: "La Possession",
  }),
  arrivee: Object.freeze({
    latitude: PT_MAFATE.lat,
    longitude: PT_MAFATE.lon,
    libelle: "Mafate",
  }),
  heureDepart: HEURE_DEPART_06H_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 1500,
});

function geoJsonLineString(points: readonly PointWgs[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  });
}

function lireMessage(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  if (typeof e.message === "string") {
    return e.message;
  }
  if (typeof e.erreur === "string") {
    return e.erreur;
  }
  return undefined;
}

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return (
    t.includes("<gpx") ||
    t.includes("<trk") ||
    t.includes("<trkpt") ||
    (t.includes("<?xml") && t.includes("gpx"))
  );
}

describe("CASE-GPX-04 — modification après validation annule", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge & { fixer?: (iso: string) => void };

  beforeAll(async () => {
    let instant = new Date(INSTANT_VALIDATION_ISO);
    horloge = {
      maintenant: () => new Date(instant.getTime()),
      fixer: (iso: string) => {
        instant = new Date(iso);
      },
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;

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
    if (horloge.fixer) {
      horloge.fixer(INSTANT_VALIDATION_ISO);
    }
    await reinitialiserBaseTest(accesBdd);
  });

  async function preparerReferentiel(avecS2Desactive: boolean): Promise<void> {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'La Possession', $2, $3),
         ($4, 'J1', $5, $6),
         ($7, 'Mafate', $8, $9),
         ($10, 'Alt', $11, $12)`,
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
        ID_J_ALT,
        PT_ALT.lat,
        PT_ALT.lon,
      ],
    );

    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
       ) VALUES
         ($1, 'S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
         ($5, 'S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326)),
         ($8, 'S3', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($9), 4326)),
         ($10, 'S6', $2, $11, ST_SetSRID(ST_GeomFromGeoJSON($12), 4326))`,
      [
        ID_S1,
        ID_J_POSSESSION,
        ID_J_J1,
        geoJsonLineString([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        ID_J_MAFATE,
        geoJsonLineString([PT_J1, PT_S2_M, PT_MAFATE]),
        ID_S3,
        geoJsonLineString([PT_J1, PT_S3_M, PT_MAFATE]),
        ID_S6,
        ID_J_ALT,
        geoJsonLineString([PT_POSSESSION, PT_S6_M, PT_ALT]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3), ($5, $2, $3), ($6, $2, $3)`,
      [
        ID_S1,
        ETAT_SENTIER_OUVERT,
        INSTANT_VALIDATION_ISO,
        ID_S2,
        ID_S3,
        ID_S6,
      ],
    );

    if (avecS2Desactive) {
      await accesBdd.query(
        `INSERT INTO criteres_securite_sentiers (
           id, sentier_id, nom, desactive_si_declenche, statut_validation
         ) VALUES ($1, $2, $3, TRUE, 'valide')
         ON CONFLICT DO NOTHING`,
        [ID_CRITERE_RADIER, ID_S2, "radier submersible"],
      );
      await accesBdd.query(
        `INSERT INTO evaluations_criteres_sentiers (
           sentier_id, critere_id, issue, evalue_le
         ) VALUES ($1, $2, 'declenchee', $3)
         ON CONFLICT DO NOTHING`,
        [ID_S2, ID_CRITERE_RADIER, INSTANT_VALIDATION_ISO],
      );
    }
  }

  async function creerEtConnecterJulien(client: ClientTest): Promise<void> {
    const inscription = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_JULIEN.identifiant,
        motDePasse: COMPTE_JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(inscription.status).toBeLessThan(500);

    const connexion = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_JULIEN.identifiant,
        motDePasse: COMPTE_JULIEN.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  async function postJson(
    client: ClientTest,
    chemin: string,
    corps: unknown,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    const contentType = reponse.headers.get("content-type") ?? "";
    let parsed: unknown = null;
    if (contentType.includes("json")) {
      parsed = await reponse.json();
    } else {
      const texte = await reponse.text();
      try {
        parsed = JSON.parse(texte) as unknown;
      } catch {
        parsed = { brut: texte };
      }
    }
    return { statut: reponse.status, corps: parsed };
  }

  async function preparerRechercheEtValidation(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    const besoinConseillé = situation.typeTrace === TYPE_TRAJET_CONSEILLE;
    await preparerReferentiel(besoinConseillé);

    const recherche = await postJson(
      client,
      "/api/trail/recherche",
      CORPS_RECHERCHE_BASE,
    );
    expect(recherche.statut).toBe(200);

    if (besoinConseillé) {
      const conseille = await postJson(
        client,
        "/api/trail/trajet-conseille",
        CORPS_RECHERCHE_BASE,
      );
      expect(conseille.statut).toBe(200);
    }

    const validation = await postJson(client, "/api/gpx/validation", {
      type: situation.typeTrace,
      confirmation: besoinConseillé ? true : undefined,
    });
    expect(validation.statut).toBe(200);
  }

  async function telecharger(client: ClientTest): Promise<{
    statut: number;
    texte: string;
    contentDisposition: string | null;
    contentType: string | null;
    corpsJson: unknown | null;
  }> {
    const reponse = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    const contentType = reponse.headers.get("content-type");
    const contentDisposition = reponse.headers.get("content-disposition");
    const texte = await reponse.text();
    let corpsJson: unknown | null = null;
    if ((contentType ?? "").includes("json") || texte.trim().startsWith("{")) {
      try {
        corpsJson = JSON.parse(texte) as unknown;
      } catch {
        corpsJson = null;
      }
    }
    return {
      statut: reponse.status,
      texte,
      contentDisposition,
      contentType,
      corpsJson,
    };
  }

  function assertFichierRemis(telechargement: {
    texte: string;
    contentDisposition: string | null;
  }): void {
    const disposition = (telechargement.contentDisposition ?? "").toLowerCase();
    expect(
      disposition.includes("attachment") || estContenuGpx(telechargement.texte),
    ).toBe(true);
    expect(estContenuGpx(telechargement.texte)).toBe(true);
  }

  function assertAucunFichierAvecMessage(telechargement: {
    texte: string;
    contentDisposition: string | null;
    corpsJson: unknown | null;
  }): void {
    const disposition = (telechargement.contentDisposition ?? "").toLowerCase();
    expect(disposition).not.toContain("attachment");
    expect(estContenuGpx(telechargement.texte)).toBe(false);
    const message =
      telechargement.corpsJson !== null
        ? lireMessage(telechargement.corpsJson)
        : undefined;
    expect(typeof message).toBe("string");
    expect((message as string).length).toBeGreaterThan(0);
  }

  async function executerAction(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    switch (situation.action) {
      case "ajustement_s2_s3": {
        // Situation 1 : S2 remplacé par S3 — route TRAIL ajustement
        const r = await postJson(client, "/api/trail/ajustement", {
          ...CORPS_RECHERCHE_BASE,
          sentierRemplaceId: ID_S2,
          sentierRemplacantId: ID_S3,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "ajustement_s1_s6": {
        // Situation 2 : trajet conseillé validé ; ajustement du trajet choisi S1→S6
        const r = await postJson(client, "/api/trail/ajustement", {
          ...CORPS_RECHERCHE_BASE,
          sentierRemplaceId: ID_S1,
          sentierRemplacantId: ID_S6,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "heure_07h": {
        // Situations 3 et 4 : critère heure via recherche TRAIL
        const r = await postJson(client, "/api/trail/recherche", {
          ...CORPS_RECHERCHE_BASE,
          heureDepart: HEURE_DEPART_07H_ISO,
          heureModifiee: true,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "aller_retour": {
        // Situation 5 : critère type de sortie
        const r = await postJson(client, "/api/trail/recherche", {
          ...CORPS_RECHERCHE_BASE,
          typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "recherche_memes_criteres": {
        // Situation 6 : nouvelle recherche aux mêmes critères (cas limite 11)
        const r = await postJson(
          client,
          "/api/trail/recherche",
          CORPS_RECHERCHE_BASE,
        );
        expect(r.statut).toBe(200);
        break;
      }
      case "suggestion_distance": {
        // Situation 7 : suggestion de trace par distance
        const r = await postJson(client, "/api/trail/suggestion", {
          depart: CORPS_RECHERCHE_BASE.depart,
          heureDepart: HEURE_DEPART_06H_ISO,
          mode: "distance",
          distanceKm: 12,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "consultations": {
        // Situation 8 témoin : profil puis page sentier S1 — pas de route TRAIL mutante
        const profil = await client.fetch("/api/moi/profil", { method: "GET" });
        expect(profil.status).toBeLessThan(500);
        const sentier = await client.fetch(`/api/sentiers/${ID_S1}`, {
          method: "GET",
        });
        expect(sentier.status).toBe(200);
        break;
      }
      default: {
        const _e: never = situation.action;
        void _e;
      }
    }
  }

  it.each(SITUATIONS)(
    "test_CASE_GPX_04_modification_apres_validation_annule_situation_$n",
    async (situation) => {
      const client = creerClientTest(adresse);
      await creerEtConnecterJulien(client);
      await preparerRechercheEtValidation(client, situation);

      // Tracé téléchargeable juste avant l'action (revue CASE)
      const avant = await telecharger(client);
      assertFichierRemis(avant);

      // Action via route TRAIL (ou consultations témoin) — pas d'écriture session
      await executerAction(client, situation);

      const apres = await telecharger(client);
      if (situation.annulationAttendue) {
        // Situations 1 à 7 : validation annulée → aucun fichier + message
        assertAucunFichierAvecMessage(apres);
      } else {
        // Situation 8 : consultations sans modification → fichier toujours remis
        assertFichierRemis(apres);
      }
    },
  );
});
