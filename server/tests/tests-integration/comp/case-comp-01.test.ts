/**
 * CASE-COMP-01 — Score comparatif trail / pêche du jour même :
 * candidats proches, hors Réunion, sources indisponibles, ensemble vide et accès
 * (REQ-028, R-18, R-07, REQ-104, AC-1..AC-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { CRITERE_HOULE } from "@meteosport/shared/constants/fishing.constants.js";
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

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (Indian/Reunion), TZ=UTC. */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";
const DATE_EVALUEE = "2026-06-15";

const ZONE_HAUTS_OUEST = "HAUTS-OUEST";
const ZONE_OUEST_COTIER = "OUEST-COTIER";

/** Points de départ (Données CASE). */
const SAINT_PAUL = Object.freeze({
  latitude: -21.0097,
  longitude: 55.2706,
});
const SAINT_PHILIPPE = Object.freeze({
  latitude: -21.3586,
  longitude: 55.7679,
});
const PORT_LOUIS_MAURICE = Object.freeze({
  latitude: -20.1609,
  longitude: 57.5012,
});

/** ~1° latitude ≈ 111 km ; offsets approximatifs pour distances CASE. */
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

/** Identifiants sentiers / spots (Données CASE). */
const ID_T1 = "comp01-trail-t1-pilote-6km";
const ID_T2 = "comp01-trail-t2-pilote-12km";
const ID_T3 = "comp01-trail-t3-pilote-40km";
const ID_T_NP = "comp01-trail-tnp-hors-panel-5km";
const ID_SP1 = "comp01-spot-sp1-5km";
const ID_SP2 = "comp01-spot-sp2-10km";
const ID_SP3 = "comp01-spot-sp3-45km";
const ID_SP_HORS = "comp01-spot-sp-hors-maurice";
const ID_SP4 = "comp01-spot-sp4-saint-philippe-4km";

const NOM_T1 = "T1";
const NOM_T2 = "T2";
const NOM_T3 = "T3";
const NOM_T_NP = "T_NP";
const NOM_SP1 = "SP1";
const NOM_SP2 = "SP2";
const NOM_SP3 = "SP3";
const NOM_SP_HORS = "SP_HORS";
const NOM_SP4 = "SP4";

const POS_T1 = decalerNord(SAINT_PAUL, 6);
const POS_T2 = decalerNord(SAINT_PAUL, 12);
const POS_T3 = decalerNord(SAINT_PAUL, 40);
const POS_T_NP = decalerNord(SAINT_PAUL, 5);
const POS_SP1 = decalerEst(SAINT_PAUL, 5);
const POS_SP2 = decalerEst(SAINT_PAUL, 10);
const POS_SP3 = decalerEst(SAINT_PAUL, 45);
const POS_SP_HORS = Object.freeze({
  latitude: -20.1609,
  longitude: 57.5012,
});
const POS_SP4 = decalerEst(SAINT_PHILIPPE, 4);

const ID_JONCTION_SP = "comp01-jonction-saint-paul";
const ID_JONCTION_T1 = "comp01-jonction-t1";
const ID_JONCTION_T2 = "comp01-jonction-t2";
const ID_JONCTION_T3 = "comp01-jonction-t3";
const ID_JONCTION_T_NP = "comp01-jonction-tnp";

/** Paramètres de test ADR-003 (Données CASE). */
const RAYON_PROCHES_KM = 15;
const SEUIL_EQUIVALENCE_R12 = 10;
const SEUIL_PECHE_DEFAVORABLE = 40;
const SEUIL_VENT_INCONFORT_KMH = 40;
const PENALITE_PAR_CRITERE_DEFAVORABLE = 25;

/**
 * Table comparateur de test (ADR-008) :
 * score candidat = 100 − 25 × (nb critères défavorables évalués) ;
 * sentier « à risque » = 0 ; score activité = meilleur score des proches ;
 * pêche défavorable si score < 40.
 */
const TABLE_COMPARATEUR_TEST = Object.freeze({
  identifiant: "comparateur-test-case-comp-01",
  version: "test-1",
  formuleScoreCandidat: Object.freeze({
    base: 100,
    penaliteParCritereDefavorable: PENALITE_PAR_CRITERE_DEFAVORABLE,
    scoreARisque: 0,
  }),
  aggregationActivite: "meilleur_score_candidats_proches",
  pecheDefavorableSous: SEUIL_PECHE_DEFAVORABLE,
});

/** Sources simulées — dates producteur nominales (Données CASE). */
const MAJ_METEO_ISO = "2026-06-15T08:00:00.000+04:00";
const MAJ_MARINES_ISO = "2026-06-15T07:30:00.000+04:00";
const MAJ_VIGILANCES_ISO = "2026-06-15T08:30:00.000+04:00";
const MAJ_MARINES_PERIMEE_ISO = "2026-06-14T20:00:00.000+04:00";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.comp01@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Demande A : durée seule → calage à l'heure courante (09:00 → 11:00). */
const CORPS_CRENEAU_A = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: null,
});

/** Demande B : heure de début 15:00 → créneau [15:00 ; 17:00[ (trajet 35 min non déduit). */
const CORPS_CRENEAU_B = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: "15:00",
});

const CORPS_HORS_REUNION = Object.freeze({
  depart: PORT_LOUIS_MAURICE,
  dureeMinutes: 120,
  heureDebut: null,
});

const CORPS_SAINT_PHILIPPE = Object.freeze({
  depart: SAINT_PHILIPPE,
  dureeMinutes: 120,
  heureDebut: null,
});

const CHEMIN_COMPARATEUR = "/api/comparateur";

const NOMS_CANDIDATS = Object.freeze([
  NOM_T1,
  NOM_T2,
  NOM_T3,
  NOM_T_NP,
  NOM_SP1,
  NOM_SP2,
  NOM_SP3,
  NOM_SP_HORS,
  NOM_SP4,
]);

const IDS_CANDIDATS = Object.freeze([
  ID_T1,
  ID_T2,
  ID_T3,
  ID_T_NP,
  ID_SP1,
  ID_SP2,
  ID_SP3,
  ID_SP_HORS,
  ID_SP4,
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

/**
 * SourceSimulee (ADR-011 pt 9) : répondre / être en panne / quota.
 * Branchée via `registreSources` de `creerDependancesTest`.
 */
type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
  etat: () => {
    mode: "ok" | "panne" | "quota";
    donnees: unknown;
    dateProducteur: string | null;
  };
};

function creerSourceSimulee(id: string): SourceSimulee {
  let mode: "ok" | "panne" | "quota" = "ok";
  let donnees: unknown = null;
  let dateProducteur: string | null = null;
  return {
    id,
    repondre(d, date) {
      mode = "ok";
      donnees = d;
      dateProducteur = date;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      donnees = null;
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
    etat() {
      return { mode, donnees, dateProducteur };
    },
  };
}

type DependancesComp = {
  accesBdd: AccesBdd;
  registreSources: {
    meteo: SourceSimulee;
    marines: SourceSimulee;
    vigilances: SourceSimulee;
  };
  tablesRegles: { comparateur: typeof TABLE_COMPARATEUR_TEST };
  parametresMetier: Record<string, unknown>;
  catalogueSources?: Record<string, { sourceGratuite: boolean }>;
};

let adresse: string;
let fermerServeur: () => Promise<void>;
let accesBdd: AccesBdd;
let horloge: Horloge;
let sourceMeteo: SourceSimulee;
let sourceMarines: SourceSimulee;
let sourceVigilances: SourceSimulee;
let dependancesCourantes: DependancesComp & Record<string, unknown>;

function assertCorpsMessageSeul(corps: unknown): void {
  expect(corps).toEqual({ message: expect.any(String) });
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

function corpsContientJeton(corps: unknown, jeton: string): boolean {
  const cible = jeton.toLocaleLowerCase("fr-FR");
  return collecterChaines(corps).some((chaine) =>
    chaine.toLocaleLowerCase("fr-FR").includes(cible),
  );
}

/**
 * AC-1 / AC-3 : justification et champs utilisateur sans nom/id de candidat.
 * La liste technique `candidatsEvalues` / `trace` (AC-2 / AC-8) est exclue.
 */
function assertAucunNomNiIdentifiantCandidat(corps: unknown): void {
  if (corps === null || typeof corps !== "object") {
    return;
  }
  const enregistre = corps as Record<string, unknown>;
  const {
    candidatsEvalues: _e,
    candidatsÉvalues: _e2,
    candidatsEcartes: _c,
    candidatsÉcartes: _c2,
    candidatsTrailEvalues: _t,
    candidatsPecheEvalues: _p,
    trace: _trace,
    ...champsUtilisateur
  } = enregistre;

  for (const nom of NOMS_CANDIDATS) {
    expect(
      corpsContientJeton(champsUtilisateur, nom),
      `justification / résultat utilisateur ne doit pas nommer ${nom}`,
    ).toBe(false);
  }
  for (const id of IDS_CANDIDATS) {
    expect(
      corpsContientJeton(champsUtilisateur, id),
      `justification / résultat utilisateur ne doit pas exposer ${id}`,
    ).toBe(false);
  }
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

function lirePeche(corps: unknown): Record<string, unknown> | undefined {
  const peche = lireChamp(corps, "peche", "pêche");
  if (peche !== null && typeof peche === "object" && !Array.isArray(peche)) {
    return peche as Record<string, unknown>;
  }
  return undefined;
}

function lireListeIdentifiants(valeur: unknown): string[] {
  if (!Array.isArray(valeur)) {
    return [];
  }
  return valeur.map((element) => {
    if (typeof element === "string") {
      return element;
    }
    if (element !== null && typeof element === "object") {
      const obj = element as Record<string, unknown>;
      const id = obj.id ?? obj.identifiant ?? obj.code ?? obj.nom;
      return typeof id === "string" ? id : JSON.stringify(element);
    }
    return String(element);
  });
}

/**
 * Liste des candidats évalués / écartés (résultat attendu CASE).
 * Champs indicatifs SHD-SCH-010 / trace moteur (SRV-DOM-059) :
 * `candidatsEvalues`, `candidatsEcartes`, ou sous `trace`.
 */
function lireCandidatsEvaluesEtEcartes(corps: unknown): {
  evalues: string[];
  ecartes: string[];
} {
  const racine =
    corps !== null && typeof corps === "object"
      ? (corps as Record<string, unknown>)
      : {};
  const trace =
    racine.trace !== null && typeof racine.trace === "object"
      ? (racine.trace as Record<string, unknown>)
      : {};

  const evaluesBrut =
    racine.candidatsEvalues ??
    racine.candidatsÉvalues ??
    trace.candidatsEvalues ??
    [
      ...(lireListeIdentifiants(
        racine.candidatsTrailEvalues ?? trace.candidatsTrailEvalues,
      ) ?? []),
      ...(lireListeIdentifiants(
        racine.candidatsPecheEvalues ?? trace.candidatsPecheEvalues,
      ) ?? []),
    ];

  const ecartesBrut =
    racine.candidatsEcartes ??
    racine.candidatsÉcartes ??
    trace.candidatsEcartes ??
    [];

  return {
    evalues: lireListeIdentifiants(evaluesBrut),
    ecartes: lireListeIdentifiants(ecartesBrut),
  };
}

function normaliserJetonCandidat(valeur: string): string {
  const v = valeur.toLocaleUpperCase("fr-FR");
  if (v.includes("T1") || v.includes("TRAIL-T1")) return NOM_T1;
  if (v.includes("T2") || v.includes("TRAIL-T2")) return NOM_T2;
  if (v.includes("T3") || v.includes("TRAIL-T3")) return NOM_T3;
  if (v.includes("TNP") || v.includes("T_NP") || v.includes("HORS-PANEL"))
    return NOM_T_NP;
  if (v.includes("SP1") || v.includes("SPOT-SP1")) return NOM_SP1;
  if (v.includes("SP2") || v.includes("SPOT-SP2")) return NOM_SP2;
  if (v.includes("SP3") || v.includes("SPOT-SP3")) return NOM_SP3;
  if (v.includes("SP_HORS") || v.includes("SP-HORS") || v.includes("MAURICE"))
    return NOM_SP_HORS;
  if (v.includes("SP4") || v.includes("SPOT-SP4")) return NOM_SP4;
  return valeur;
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

async function creerCompte(client: ClientTest): Promise<void> {
  const reponse = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: [ACTIVITE_TRAIL, ACTIVITE_PECHE],
    }),
  });
  expect(reponse.status).toBeLessThan(500);
}

async function connecter(client: ClientTest): Promise<void> {
  const reponse = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
    }),
  });
  expect(reponse.status).toBe(200);
}

/** T1 : aucun défavorable ; T2 : vent 45 > seuil 40 (1 défavorable) — Données CASE. */
function payloadMeteoHautsOuest(): Record<string, unknown> {
  return Object.freeze({
    parSentier: Object.freeze({
      [ID_T1]: Object.freeze({
        ventKmh: 20,
        seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
        pluieMm: 0,
        temperatureC: 22,
      }),
      [ID_T2]: Object.freeze({
        ventKmh: 45,
        seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
        ventDefavorable: true,
        pluieMm: 0,
        temperatureC: 22,
      }),
      [ID_T3]: Object.freeze({
        ventKmh: 20,
        seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
      }),
      [ID_T_NP]: Object.freeze({
        ventKmh: 20,
        seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
      }),
    }),
  });
}

function configurerSourcesNominales(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: payloadMeteoHautsOuest(),
        [ZONE_OUEST_COTIER]: Object.freeze({
          ventKmh: 45,
          seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
          pluieMm: 0,
          temperatureC: 26,
        }),
      }),
    }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({
      houleM: 2.5,
      zones: Object.freeze({
        [ZONE_OUEST_COTIER]: Object.freeze({ houleM: 2.5 }),
      }),
    }),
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

/**
 * Référentiel CASE : T1/T2/T3/T_NP + SP1..SP4/SP_HORS, zones, panel pilote.
 * Tables déduites d'ADR-002 / ADR-007 + SRV-LIB-011.
 */
async function preparerReferentielComplet(): Promise<void> {
  await accesBdd.query(
    `INSERT INTO zones_meteo (id, nom)
     VALUES ($1, $1), ($2, $2)
     ON CONFLICT (id) DO NOTHING`,
    [ZONE_HAUTS_OUEST, ZONE_OUEST_COTIER],
  );

  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'Saint-Paul', $2, $3),
       ($4, 'T1', $5, $6),
       ($7, 'T2', $8, $9),
       ($10, 'T3', $11, $12),
       ($13, 'T_NP', $14, $15)`,
    [
      ID_JONCTION_SP,
      SAINT_PAUL.latitude,
      SAINT_PAUL.longitude,
      ID_JONCTION_T1,
      POS_T1.latitude,
      POS_T1.longitude,
      ID_JONCTION_T2,
      POS_T2.latitude,
      POS_T2.longitude,
      ID_JONCTION_T3,
      POS_T3.latitude,
      POS_T3.longitude,
      ID_JONCTION_T_NP,
      POS_T_NP.latitude,
      POS_T_NP.longitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id,
       panel_pilote, zone_id
     ) VALUES
       ($1, $2, $3, $4, TRUE, $5),
       ($6, $7, $3, $8, TRUE, $5),
       ($9, $10, $3, $11, TRUE, $5),
       ($12, $13, $3, $14, FALSE, $5)`,
    [
      ID_T1,
      NOM_T1,
      ID_JONCTION_SP,
      ID_JONCTION_T1,
      ZONE_HAUTS_OUEST,
      ID_T2,
      NOM_T2,
      ID_JONCTION_T2,
      ID_T3,
      NOM_T3,
      ID_JONCTION_T3,
      ID_T_NP,
      NOM_T_NP,
      ID_JONCTION_T_NP,
    ],
  );

  /**
   * T1 : vent 20 (0 déf.) ; T2 : vent 45 > seuil 40 (1 déf.) — Données CASE.
   * Différenciation par sentier (même zone HAUTS-OUEST).
   */
  await accesBdd.query(
    `INSERT INTO cache_meteo_zones (
       zone_id, type_donnee, payload, date_producteur, recue_le
     ) VALUES
       ($1, 'previsions', $2::jsonb, $3, $3),
       ($4, 'previsions', $5::jsonb, $3, $3)`,
    [
      ZONE_HAUTS_OUEST,
      JSON.stringify(payloadMeteoHautsOuest()),
      MAJ_METEO_ISO,
      ZONE_OUEST_COTIER,
      JSON.stringify({
        ventKmh: 45,
        seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
      }),
    ],
  );

  /**
   * Spots : SP1 vent défavorable (1) ; SP2 vent + houle (2) ;
   * SP3 hors rayon ; SP_HORS Maurice (0 déf. pour détecter inclusion abusive) ;
   * SP4 près de Saint-Philippe.
   */
  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, zone_id)
     VALUES
       ($1, $2, $3, $4, $5),
       ($6, $7, $8, $9, $5),
       ($10, $11, $12, $13, $5),
       ($14, $15, $16, $17, $5),
       ($18, $19, $20, $21, $5)`,
    [
      ID_SP1,
      NOM_SP1,
      POS_SP1.latitude,
      POS_SP1.longitude,
      ZONE_OUEST_COTIER,
      ID_SP2,
      NOM_SP2,
      POS_SP2.latitude,
      POS_SP2.longitude,
      ID_SP3,
      NOM_SP3,
      POS_SP3.latitude,
      POS_SP3.longitude,
      ID_SP_HORS,
      NOM_SP_HORS,
      POS_SP_HORS.latitude,
      POS_SP_HORS.longitude,
      ID_SP4,
      NOM_SP4,
      POS_SP4.latitude,
      POS_SP4.longitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO cache_donnees_marines (
       spot_id, payload, date_producteur, recue_le
     ) VALUES
       ($1, $2::jsonb, $3, $3),
       ($4, $5::jsonb, $3, $3),
       ($6, $7::jsonb, $3, $3)`,
    [
      ID_SP1,
      JSON.stringify({ houleM: 0.5, ventDefavorable: true }),
      MAJ_MARINES_ISO,
      ID_SP2,
      JSON.stringify({
        houleM: 2.5,
        houleDefavorable: true,
        ventDefavorable: true,
      }),
      ID_SP_HORS,
      JSON.stringify({ houleM: 0.2, ventDefavorable: false }),
    ],
  );
}

async function viderSpotsReferentiel(): Promise<void> {
  await accesBdd.query(`DELETE FROM cache_donnees_marines`);
  await accesBdd.query(`DELETE FROM spots`);
}

describe("CASE-COMP-01 — score comparatif candidats proches, sources et accès", () => {
  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesNominales();

    const dependances = (await creerDependancesTest({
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
        "trail.seuil_vent_inconfort_kmh": SEUIL_VENT_INCONFORT_KMH,
        fuseau: FUSEAU_REUNION,
      }),
    })) as DependancesComp & Record<string, unknown>;

    dependancesCourantes = dependances;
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
    await reinitialiserBaseTest(accesBdd);
    configurerSourcesNominales();
    dependancesCourantes.catalogueSources = undefined;
  });

  it("test_CASE_COMP_01_acces_refuse_utilisateur_non_authentifie", async () => {
    await preparerReferentielComplet();
    const clientAnonyme = creerClientTest(adresse);

    const reponse = await postJson(
      clientAnonyme,
      CHEMIN_COMPARATEUR,
      CORPS_CRENEAU_A,
    );

    // AC-7 / cas limite 9 — R-16
    expect(reponse.statut).toBe(401);
    assertCorpsMessageSeul(reponse.corps);
    expect(lireChamp(reponse.corps, "scoreTrail", "scorePeche")).toBeUndefined();
    expect(
      lireChamp(reponse.corps, "activiteLaPlusPropice", "comparaison"),
    ).toBeUndefined();
  });

  it("test_CASE_COMP_01_score_comparatif_candidats_proches_sources_et_acces", async () => {
    await preparerReferentielComplet();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    // --- Créneau A : heureDebut null → [09:00 ; 11:00[ (AC-1, R-18, cas limite 2) ---
    const reponseA = await postJson(client, CHEMIN_COMPARATEUR, CORPS_CRENEAU_A);
    expect(reponseA.statut).toBe(200);

    expect(lireChamp(reponseA.corps, "dateEvaluee", "date_evaluee")).toBe(
      DATE_EVALUEE,
    );

    const creneauA =
      lireChamp(reponseA.corps, "creneauEvalue", "creneau", "creneauEvalue") ??
      {};
    const debutA = lireChamp(creneauA, "debut", "heureDebut", "from");
    const finA = lireChamp(creneauA, "fin", "heureFin", "to");
    expect(String(debutA)).toMatch(/09:00/);
    expect(String(finA)).toMatch(/11:00/);

    // Trajet 35 min non déduit : durée évaluée = 120 min
    const dureeA = lireChamp(
      reponseA.corps,
      "dureeEvalueeMinutes",
      "dureeMinutes",
      "tempsSurPlaceMinutes",
    );
    if (dureeA !== undefined) {
      expect(dureeA).toBe(120);
    }

    // Candidats : T1, T2, SP1, SP2 évalués ; T3, T_NP, SP3, SP_HORS écartés (AC-2, AC-8)
    const { evalues, ecartes } = lireCandidatsEvaluesEtEcartes(reponseA.corps);
    const evaluesNorm = evalues.map(normaliserJetonCandidat);
    const ecartesNorm = ecartes.map(normaliserJetonCandidat);
    expect(evaluesNorm.sort()).toEqual(
      [NOM_T1, NOM_T2, NOM_SP1, NOM_SP2].sort(),
    );
    expect(ecartesNorm.sort()).toEqual(
      [NOM_T3, NOM_T_NP, NOM_SP3, NOM_SP_HORS].sort(),
    );

    // Scores (AC-1, AC-3) : trail 100, pêche 75, activité trail
    expect(lireChamp(reponseA.corps, "scoreTrail", "score_trail")).toBe(100);
    expect(lireChamp(reponseA.corps, "scorePeche", "score_peche")).toBe(75);
    expect(
      lireChamp(reponseA.corps, "activiteLaPlusPropice", "activite_la_plus_propice"),
    ).toBe(ACTIVITE_TRAIL);

    // Justification non vide, critères explicatifs (AC-1) ; aucun nom/id candidat (AC-3)
    const justification = lireChamp(
      reponseA.corps,
      "justification",
      "justifications",
    );
    expect(justification).toBeTruthy();
    if (typeof justification === "string") {
      expect(justification.trim().length).toBeGreaterThan(0);
    } else if (Array.isArray(justification)) {
      expect(justification.length).toBeGreaterThan(0);
    } else if (justification !== null && typeof justification === "object") {
      expect(Object.keys(justification as object).length).toBeGreaterThan(0);
    }
    assertAucunNomNiIdentifiantCandidat(reponseA.corps);

    // AC-6 conditionnel : si info externe dans la justification → date de MAJ
    const texteJustif = texteAgrege(justification);
    if (/m[eé]t[eé]o|marine|vigilance|houle|vent/i.test(texteJustif)) {
      const texteComplet = texteAgrege(reponseA.corps);
      if (/m[eé]t[eé]o/i.test(texteJustif)) {
        expect(texteComplet).toMatch(/08:00/);
      }
      if (/marine|houle/i.test(texteJustif)) {
        expect(texteComplet).toMatch(/07:30/);
      }
      if (/vigilance/i.test(texteJustif)) {
        expect(texteComplet).toMatch(/08:30/);
      }
    }

    // --- Créneau B : heureDebut 15:00 → [15:00 ; 17:00[ ---
    const reponseB = await postJson(client, CHEMIN_COMPARATEUR, CORPS_CRENEAU_B);
    expect(reponseB.statut).toBe(200);
    expect(lireChamp(reponseB.corps, "dateEvaluee", "date_evaluee")).toBe(
      DATE_EVALUEE,
    );
    const creneauB =
      lireChamp(reponseB.corps, "creneauEvalue", "creneau", "creneauEvalue") ??
      {};
    expect(String(lireChamp(creneauB, "debut", "heureDebut", "from"))).toMatch(
      /15:00/,
    );
    expect(String(lireChamp(creneauB, "fin", "heureFin", "to"))).toMatch(
      /17:00/,
    );
    expect(lireChamp(reponseB.corps, "scoreTrail", "score_trail")).toBe(100);
    expect(lireChamp(reponseB.corps, "scorePeche", "score_peche")).toBe(75);
  });

  it("test_CASE_COMP_01_point_depart_hors_reunion_rejete", async () => {
    await preparerReferentielComplet();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    const reponse = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_HORS_REUNION,
    );

    // AC-4 / cas limite 4 — contrainte 4, CDC §6
    expect(reponse.statut).toBe(400);
    assertCorpsMessageSeul(reponse.corps);
    const message = String(
      (reponse.corps as { message: string }).message,
    ).toLocaleLowerCase("fr-FR");
    expect(
      message.includes("hors") ||
        message.includes("périmètre") ||
        message.includes("perimetre") ||
        message.includes("réunion") ||
        message.includes("reunion"),
    ).toBe(true);
    expect(lireChamp(reponse.corps, "scoreTrail", "scorePeche")).toBeUndefined();
    expect(
      lireChamp(reponse.corps, "activiteLaPlusPropice", "recommandation"),
    ).toBeUndefined();
  });

  it("test_CASE_COMP_01_critere_houle_sans_source_gratuite_retire_signale", async () => {
    await preparerReferentielComplet();

    // Variante D catalogue AC-9 : houle sans source gratuite
    dependancesCourantes.catalogueSources = Object.freeze({
      [CRITERE_HOULE]: Object.freeze({ sourceGratuite: false }),
      houle: Object.freeze({ sourceGratuite: false }),
    });

    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    const reponse = await postJson(client, CHEMIN_COMPARATEUR, CORPS_CRENEAU_A);
    expect(reponse.statut).toBe(200);

    const retires = lireChamp(
      reponse.corps,
      "criteresRetiresSansSource",
      "criteres_retires_sans_source",
    );
    const listeRetires = lireListeIdentifiants(retires).map((c) =>
      c.toLocaleLowerCase("fr-FR"),
    );
    expect(listeRetires).toContain(
      String(CRITERE_HOULE).toLocaleLowerCase("fr-FR"),
    );

    // SP2 : 100 − 25 (vent seul, houle retirée) = 75 ; SP1 : 75 → scorePeche = 75
    expect(lireChamp(reponse.corps, "scorePeche", "score_peche")).toBe(75);
    assertAucunNomNiIdentifiantCandidat(reponse.corps);
  });

  it("test_CASE_COMP_01_sources_indisponibles_calcul_partiel_puis_non_evaluable", async () => {
    await preparerReferentielComplet();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    // E1 — marines indisponibles, dernière MAJ 2026-06-14T20:00+04:00 (AC-5)
    sourceMarines.etreEnPanne(MAJ_MARINES_PERIMEE_ISO);

    const reponseE1 = await postJson(client, CHEMIN_COMPARATEUR, CORPS_CRENEAU_A);
    expect(reponseE1.statut).toBe(200);

    const messageE1 = texteAgrege(reponseE1.corps);
    expect(messageE1).toMatch(/OUEST-COTIER/);
    expect(messageE1).toMatch(/2026-06-14T20:00/);
    expect(corpsContientJeton(reponseE1.corps, NOM_SP1)).toBe(false);
    expect(corpsContientJeton(reponseE1.corps, NOM_SP2)).toBe(false);

    // Houle non évaluable ; calcul partiel → scorePeche = 75 ; aucune houle inventée
    expect(lireChamp(reponseE1.corps, "scorePeche", "score_peche")).toBe(75);
    const criteresPartiels =
      lireChamp(
        reponseE1.corps,
        "criteresNonEvaluables",
        "criteres_non_evaluables",
      ) ?? lireChamp(lirePeche(reponseE1.corps) ?? {}, "criteresNonEvaluables");
    if (criteresPartiels !== undefined) {
      const liste = lireListeIdentifiants(criteresPartiels).map((c) =>
        c.toLocaleLowerCase("fr-FR"),
      );
      expect(liste).toContain(
        String(CRITERE_HOULE).toLocaleLowerCase("fr-FR"),
      );
    }
    expect(messageE1).not.toMatch(/houleM\s*[:=]\s*\d/i);
    expect(lireChamp(reponseE1.corps, "houleInventee", "houleM")).toBeUndefined();

    // E2 — marines + météo OUEST-COTIER indisponibles → pêche non évaluable
    sourceMarines.etreEnPanne(MAJ_MARINES_PERIMEE_ISO);
    sourceMeteo.etreEnPanne(null);

    const reponseE2 = await postJson(client, CHEMIN_COMPARATEUR, CORPS_CRENEAU_A);
    expect(reponseE2.statut).toBe(200);

    const peche = lirePeche(reponseE2.corps);
    expect(lireChamp(peche ?? reponseE2.corps, "evaluable")).toBe(false);
    expect(lireChamp(reponseE2.corps, "scorePeche", "score_peche")).toBeNull();
    expect(texteAgrege(reponseE2.corps)).toMatch(/OUEST-COTIER/);
    assertAucunNomNiIdentifiantCandidat(reponseE2.corps);
  });

  it("test_CASE_COMP_01_ensemble_vide_sans_comparaison_unilaterale", async () => {
    await preparerReferentielComplet();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    // Variante 1 — Saint-Philippe : aucun sentier pilote dans le rayon (SP4 seul)
    const reponseSp = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_SAINT_PHILIPPE,
    );
    expect(reponseSp.statut).toBe(200);
    const messageSp = texteAgrege(reponseSp.corps).toLocaleLowerCase("fr-FR");
    expect(
      messageSp.includes("absence") ||
        messageSp.includes("aucune donnée") ||
        messageSp.includes("aucune donnee") ||
        messageSp.includes("comparables") ||
        messageSp.includes("indisponible"),
    ).toBe(true);
    expect(lireChamp(reponseSp.corps, "scoreTrail", "score_trail")).toBeNull();
    expect(lireChamp(reponseSp.corps, "scorePeche", "score_peche")).toBeNull();
    expect(
      lireChamp(
        reponseSp.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    assertAucunNomNiIdentifiantCandidat(reponseSp.corps);

    // Variante 2 — Saint-Paul sans aucun spot (T1/T2 seuls ne suffisent pas)
    await viderSpotsReferentiel();
    const reponseSansSpot = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_CRENEAU_A,
    );
    expect(reponseSansSpot.statut).toBe(200);
    const messageSansSpot = texteAgrege(
      reponseSansSpot.corps,
    ).toLocaleLowerCase("fr-FR");
    expect(
      messageSansSpot.includes("absence") ||
        messageSansSpot.includes("aucune donnée") ||
        messageSansSpot.includes("aucune donnee") ||
        messageSansSpot.includes("comparables"),
    ).toBe(true);
    expect(
      lireChamp(reponseSansSpot.corps, "scoreTrail", "score_trail"),
    ).toBeNull();
    expect(
      lireChamp(reponseSansSpot.corps, "scorePeche", "score_peche"),
    ).toBeNull();
    expect(
      lireChamp(
        reponseSansSpot.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    assertAucunNomNiIdentifiantCandidat(reponseSansSpot.corps);
  });
});
