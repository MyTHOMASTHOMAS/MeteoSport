/**
 * CASE-TRAIL-33 — Critères communs contrôlés et utilisés pour une suggestion
 * (SPEC-TRAIL-04 AC-5, cas limites 6, 8 et 9 ; P-2 ;
 * REQ-001, REQ-002, REQ-008, REQ-010, R-18, contrainte 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `db-test` ; TZ processus = UTC.
 *
 * Frontière : contrôles départ→arrivée → TRAIL-03/04 ; plage distance →
 * TRAIL-41 ; distance+niveau → TRAIL-52 ; formulaire → TRAIL-67 ;
 * multi-traces → TRAIL-42/51 ; dénivelé sur durée → CALC-02.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `LecteurDonneesDemarrage` ← SRV-TYP-001, 013
 *   (`signature-server-fondations.md`)
 * - Suggestion ← SRV-SVC-028 ; graphe ← SRV-SVC-017
 *   (`signature-server-services.md`)
 * - Suggestion / snapping ← SRV-DOM-044, 041 via `domain/trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/suggestion` ← SRV-CTL-004 ; validation ← SRV-MDW-006
 *   (`signature-server-controllers.md`)
 * - Schémas ← SHD-SCH-005 ; fuseau/emprise ← SHD-CST-007 ;
 *   types sortie / modes ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const JOUR_LENDEMAIN = "2027-01-16";

/** Horloge : 15/01/2027 07h30:45 La Réunion (Données). */
const HORLOGE_ISO = `${JOUR}T07:30:45.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T03:30:45.000Z";

const HEURE_08H = `${JOUR}T08:00:00.000${FUSEAU}`;
const HEURE_0730 = `${JOUR}T07:30:00.000${FUSEAU}`;
const HEURE_0729 = `${JOUR}T07:29:00.000${FUSEAU}`;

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

const ID_ZONE = "Z-SUGG";
const ID_A = uuidTest("trail33-j-a");
const ID_B = uuidTest("trail33-j-b");
const ID_C = uuidTest("trail33-j-c");
const ID_D = uuidTest("trail33-j-d");
const ID_E = uuidTest("trail33-j-e");
const ID_S1 = uuidTest("trail33-sentier-s1");
const ID_S2 = uuidTest("trail33-sentier-s2");
const ID_S3 = uuidTest("trail33-sentier-s3");
const ID_S4 = uuidTest("trail33-sentier-s4");

/** Point A — La Réunion ; branches vers B/C/D/E. */
const LAT_A = -20.93;
const LON_A = 55.34;
const LAT_B = -20.935;
const LON_B = 55.345;
const LAT_C = -20.94;
const LON_C = 55.35;
const LAT_D = -20.945;
const LON_D = 55.355;
const LAT_E = -20.95;
const LON_E = 55.36;
const ALT_M = 200;

/** Point île Maurice (Données). */
const LAT_MAURICE = -20.16;
const LON_MAURICE = 57.5;

const NIVEAU_DEBUTANT = "debutant";

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail33@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
};

type ModeSuggestion = "distance" | "niveau";

type EssaiRefuse = {
  n: number;
  champ: "depart" | "heure" | "denivele";
  libelleChamp: RegExp;
  appliquer: (base: Record<string, unknown>) => Record<string, unknown>;
};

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

function polygoneZone() {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [LON_A - 0.1, LAT_A - 0.1],
        [LON_E + 0.1, LAT_A - 0.1],
        [LON_E + 0.1, LAT_E + 0.09],
        [LON_A - 0.1, LAT_E + 0.09],
        [LON_A - 0.1, LAT_A - 0.1],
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
        id: ID_ZONE,
        properties: Object.freeze({
          identifiant: ID_ZONE,
          nom: ID_ZONE,
          type: "secteur_altitude",
        }),
        geometry: polygoneZone(),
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
    SESSION_SECRET: "secret-trail33-valide-pour-tests",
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

function lineString(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
  dPlus: number,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: [
      [lon1, lat1, ALT_M],
      [lon2, lat2, ALT_M + dPlus],
    ],
  });
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($3, $2, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($7, $6, $4), 4326)),
       ($8, ST_SetSRID(ST_MakePoint($10, $9, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($13, $12, $4), 4326)),
       ($14, ST_SetSRID(ST_MakePoint($16, $15, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LAT_A,
      LON_A,
      ALT_M,
      ID_B,
      LAT_B,
      LON_B,
      ID_C,
      LAT_C,
      LON_C,
      ID_D,
      LAT_D,
      LON_D,
      ID_E,
      LAT_E,
      LON_E,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $5::timestamptz),
       ($2, 'sentier', 'S2', $5::timestamptz),
       ($3, 'sentier', 'S3', $5::timestamptz),
       ($4, 'sentier', 'S4', $5::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S3, ID_S4, HORLOGE_ISO],
  );

  /** S1..S4 depuis A (Données). */
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'difficile', ST_SetSRID(ST_GeomFromGeoJSON($5), 4326), 5000, 400, 0),
       ($2, 'sentier', 'moyen', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 5500, 200, 0),
       ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($7), 4326), 6000, 300, 0),
       ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 2500, 100, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      ID_S2,
      ID_S3,
      ID_S4,
      lineString(LON_A, LAT_A, LON_B, LAT_B, 400),
      lineString(LON_A, LAT_A, LON_C, LAT_C, 200),
      lineString(LON_A, LAT_A, LON_D, LAT_D, 300),
      lineString(LON_A, LAT_A, LON_E, LAT_E, 100),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $6), ($2, $6),
       ($1, $7), ($3, $7),
       ($1, $8), ($4, $8),
       ($1, $9), ($5, $9)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_C, ID_D, ID_E, ID_S1, ID_S2, ID_S3, ID_S4],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);
  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      // Plage niveau « débutant » : 30 min – 1 h 30 (Données)
      "suggestion.plage_duree.debutant_min_min": 30,
      "suggestion.plage_duree.debutant_max_min": 90,
      nombre_max_chemins_explores: 100,
    }),
  }) as unknown as { accesBdd: AccesBdd } & Record<string, unknown>;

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

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
  };
}

async function connecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["trail", "peche"],
    }),
  });
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(c.status).toBe(200);
  return client;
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

/** Demande valide par distance (Données). */
function suggestionDistanceValide(): Record<string, unknown> {
  return {
    depart: ID_A,
    departId: ID_A,
    latitudeDepart: LAT_A,
    longitudeDepart: LON_A,
    heureDepart: HEURE_08H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
    mode: "distance",
    distanceMinKm: 4,
    distanceMaxKm: 6,
    distanceMinM: 4000,
    distanceMaxM: 6000,
  };
}

/** Demande valide par niveau (Données). */
function suggestionNiveauValide(): Record<string, unknown> {
  const base = suggestionDistanceValide();
  delete base.distanceMinKm;
  delete base.distanceMaxKm;
  delete base.distanceMinM;
  delete base.distanceMaxM;
  return {
    ...base,
    mode: "niveau",
    niveauSouhaite: NIVEAU_DEBUTANT,
    niveau: NIVEAU_DEBUTANT,
  };
}

function basePourMode(mode: ModeSuggestion): Record<string, unknown> {
  return mode === "distance"
    ? suggestionDistanceValide()
    : suggestionNiveauValide();
}

async function posterSuggestion(
  client: ClientTest,
  corps: Record<string, unknown>,
  chemin = "/api/trail/suggestion",
): Promise<{ statut: number; corps: unknown }> {
  return lireJson(client, chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
}

function messageDuCorps(corps: unknown): string {
  if (corps == null) return "";
  if (typeof corps === "string") return corps;
  if (typeof corps !== "object") return enTexte(corps);
  const o = corps as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof o.message === "string") parts.push(o.message);
  if (typeof o.erreur === "string") parts.push(o.erreur);
  if (Array.isArray(o.erreurs)) {
    for (const e of o.erreurs) {
      if (typeof e === "string") parts.push(e);
      else if (e && typeof e === "object") {
        const er = e as Record<string, unknown>;
        if (typeof er.message === "string") parts.push(er.message);
        if (typeof er.champ === "string") parts.push(er.champ);
      }
    }
  }
  if (o.champs && typeof o.champs === "object") {
    parts.push(JSON.stringify(o.champs));
  }
  for (const [k, v] of Object.entries(o)) {
    if (
      typeof v === "string" &&
      /depart|heure|dénivel|denivel|message|champ/i.test(k + v)
    ) {
      parts.push(v);
    }
  }
  return parts.join(" \n ");
}

function contientTrace(corps: unknown): boolean {
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  const cles = [
    "trace",
    "traces",
    "itineraire",
    "itineraires",
    "trajetChoisi",
    "traceProche",
    "troncons",
    "passages",
    "geometrie",
  ];
  for (const cle of cles) {
    const v = o[cle];
    if (v != null && v !== false && !(Array.isArray(v) && v.length === 0)) {
      if (
        typeof v === "string" &&
        v.length < 80 &&
        /aucun|indisponible|refus/i.test(v)
      ) {
        continue;
      }
      if (typeof v === "object") return true;
    }
  }
  const texte = JSON.stringify(corps).toLowerCase();
  return (
    /"troncons"\s*:\s*\[/.test(texte) ||
    /"passages"\s*:\s*\[/.test(texte) ||
    /"trace"\s*:\s*\{/.test(texte)
  );
}

function estAcceptee(statut: number, corps: unknown): boolean {
  if (statut < 200 || statut >= 300) return false;
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  if (o.acceptee === false || o.refusee === true || o.erreur === true) {
    return false;
  }
  return contientTrace(corps);
}

function idsSentiersDuCorps(corps: unknown): string[] {
  const ids: string[] = [];
  const visites = new Set<unknown>();
  const visiter = (n: unknown, profondeur: number): void => {
    if (
      n == null ||
      typeof n !== "object" ||
      visites.has(n) ||
      profondeur > 10
    ) {
      return;
    }
    visites.add(n);
    if (Array.isArray(n)) {
      for (const e of n) visiter(e, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    const sid = o.sentierId ?? o.sentier ?? o.idSentier;
    if (
      typeof sid === "string" &&
      /^(S\d+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(sid)
    ) {
      ids.push(sid);
    }
    if (
      typeof o.id === "string" &&
      /^(S\d+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(o.id) &&
      o.longueurM != null
    ) {
      ids.push(o.id);
    }
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  visiter(corps, 0);
  return [...new Set(ids)];
}

function collecterPassages(corps: unknown): Record<string, unknown>[] {
  const trouvés: Record<string, unknown>[] = [];
  const visites = new Set<unknown>();
  const visiter = (nœud: unknown): void => {
    if (nœud == null || typeof nœud !== "object" || visites.has(nœud)) return;
    visites.add(nœud);
    if (Array.isArray(nœud)) {
      for (const e of nœud) visiter(e);
      return;
    }
    const o = nœud as Record<string, unknown>;
    const aHeure =
      "heurePassage" in o ||
      "heureEstimee" in o ||
      "debutPassage" in o ||
      "finPassage" in o ||
      "debutIso" in o ||
      "finIso" in o ||
      "heureDebut" in o ||
      "heureFin" in o ||
      "heureArriveeEstimee" in o;
    if (aHeure || ("sens" in o && ("sentierId" in o || "sentier" in o))) {
      trouvés.push(o);
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(corps);
  return trouvés;
}

function normaliserHeureHhMm(brute: unknown): string | null {
  if (brute == null) return null;
  const texte = enTexte(brute).trim();
  const iso = texte.match(/T(\d{2}):(\d{2})/);
  if (iso) {
    const date = new Date(texte);
    if (
      !Number.isNaN(date.getTime()) &&
      (texte.includes("Z") || /[+-]\d{2}:\d{2}$/.test(texte))
    ) {
      const decale = new Date(date.getTime() + 4 * 60 * 60 * 1000);
      return `${String(decale.getUTCHours()).padStart(2, "0")}h${String(decale.getUTCMinutes()).padStart(2, "0")}`;
    }
    return `${iso[1]}h${iso[2]}`;
  }
  const matchHm = texte.match(/(\d{1,2})\s*[h:]\s*(\d{2})/i);
  if (matchHm) {
    return `${matchHm[1]!.padStart(2, "0")}h${matchHm[2]}`;
  }
  return null;
}

function heureDebutPassage(p: Record<string, unknown>): string | null {
  return normaliserHeureHhMm(
    p.heureDebut ??
      p.debutPassage ??
      p.debutIso ??
      p.heurePassage ??
      p.heureEstimee ??
      p.heure,
  );
}

function heureFinPassage(p: Record<string, unknown>): string | null {
  const directe = normaliserHeureHhMm(
    p.heureFin ??
      p.finPassage ??
      p.finIso ??
      p.arriveeEstimee ??
      p.heureArriveeEstimee,
  );
  if (directe !== null) return directe;
  if (
    typeof p.heurePassage === "string" &&
    typeof p.dureeMinutes === "number" &&
    Number.isFinite(p.dureeMinutes)
  ) {
    const debutMs = Date.parse(p.heurePassage);
    if (Number.isFinite(debutMs)) {
      return normaliserHeureHhMm(
        new Date(debutMs + p.dureeMinutes * 60_000).toISOString(),
      );
    }
  }
  return null;
}

function dateDuPassage(passage: Record<string, unknown>): string | null {
  const candidats = [
    passage.date,
    passage.jour,
    passage.heurePassage,
    passage.debutPassage,
    passage.debutIso,
    passage.finIso,
    passage.heureDebut,
  ];
  for (const c of candidats) {
    if (c == null) continue;
    const texte = enTexte(c);
    const iso = texte.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const fr = texte.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (fr) return `${fr[1]}/${fr[2]}/${fr[3]}`;
    const d = new Date(texte);
    if (!Number.isNaN(d.getTime())) {
      const decale = new Date(d.getTime() + 4 * 60 * 60 * 1000);
      const jj = String(decale.getUTCDate()).padStart(2, "0");
      const mm = String(decale.getUTCMonth() + 1).padStart(2, "0");
      const aa = String(decale.getUTCFullYear());
      return `${jj}/${mm}/${aa}`;
    }
  }
  return null;
}

function heureDepartUtilisee(corps: unknown): string | null {
  const passages = collecterPassages(corps);
  for (const p of passages) {
    const h = heureDebutPassage(p);
    if (h) return h;
  }
  if (corps == null || typeof corps !== "object") return null;
  const o = corps as Record<string, unknown>;
  return normaliserHeureHhMm(
    o.heureDepart ?? o.heure_depart ?? o.heureDepartUtilisee,
  );
}

function pointMaurice(): Record<string, unknown> {
  return {
    nom: "Port-Louis",
    latitude: LAT_MAURICE,
    longitude: LON_MAURICE,
  };
}

/** 9 erreurs — une seule à la fois (Gherkin). */
const ESSAIS_REFUSES: readonly EssaiRefuse[] = Object.freeze([
  {
    n: 1,
    champ: "depart",
    libelleChamp: /d[eé]part/i,
    appliquer: (b) => {
      const c = { ...b };
      delete c.depart;
      delete c.departId;
      delete c.latitudeDepart;
      delete c.longitudeDepart;
      c.depart = null;
      return c;
    },
  },
  {
    n: 2,
    champ: "depart",
    libelleChamp: /d[eé]part|r[eé]union|maurice|territoire|hors/i,
    appliquer: (b) => ({
      ...b,
      depart: "Port-Louis",
      departId: undefined,
      latitudeDepart: LAT_MAURICE,
      longitudeDepart: LON_MAURICE,
      pointDepart: pointMaurice(),
    }),
  },
  {
    n: 3,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => {
      const c = { ...b };
      delete c.heureDepart;
      c.heureDepart = null;
      c.heureModifiee = true;
      return c;
    },
  },
  {
    n: 4,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: "25:00",
      heureModifiee: true,
    }),
  },
  {
    n: 5,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: "matin",
      heureModifiee: true,
    }),
  },
  {
    n: 6,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: HEURE_0729,
      heureModifiee: true,
    }),
  },
  {
    n: 7,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({ ...b, deniveleAccepte: 0, deniveleAccepteM: 0 }),
  },
  {
    n: 8,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({
      ...b,
      deniveleAccepte: -100,
      deniveleAccepteM: -100,
    }),
  },
  {
    n: 9,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({
      ...b,
      deniveleAccepte: "beaucoup",
      deniveleAccepteM: "beaucoup",
    }),
  },
]);

describe("CASE-TRAIL-33 — critères communs de la suggestion", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_33_criteres_communs_de_la_suggestion", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);
    expect(HORLOGE_ISO).toContain(":45");

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);

    // ------------------------------------------------------------------
    // Précondition : demandes valides distance et niveau acceptées
    // ------------------------------------------------------------------
    const valideDistance = await posterSuggestion(
      client,
      suggestionDistanceValide(),
    );
    expect(
      estAcceptee(valideDistance.statut, valideDistance.corps),
      "demande distance valide acceptée",
    ).toBe(true);
    expect(contientTrace(valideDistance.corps)).toBe(true);

    const valideNiveau = await posterSuggestion(
      client,
      suggestionNiveauValide(),
    );
    expect(
      estAcceptee(valideNiveau.statut, valideNiveau.corps),
      "demande niveau valide acceptée",
    ).toBe(true);
    expect(contientTrace(valideNiveau.corps)).toBe(true);

    // ------------------------------------------------------------------
    // 9 erreurs × 2 modes = 18 refus (une seule erreur à la fois)
    // ------------------------------------------------------------------
    expect(ESSAIS_REFUSES).toHaveLength(9);
    let refusCount = 0;

    for (const mode of ["distance", "niveau"] as const) {
      const base = basePourMode(mode);
      for (const essai of ESSAIS_REFUSES) {
        const corps = essai.appliquer({ ...base });
        const reponse = await posterSuggestion(client, corps);
        refusCount += 1;

        const message = messageDuCorps(reponse.corps);
        expect(
          message.trim().length,
          `mode ${mode} essai ${essai.n} : message non vide`,
        ).toBeGreaterThan(0);
        expect(
          essai.libelleChamp.test(message),
          `mode ${mode} essai ${essai.n} : champ ${essai.champ} — « ${message.slice(0, 120)} »`,
        ).toBe(true);
        expect(
          contientTrace(reponse.corps),
          `mode ${mode} essai ${essai.n} : aucune trace`,
        ).toBe(false);
      }
    }
    expect(refusCount, "18 demandes refusées").toBe(18);

    // ------------------------------------------------------------------
    // Heure : 07h30 modifiée et 07h29 non modifiée → départ 07h30 (P-2)
    // ------------------------------------------------------------------
    const mod0730 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      heureDepart: HEURE_0730,
      heureModifiee: true,
    });
    expect(estAcceptee(mod0730.statut, mod0730.corps)).toBe(true);
    expect(heureDepartUtilisee(mod0730.corps)).toBe("07h30");

    const nonMod0729 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      heureDepart: HEURE_0729,
      heureModifiee: false,
    });
    expect(estAcceptee(nonMod0729.statut, nonMod0729.corps)).toBe(true);
    expect(heureDepartUtilisee(nonMod0729.corps)).toBe("07h30");
    expect(heureDepartUtilisee(nonMod0729.corps)).not.toBe("07h29");

    // ------------------------------------------------------------------
    // Date 16/01/2027 dans l'adresse puis dans le contenu → passages 15/01
    // ------------------------------------------------------------------
    for (const emplacement of ["adresse", "contenu"] as const) {
      const corps = { ...suggestionDistanceValide() };
      let chemin = "/api/trail/suggestion";
      if (emplacement === "contenu") {
        corps.date = JOUR_LENDEMAIN;
        corps.dateSortie = JOUR_LENDEMAIN;
        corps.jour = JOUR_LENDEMAIN;
      } else {
        chemin = `/api/trail/suggestion?date=${encodeURIComponent(JOUR_LENDEMAIN)}&dateSortie=${encodeURIComponent(JOUR_LENDEMAIN)}`;
      }
      const reponse = await posterSuggestion(client, corps, chemin);
      expect(
        estAcceptee(reponse.statut, reponse.corps),
        `date ${JOUR_LENDEMAIN} dans ${emplacement} acceptée`,
      ).toBe(true);
      expect(reponse.statut).not.toBe(400);
      expect(reponse.statut).not.toBe(422);

      const passages = collecterPassages(reponse.corps);
      expect(
        passages.length,
        `passages présents (${emplacement})`,
      ).toBeGreaterThan(0);
      for (const p of passages) {
        const d = dateDuPassage(p);
        if (d != null) {
          expect(d, `passage daté du jour même (${emplacement})`).toBe(
            "15/01/2027",
          );
          expect(d).not.toBe("16/01/2027");
        }
      }
    }

    // ------------------------------------------------------------------
    // Type de sortie et filtres — 4 demandes 4–6 km, départ 08h00
    // ------------------------------------------------------------------
    const demande1 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      // filtres non saisis
    });
    expect(estAcceptee(demande1.statut, demande1.corps)).toBe(true);
    expect(idsSentiersDuCorps(demande1.corps)).toContain(ID_S1);
    {
      const passages = collecterPassages(demande1.corps);
      const debuts = passages.map(heureDebutPassage).filter(Boolean);
      const fins = passages.map(heureFinPassage).filter(Boolean);
      expect(debuts).toContain("08h00");
      expect(fins).toContain("09h00");
    }

    const demande2 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      deniveleAccepte: 250,
      deniveleAccepteM: 250,
    });
    expect(estAcceptee(demande2.statut, demande2.corps)).toBe(true);
    expect(idsSentiersDuCorps(demande2.corps)).toContain(ID_S2);
    expect(idsSentiersDuCorps(demande2.corps)).not.toContain(ID_S1);
    {
      const passages = collecterPassages(demande2.corps);
      expect(passages.map(heureDebutPassage)).toContain("08h00");
      expect(passages.map(heureFinPassage)).toContain("09h06");
    }

    const demande3 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      difficulteMaximale: "facile",
    });
    expect(estAcceptee(demande3.statut, demande3.corps)).toBe(true);
    expect(idsSentiersDuCorps(demande3.corps)).toContain(ID_S3);
    expect(idsSentiersDuCorps(demande3.corps)).not.toContain(ID_S1);
    expect(idsSentiersDuCorps(demande3.corps)).not.toContain(ID_S2);
    {
      const passages = collecterPassages(demande3.corps);
      expect(passages.map(heureDebutPassage)).toContain("08h00");
      expect(passages.map(heureFinPassage)).toContain("09h12");
    }

    const demande4 = await posterSuggestion(client, {
      ...suggestionDistanceValide(),
      typeSortie: "aller_retour",
      allerRetour: true,
    });
    expect(estAcceptee(demande4.statut, demande4.corps)).toBe(true);
    expect(idsSentiersDuCorps(demande4.corps)).toContain(ID_S4);
    {
      const passages = collecterPassages(demande4.corps);
      const debuts = passages.map(heureDebutPassage).filter(Boolean);
      const fins = passages.map(heureFinPassage).filter(Boolean);
      // Aller 08h00–08h30, retour 08h30–09h00
      expect(debuts).toContain("08h00");
      expect(debuts).toContain("08h30");
      expect(fins).toContain("08h30");
      expect(fins).toContain("09h00");
    }
  });
});
