/**
 * CASE-TRAIL-19 — Forçage prioritaire jusqu'à son échéance ou son retrait
 * (SPEC-TRAIL-05 AC-2, cas limites 1, 1 bis et 7 ; REQ-021, R-08 ;
 * équipe : auteur et motif jamais exposés).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7, 9) : `creerApplication` +
 * `Horloge` injectée + `SourceSimulee` d'état + `db-test` ; TZ=UTC.
 *
 * Frontière : création/retrait API admin → ADMIN-02 ; panne / sans source →
 * TRAIL-21 ; forçage ouvert + règle → TRAIL-35 ; affichage écran → TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; forçage ← SRV-SVC-018 ;
 *   collecte ← SRV-SVC-021 (`signature-server-services.md`)
 * - `forcing.engine` ← SRV-DOM-023 ; `trail-status` ← SRV-DOM-046
 *   via index (`signature-server-domain.md`)
 * - `PUT/DELETE /api/admin/sentiers/:id/forcage` ← SRV-CTL-010 ;
 *   `POST /api/trail/recherche` ← SRV-CTL-004 ;
 *   `GET /api/sentiers/:id` ← SRV-CTL-005
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_*` ← SHD-CST-004 ;
 *   `ROLE_*` ← SHD-CST-003 ; schémas ← SHD-SCH-005/006/013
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
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const VEILLE = "2027-01-14";

/** Instants Horloge — Gherkin / Données (La Réunion UTC+4). */
const H_FORCAGE_S1 = `${VEILLE}T18:00:00.000${FUSEAU}`;
const H_FORCAGE_S2 = `${VEILLE}T18:30:00.000${FUSEAU}`;
const H_SOURCE_06 = `${JOUR}T06:00:00.000${FUSEAU}`;
const H_SOURCE_09 = `${JOUR}T09:00:00.000${FUSEAU}`;
const H_10 = `${JOUR}T10:00:00.000${FUSEAU}`;
const H_12 = `${JOUR}T12:00:00.000${FUSEAU}`;
const H_1759 = `${JOUR}T17:59:00.000${FUSEAU}`;
const H_1800 = `${JOUR}T18:00:00.000${FUSEAU}`;
const EXPIRE_S1 = H_1800;

const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_S1 = "S1";
const ID_S2 = "S2";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.31;
const LON_C = 55.32;
const ALT_M = 100;
const LONGUEUR_M = 1000;
const DENIVELE_ACCEPTE = 500;
const AGE_MAX_ETAT_H = 24;

/** Comptes — Données CASE. */
const PAUL = Object.freeze({
  identifiant: "paul@exemple.re",
  motDePasse: "Admin-Paul-2027",
});
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "User-Julien-2027",
});

const MOTIF_S1 = "MOTIF-INTERNE-4827";
const MOTIF_S2 = "MOTIF-INTERNE-9163";

type ClientTest = ReturnType<typeof creerClientTest>;

type AccesBdd = {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: string;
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
  collecter: (secteur: Record<string, unknown>) => Promise<unknown>;
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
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

function normaliserIso(valeur: string | Date | null | undefined): string | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) {
    return String(valeur);
  }
  return date.toISOString();
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function geoLine(
  points: ReadonlyArray<{ lon: number; lat: number; alt: number }>,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
}

function creerLecteur(): LecteurDonneesDemarrage {
  const decoupage = gelerProfond({
    type: "FeatureCollection",
    features: [],
  });
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-trail19-valide-pour-tests",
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
    lireFichierTexte: async () => JSON.stringify(decoupage),
    lireFichierJson: async () => structuredClone(decoupage),
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

function creerSourceEtat(): SourceSimulee {
  const source: SourceSimulee = {
    id: "src-etat-trail19",
    typeDonnee: "etat_sentiers",
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: H_SOURCE_06,
    recDefaut: H_SOURCE_06,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    async collecter(secteur: Record<string, unknown>) {
      const sid = String(
        secteur.sentierId ?? secteur.zoneId ?? secteur.id ?? "",
      );
      const cible = sid ? source.payloads.get(sid) : undefined;
      if (cible) {
        return gelerProfond({
          payload: cible.payload,
          dateMiseAJour: cible.maj,
          dateReception: cible.rec,
          natureDate: "producteur",
        });
      }
      return gelerProfond({
        payload: source.payloadDefaut,
        dateMiseAJour: source.majDefaut,
        dateReception: source.recDefaut,
        natureDate: "producteur",
      });
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude, altitude_m)
     VALUES ($1, $1, $2, $3, $4), ($5, $5, $2, $6, $4), ($7, $7, $2, $8, $4)
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LAT, LON_A, ALT_M, ID_B, LON_B, ID_C, LON_C],
  );

  // S1 et S2 : 1 km, plats, facile, hors panel — Données CASE.
  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, longueur_m, denivele_positif_m, denivele_negatif_m,
       cotation, panel_pilote, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES
       ($1, $1, $2, 0, 0, 'facile', false, $3, $4, ST_GeomFromGeoJSON($5)),
       ($6, $6, $2, 0, 0, 'facile', false, $4, $7, ST_GeomFromGeoJSON($8))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_M,
      ID_A,
      ID_B,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S2,
      ID_C,
      geoLine([
        { lon: LON_B, lat: LAT, alt: ALT_M },
        { lon: LON_C, lat: LAT, alt: ALT_M },
      ]),
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_FORCAGE_S1);
  const sourceEtat = creerSourceEtat();

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    registreSources: [sourceEtat],
    ordreCollecte: [sourceEtat.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.etat_sentiers": AGE_MAX_ETAT_H,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
    }),
    catalogueSources: gelerProfond({
      [sourceEtat.id]: {
        sourceGratuite: true,
        typesDonnees: ["etat_sentiers"],
      },
    }),
  }) as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const application = creerApplication(dependances);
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
  await accesBdd.query(`UPDATE comptes SET role = $1 WHERE identifiant = $2`, [
    role,
    identifiant,
  ]);
}

async function lireIdCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT id FROM comptes WHERE identifiant = $1`,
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

/** Critères — Données CASE (heure non modifiée, aller simple, 500 m). */
function criteresRecherche(heureDepart: string): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart,
    heureModifiee: false,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function publierEtatsSource(
  ctx: Contexte,
  etats: ReadonlyArray<{
    sentierId: string;
    etat: string;
    dateIso: string;
  }>,
): Promise<void> {
  for (const e of etats) {
    ctx.sourceEtat.repondreSecteur(
      e.sentierId,
      gelerProfond({ sentierId: e.sentierId, etat: e.etat }),
      e.dateIso,
      e.dateIso,
    );
  }
  await ctx.accesBdd.query(`DELETE FROM etats_sources_sentiers`);
  for (const e of etats) {
    await ctx.accesBdd.query(
      `INSERT INTO etats_sources_sentiers
         (sentier_id, etat, recue_le, mise_a_jour_le)
       VALUES ($1, $2, $3::timestamptz, $3::timestamptz)
       ON CONFLICT (sentier_id) DO UPDATE
         SET etat = EXCLUDED.etat,
             recue_le = EXCLUDED.recue_le,
             mise_a_jour_le = EXCLUDED.mise_a_jour_le`,
      [e.sentierId, e.etat, e.dateIso],
    );
  }
  await ctx.declencherCollecte();
}

async function lireForcageActif(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<Record<string, unknown> | undefined> {
  const resultat = await accesBdd.query(
    `SELECT auteur_id, cree_le, motif, expire_le, retire_le, etat, sentier_id
       FROM forcages
      WHERE sentier_id = $1
        AND retire_le IS NULL
        AND (expire_le IS NULL OR expire_le > NOW())
      ORDER BY cree_le DESC
      LIMIT 1`,
    [sentierId],
  );
  return resultat.rows[0];
}

async function lireForcageHistorique(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<Record<string, unknown> | undefined> {
  const resultat = await accesBdd.query(
    `SELECT auteur_id, cree_le, motif, expire_le, retire_le, etat, sentier_id
       FROM forcages
      WHERE sentier_id = $1
      ORDER BY cree_le DESC
      LIMIT 1`,
    [sentierId],
  );
  return resultat.rows[0];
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
    trajet.passages,
    trajet.troncons,
    trajet.sentiers,
    trajet.etatsSentiers,
    trajet.etats,
  ];
  for (const liste of listes) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sentierId) return o;
    }
  }
  return null;
}

function lireEtat(info: Record<string, unknown> | null): string {
  if (!info) return "";
  const brut =
    info.etatAffiche ??
    info.libelleEtat ??
    info.etat ??
    info.libelle ??
    info.indicateurEtat;
  const t = sansAccents(String(brut ?? ""));
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  return t;
}

function lireDate(info: Record<string, unknown> | null): string | null {
  if (!info) return null;
  return normaliserIso(
    (info.dateInfoEtat ??
      info.dateEtat ??
      info.date ??
      info.dateInformation ??
      null) as string | Date | null,
  );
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
      if (Array.isArray(v)) locales.push(...v);
      else if (v != null && v !== false) locales.push(v);
    }
  }
  if (locales.length > 0) return locales;

  const o = corpsComplet as Record<string, unknown>;
  const globales = (o.alertes ?? o.alertesSentiers ?? []) as unknown[];
  if (!Array.isArray(globales)) return [];
  return globales.filter((a) => {
    if (a == null || typeof a !== "object") return false;
    const id = String(
      (a as Record<string, unknown>).sentierId ??
        (a as Record<string, unknown>).sentier ??
        "",
    );
    return id === sentierId || id === "";
  });
}

function aAlerteFermeture(alertes: unknown[]): boolean {
  return alertes.some((a) => {
    const t = sansAccents(texteAgrege(a));
    return t.includes("fermeture") || t.includes("ferme");
  });
}

function contientInfoInternePaul(
  corps: unknown,
  idPaul: string,
): boolean {
  const texte = JSON.stringify(corps);
  if (texte.includes(MOTIF_S1)) return true;
  if (texte.includes(MOTIF_S2)) return true;
  if (texte.includes(idPaul)) return true;
  if (texte.includes(PAUL.identifiant)) return true;
  if (sansAccents(texte).includes("paul@exemple")) return true;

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
          c === "motif"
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

describe("CASE-TRAIL-19 — forçage prioritaire jusqu'à sa fin", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_19_forcage_prioritaire_jusqu_a_sa_fin", async () => {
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

    // ——— 14/01 18h00 : Paul force S1 fermé jusqu'au 15/01 18h00 ———
    horloge.fixer(H_FORCAGE_S1);
    const putS1 = await lireJson(clientPaul, cheminForcage(ID_S1), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        gelerProfond({
          etat: ETAT_SENTIER_FERME,
          expireLe: EXPIRE_S1,
          motif: MOTIF_S1,
        }),
      ),
    });
    expect(putS1.statut).toBeLessThan(400);

    // ——— 14/01 18h30 : Paul force S2 ouvert sans limite ———
    horloge.fixer(H_FORCAGE_S2);
    const putS2 = await lireJson(clientPaul, cheminForcage(ID_S2), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        gelerProfond({
          etat: ETAT_SENTIER_OUVERT,
          expireLe: null,
          motif: MOTIF_S2,
        }),
      ),
    });
    expect(putS2.statut).toBeLessThan(400);

    // Forçages journalisés en base (auteur + motifs) avant consultations.
    const forcageS1 = await lireForcageActif(accesBdd, ID_S1);
    expect(forcageS1).toBeDefined();
    expect(String(forcageS1!.etat)).toBe(ETAT_SENTIER_FERME);
    expect(String(forcageS1!.auteur_id)).toBe(idPaul);
    expect(String(forcageS1!.motif)).toBe(MOTIF_S1);
    expect(normaliserIso(forcageS1!.cree_le as string)).toBe(
      normaliserIso(H_FORCAGE_S1),
    );
    expect(normaliserIso(forcageS1!.expire_le as string)).toBe(
      normaliserIso(EXPIRE_S1),
    );

    const forcageS2 = await lireForcageActif(accesBdd, ID_S2);
    expect(forcageS2).toBeDefined();
    expect(String(forcageS2!.etat)).toBe(ETAT_SENTIER_OUVERT);
    expect(String(forcageS2!.auteur_id)).toBe(idPaul);
    expect(String(forcageS2!.motif)).toBe(MOTIF_S2);
    expect(forcageS2!.expire_le).toBeNull();
    expect(normaliserIso(forcageS2!.cree_le as string)).toBe(
      normaliserIso(H_FORCAGE_S2),
    );

    // ——— 15/01 06h00 : source déclare S1 ouvert, S2 fermé ———
    horloge.fixer(H_SOURCE_06);
    await publierEtatsSource(contexte, [
      { sentierId: ID_S1, etat: ETAT_SENTIER_OUVERT, dateIso: H_SOURCE_06 },
      { sentierId: ID_S2, etat: ETAT_SENTIER_FERME, dateIso: H_SOURCE_06 },
    ]);

    // ——— 15/01 09h00 : source renvoie « ouvert » pour S1 (enregistré) ———
    horloge.fixer(H_SOURCE_09);
    await publierEtatsSource(contexte, [
      { sentierId: ID_S1, etat: ETAT_SENTIER_OUVERT, dateIso: H_SOURCE_09 },
      { sentierId: ID_S2, etat: ETAT_SENTIER_FERME, dateIso: H_SOURCE_06 },
    ]);

    // Preuve en base : l'état reçu à 09h00 est bien enregistré.
    const etatSourceS1 = await accesBdd.query(
      `SELECT etat, recue_le FROM etats_sources_sentiers WHERE sentier_id = $1`,
      [ID_S1],
    );
    expect(etatSourceS1.rows.length).toBe(1);
    expect(String(etatSourceS1.rows[0]!.etat)).toBe(ETAT_SENTIER_OUVERT);
    expect(normaliserIso(etatSourceS1.rows[0]!.recue_le as string)).toBe(
      normaliserIso(H_SOURCE_09),
    );

    type Attendu = {
      heure: string;
      s1: { etat: "ferme" | "ouvert"; date: string };
      s2: { etat: "ferme" | "ouvert"; date: string };
      fermes: number;
    };

    const attentes: readonly Attendu[] = Object.freeze([
      Object.freeze({
        heure: H_10,
        s1: Object.freeze({ etat: "ferme" as const, date: H_FORCAGE_S1 }),
        s2: Object.freeze({ etat: "ouvert" as const, date: H_FORCAGE_S2 }),
        fermes: 1,
      }),
      Object.freeze({
        heure: H_12,
        s1: Object.freeze({ etat: "ferme" as const, date: H_FORCAGE_S1 }),
        s2: Object.freeze({ etat: "ferme" as const, date: H_SOURCE_06 }),
        fermes: 2,
      }),
      Object.freeze({
        heure: H_1759,
        s1: Object.freeze({ etat: "ferme" as const, date: H_FORCAGE_S1 }),
        s2: Object.freeze({ etat: "ferme" as const, date: H_SOURCE_06 }),
        fermes: 2,
      }),
      Object.freeze({
        heure: H_1800,
        s1: Object.freeze({ etat: "ouvert" as const, date: H_SOURCE_09 }),
        s2: Object.freeze({ etat: "ferme" as const, date: H_SOURCE_06 }),
        fermes: 1,
      }),
    ]);

    const reponsesJulien: unknown[] = [];

    for (const attente of attentes) {
      // À 12h00 : retrait S2 avant la recherche — Données CASE.
      if (attente.heure === H_12) {
        horloge.fixer(H_12);
        const del = await lireJson(clientPaul, cheminForcage(ID_S2), {
          method: "DELETE",
          headers: { "content-type": "application/json" },
        });
        expect(del.statut).toBeLessThan(400);

        const histS2 = await lireForcageHistorique(accesBdd, ID_S2);
        expect(histS2).toBeDefined();
        expect(histS2!.retire_le).not.toBeNull();
      }

      horloge.fixer(attente.heure);

      const { statut, corps } = await lireJson(
        clientJulien,
        "/api/trail/recherche",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(criteresRecherche(attente.heure)),
        },
      );
      expect(statut, `recherche à ${attente.heure}`).toBe(200);
      reponsesJulien.push(corps);

      const trajet = extraireTrajetChoisi(corps);
      const infoS1 = infoSentier(trajet, ID_S1);
      const infoS2 = infoSentier(trajet, ID_S2);
      expect(infoS1, `S1 présent à ${attente.heure}`).toBeTruthy();
      expect(infoS2, `S2 présent à ${attente.heure}`).toBeTruthy();

      expect(lireEtat(infoS1), `S1 état à ${attente.heure}`).toBe(
        attente.s1.etat,
      );
      expect(lireDate(infoS1), `S1 date à ${attente.heure}`).toBe(
        normaliserIso(attente.s1.date),
      );
      expect(lireEtat(infoS2), `S2 état à ${attente.heure}`).toBe(
        attente.s2.etat,
      );
      expect(lireDate(infoS2), `S2 date à ${attente.heure}`).toBe(
        normaliserIso(attente.s2.date),
      );

      // Alertes de fermeture seulement sur les sentiers fermés.
      const alertesS1 = alertesDuSentier(trajet, ID_S1, corps);
      const alertesS2 = alertesDuSentier(trajet, ID_S2, corps);
      expect(aAlerteFermeture(alertesS1)).toBe(attente.s1.etat === "ferme");
      expect(aAlerteFermeture(alertesS2)).toBe(attente.s2.etat === "ferme");

      const fermes = [attente.s1.etat, attente.s2.etat].filter(
        (e) => e === "ferme",
      ).length;
      expect(fermes).toBe(attente.fermes);

      // Pages : uniquement pour chercher auteur / motif (pas l'état affiché).
      for (const sid of [ID_S1, ID_S2]) {
        const page = await lireJson(clientJulien, `/api/sentiers/${sid}`);
        expect(page.statut).toBe(200);
        reponsesJulien.push(page.corps);
      }
    }

    // À 10h00 le forçage S1 masque encore l'état reçu à 09h00.
    expect(attentes[0]!.s1.etat).toBe("ferme");
    expect(attentes[0]!.s1.date).toBe(H_FORCAGE_S1);
    // À 18h00 exacte : forçage S1 expiré (ADR-002) → état reçu 09h00.
    expect(attentes[3]!.s1.etat).toBe("ouvert");
    expect(attentes[3]!.s1.date).toBe(H_SOURCE_09);

    // 4 recherches + 8 pages = 12 réponses sans info interne de Paul.
    expect(reponsesJulien).toHaveLength(12);
    for (const corps of reponsesJulien) {
      expect(contientInfoInternePaul(corps, idPaul)).toBe(false);
    }
  });
});
