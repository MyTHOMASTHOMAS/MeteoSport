/**
 * CASE-TRAIL-35 — Un forçage « ouvert » n'annule pas une règle de sécurité
 * (SPEC-TRAIL-05 AC-7, cas limite 7 ; R-02, R-08 ; équipe : auteur/motif
 * jamais exposés).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7, 9) : `creerApplication` +
 * `Horloge` injectée + `SourceSimulee` (état + prévisions) + `db-test` ;
 * TZ=UTC.
 *
 * Frontière : priorité/échéance/retrait forçage → TRAIL-19 ; autres règles →
 * TRAIL-20 ; forçage ouvert + règle non évaluable hors périmètre ; trajet
 * conseillé → TRAIL-26 ; mention forçage dans explication → CALC-29 ;
 * enregistrement auteur/motif → ADMIN-02 ; affichage → TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; forçage ← SRV-SVC-018 ;
 *   collecte ← SRV-SVC-021 ; évaluation ← SRV-SVC-025
 *   (`signature-server-services.md`)
 * - `forcing.engine` ← SRV-DOM-023 ; `trail-status` ← SRV-DOM-046 ;
 *   `rule-evaluator` ← SRV-DOM-006 via index
 *   (`signature-server-domain.md`)
 * - `PUT/DELETE /api/admin/sentiers/:id/forcage` ← SRV-CTL-010 ;
 *   `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_*` ← SHD-CST-004 ;
 *   `ROLE_*` ← SHD-CST-003 ; schémas ← SHD-SCH-005/006/007
 *   (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type {
  SecteurCollecte,
  SourceExterne,
} from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import type { TypeDonneeSource } from "../../../src/types/weather-source.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const VEILLE = "2027-01-14";

/** Instants — Données CASE (La Réunion UTC+4). */
const H_CALC = `${JOUR}T07:00:00.000${FUSEAU}`;
const H_DEPART = `${JOUR}T09:00:00.000${FUSEAU}`;
const H_PASSAGE_S2 = `${JOUR}T09:00:00.000${FUSEAU}`;
const H_ETAT = `${JOUR}T06:00:00.000${FUSEAU}`;
const H_PREV = `${JOUR}T05:00:00.000${FUSEAU}`;
const H_FORCAGE = `${VEILLE}T18:00:00.000${FUSEAU}`;

const AGE_MAX_ETAT_H = 24;
const AGE_MAX_PREV_H = 6;
const SEUIL_PLUIE_MMH = 10;
const DENIVELE_ACCEPTE = 500;
const LONGUEUR_S2_M = 5_000;

function uuidTest(cle: string): string {
  let h0 = 0x811c9dc5;
  let h1 = 0x9e3779b1;
  let h2 = 0x85ebca6b;
  let h3 = 0xc2b2ae35;
  for (let i = 0; i < cle.length; i += 1) {
    const c = cle.charCodeAt(i);
    h0 = Math.imul(h0 ^ c, 0x01000193) >>> 0;
    h1 = Math.imul(h1 ^ (c + 131), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 263), 0x01000193) >>> 0;
    h3 = Math.imul(h3 ^ (c + 397), 0x01000193) >>> 0;
  }
  const hex =
    h0.toString(16).padStart(8, "0") +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0");
  const variant = (
    (Number.parseInt(hex.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_A = uuidTest("trail35-j-a");
const ID_B = uuidTest("trail35-j-b");
const ID_S2 = uuidTest("trail35-sentier-s2");
const ID_Z1 = "Z1";
const ID_LPM = uuidTest("trail35-parcours-lpm");
const NOM_LPM = "La Possession → Mafate";
const ID_REGLE = uuidTest("trail35-regle-radier-s2");
const NOM_REGLE = "radier submersible";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const ALT_M = 100;

const PAUL = Object.freeze({
  identifiant: "paul@exemple.re",
  motDePasse: "Admin-Paul-2027",
});
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "User-Julien-2027",
});
const MOTIF = "MOTIF-INTERNE-4827";

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: TypeDonneeSource;
  mode: "repondre" | "panne" | "arretee";
  payloads: Map<string, { payload: unknown; maj: string; rec: string }>;
  payloadDefaut: unknown;
  majDefaut: string;
  recDefaut: string;
  repondreDefaut: (payload: unknown, maj: string, rec: string) => void;
  repondreSecteur: (
    secteurId: string,
    payload: unknown,
    maj: string,
    rec: string,
  ) => void;
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
  sourcePrevisions: SourceSimulee;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type Situation = {
  readonly n: 1 | 2 | 3;
  readonly etatRecu: "ferme" | "ouvert";
  readonly avecForcage: boolean;
  readonly pluieMmH: number;
  readonly etatAttendu: "desactive" | "ouvert";
  readonly desactive: boolean;
  readonly forgageDansAlerte: boolean;
  readonly alerteRegle: boolean;
};

/** Situations — Gherkin (préparées séparément). */
const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    etatRecu: "ferme" as const,
    avecForcage: true,
    pluieMmH: 12,
    etatAttendu: "desactive" as const,
    desactive: true,
    forgageDansAlerte: true,
    alerteRegle: true,
  }),
  Object.freeze({
    n: 2 as const,
    etatRecu: "ferme" as const,
    avecForcage: true,
    pluieMmH: 2,
    etatAttendu: "ouvert" as const,
    desactive: false,
    forgageDansAlerte: false,
    alerteRegle: false,
  }),
  Object.freeze({
    n: 3 as const,
    etatRecu: "ouvert" as const,
    avecForcage: false,
    pluieMmH: 12,
    etatAttendu: "desactive" as const,
    desactive: true,
    forgageDansAlerte: false,
    alerteRegle: true,
  }),
]);

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

function creerHorloge(isoInitial: string): HorlogeTest {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (v: string) => {
      courant = v;
    },
  };
}

function normaliserIso(
  valeur: string | Date | null | undefined,
): string | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) return String(valeur);
  return date.toISOString();
}

function sansAccents(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function geoLine(
  points: ReadonlyArray<{ lon: number; lat: number; alt: number }>,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
}

function polygone(lonMin: number, lonMax: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, LAT - 0.05],
        [lonMax, LAT - 0.05],
        [lonMax, LAT + 0.05],
        [lonMin, LAT + 0.05],
        [lonMin, LAT - 0.05],
      ],
    ],
  });
}

function decoupage() {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_Z1,
        properties: Object.freeze({
          identifiant: ID_Z1,
          nom: ID_Z1,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_A - 0.02, LON_B + 0.02),
      },
    ],
  });
}

function creerLecteur(): LecteurDonneesDemarrage {
  const fichier = decoupage();
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-trail35-valide-pour-tests",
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
    lireFichierTexte: () => Promise.resolve(JSON.stringify(fichier)),
    lireFichierJson: () => Promise.resolve(structuredClone(fichier)),
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function creneau(heure: number): string {
  return `${JOUR}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

/** Prévisions : pluie variable 09h–10h59 (passage S2). */
function payloadPrevisions(pluiePassageMmH: number): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const pluieH = h === 9 || h === 10 ? pluiePassageMmH : 0;
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: pluieH,
        precipitationMmH: pluieH,
        pluie: pluieH,
        zoneId: ID_Z1,
      }),
    );
  }
  return gelerProfond({ zoneId: ID_Z1, previsionsHoraires: heures });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: H_ETAT,
    recDefaut: H_ETAT,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.mode = "repondre";
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      const sid = String(
        secteur.sentierId ?? secteur.zoneId ?? secteur.id ?? "",
      );
      const cible = sid ? source.payloads.get(sid) : undefined;
      if (cible) {
        return Promise.resolve(
          gelerProfond({
            donnees: cible.payload,
            dateMiseAJour: cible.maj,
            dateReception: cible.rec,
            natureDate: "producteur",
          }),
        );
      }
      return Promise.resolve(
        gelerProfond({
          donnees: source.payloadDefaut,
          dateMiseAJour: source.majDefaut,
          dateReception: source.recDefaut,
          natureDate: "producteur",
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail35"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LON_A, LAT, ALT_M, ID_B, LON_B],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', 'S2', $2::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S2, H_ETAT],
  );

  // S2 : 5 km, plat, facile, panel — Données CASE.
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_S2,
      LONGUEUR_S2_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_S2],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom) VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING`,
    [ID_LPM, NOM_LPM],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_LPM, ID_S2],
  );

  // Règle « radier submersible » validée — seuil > 10 mm/h (pas l'état calculé).
  await accesBdd.query(
    `INSERT INTO critere_securite (
       id, sentier_id, sensibilite, condition, zone_id, valide_recette
     ) VALUES (
       $1, $2, 'pluie', $3::jsonb, $4, TRUE
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_REGLE,
      ID_S2,
      JSON.stringify({
        nom: NOM_REGLE,
        donnee: "pluieMmH",
        operateur: ">",
        seuil: SEUIL_PLUIE_MMH,
        unite: "mm/h",
        desactiveSiDeclenche: true,
      }),
      ID_Z1,
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_CALC);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail35", "etat_sentiers");

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [sourcePrevisions, sourceEtat],
    ordreCollecte: [sourcePrevisions.id, sourceEtat.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.etat_sentiers": AGE_MAX_ETAT_H,
      "age_max.previsions": AGE_MAX_PREV_H,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
    }),
    catalogueSources: gelerProfond({
      [sourcePrevisions.id]: {
        sourceGratuite: true,
        typesDonnees: ["previsions"],
      },
      [sourceEtat.id]: {
        sourceGratuite: true,
        typesDonnees: ["etat_sentiers"],
      },
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((r) => {
    serveur.listen(0, "127.0.0.1", () => r());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    sourceEtat,
    sourcePrevisions,
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function creerCompte(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const reponse = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["trail", "peche"],
    }),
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

async function attribuerRole(
  accesBdd: AccesBdd,
  identifiant: string,
  role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
): Promise<void> {
  const codeRole =
    role === ROLE_ADMINISTRATEUR ? ROLE_ADMINISTRATEUR : "pratiquant";
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [codeRole, identifiant],
  );
}

async function lireIdCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT id FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  expect(resultat.rows.length).toBe(1);
  return String(resultat.rows[0]!.id);
}

function cheminForcage(sentierId: string): string {
  return `/api/admin/sentiers/${sentierId}/forcage`;
}

async function lireJson(
  client: ClientTest,
  chemin: string,
  init?: RequestInit,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, init);
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte);
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

/** Critères — Données CASE (09h00 modifiée, aller simple, 500 m). */
function criteresRecherche(): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart: H_DEPART,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function publierEtatEtPrevision(
  ctx: Contexte,
  etatRecu: "ferme" | "ouvert",
  pluieMmH: number,
): Promise<void> {
  const etatCode =
    etatRecu === "ouvert" ? ETAT_SENTIER_OUVERT : ETAT_SENTIER_FERME;

  ctx.sourceEtat.payloads.clear();
  ctx.sourcePrevisions.payloads.clear();

  ctx.sourceEtat.repondreSecteur(
    ID_S2,
    gelerProfond({ sentierId: ID_S2, etat: etatCode }),
    H_ETAT,
    H_ETAT,
  );

  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  await ctx.accesBdd.query(
    `INSERT INTO etat_sentier_recu
       (sentier_id, source, etat, maj_le)
     VALUES ($1, $2, $3, $4::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat,
           maj_le = EXCLUDED.maj_le`,
    [ID_S2, ctx.sourceEtat.id, etatCode, H_ETAT],
  );

  ctx.sourcePrevisions.repondreSecteur(
    ID_Z1,
    payloadPrevisions(pluieMmH),
    H_PREV,
    H_PREV,
  );

  await ctx.declencherCollecte();
}

async function retirerForcageSiPresent(
  clientPaul: ClientTest,
  accesBdd: AccesBdd,
): Promise<void> {
  const actif = await accesBdd.query(
    `SELECT id FROM forcage_etat
      WHERE sentier_id = $1 AND retire_le IS NULL
      LIMIT 1`,
    [ID_S2],
  );
  if (actif.rows.length === 0) return;
  const del = await lireJson(clientPaul, cheminForcage(ID_S2), {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  });
  expect(del.statut).toBeLessThan(400);
}

async function appliquerForcageOuvert(
  clientPaul: ClientTest,
  ctx: Contexte,
  idPaul: string,
): Promise<void> {
  ctx.horloge.fixer(H_FORCAGE);
  const put = await lireJson(clientPaul, cheminForcage(ID_S2), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      gelerProfond({
        etat: ETAT_SENTIER_OUVERT,
        expireLe: null,
        motif: MOTIF,
      }),
    ),
  });
  expect(put.statut).toBeLessThan(400);

  const forcage = await ctx.accesBdd.query(
    `SELECT auteur_id, pose_le AS cree_le, motif, expire_le, etat_force AS etat, sentier_id
       FROM forcage_etat
      WHERE sentier_id = $1
        AND retire_le IS NULL
        AND (expire_le IS NULL OR expire_le > $2::timestamptz)
      ORDER BY pose_le DESC
      LIMIT 1`,
    [ID_S2, ctx.horloge.maintenant().toISOString()],
  );
  expect(forcage.rows.length).toBe(1);
  expect(String(forcage.rows[0]!.etat)).toBe(ETAT_SENTIER_OUVERT);
  expect(String(forcage.rows[0]!.auteur_id)).toBe(idPaul);
  expect(String(forcage.rows[0]!.motif)).toBe(MOTIF);
  expect(forcage.rows[0]!.expire_le).toBeNull();
  expect(normaliserIso(forcage.rows[0]!.cree_le as string)).toBe(
    normaliserIso(H_FORCAGE),
  );

  ctx.horloge.fixer(H_CALC);
}

/**
 * Rétablit les données avant chaque situation.
 * Entre sit. 1 et 2 : même état reçu + même forçage ; seule la pluie change.
 */
async function preparerSituation(
  ctx: Contexte,
  clientPaul: ClientTest,
  idPaul: string,
  situation: Situation,
  situationPrecedente: Situation | null,
): Promise<void> {
  ctx.horloge.fixer(H_CALC);

  const memeBaseQuePrecedente =
    situationPrecedente != null &&
    situationPrecedente.etatRecu === situation.etatRecu &&
    situationPrecedente.avecForcage === situation.avecForcage &&
    situationPrecedente.pluieMmH !== situation.pluieMmH;

  if (memeBaseQuePrecedente) {
    // Sit. 1 → 2 : seule la pluie prévue change (revue du CASE).
    ctx.sourcePrevisions.repondreSecteur(
      ID_Z1,
      payloadPrevisions(situation.pluieMmH),
      H_PREV,
      H_PREV,
    );
    await ctx.declencherCollecte();
    return;
  }

  await retirerForcageSiPresent(clientPaul, ctx.accesBdd);
  await publierEtatEtPrevision(ctx, situation.etatRecu, situation.pluieMmH);

  if (situation.avecForcage) {
    await appliquerForcageOuvert(clientPaul, ctx, idPaul);
  }
}

function extraireTrajetChoisi(corps: unknown): Record<string, unknown> {
  if (corps === null || typeof corps !== "object") return {};
  const o = corps as Record<string, unknown>;
  const candidat =
    o.trajetChoisi ?? o.trajet ?? o.itineraire ?? o.resultat ?? o;
  if (candidat !== null && typeof candidat === "object") {
    return candidat as Record<string, unknown>;
  }
  return o;
}

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): Record<string, unknown> | null {
  const listes = [
    trajet.sentiers,
    trajet.passages,
    trajet.troncons,
    trajet.etatsSentiers,
    trajet.etats,
  ];
  for (const liste of listes) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sentierId) return o;
    }
  }
  return null;
}

function texteAgrege(valeur: unknown): string {
  if (valeur == null) return "";
  if (typeof valeur === "string") return valeur;
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    return String(valeur);
  }
  if (Array.isArray(valeur)) return valeur.map(texteAgrege).join(" ");
  if (typeof valeur === "object") {
    return Object.values(valeur as Record<string, unknown>)
      .map(texteAgrege)
      .join(" ");
  }
  return "";
}

function normaliserEtat(brut: unknown): string {
  // Contrat : sentiers[].etat est un objet { etat, miseAJour, ... }.
  if (brut !== null && typeof brut === "object" && "etat" in brut) {
    return normaliserEtat(brut.etat);
  }
  const t = sansAccents(enTexte(brut ?? ""));
  if (t.includes("desactiv") || t.includes("regle de securite")) {
    return "desactive";
  }
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function lireEtat(info: Record<string, unknown> | null): string {
  if (!info) return "";
  return normaliserEtat(
    info.etatAffiche ??
      info.libelleEtat ??
      info.etat ??
      info.libelle ??
      info.indicateurEtat ??
      info.statut,
  );
}

function lireDate(info: Record<string, unknown> | null): string | null {
  if (!info) return null;
  const etatObj =
    info.etat !== null &&
    typeof info.etat === "object" &&
    !Array.isArray(info.etat)
      ? (info.etat as Record<string, unknown>)
      : null;
  const miseAJour = etatObj?.miseAJour as { date?: string } | null | undefined;
  return normaliserIso(
    (miseAJour?.date ??
      etatObj?.date ??
      info.dateInfoEtat ??
      info.dateEtat ??
      info.date ??
      info.dateInformation ??
      info.dateForcage ??
      null) as string | Date | null,
  );
}

function estDesactive(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  if (info.desactive === true || info.desactive === false) {
    return Boolean(info.desactive);
  }
  const etat = lireEtat(info);
  return etat === "desactive" || etat === "ferme";
}

function alertesDuSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
  corpsComplet: unknown,
): unknown[] {
  const info = infoSentier(trajet, sentierId);
  const locales: unknown[] = [];
  if (info) {
    for (const cle of ["alerte", "alertes", "alertesSentier", "messages"]) {
      const v = info[cle];
      if (Array.isArray(v)) locales.push(...(v as readonly unknown[]));
      else if (v != null && v !== false) locales.push(v);
    }
  }
  if (locales.length > 0) return locales;

  const o = corpsComplet as Record<string, unknown>;
  const globales = (o.alertes ?? o.alertesSentiers ?? []) as unknown[];
  if (!Array.isArray(globales)) return [];
  return globales.filter((a) => {
    if (a == null || typeof a !== "object") return false;
    const id = enTexte(
      (a as Record<string, unknown>).sentierId ??
        (a as Record<string, unknown>).sentier ??
        "",
    );
    return id === sentierId || id === "";
  });
}

function aMentionFermeture(texte: string): boolean {
  const t = sansAccents(texte);
  return (
    (t.includes("ferme") || t.includes("fermeture")) &&
    !t.includes("desactive") &&
    !t.includes("regle")
  );
}

function aMentionForcageOuvert(texte: string): boolean {
  const t = sansAccents(texte);
  const aOuvert = t.includes("ouvert");
  const aDate =
    t.includes("14/01") ||
    t.includes("14-01") ||
    t.includes("18:00") ||
    t.includes("18h00") ||
    t.includes("18 h") ||
    texte.includes(H_FORCAGE) ||
    texte.includes(normaliserIso(H_FORCAGE) ?? "");
  const aForcage =
    t.includes("forcage") || t.includes("force") || t.includes("etat force");
  return aOuvert && (aDate || aForcage);
}

function aMentionRegleEtPassage(texte: string): boolean {
  const t = sansAccents(texte);
  const aRegle =
    t.includes("radier") ||
    t.includes("submersible") ||
    t.includes(sansAccents(NOM_REGLE));
  const aPassage =
    /09\s*h\s*00|09:00|9:00/.test(texte) ||
    t.includes("09h00") ||
    t.includes("a partir de 09") ||
    texte.includes(H_PASSAGE_S2);
  return aRegle && aPassage;
}

function contientInfoInternePaul(corps: unknown, idPaul: string): boolean {
  const texte = JSON.stringify(corps);
  if (texte.includes(MOTIF)) return true;
  if (texte.includes(idPaul)) return true;
  if (texte.includes(PAUL.identifiant)) return true;
  if (sansAccents(texte).includes("paul@exemple")) return true;

  const MOTIFS_INDISPO_METEO = new Set([
    "hors_zone",
    "hors_periode",
    "perimee",
    "source_indisponible",
    "heure_non_estimable",
  ]);
  const visiter = (valeur: unknown): boolean => {
    if (valeur === null || valeur === undefined) return false;
    if (Array.isArray(valeur)) return valeur.some(visiter);
    if (typeof valeur === "object") {
      for (const [cle, contenu] of Object.entries(
        valeur as Record<string, unknown>,
      )) {
        const c = cle.toLowerCase();
        if (
          c === "auteur" ||
          c === "auteur_id" ||
          c === "auteurid" ||
          (c === "motif" &&
            !(typeof contenu === "string" && MOTIFS_INDISPO_METEO.has(contenu)))
        ) {
          return true;
        }
        if (visiter(contenu)) return true;
      }
    }
    return false;
  };
  return visiter(corps);
}

/** Suit un éventuel second appel d'explication si l'API en expose un. */
async function collecterReponsesLiees(
  client: ClientTest,
  corps: unknown,
): Promise<unknown[]> {
  const reponses: unknown[] = [corps];
  if (corps === null || typeof corps !== "object") return reponses;

  const o = corps as Record<string, unknown>;
  const candidats = [
    o.urlExplication,
    o.lienExplication,
    o.explicationUrl,
    (o.explication as Record<string, unknown> | undefined)?.url,
    (o.resultats as Record<string, unknown> | undefined)?.urlExplication,
  ];

  for (const candidat of candidats) {
    if (typeof candidat !== "string" || !candidat.startsWith("/")) continue;
    const suite = await lireJson(client, candidat);
    if (suite.statut < 500) reponses.push(suite.corps);
  }
  return reponses;
}

describe("CASE-TRAIL-35 — forçage ouvert et règle déclenchée", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_35_forcage_ouvert_et_regle_declenchee", async () => {
    // Calcul manuel : 5 km ÷ 5 km/h = 1 h → passage 09h00–10h00.
    expect(LONGUEUR_S2_M / 1000 / 5).toBe(1);
    // 12 > 10 déclenche ; 2 ≤ 10 ne déclenche pas.
    expect(12 > SEUIL_PLUIE_MMH).toBe(true);
    expect(2 > SEUIL_PLUIE_MMH).toBe(false);

    contexte = await demarrerContexte();
    const { adresse, horloge, accesBdd } = contexte;

    const clientPaul = creerClientTest(adresse);
    const clientJulien = creerClientTest(adresse);

    await creerCompte(clientPaul, PAUL);
    await creerCompte(clientJulien, JULIEN);
    await attribuerRole(accesBdd, PAUL.identifiant, ROLE_ADMINISTRATEUR);
    await attribuerRole(accesBdd, JULIEN.identifiant, ROLE_UTILISATEUR);
    const idPaul = await lireIdCompte(accesBdd, PAUL.identifiant);

    await connecter(clientPaul, PAUL);
    await connecter(clientJulien, JULIEN);

    let precedente: Situation | null = null;
    const reponsesJulien: unknown[] = [];

    for (const situation of SITUATIONS) {
      await preparerSituation(
        contexte,
        clientPaul,
        idPaul,
        situation,
        precedente,
      );
      horloge.fixer(H_CALC);

      const { statut, corps } = await lireJson(
        clientJulien,
        "/api/trail/recherche",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(criteresRecherche()),
        },
      );
      expect(statut, `situation ${situation.n} : recherche`).toBe(200);

      const reponsesLiees = await collecterReponsesLiees(clientJulien, corps);
      reponsesJulien.push(...reponsesLiees);

      const trajet = extraireTrajetChoisi(corps);
      const infoS2 = infoSentier(trajet, ID_S2);
      expect(infoS2, `situation ${situation.n} : S2 présent`).toBeTruthy();

      const etat = lireEtat(infoS2);
      expect(etat, `situation ${situation.n} : état`).toBe(
        situation.etatAttendu,
      );
      expect(
        estDesactive(infoS2),
        `situation ${situation.n} : désactivé=${situation.desactive}`,
      ).toBe(situation.desactive);

      if (situation.etatAttendu === "ouvert") {
        // Sit. 2 : forçage « ouvert » actif, daté du 14/01 18h00.
        expect(
          lireDate(infoS2),
          `situation ${situation.n} : date forçage`,
        ).toBe(normaliserIso(H_FORCAGE));
      }

      const alertes = alertesDuSentier(trajet, ID_S2, corps);
      const texteAlerte = `${texteAgrege(alertes)} ${texteAgrege(infoS2)}`;
      const texteComplet = `${texteAlerte} ${texteAgrege(corps)}`;

      if (situation.alerteRegle) {
        expect(
          aMentionRegleEtPassage(texteComplet),
          `situation ${situation.n} : alerte « ${NOM_REGLE} » + passage 09h00`,
        ).toBe(true);
      } else {
        expect(
          alertes.filter((a) => {
            const t = sansAccents(texteAgrege(a));
            return (
              t.includes("radier") ||
              t.includes("pluie") ||
              t.includes("desactiv") ||
              t.includes("ferm")
            );
          }),
          `situation ${situation.n} : pas d'alerte`,
        ).toHaveLength(0);
      }

      if (situation.forgageDansAlerte) {
        expect(
          aMentionForcageOuvert(texteComplet),
          `situation ${situation.n} : forçage « ouvert » + date 14/01 18h00`,
        ).toBe(true);
      } else if (situation.alerteRegle) {
        // Sit. 3 : règle sans mention de forçage.
        expect(
          aMentionForcageOuvert(texteComplet),
          `situation ${situation.n} : pas de mention de forçage`,
        ).toBe(false);
      }

      if (situation.n === 1) {
        // Sit. 1 : forçage a remplacé « fermé » ; pas signalé comme fermé.
        expect(
          aMentionFermeture(texteAlerte) || etat === "ferme",
          "situation 1 : S2 non signalé comme fermé",
        ).toBe(false);
      }

      precedente = situation;
    }

    // 3 recherches (+ éventuelles explications) sans info interne de Paul.
    expect(reponsesJulien.length).toBeGreaterThanOrEqual(3);
    for (const corps of reponsesJulien) {
      expect(contientInfoInternePaul(corps, idPaul)).toBe(false);
    }
  });
});
