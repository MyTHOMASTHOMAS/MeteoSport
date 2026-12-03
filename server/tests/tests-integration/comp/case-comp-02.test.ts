/**
 * CASE-COMP-02 — Double défavorable, vigilance officielle majeure
 * et indisponibilité des vigilances dans le comparateur
 * (REQ-028, R-19, R-07, AC-1..AC-7).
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
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (TZ=UTC). */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";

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

/** Sentiers / spots proches uniquement (Données CASE-COMP-02). */
const ID_T1 = "comp02-trail-t1";
const ID_T2 = "comp02-trail-t2";
const ID_SP1 = "comp02-spot-sp1";
const ID_SP2 = "comp02-spot-sp2";
const ID_JONCTION_SP = "comp02-jonction-sp";
const ID_JONCTION_T1 = "comp02-jonction-t1";
const ID_JONCTION_T2 = "comp02-jonction-t2";
const ID_ADMIN_FORCAGE = "comp02-admin-forcage";

const POS_T1 = decalerNord(SAINT_PAUL, 6);
const POS_T2 = decalerNord(SAINT_PAUL, 12);
const POS_SP1 = decalerEst(SAINT_PAUL, 5);
const POS_SP2 = decalerEst(SAINT_PAUL, 10);

const SEUIL_EQUIVALENCE_R12 = 10;
const SEUIL_PECHE_DEFAVORABLE = 40;
const SEUIL_VENT_INCONFORT_KMH = 40;
const SEUIL_PLUIES_RISQUE_MM = 50;
const PLUIES_SIMULEES_B_PRIME_MM = 80;
const RAYON_PROCHES_KM = 15;
const PENALITE_PAR_CRITERE = 25;

const TABLE_COMPARATEUR_TEST = Object.freeze({
  identifiant: "comparateur-test-case-comp-02",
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
const MAJ_VIGILANCES_PERIMEE_ISO = "2026-06-14T17:00:00.000+04:00";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.comp02@exemple.re",
  motDePasse: "Sentier-2026",
});

const CORPS_COMPARATEUR = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: null,
});

const CHEMIN_COMPARATEUR = "/api/comparateur";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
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
      void mode;
      void donnees;
      void dateProducteur;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      donnees = null;
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
  };
}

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

/**
 * Critères défavorables injectés pour un sentier (vent / pluie / chaleur).
 * `nb` = 0 → aucun ; `nb` = 3 → scénario B sur T1.
 */
function payloadTrailDefavorables(nb: number): Record<string, unknown> {
  return Object.freeze({
    ventDefavorable: nb >= 1,
    pluieDefavorable: nb >= 2,
    chaleurDefavorable: nb >= 3,
    ventKmh: nb >= 1 ? 45 : 20,
    seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
    cumulPluiesMm: 0,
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

function configurerSourcesNominalesSansVigilanceMajeure(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: payloadTrailDefavorables(0),
        [ZONE_OUEST_COTIER]: Object.freeze({ ventKmh: 20 }),
      }),
    }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({ zones: Object.freeze({ [ZONE_OUEST_COTIER]: {} }) }),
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
       ($7, 'T2', $8, $9)`,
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
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id, panel_pilote, zone_id
     ) VALUES
       ($1, 'T1', $2, $3, TRUE, $4),
       ($5, 'T2', $2, $6, TRUE, $4)`,
    [
      ID_T1,
      ID_JONCTION_SP,
      ID_JONCTION_T1,
      ZONE_HAUTS_OUEST,
      ID_T2,
      ID_JONCTION_T2,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, zone_id)
     VALUES
       ($1, 'SP1', $2, $3, $4),
       ($5, 'SP2', $6, $7, $4)`,
    [
      ID_SP1,
      POS_SP1.latitude,
      POS_SP1.longitude,
      ZONE_OUEST_COTIER,
      ID_SP2,
      POS_SP2.latitude,
      POS_SP2.longitude,
    ],
  );
}

async function injecterForcage(
  sentierId: string,
  etat: string,
  motif: string,
): Promise<void> {
  await accesBdd.query(
    `INSERT INTO forcages (
       sentier_id, etat, auteur_id, motif, cree_le, expire_le, retire_le
     ) VALUES ($1, $2, $3, $4, $5, NULL, NULL)`,
    [sentierId, etat, ID_ADMIN_FORCAGE, motif, INSTANT_FIXE_ISO],
  );
}

async function injecterCriteresTrail(options: {
  t1Defavorables: number;
  t2VentDefavorable?: boolean;
  t2CumulPluiesMm?: number;
}): Promise<void> {
  const t2 = Object.freeze({
    ...payloadTrailDefavorables(options.t2VentDefavorable ? 1 : 0),
    ventDefavorable: options.t2VentDefavorable === true,
    ventKmh: options.t2VentDefavorable === true ? 45 : 20,
    cumulPluiesMm: options.t2CumulPluiesMm ?? 0,
    seuilPluiesRisqueMm: SEUIL_PLUIES_RISQUE_MM,
  });

  await accesBdd.query(`DELETE FROM cache_meteo_zones WHERE zone_id = $1`, [
    ZONE_HAUTS_OUEST,
  ]);
  await accesBdd.query(
    `INSERT INTO cache_meteo_zones (
       zone_id, type_donnee, payload, date_producteur, recue_le
     ) VALUES ($1, 'previsions', $2::jsonb, $3, $3)`,
    [
      ZONE_HAUTS_OUEST,
      JSON.stringify({
        t1: payloadTrailDefavorables(options.t1Defavorables),
        t2,
        parSentier: Object.freeze({
          [ID_T1]: payloadTrailDefavorables(options.t1Defavorables),
          [ID_T2]: t2,
        }),
      }),
      MAJ_METEO_ISO,
    ],
  );

  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: Object.freeze({
          parSentier: Object.freeze({
            [ID_T1]: payloadTrailDefavorables(options.t1Defavorables),
            [ID_T2]: t2,
          }),
        }),
        [ZONE_OUEST_COTIER]: Object.freeze({ ventKmh: 20 }),
      }),
    }),
    MAJ_METEO_ISO,
  );
}

async function injecterPeche(sp1Def: number, sp2Def: number): Promise<void> {
  await accesBdd.query(`DELETE FROM cache_donnees_marines`);
  await accesBdd.query(
    `INSERT INTO cache_donnees_marines (
       spot_id, payload, date_producteur, recue_le
     ) VALUES
       ($1, $2::jsonb, $3, $3),
       ($4, $5::jsonb, $3, $3)`,
    [
      ID_SP1,
      JSON.stringify(payloadPecheDefavorables(sp1Def)),
      MAJ_MARINES_ISO,
      ID_SP2,
      JSON.stringify(payloadPecheDefavorables(sp2Def)),
    ],
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: payloadPecheDefavorables(sp1Def),
        [ID_SP2]: payloadPecheDefavorables(sp2Def),
      }),
    }),
    MAJ_MARINES_ISO,
  );
}

function configurerVigilanceOrangeHautsOuest(): void {
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "orange",
          zoneId: ZONE_HAUTS_OUEST,
          majeure: true,
        }),
      ]),
    }),
    MAJ_VIGILANCES_ISO,
  );
}

function assertPasDeLibellePropiceOuFavorable(corps: unknown): void {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  expect(texte.includes("plus propice")).toBe(false);
  expect(texte.includes("sortie favorable")).toBe(false);
}

function assertPasSansVigilanceInventee(corps: unknown): void {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  expect(texte.includes("sans vigilance")).toBe(false);
  expect(lireChamp(corps, "sansVigilance", "statutSansVigilance")).toBeUndefined();
}

describe("CASE-COMP-02 — double défavorable, vigilance et indisponibilité partielle", () => {
  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesNominalesSansVigilanceMajeure();

    const dependances = await creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        marines: sourceMarines,
        vigilances: sourceVigilances,
      },
      tablesRegles: {
        comparateur: TABLE_COMPARATEUR_TEST,
        securiteSentier: Object.freeze({
          identifiant: "securite-test-comp-02",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "cumulPluiesMm",
              operateur: ">",
              seuil: SEUIL_PLUIES_RISQUE_MM,
              resultat: "a_risque",
            }),
          ]),
        }),
      },
      parametresMetier: Object.freeze({
        "comparateur.rayon_proches_km": RAYON_PROCHES_KM,
        "comparateur.seuil_equivalence_r12": SEUIL_EQUIVALENCE_R12,
        "comparateur.peche_defavorable_sous": SEUIL_PECHE_DEFAVORABLE,
        "trail.seuil_vent_inconfort_kmh": SEUIL_VENT_INCONFORT_KMH,
        fuseau: FUSEAU_REUNION,
      }),
    });

    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;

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
    configurerSourcesNominalesSansVigilanceMajeure();
  });

  it("test_CASE_COMP_02_acces_refuse_utilisateur_non_authentifie", async () => {
    await preparerReferentielBase();
    const clientAnonyme = creerClientTest(adresse);
    const reponse = await postJson(
      clientAnonyme,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );

    // AC-6 / cas limite 7
    expect(reponse.statut).toBe(401);
    assertCorpsMessageSeul(reponse.corps);
    expect(lireChamp(reponse.corps, "scoreTrail", "scorePeche")).toBeUndefined();
    expect(
      lireChamp(reponse.corps, "alertePrioritaire", "aucuneSortieRecommandee"),
    ).toBeUndefined();
  });

  it("test_CASE_COMP_02_double_defavorable_vigilance_et_indisponibilite_partielle", async () => {
    await preparerReferentielBase();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    // ========== Scénario B (AC-1, AC-2, cas limites 3 et 5) ==========
    // T1 : 3 défavorables → 25 ; T2 forcé fermé → à risque = 0 ;
    // SP1 : 3 → 25 ; SP2 : 4 → 0 ; pêche max = 25 < 40
    await injecterCriteresTrail({ t1Defavorables: 3 });
    await injecterForcage(ID_T2, ETAT_SENTIER_FERME, "CASE-COMP-02 scénario B");
    await injecterPeche(3, 4);

    const reponseB = await postJson(client, CHEMIN_COMPARATEUR, CORPS_COMPARATEUR);
    expect(reponseB.statut).toBe(200);
    expect(
      lireBooleen(reponseB.corps, "aucuneSortieRecommandee", "aucune_sortie_recommandee"),
    ).toBe(true);
    const messageB = texteAgrege(reponseB.corps).toLocaleLowerCase("fr-FR");
    expect(
      messageB.includes("deux activités sont défavorables") ||
        messageB.includes("deux activites sont defavorables") ||
        (messageB.includes("défavorables") && messageB.includes("deux")),
    ).toBe(true);
    expect(
      lireChamp(reponseB.corps, "activiteLaPlusPropice", "activite_la_plus_propice"),
    ).toBeNull();
    expect(
      lireChamp(reponseB.corps, "departageFavoris", "departage_favoris"),
    ).toBeNull();
    expect(lireChamp(reponseB.corps, "scoreTrail", "score_trail")).toBe(25);
    expect(lireChamp(reponseB.corps, "scorePeche", "score_peche")).toBe(25);

    // ========== Scénario B' — forçage ouvert + pluies 80 mm (cas limite 5) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await injecterCriteresTrail({
      t1Defavorables: 3,
      t2CumulPluiesMm: PLUIES_SIMULEES_B_PRIME_MM,
    });
    await injecterForcage(
      ID_T2,
      ETAT_SENTIER_OUVERT,
      "CASE-COMP-02 scénario B' ouvert",
    );
    await injecterPeche(3, 4);

    const reponseBPrime = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseBPrime.statut).toBe(200);
    expect(
      lireBooleen(
        reponseBPrime.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(
      lireChamp(
        reponseBPrime.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseBPrime.corps, "scoreTrail", "score_trail")).toBe(25);
    expect(lireChamp(reponseBPrime.corps, "scorePeche", "score_peche")).toBe(25);

    // ========== Scénario C — une seule activité défavorable (cas limite 1) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterForcage(ID_T2, ETAT_SENTIER_FERME, "CASE-COMP-02 scénario C");
    await injecterPeche(3, 4);

    const reponseC = await postJson(client, CHEMIN_COMPARATEUR, CORPS_COMPARATEUR);
    expect(reponseC.statut).toBe(200);
    expect(
      lireBooleen(reponseC.corps, "aucuneSortieRecommandee", "aucune_sortie_recommandee"),
    ).toBe(false);
    expect(
      lireChamp(reponseC.corps, "activiteLaPlusPropice", "activite_la_plus_propice"),
    ).toBe(ACTIVITE_TRAIL);
    const messageC = texteAgrege(reponseC.corps).toLocaleLowerCase("fr-FR");
    expect(messageC.includes("aucune sortie recommandée")).toBe(false);
    expect(messageC.includes("aucune sortie recommandee")).toBe(false);

    // ========== Scénario D1 — vigilance orange, pêche 75 (AC-3, AC-5, cas limite 6) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterPeche(1, 2);
    configurerVigilanceOrangeHautsOuest();

    const reponseD1 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseD1.statut).toBe(200);

    const alerte = lireChamp(
      reponseD1.corps,
      "alertePrioritaire",
      "alerte_prioritaire",
    );
    expect(alerte).toBeTruthy();
    const texteAlerte = texteAgrege(alerte ?? reponseD1.corps);
    expect(texteAlerte).toMatch(/HAUTS-OUEST/);
    expect(texteAlerte).toMatch(/2026-06-15T08:30|08:30/);
    expect(
      lireBooleen(
        reponseD1.corps,
        "sortieJugeeFavorable",
        "sortie_jugee_favorable",
      ),
    ).toBe(false);
    expect(
      lireBooleen(
        reponseD1.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
    expect(
      lireChamp(
        reponseD1.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseD1.corps, "scoreTrail", "score_trail")).toBe(0);
    expect(lireChamp(reponseD1.corps, "scorePeche", "score_peche")).toBe(75);
    assertPasDeLibellePropiceOuFavorable(reponseD1.corps);

    // ========== Scénario D2 — vigilance + pêche défavorable (cas limite 2) ==========
    await injecterPeche(3, 4);
    configurerVigilanceOrangeHautsOuest();

    const reponseD2 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseD2.statut).toBe(200);
    expect(
      lireBooleen(
        reponseD2.corps,
        "sortieJugeeFavorable",
        "sortie_jugee_favorable",
      ),
    ).toBe(false);
    expect(
      lireBooleen(
        reponseD2.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(
      lireChamp(
        reponseD2.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseD2.corps, "scoreTrail", "score_trail")).toBe(0);
    expect(lireChamp(reponseD2.corps, "scorePeche", "score_peche")).toBe(25);
    assertPasDeLibellePropiceOuFavorable(reponseD2.corps);

    // ========== Scénario E1 — vigilances indisponibles (AC-4, AC-7, cas limites 4 et 8) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterPeche(3, 4);
    sourceVigilances.etreEnPanne(MAJ_VIGILANCES_PERIMEE_ISO);

    const reponseE1 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE1.statut).toBe(200);
    const messageE1 = texteAgrege(reponseE1.corps);
    expect(messageE1).toMatch(/HAUTS-OUEST/);
    expect(messageE1).toMatch(/2026-06-14T17:00/);
    assertPasSansVigilanceInventee(reponseE1.corps);
    expect(
      lireBooleen(
        reponseE1.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
    expect(lireChamp(reponseE1.corps, "scoreTrail", "score_trail")).toBe(100);
    expect(lireChamp(reponseE1.corps, "scorePeche", "score_peche")).toBe(25);

    // ========== Scénario E2 — même panne + vent défavorable établi (cas limite 8) ==========
    await injecterCriteresTrail({
      t1Defavorables: 1,
      t2VentDefavorable: true,
    });
    sourceVigilances.etreEnPanne(MAJ_VIGILANCES_PERIMEE_ISO);
    await injecterPeche(3, 4);

    const reponseE2 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE2.statut).toBe(200);
    expect(
      lireBooleen(
        reponseE2.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(texteAgrege(reponseE2.corps)).toMatch(/HAUTS-OUEST/);
    assertPasSansVigilanceInventee(reponseE2.corps);

    // ========== Scénario E3 — pêche non évaluable, trail comme B (AC-7) ==========
    // Trail = B (T1×3 déf. + T2 forcé fermé) ; météo OUEST-COTIER + marines indisponibles
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await injecterCriteresTrail({ t1Defavorables: 3 });
    await injecterForcage(ID_T2, ETAT_SENTIER_FERME, "CASE-COMP-02 scénario E3");
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_HAUTS_OUEST]: Object.freeze({
            parSentier: Object.freeze({
              [ID_T1]: payloadTrailDefavorables(3),
              [ID_T2]: payloadTrailDefavorables(0),
            }),
          }),
        }),
        zonesIndisponibles: Object.freeze([ZONE_OUEST_COTIER]),
      }),
      MAJ_METEO_ISO,
    );
    sourceMarines.etreEnPanne(null);

    const reponseE3 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE3.statut).toBe(200);
    const peche = lirePeche(reponseE3.corps);
    expect(lireChamp(peche ?? reponseE3.corps, "evaluable")).toBe(false);
    expect(lireChamp(reponseE3.corps, "scorePeche", "score_peche")).toBeNull();
    expect(
      lireBooleen(
        reponseE3.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
  });
});
