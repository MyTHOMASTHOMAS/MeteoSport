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

import { describe, expect, it } from "vitest";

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
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Vue d'inspection permissive de `ValidateurXsdGpx` : variantes de noms de champs tolérées par le CASE. */
type ValidateurXsdGpxInspecte = Partial<ValidateurXsdGpx> & {
  readonly validerXml?: (
    xml: string,
  ) => Promise<ResultatValidationXsdGpxInspecte>;
};

/** Vue d'inspection permissive de `ResultatValidationXsdGpx` : variantes de noms de champs tolérées par le CASE. */
type ResultatValidationXsdGpxInspecte = Partial<ResultatValidationXsdGpx> & {
  readonly conforme?: unknown;
  readonly erreurs?: unknown;
  readonly valide?: unknown;
};

/** Vue d'inspection permissive de `EcrivainXmlGpx` : variantes de noms de champs tolérées par le CASE. */
type EcrivainXmlGpxInspecte = EcrivainXmlGpx & {
  readonly ecrireXml?: unknown;
};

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

function uuidTest(cle: string): string {
  const graines = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const;
  const hex = graines
    .map((graine, idx) => {
      let acc: number = graine;
      for (let i = 0; i < cle.length; i += 1) {
        acc ^= cle.charCodeAt(i) + idx * 131;
        acc = Math.imul(acc, 0x01000193);
      }
      acc ^= acc >>> 16;
      acc = Math.imul(acc, 0x85ebca6b);
      acc ^= acc >>> 13;
      return (acc >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
  const v = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${v}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_S1 = uuidTest("gpx20-sentier-s1");
const ID_S2 = uuidTest("gpx20-sentier-s2");
const ID_J_J1 = uuidTest("gpx20-jonction-j1");

const ZONE_SECTEUR = "gpx20-zone-secteur";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T06:00:00.000+04:00",
  "2027-01-15T07:00:00.000+04:00",
  "2027-01-15T08:00:00.000+04:00",
  "2027-01-15T09:00:00.000+04:00",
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

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355, alt: 150 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const PT_S2_M = Object.freeze({ lon: 55.358, lat: -20.945, alt: 250 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });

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

type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

type PointWgsZ = {
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
};

type DependancesTest = Awaited<ReturnType<typeof creerDependancesTest>> & {
  ecrivainXmlGpx?: EcrivainXmlGpx;
  ecrivainGpx?: EcrivainXmlGpx;
  journaliseur?: Journaliseur;
};

function geoJsonLineStringZ(points: readonly PointWgsZ[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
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
  };
}

async function resultatValidation(
  validateur: ValidateurXsdGpxInspecte,
  xml: string,
): Promise<ResultatValidationXsdGpxInspecte> {
  // Validation XSD asynchrone (`ValidateurXsdGpx.valider`) : attendue.
  if (typeof validateur.valider === "function") {
    return await validateur.valider(xml);
  }
  if (typeof validateur.validerXml === "function") {
    return await validateur.validerXml(xml);
  }
  throw new Error("ValidateurXsdGpx : méthode introuvable");
}

function nombreEcarts(resultat: ResultatValidationXsdGpxInspecte): number {
  if (typeof resultat.isConforme === "boolean" && resultat.isConforme) {
    return 0;
  }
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
  ecrivainReel: EcrivainXmlGpxInspecte,
): EcrivainXmlGpx {
  const ecrire = (document: unknown): string => {
    let xml: string;
    if (typeof ecrivainReel.ecrire === "function") {
      xml = ecrivainReel.ecrire(document as never);
    } else if (typeof ecrivainReel.ecrireXml === "function") {
      xml = (ecrivainReel.ecrireXml as (d: unknown) => string)(document);
    } else {
      throw new Error("EcrivainXmlGpx réel : méthode introuvable");
    }
    return xml.replace(
      /<trkpt\b([^>]*)\blat="[^"]*"([^>]*)>/i,
      (_m, avant: string, apres: string) => `<trkpt${avant}${apres}>`,
    );
  };
  return Object.freeze({ ecrire, ecrireXml: ecrire });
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
    for (const cle of [
      "message",
      "erreur",
      "error",
      "detail",
      "motif",
    ] as const) {
      if (typeof json[cle] === "string" && json[cle].trim() !== "") {
        return json[cle];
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
    const ok = await resultatValidation(validateur, XML_CONFORME);
    expect(nombreEcarts(ok), "écarts document conforme").toBe(0);

    const ko = await resultatValidation(validateur, XML_SANS_LAT);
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

    const dependancesFalsifiees = creerDependancesTest({
      horloge,
      journaliseur,
    }) as DependancesTest;
    dependancesFalsifiees.journaliseur = journaliseur;
    dependancesFalsifiees.ecrivainXmlGpx = ecrivainTest;
    dependancesFalsifiees.ecrivainGpx = ecrivainTest;

    const accesBdd = dependancesFalsifiees.accesBdd;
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
    const dependancesReelles = creerDependancesTest({
      horloge,
      journaliseur: journaliseurTemoin,
    }) as DependancesTest;
    dependancesReelles.journaliseur = journaliseurTemoin;
    // Pas de double : vraie écriture SRV-LIB-026.
    delete dependancesReelles.ecrivainXmlGpx;
    delete dependancesReelles.ecrivainGpx;

    const accesBdd2 = dependancesReelles.accesBdd;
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
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     ) VALUES
       ($1, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test'),
       ($2, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', '10000 appels/j', 'CC BY 4.0', 'Source test')
     ON CONFLICT (code_source) DO NOTHING`,
    [SOURCE_ETATS_SENTIERS, SOURCE_METEO],
  );

  await accesBdd.query(
    `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
     VALUES ($1, 'Secteur GPX 20', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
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
       ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
         SET valeur = EXCLUDED.valeur,
             source = EXCLUDED.source,
             maj_le = EXCLUDED.maj_le`,
      [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_ISO],
    );
  }
  const finHistMs = new Date(INSTANT_ISO).getTime();
  for (let k = 1; k <= 48; k += 1) {
    const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
    await accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE
         SET hauteur = EXCLUDED.hauteur,
             source = EXCLUDED.source,
             maj_le = EXCLUDED.maj_le`,
      [ZONE_SECTEUR, creneauHist, SOURCE_METEO, INSTANT_ISO],
    );
  }

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $3::timestamptz),
       ($2, 'sentier', 'S2', $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, INSTANT_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
       ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      geoJsonLineStringZ([PT_POSSESSION, PT_S1_MID, PT_J1]),
      ID_S2,
      geoJsonLineStringZ([PT_J1, PT_S2_M, PT_MAFATE]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_J1, PT_J1.lon, PT_J1.lat, PT_J1.alt],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $2), ($1, $3)
     ON CONFLICT DO NOTHING`,
    [ID_J_J1, ID_S1, ID_S2],
  );

  await accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, $3, $4, $5::timestamptz),
       ($2, $3, $4, $5::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
    [ID_S1, ID_S2, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_ISO],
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
      type: TYPE_TRAJET_CHOISI,
      confirmation: true,
    }),
  });
  expect(validation.status).toBeLessThan(500);
}
