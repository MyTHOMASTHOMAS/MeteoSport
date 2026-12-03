/**
 * CASE-GPX-20 — Un fichier non conforme au schéma n'est jamais remis
 * (SPEC-GPX-03 AC-5, REQ-110, ADR-010 pts 13–15, ADR-011 pts 2, 6, 16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service/API : vrai `xmllint-wasm` + schéma embarqué ;
 * seule l'écriture XML est doublée (port SRV-TYP-012) ; journal mémoire.
 * Hors portée : conformité jeux (`CASE-GPX-16`), offline navigateur
 * (`CASE-GPX-13`), message UI, code HTTP, contenu générique erreurs
 * (`CASE-ARCH-15`).
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js` (SRV-ROOT-002,
 *   signature-server-src.md)
 * - `creerValidateurXsdGpx` ← `server/src/libs/gpx/gpx-xsd-validator.lib.js`
 *   (SRV-LIB-027) ; vrai validateur
 * - `creerEcrivainXmlGpx` ← `server/src/libs/gpx/gpx-xml-writer.lib.js`
 *   (SRV-LIB-026) ; vraie écriture (témoin)
 * - Ports `EcrivainXmlGpx` / `ValidateurXsdGpx` ← SRV-TYP-012
 *   (signature-server-fondations.md)
 * - `Horloge` ← SRV-TYP-001 ; `Journaliseur` ← SRV-TYP-002
 * - Routes `POST /api/gpx/validation`, `GET /api/gpx/telechargement`
 *   SRV-CTL-009 ; `POST /api/trail/recherche` SRV-CTL-004
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 *   (ADR-011)
 * - Constantes SHD-CST-004 (`signature-shared.md`)
 */
import fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import { creerEcrivainXmlGpx } from "../../../src/libs/gpx/gpx-xml-writer.lib.js";
import { creerValidateurXsdGpx } from "../../../src/libs/gpx/gpx-xsd-validator.lib.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type {
  EcrivainXmlGpx,
  ResultatValidationXsdGpx,
  ValidateurXsdGpx,
} from "../../../src/types/gpx-tools.types.js";
import type { Journaliseur } from "../../../src/types/logger.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — schéma XSD embarqué (ADR-011 pt 16). */
const CHEMIN_SCHEMA_GPX_1_1 = path.join(
  RACINE_PROJET,
  "server/assets/gpx/gpx-1.1.xsd",
);

/** Données CASE — compte Julien. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Instant de préparation (déterminisme ADR-011). */
const INSTANT_ISO = "2027-01-15T06:00:00.000+04:00";

const CHEMIN_VALIDATION = "/api/gpx/validation";
const CHEMIN_TELECHARGEMENT = "/api/gpx/telechargement";

const ID_S1 = "gpx20-sentier-s1";
const ID_S2 = "gpx20-sentier-s2";
const ID_J_POSSESSION = "gpx20-jonction-la-possession";
const ID_J_J1 = "gpx20-jonction-j1";
const ID_J_MAFATE = "gpx20-jonction-mafate";

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });

/**
 * Données CASE — document GPX conforme (témoin validateur).
 * Défaut : retirer `lat` du premier `trkpt`.
 */
const XML_CONFORME = Object.freeze(`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="MeteoSport" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>La Possession → Mafate</name></metadata>
  <trk>
    <name>La Possession → Mafate</name>
    <trkseg>
      <trkpt lat="${PT_POSSESSION.lat}" lon="${PT_POSSESSION.lon}"></trkpt>
      <trkpt lat="${PT_MAFATE.lat}" lon="${PT_MAFATE.lon}"></trkpt>
    </trkseg>
  </trk>
</gpx>`);

const XML_SANS_LAT = Object.freeze(
  XML_CONFORME.replace(
    `<trkpt lat="${PT_POSSESSION.lat}" lon="${PT_POSSESSION.lon}"></trkpt>`,
    `<trkpt lon="${PT_POSSESSION.lon}"></trkpt>`,
  ),
);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

type PointWgs = { readonly lon: number; readonly lat: number };

type DependancesTest = Awaited<ReturnType<typeof creerDependancesTest>> & {
  ecrivainXmlGpx?: EcrivainXmlGpx;
  ecrivainGpx?: EcrivainXmlGpx;
  journaliseur?: Journaliseur;
};

function geoJsonLineString(points: readonly PointWgs[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  });
}

function estEnregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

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

function resultatValidation(
  validateur: ValidateurXsdGpx,
  xml: string,
): ResultatValidationXsdGpx {
  if (typeof validateur.valider === "function") {
    return validateur.valider(xml);
  }
  if (typeof validateur.validerXml === "function") {
    return validateur.validerXml(xml);
  }
  throw new Error("ValidateurXsdGpx : méthode introuvable");
}

function nombreEcarts(resultat: ResultatValidationXsdGpx): number {
  if (typeof resultat.conforme === "boolean" && resultat.conforme) {
    return 0;
  }
  if (typeof resultat.valide === "boolean" && resultat.valide) {
    return 0;
  }
  const ecarts = resultat.ecarts ?? resultat.erreurs ?? [];
  if (Array.isArray(ecarts)) {
    return ecarts.length;
  }
  return 1;
}

/**
 * Double du port d'écriture GPX (SRV-TYP-012) : délègue à la vraie écriture
 * puis retire `lat` du premier `trkpt` (Données CASE).
 */
function creerEcrivainRetirantLat(
  ecrivainReel: EcrivainXmlGpx,
): EcrivainXmlGpx {
  const ecrire = (document: unknown): string => {
    let xml: string;
    if (typeof ecrivainReel.ecrire === "function") {
      xml = ecrivainReel.ecrire(document as never);
    } else if (typeof ecrivainReel.ecrireXml === "function") {
      xml = ecrivainReel.ecrireXml(document as never);
    } else {
      throw new Error("EcrivainXmlGpx réel : méthode introuvable");
    }
    return xml.replace(
      /<trkpt\b([^>]*)\blat="[^"]*"([^>]*)>/i,
      (_m, avant: string, apres: string) => `<trkpt${avant}${apres}>`,
    );
  };
  return Object.freeze({ ecrire, ecrireXml: ecrire }) as EcrivainXmlGpx;
}

function enTeteAttachment(enTetes: Headers): boolean {
  const cd = enTetes.get("content-disposition") ?? "";
  return /attachment/i.test(cd);
}

function contientBaliseGpx(texte: string): boolean {
  return /<gpx\b/i.test(texte);
}

function extraireMessageErreur(texte: string): string {
  try {
    const json = JSON.parse(texte) as Record<string, unknown>;
    for (const cle of ["message", "erreur", "error", "detail", "motif"] as const) {
      if (typeof json[cle] === "string" && json[cle].trim() !== "") {
        return json[cle] as string;
      }
    }
  } catch {
    // corps non JSON
  }
  return texte.trim();
}

function journalSignaleEcartParcours(
  journal: readonly EntreeJournal[],
): boolean {
  return journal.some((e) => {
    const t = e.texteBrut.toLocaleLowerCase("fr-FR");
    const mentionEcart =
      t.includes("écart") ||
      t.includes("ecart") ||
      t.includes("xsd") ||
      t.includes("schema") ||
      t.includes("schéma") ||
      t.includes("non conforme") ||
      t.includes("invalid");
    const mentionParcours =
      t.includes("possession") ||
      t.includes("mafate") ||
      t.includes("parcours") ||
      (typeof e.champs.parcours === "string" && e.champs.parcours.length > 0) ||
      (typeof e.champs.nomParcours === "string" &&
        e.champs.nomParcours.length > 0);
    return mentionEcart && mentionParcours;
  });
}

describe("CASE-GPX-20 — fichier non conforme jamais remis", () => {
  it("test_CASE_GPX_20_fichier_non_conforme_jamais_remis", async () => {
    expect(fs.existsSync(CHEMIN_SCHEMA_GPX_1_1)).toBe(true);

    // --- 1. Validateur seul (vrai xmllint-wasm + schéma du dépôt) ---
    const validateur = creerValidateurXsdGpx({
      cheminSchema: CHEMIN_SCHEMA_GPX_1_1,
    });
    const ok = resultatValidation(validateur, XML_CONFORME);
    expect(nombreEcarts(ok), "écarts document conforme").toBe(0);

    const ko = resultatValidation(validateur, XML_SANS_LAT);
    expect(nombreEcarts(ko), "écarts document sans lat").toBeGreaterThanOrEqual(
      1,
    );

    // --- 2. Application avec écriture XML de test (retire lat) + vrai validateur ---
    const journal: EntreeJournal[] = [];
    const journaliseur = creerJournaliseurMemoire(journal);
    const horloge: Horloge = Object.freeze({
      maintenant: () => new Date(INSTANT_ISO),
    });

    const ecrivainReel = creerEcrivainXmlGpx();
    const ecrivainTest = creerEcrivainRetirantLat(ecrivainReel);

    const dependancesFalsifiees = (await creerDependancesTest({
      horloge,
      journaliseur,
    })) as DependancesTest;
    dependancesFalsifiees.journaliseur = journaliseur;
    dependancesFalsifiees.ecrivainXmlGpx = ecrivainTest;
    dependancesFalsifiees.ecrivainGpx = ecrivainTest;

    const accesBdd = dependancesFalsifiees.accesBdd as AccesBdd;
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentiel(accesBdd);

    const { adresse, fermer } = await demarrerApp(dependancesFalsifiees);
    try {
      const client = creerClientTest(adresse);
      await creerEtConnecterJulien(client);
      await rechercherEtValiderPossessionMafate(client);

      journal.length = 0;
      const reponse = await client.fetch(CHEMIN_TELECHARGEMENT, {
        method: "GET",
      });
      const texte = await reponse.text();
      const enTetes = reponse.headers;

      // Aucun fichier remis (ni Content-Disposition attachment, ni balise <gpx).
      expect(enTeteAttachment(enTetes)).toBe(false);
      expect(contientBaliseGpx(texte)).toBe(false);

      const message = extraireMessageErreur(texte);
      expect(message.length, "message d'erreur non vide").toBeGreaterThan(0);

      expect(
        journalSignaleEcartParcours(journal),
        "journal : écart + parcours concerné",
      ).toBe(true);
    } finally {
      await fermer();
    }

    // --- 3. Témoin : vraie écriture XML → fichier remis ---
    const journalTemoin: EntreeJournal[] = [];
    const journaliseurTemoin = creerJournaliseurMemoire(journalTemoin);
    const dependancesReelles = (await creerDependancesTest({
      horloge,
      journaliseur: journaliseurTemoin,
    })) as DependancesTest;
    dependancesReelles.journaliseur = journaliseurTemoin;
    // Pas de double : vraie écriture SRV-LIB-026.
    delete dependancesReelles.ecrivainXmlGpx;
    delete dependancesReelles.ecrivainGpx;

    const accesBdd2 = dependancesReelles.accesBdd as AccesBdd;
    await reinitialiserBaseTest(accesBdd2);
    await preparerReferentiel(accesBdd2);

    const temoin = await demarrerApp(dependancesReelles);
    try {
      const client = creerClientTest(temoin.adresse);
      await creerEtConnecterJulien(client);
      await rechercherEtValiderPossessionMafate(client);

      const reponse = await client.fetch(CHEMIN_TELECHARGEMENT, {
        method: "GET",
      });
      const texte = await reponse.text();
      const enTetes = reponse.headers;

      expect(enTeteAttachment(enTetes) || contientBaliseGpx(texte)).toBe(true);
      expect(contientBaliseGpx(texte)).toBe(true);
    } finally {
      await temoin.fermer();
    }
  });
});

async function demarrerApp(dependances: DependancesTest): Promise<{
  adresse: string;
  fermer: () => Promise<void>;
  serveur: Server;
}> {
  const application = creerApplication(dependances);
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;
  const adresse = `http://127.0.0.1:${port}`;
  const fermer = () =>
    new Promise<void>((resolve, reject) => {
      serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
    });
  return { adresse, fermer, serveur };
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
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
    [ID_S1, ETAT_SENTIER_OUVERT, INSTANT_ISO, ID_S2],
  );
}

async function creerEtConnecterJulien(client: ClientTest): Promise<void> {
  const inscription = await client.fetch("/api/auth/inscription", {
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
  expect(inscription.status).toBeLessThan(500);

  const connexion = await client.fetch("/api/auth/connexion", {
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
      heureDepart: INSTANT_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    }),
  });
  expect(recherche.status).toBe(200);

  const validation = await client.fetch(CHEMIN_VALIDATION, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      typeTrace: TYPE_TRAJET_CHOISI,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      confirmation: true,
    }),
  });
  expect(validation.status).toBeLessThan(500);
}
