/**
 * CASE-COMP-03 — Équivalence des scores départagée par l'ordre
 * des sports favoris (R-12, REQ-028, AC-1..AC-4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ACTIVITE_PECHE,
  ACTIVITE_TRAIL,
} from "@meteosport/shared/constants/sport.constants.js";
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (TZ=UTC). */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";
const DATE_EVALUEE = "2026-06-15";

const ZONE_HAUTS_OUEST = "HAUTS-OUEST";
const ZONE_OUEST_COTIER = "OUEST-COTIER";

const SAINT_PAUL = Object.freeze({
  latitude: -21.0097,
  longitude: 55.2706,
});

const KM_PAR_DEG_LAT = 111;

function decalerNord(
  origine: { latitude: number; longitude: number },
  km: number,
): { latitude: number; longitude: number } {
  return Object.freeze({
    latitude: origine.latitude + km / KM_PAR_DEG_LAT,
    longitude: origine.longitude,
  });
}

function decalerEst(
  origine: { latitude: number; longitude: number },
  km: number,
): { latitude: number; longitude: number } {
  const cosLat = Math.cos((origine.latitude * Math.PI) / 180);
  return Object.freeze({
    latitude: origine.latitude,
    longitude: origine.longitude + km / (KM_PAR_DEG_LAT * cosLat),
  });
}

function uuidTest(cle: string): string {
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < cle.length; i += 1) {
    const code = cle.charCodeAt(i);
    h[0] = Math.imul((h[0] ?? 0) ^ code, 0x01000193) >>> 0;
    h[1] = Math.imul((h[1] ?? 0) ^ (code + i), 0x85ebca6b) >>> 0;
    h[2] = Math.imul((h[2] ?? 0) ^ (code * 31 + i), 0xc2b2ae35) >>> 0;
    h[3] = Math.imul((h[3] ?? 0) ^ (code * 131 + i + 7), 0x27d4eb2f) >>> 0;
  }
  const hex = h.map((n) => n.toString(16).padStart(8, "0")).join("");
  const variante = ((Number.parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

const ID_T1 = uuidTest("comp03-trail-t1");
const ID_T2 = uuidTest("comp03-trail-t2");
const ID_SP1 = uuidTest("comp03-spot-sp1");
const ID_SP2 = uuidTest("comp03-spot-sp2");
const ID_JONCTION_SP = uuidTest("comp03-jonction-sp");
const ID_JONCTION_T1 = uuidTest("comp03-jonction-t1");
const ID_JONCTION_T2 = uuidTest("comp03-jonction-t2");
const ID_PARCOURS_PILOTE = uuidTest("comp03-parcours-pilote");

const POS_T1 = decalerNord(SAINT_PAUL, 6);
const POS_T2 = decalerNord(SAINT_PAUL, 12);
const POS_SP1 = decalerEst(SAINT_PAUL, 5);
const POS_SP2 = decalerEst(SAINT_PAUL, 10);

/** Seuil R-12 de test : 25 — équivalence si écart < 25 (Données CASE). */
const SEUIL_EQUIVALENCE_R12 = 25;
const SEUIL_PECHE_DEFAVORABLE = 40;
const RAYON_PROCHES_KM = 15;
const PENALITE_PAR_CRITERE = 25;

const TABLE_COMPARATEUR_TEST = Object.freeze({
  identifiant: "comparateur-test-case-comp-03",
  version: "test-1",
  formuleScoreCandidat: Object.freeze({
    base: 100,
    penaliteParCritereDefavorable: PENALITE_PAR_CRITERE,
    scoreARisque: 0,
  }),
  aggregationActivite: "meilleur_score_candidats_proches",
  pecheDefavorableSous: SEUIL_PECHE_DEFAVORABLE,
  trailDefavorableSiTousAuMoinsDefavorables: true,
});

const MAJ_METEO_ISO = "2026-06-15T08:00:00.000+04:00";
const MAJ_MARINES_ISO = "2026-06-15T07:30:00.000+04:00";
const MAJ_VIGILANCES_ISO = "2026-06-15T08:30:00.000+04:00";

const CLASSEMENT_PECHE_DABORD = Object.freeze([
  ACTIVITE_PECHE,
  ACTIVITE_TRAIL,
] as const);
const CLASSEMENT_TRAIL_DABORD = Object.freeze([
  ACTIVITE_TRAIL,
  ACTIVITE_PECHE,
] as const);

const COMPTE_A = Object.freeze({
  identifiant: "utilisateur.comp03a@exemple.re",
  motDePasse: "Sentier-2026",
});
const COMPTE_B = Object.freeze({
  identifiant: "utilisateur.comp03b@exemple.re",
  motDePasse: "Sentier-2026",
});
const COMPTE_E = Object.freeze({
  identifiant: "utilisateur.comp03e@exemple.re",
  motDePasse: "Sentier-2026",
});

const CORPS_COMPARATEUR = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: null,
});

const CHEMIN_COMPARATEUR = "/api/comparateur";

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

function creerSourceSimulee(id: string): SourceSimulee {
  return {
    id,
    repondre(_d, _date) {
      /* état consommé via registreSources / cache seed */
    },
    etreEnPanne(_derniereDate = null) {
      /* panne */
    },
    atteindreQuota() {
      /* quota */
    },
  };
}

function assertCorpsMessageSeul(corps: unknown): void {
  expect(corps).toEqual({ message: expect.any(String) as unknown });
  const enregistre = corps as { message: string };
  expect(Object.keys(enregistre)).toEqual(["message"]);
  expect(enregistre.message.length).toBeGreaterThan(0);
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(contenu, acc);
    }
  }
  return acc;
}

function texteAgrege(corps: unknown): string {
  return collecterChaines(corps).join("\n");
}

function lireChamp(corps: unknown, ...cles: string[]): unknown {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  for (const cle of cles) {
    if (cle in enregistre) {
      return enregistre[cle];
    }
  }
  return undefined;
}

function lireBooleen(corps: unknown, ...cles: string[]): boolean | undefined {
  const valeur = lireChamp(corps, ...cles);
  return typeof valeur === "boolean" ? valeur : undefined;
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
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

async function creerCompte(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
  classement: readonly string[] | null,
): Promise<void> {
  const corps: Record<string, unknown> = {
    identifiant: compte.identifiant,
    motDePasse: compte.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
  };
  if (classement !== null) {
    corps.classementSports = [...classement];
  }
  const reponse = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  expect(reponse.status).toBeLessThan(500);
}

async function connecter(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const reponse = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(reponse.status).toBe(200);
}

function payloadTrailDefavorables(nb: number): Record<string, unknown> {
  return Object.freeze({
    nbCriteresDefavorables: nb,
    ventDefavorable: nb >= 1,
    pluieDefavorable: nb >= 2,
    chaleurDefavorable: nb >= 3,
    orageDefavorable: nb >= 4,
  });
}

function payloadPecheDefavorables(nb: number): Record<string, unknown> {
  return Object.freeze({
    nbCriteresDefavorables: nb,
    ventDefavorable: nb >= 1,
    houleDefavorable: nb >= 2,
    pluieDefavorable: nb >= 3,
    clarteDefavorable: nb >= 4,
  });
}

let adresse: string;
let fermerServeur: () => Promise<void>;
let accesBdd: AccesBdd;
let horloge: Horloge;
let sourceMeteo: SourceSimulee;
let sourceMarines: SourceSimulee;
let sourceVigilances: SourceSimulee;

function configurerSourcesSansVigilanceMajeure(): void {
  sourceMeteo.repondre(
    Object.freeze({ zones: Object.freeze({}) }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({ spots: Object.freeze({}) }),
    MAJ_MARINES_ISO,
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([]),
      aucuneVigilanceMajeure: true,
    }),
    MAJ_VIGILANCES_ISO,
  );
}

async function preparerReferentielBase(): Promise<void> {
  const sources: ReadonlyArray<readonly [string, string, string]> = [
    ["open-meteo-forecast", "Open-Meteo", "Prévisions horaires"],
    ["open-meteo-marine", "Open-Meteo", "Données marines"],
    ["meteo-france-vigilance", "Météo-France", "Vigilances officielles"],
    ["openMeteoForecast", "Open-Meteo", "Prévisions horaires"],
    ["openMeteoMarine", "Open-Meteo", "Données marines"],
    ["meteoFranceVigilance", "Météo-France", "Vigilances officielles"],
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

  await accesBdd.query(
    `INSERT INTO zone_meteo (
       zone_id, nom, type_zone, emprise, altitude_min, altitude_max
     ) VALUES
       (
         $1, $1, 'secteur_altitude',
         ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.10 -21.40, 55.30 -21.40, 55.30 -20.60, 55.10 -20.60, 55.10 -21.40)))'), 4326),
         0, 3100
       ),
       (
         $2, $2, 'commune',
         ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.30 -21.40, 55.90 -21.40, 55.90 -20.60, 55.30 -20.60, 55.30 -21.40)))'), 4326),
         NULL, NULL
       )
     ON CONFLICT (zone_id) DO NOTHING`,
    [ZONE_HAUTS_OUEST, ZONE_OUEST_COTIER],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, 500), 4326)),
       ($4, ST_SetSRID(ST_MakePoint($5, $6, 600), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $9, 700), 4326))`,
    [
      ID_JONCTION_SP,
      SAINT_PAUL.longitude,
      SAINT_PAUL.latitude,
      ID_JONCTION_T1,
      POS_T1.longitude,
      POS_T1.latitude,
      ID_JONCTION_T2,
      POS_T2.longitude,
      POS_T2.latitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'T1', $3::timestamptz),
       ($2, 'sentier', 'T2', $3::timestamptz),
       ($4, 'spot_peche', 'SP1', $3::timestamptz),
       ($5, 'spot_peche', 'SP2', $3::timestamptz)`,
    [ID_T1, ID_T2, INSTANT_FIXE_ISO, ID_SP1, ID_SP2],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       (
         $1, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint($3, $4, 500), ST_MakePoint($5, $6, 600)), 4326),
         6000.0, 250.0, 100.0
       ),
       (
         $2, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint($3, $4, 500), ST_MakePoint($7, $8, 700)), 4326),
         12000.0, 450.0, 200.0
       )`,
    [
      ID_T1,
      ID_T2,
      SAINT_PAUL.longitude,
      SAINT_PAUL.latitude,
      POS_T1.longitude,
      POS_T1.latitude,
      POS_T2.longitude,
      POS_T2.latitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $4), ($2, $4),
       ($1, $5), ($3, $5)`,
    [ID_JONCTION_SP, ID_JONCTION_T1, ID_JONCTION_T2, ID_T1, ID_T2],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Panel pilote CASE-COMP-03')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );

  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($1, 2, $3)`,
    [ID_PARCOURS_PILOTE, ID_T1, ID_T2],
  );

  await accesBdd.query(
    `INSERT INTO critere_securite (
       id, sentier_id, sensibilite, condition, zone_id, valide_recette
     ) VALUES
       ($1, $3, 'pluie', $5::jsonb, $6, TRUE),
       ($2, $4, 'pluie', $5::jsonb, $6, TRUE)`,
    [
      uuidTest("comp03-critere-t1"),
      uuidTest("comp03-critere-t2"),
      ID_T1,
      ID_T2,
      JSON.stringify({ donnee: "cumulPluiesMm", operateur: ">", seuil: 200 }),
      ZONE_HAUTS_OUEST,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (
       id, type_activite, position, commune, secteur_pluie_zone_id
     ) VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 5), 4326), 'Saint-Paul', $7),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 5), 4326), 'Saint-Paul', $7)`,
    [
      ID_SP1,
      POS_SP1.longitude,
      POS_SP1.latitude,
      ID_SP2,
      POS_SP2.longitude,
      POS_SP2.latitude,
      ZONE_OUEST_COTIER,
    ],
  );

  await accesBdd.query(
    `INSERT INTO vigilance (id, zone_id, niveau, debut, fin, source, maj_le)
     VALUES
       ($1, $3, 'verte', $5::timestamptz, $6::timestamptz, 'meteo-france-vigilance', $7::timestamptz),
       ($2, $4, 'verte', $5::timestamptz, $6::timestamptz, 'meteo-france-vigilance', $7::timestamptz)
     ON CONFLICT (id) DO UPDATE
       SET niveau = EXCLUDED.niveau, maj_le = EXCLUDED.maj_le`,
    [
      uuidTest("comp03-vig-hauts-ouest"),
      uuidTest("comp03-vig-ouest-cotier"),
      ZONE_HAUTS_OUEST,
      ZONE_OUEST_COTIER,
      `${DATE_EVALUEE}T00:00:00.000+04:00`,
      `${DATE_EVALUEE}T23:59:59.000+04:00`,
      MAJ_VIGILANCES_ISO,
    ],
  );
}

/**
 * Injecte les critères défavorables trail / pêche pour un scénario.
 * Score candidat = 100 − 25 × nb (table de test).
 */
async function injecterScores(options: {
  t1: number;
  t2: number;
  sp1: number;
  sp2: number;
}): Promise<void> {
  await accesBdd.query(`DELETE FROM serie_meteo WHERE zone_id IN ($1, $2)`, [
    ZONE_HAUTS_OUEST,
    ZONE_OUEST_COTIER,
  ]);
  await accesBdd.query(`DELETE FROM historique_pluie WHERE zone_id = $1`, [
    ZONE_HAUTS_OUEST,
  ]);
  await accesBdd.query(`DELETE FROM critere_securite WHERE id = $1`, [
    uuidTest("comp03-critere-t2-extra"),
  ]);
  const nbMinTrail = Math.min(options.t1, options.t2);
  const t2Ecart = options.t2 > options.t1;
  const ventVal = nbMinTrail >= 1 ? 45 : t2Ecart ? 25 : 20;
  const pluieVal = nbMinTrail >= 2 ? 25 : t2Ecart && nbMinTrail === 1 ? 1.5 : 0;
  const tempVal = nbMinTrail >= 3 ? 35 : 22;
  if (t2Ecart) {
    const condExtra =
      nbMinTrail === 0
        ? { donnee: "ventKmh", operateur: ">", seuil: 20 }
        : nbMinTrail === 1
          ? { donnee: "pluieMm", operateur: ">", seuil: 1 }
          : { donnee: "cumulPluiesMm", operateur: ">", seuil: 50 };
    if (nbMinTrail >= 2) {
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 60, 'open-meteo-forecast', $3::timestamptz)`,
        [ZONE_HAUTS_OUEST, `${DATE_EVALUEE}T08:00:00.000+04:00`, MAJ_METEO_ISO],
      );
    }
    await accesBdd.query(
      `INSERT INTO critere_securite (id, sentier_id, sensibilite, condition, zone_id, valide_recette)
       VALUES ($1, $2, 'vent', $3::jsonb, $4, TRUE)`,
      [
        uuidTest("comp03-critere-t2-extra"),
        ID_T2,
        JSON.stringify(condExtra),
        ZONE_HAUTS_OUEST,
      ],
    );
  }
  const maxPeche = Math.max(options.sp1, options.sp2);
  const placeholdersSerie: string[] = [];
  const valeursSerie: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_EVALUEE}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, string, number]> = [
      [ZONE_HAUTS_OUEST, "vent", ventVal],
      [ZONE_HAUTS_OUEST, "pluie", pluieVal],
      [ZONE_HAUTS_OUEST, "temperature", tempVal],
      [ZONE_HAUTS_OUEST, "ensoleillement", 800],
      [ZONE_OUEST_COTIER, "vent", maxPeche >= 1 ? 45 : 15],
      [ZONE_OUEST_COTIER, "pluie", maxPeche >= 3 ? 25 : 0],
      [ZONE_OUEST_COTIER, "temperature", 25],
      [ZONE_OUEST_COTIER, "ensoleillement", 800],
    ];
    for (const [zoneId, typeDonnee, valeur] of entrees) {
      const idx = valeursSerie.length;
      placeholdersSerie.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}::timestamptz)`,
      );
      valeursSerie.push(
        zoneId,
        creneauIso,
        typeDonnee,
        valeur,
        "open-meteo-forecast",
        MAJ_METEO_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le
     ) VALUES ${placeholdersSerie.join(", ")}`,
    valeursSerie,
  );

  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: Object.freeze({
          parSentier: Object.freeze({
            [ID_T1]: payloadTrailDefavorables(options.t1),
            [ID_T2]: payloadTrailDefavorables(options.t2),
          }),
        }),
        [ZONE_OUEST_COTIER]: Object.freeze({ ventKmh: 20 }),
      }),
    }),
    MAJ_METEO_ISO,
  );

  await accesBdd.query(`DELETE FROM donnees_marines`);
  const placeholdersMarines: string[] = [];
  const valeursMarines: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_EVALUEE}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, number]> = [
      [ID_SP1, options.sp1],
      [ID_SP2, options.sp2],
    ];
    for (const [spotId, nbDef] of entrees) {
      const idx = valeursMarines.length;
      const vent = nbDef >= 1 ? 45 : 15;
      const houle = nbDef >= 2 ? 2.5 : 0.5;
      const hauteurMaree =
        nbDef >= 4 ? Number((1.8 - h * 0.05).toFixed(2)) : 0.6;
      placeholdersMarines.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}, $${idx + 7}::timestamptz)`,
      );
      valeursMarines.push(
        spotId,
        creneauIso,
        houle,
        vent,
        hauteurMaree,
        "open-meteo-marine",
        MAJ_MARINES_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO donnees_marines (
       spot_id, creneau, houle, vent, hauteur_maree, source, maj_le
     ) VALUES ${placeholdersMarines.join(", ")}`,
    valeursMarines,
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: payloadPecheDefavorables(options.sp1),
        [ID_SP2]: payloadPecheDefavorables(options.sp2),
      }),
    }),
    MAJ_MARINES_ISO,
  );
}

async function configurerVigilanceOrangeOuestCotier(): Promise<void> {
  await accesBdd.query(
    `UPDATE vigilance SET niveau = 'orange', maj_le = $2::timestamptz WHERE zone_id = $1`,
    [ZONE_OUEST_COTIER, MAJ_VIGILANCES_ISO],
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "orange",
          zoneId: ZONE_OUEST_COTIER,
          majeure: true,
        }),
      ]),
      zonesSansVigilance: Object.freeze([ZONE_HAUTS_OUEST]),
    }),
    MAJ_VIGILANCES_ISO,
  );
}

/** Scénario E : classement absent en base. */
async function effacerClassementProfil(identifiant: string): Promise<void> {
  await accesBdd.query(
    `DELETE FROM classement_sport
      WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))`,
    [identifiant],
  );
}

function assertPasDeLibelleSortieFavorableOuPropice(corps: unknown): void {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  expect(texte.includes("sortie favorable")).toBe(false);
  expect(texte.includes("activité propice")).toBe(false);
  expect(texte.includes("activite propice")).toBe(false);
}

describe("CASE-COMP-03 — équivalence et départage sports favoris", () => {
  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesSansVigilanceMajeure();

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        marines: sourceMarines,
        vigilances: sourceVigilances,
      },
      tablesRegles: {
        comparateur: TABLE_COMPARATEUR_TEST,
      },
      parametresMetier: Object.freeze({
        "comparateur.rayon_proches_km": RAYON_PROCHES_KM,
        "comparateur.seuil_equivalence_r12": SEUIL_EQUIVALENCE_R12,
        "comparateur.peche_defavorable_sous": SEUIL_PECHE_DEFAVORABLE,
        fuseau: FUSEAU_REUNION,
      }),
    });

    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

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
    await reinitialiserBaseTest(accesBdd);
    configurerSourcesSansVigilanceMajeure();
  });

  it("test_CASE_COMP_03_acces_refuse_utilisateur_non_authentifie", async () => {
    await preparerReferentielBase();
    const clientAnonyme = creerClientTest(adresse);
    const reponse = await postJson(
      clientAnonyme,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );

    // AC-4 / cas limite 4
    expect(reponse.statut).toBe(401);
    assertCorpsMessageSeul(reponse.corps);
    expect(
      lireChamp(reponse.corps, "departageFavoris", "departage_favoris"),
    ).toBeUndefined();
    expect(
      lireChamp(reponse.corps, "scoreTrail", "activiteLaPlusPropice"),
    ).toBeUndefined();
  });

  it("test_CASE_COMP_03_equivalence_departage_sports_favoris", async () => {
    await preparerReferentielBase();

    // ========== Scénario A (AC-1) — scores 75/75, inversion du classement ==========
    // T1×1, T2×2 → trail max(75,50)=75 ; SP1×1, SP2×2 → pêche 75 ; écart 0 < 25
    await injecterScores({ t1: 1, t2: 2, sp1: 1, sp2: 2 });

    const clientPecheDabord = creerClientTest(adresse);
    await creerCompte(clientPecheDabord, COMPTE_A, CLASSEMENT_PECHE_DABORD);
    await connecter(clientPecheDabord, COMPTE_A);

    const reponseAPeche = await postJson(
      clientPecheDabord,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseAPeche.statut).toBe(200);
    expect(lireChamp(reponseAPeche.corps, "scoreTrail", "score_trail")).toBe(
      75,
    );
    expect(lireChamp(reponseAPeche.corps, "scorePeche", "score_peche")).toBe(
      75,
    );
    expect(
      lireChamp(reponseAPeche.corps, "departageFavoris", "departage_favoris"),
    ).toBe(ACTIVITE_PECHE);

    const clientTrailDabord = creerClientTest(adresse);
    await creerCompte(clientTrailDabord, COMPTE_B, CLASSEMENT_TRAIL_DABORD);
    await connecter(clientTrailDabord, COMPTE_B);

    const reponseATrail = await postJson(
      clientTrailDabord,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseATrail.statut).toBe(200);
    expect(lireChamp(reponseATrail.corps, "scoreTrail", "score_trail")).toBe(
      75,
    );
    expect(lireChamp(reponseATrail.corps, "scorePeche", "score_peche")).toBe(
      75,
    );
    expect(
      lireChamp(reponseATrail.corps, "departageFavoris", "departage_favoris"),
    ).toBe(ACTIVITE_TRAIL);

    // ========== Scénario B (AC-2, cas limite 1) — écart = 25, pas de départage ==========
    // Trail 100, pêche 75 ; profil pêche d'abord n'inverse pas
    await injecterScores({ t1: 0, t2: 1, sp1: 1, sp2: 2 });

    const reponseB = await postJson(
      clientPecheDabord,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseB.statut).toBe(200);
    expect(lireChamp(reponseB.corps, "scoreTrail", "score_trail")).toBe(100);
    expect(lireChamp(reponseB.corps, "scorePeche", "score_peche")).toBe(75);
    expect(
      lireChamp(reponseB.corps, "departageFavoris", "departage_favoris"),
    ).toBeNull();
    expect(
      lireChamp(
        reponseB.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBe(ACTIVITE_TRAIL);

    // ========== Scénario C (cas limite 2) — double défavorable prime ==========
    // T1×3=25, T2×4=0 → tous déf. ; SP1×3=25, SP2×4=0 → pêche 25 < 40
    await injecterScores({ t1: 3, t2: 4, sp1: 3, sp2: 4 });

    const reponseC = await postJson(
      clientPecheDabord,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseC.statut).toBe(200);
    expect(
      lireBooleen(
        reponseC.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(
      lireChamp(reponseC.corps, "departageFavoris", "departage_favoris"),
    ).toBeNull();
    expect(
      lireChamp(
        reponseC.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();

    // ========== Scénario D (AC-3, cas limite 3) — R-12 sous vigilance OUEST-COTIER ==========
    await injecterScores({ t1: 1, t2: 2, sp1: 1, sp2: 2 });
    await configurerVigilanceOrangeOuestCotier();

    const reponseD = await postJson(
      clientPecheDabord,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseD.statut).toBe(200);
    expect(
      lireChamp(reponseD.corps, "departageFavoris", "departage_favoris"),
    ).toBe(ACTIVITE_PECHE);
    const alerte = lireChamp(
      reponseD.corps,
      "alertePrioritaire",
      "alerte_prioritaire",
    );
    expect(alerte).toBeTruthy();
    expect(texteAgrege(alerte ?? reponseD.corps)).toMatch(/OUEST-COTIER/);
    expect(
      lireBooleen(
        reponseD.corps,
        "sortieJugeeFavorable",
        "sortie_jugee_favorable",
      ),
    ).toBe(false);
    assertPasDeLibelleSortieFavorableOuPropice(reponseD.corps);

    // ========== Scénario E — classement absent, aucune préférence inventée ==========
    configurerSourcesSansVigilanceMajeure();
    await injecterScores({ t1: 1, t2: 2, sp1: 1, sp2: 2 });

    const clientSansClassement = creerClientTest(adresse);
    await creerCompte(clientSansClassement, COMPTE_E, CLASSEMENT_TRAIL_DABORD);
    await effacerClassementProfil(COMPTE_E.identifiant);
    await connecter(clientSansClassement, COMPTE_E);

    const reponseE = await postJson(
      clientSansClassement,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE.statut).toBe(200);
    expect(
      lireChamp(reponseE.corps, "departageFavoris", "departage_favoris"),
    ).toBeNull();
    const messageE = texteAgrege(reponseE.corps).toLocaleLowerCase("fr-FR");
    expect(
      messageE.includes("classement") ||
        messageE.includes("renseigner") ||
        messageE.includes("favoris"),
    ).toBe(true);
    // Aucune activité désignée au titre de R-12 (Résultat attendu E)
    expect(
      lireChamp(
        reponseE.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
  });
});
