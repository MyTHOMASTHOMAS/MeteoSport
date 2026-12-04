/**
 * CASE-TRAIL-04 — Saisie incomplète ou invalide : recherche refusée
 * (SPEC-TRAIL-01 AC-4, cas limites 1–4 et 6 ; P-2, P-14 ;
 * REQ-001, REQ-002, contrainte 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `db-test` ; TZ processus = UTC.
 *
 * Frontière : messages écran → TRAIL-62 ; heure formulaire → TRAIL-01 ;
 * autre date → TRAIL-03 ; hors sentiers → TRAIL-39 ; suggestion →
 * TRAIL-33/41 ; accès anonyme → AUTH-11.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `LecteurDonneesDemarrage` ← SRV-TYP-001, 013
 *   (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; graphe ← SRV-SVC-017
 *   (`signature-server-services.md`)
 * - Snapping / path ← SRV-DOM-041, 042 via `domain/trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004 ; validation Zod ← SRV-MDW-006
 *   (`signature-server-controllers.md`)
 * - Schémas ← SHD-SCH-005 ; fuseau/emprise ← SHD-CST-007 ;
 *   types sortie ← SHD-CST-004 (`signature-shared.md`)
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

/** Horloge : 15/01/2027 07h30:45 La Réunion. */
const HORLOGE_ISO = `${JOUR}T07:30:45.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T03:30:45.000Z";

const HEURE_VALIDE_08H = `${JOUR}T08:00:00.000${FUSEAU}`;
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

const ID_ZONE = "Z-AB";
const ID_SENTIER = uuidTest("trail04-sentier-ab");
const ID_J_A = uuidTest("trail04-j-a");
const ID_J_B = uuidTest("trail04-j-b");
const NOM_A = "A";
const NOM_B = "B";

/** Points A et B — La Réunion (Données). */
const LAT_A = -20.93;
const LON_A = 55.34;
const LAT_B = -20.94;
const LON_B = 55.36;
const ALT_M = 200;

/** Point île Maurice (Données). */
const LAT_MAURICE = -20.16;
const LON_MAURICE = 57.5;

const LONGUEUR_M = 5000;
const DENIVELE_SENTIER = 300;
const DENIVELE_ACCEPTE = 500;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail04@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
};

type EssaiRefuse = {
  n: number;
  champ: "depart" | "arrivee" | "heure" | "denivele";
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
        [LON_A - 0.08, LAT_A - 0.08],
        [LON_B + 0.08, LAT_A - 0.08],
        [LON_B + 0.08, LAT_B + 0.08],
        [LON_A - 0.08, LAT_B + 0.08],
        [LON_A - 0.08, LAT_A - 0.08],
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
    SESSION_SECRET: "secret-trail04-valide-pour-tests",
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

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_A, LON_A, LAT_A, ALT_M, ID_J_B, LON_B, LAT_B],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SENTIER, "Sentier A-B officiel", HORLOGE_ISO],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($5), 4326),
       $2, $3, $4
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_SENTIER,
      LONGUEUR_M,
      DENIVELE_SENTIER,
      50,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_A, LAT_A, ALT_M],
          [LON_B, LAT_B, ALT_M + DENIVELE_SENTIER],
        ],
      }),
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_A, ID_J_B, ID_SENTIER],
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

/** Recherche valide — Données CASE. */
function rechercheValide(): Record<string, unknown> {
  return {
    depart: NOM_A,
    arrivee: NOM_B,
    departId: ID_J_A,
    arriveeId: ID_J_B,
    latitudeDepart: LAT_A,
    longitudeDepart: LON_A,
    latitudeArrivee: LAT_B,
    longitudeArrivee: LON_B,
    heureDepart: HEURE_VALIDE_08H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
  };
}

async function posterRecherche(
  client: ClientTest,
  corps: Record<string, unknown>,
): Promise<{ statut: number; corps: unknown }> {
  return lireJson(client, "/api/trail/recherche", {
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
  // Parcours superficiel des chaînes utiles
  for (const [k, v] of Object.entries(o)) {
    if (
      typeof v === "string" &&
      /depart|arriv|heure|dénivel|denivel|message/i.test(k + v)
    ) {
      parts.push(v);
    }
  }
  return parts.join(" \n ");
}

function contientItineraireOuProcheOuConseille(corps: unknown): boolean {
  if (corps == null || typeof corps !== "object") return false;
  const texte = JSON.stringify(corps).toLowerCase();
  // Présence structurelle d'un tracé construit
  const cles = [
    "itineraire",
    "itineraires",
    "trajetChoisi",
    "trajet_choisi",
    "parcoursProche",
    "parcours_proche",
    "trajetConseille",
    "trajet_conseille",
    "troncons",
    "geometry",
    "geometrie",
  ];
  const o = corps as Record<string, unknown>;
  for (const cle of cles) {
    const v = o[cle];
    if (v != null && v !== false && !(Array.isArray(v) && v.length === 0)) {
      // Message seul ne compte pas
      if (
        typeof v === "string" &&
        v.length < 80 &&
        /aucun|indisponible|refus/i.test(v)
      ) {
        continue;
      }
      if (typeof v === "object") return true;
      if (
        typeof v === "string" &&
        v.length > 0 &&
        !/message|erreur/i.test(cle)
      ) {
        // géométrie éventuelle
        if (/line|polygon|coord/i.test(v) || v.startsWith("{")) return true;
      }
    }
  }
  // Détection profonde limitée
  if (
    /"troncons"\s*:\s*\[/.test(texte) ||
    /"trajetchoisi"\s*:\s*\{/.test(texte) ||
    /"parcoursproche"\s*:\s*\{/.test(texte) ||
    /"trajetconseille"\s*:\s*\{/.test(texte)
  ) {
    return true;
  }
  return false;
}

function heureDepartUtilisee(corps: unknown): string | null {
  if (corps == null || typeof corps !== "object") return null;
  const candidats: unknown[] = [];
  const visites = new Set<unknown>();
  const visiter = (n: unknown, profondeur: number): void => {
    if (
      n == null ||
      typeof n !== "object" ||
      visites.has(n) ||
      profondeur > 8
    ) {
      return;
    }
    visites.add(n);
    if (Array.isArray(n)) {
      for (const e of n) visiter(e, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    for (const cle of [
      "heureDepart",
      "heure_depart",
      "heureDepartUtilisee",
      "departIso",
      "heure",
    ]) {
      if (cle in o) candidats.push(o[cle]);
    }
    // Premier passage estimé
    if ("heurePassage" in o || "debutPassage" in o || "debutIso" in o) {
      candidats.push(o.heurePassage ?? o.debutPassage ?? o.debutIso);
    }
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  visiter(corps, 0);

  for (const c of candidats) {
    if (c == null) continue;
    const texte = enTexte(c);
    const match = texte.match(/T(\d{2}):(\d{2})/);
    if (match) {
      // Convertir ISO → heure La Réunion si Z / offset
      const d = new Date(texte);
      if (
        !Number.isNaN(d.getTime()) &&
        (texte.includes("Z") || /[+-]\d{2}:\d{2}$/.test(texte))
      ) {
        const decale = new Date(d.getTime() + 4 * 60 * 60 * 1000);
        const h = String(decale.getUTCHours()).padStart(2, "0");
        const m = String(decale.getUTCMinutes()).padStart(2, "0");
        return `${h}h${m}`;
      }
      return `${match[1]}h${match[2]}`;
    }
    const hm = texte.match(/(\d{1,2})\s*[h:]\s*(\d{2})/i);
    if (hm) return `${hm[1]!.padStart(2, "0")}h${hm[2]}`;
  }
  return null;
}

function pointMaurice(): Record<string, unknown> {
  return {
    nom: "Port-Louis",
    latitude: LAT_MAURICE,
    longitude: LON_MAURICE,
  };
}

/** 14 essais — une seule erreur à la fois (Gherkin). */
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
    champ: "arrivee",
    libelleChamp: /arriv/i,
    appliquer: (b) => {
      const c = { ...b };
      delete c.arrivee;
      delete c.arriveeId;
      delete c.latitudeArrivee;
      delete c.longitudeArrivee;
      c.arrivee = null;
      return c;
    },
  },
  {
    n: 3,
    champ: "arrivee",
    libelleChamp: /arriv|aller\s*[- ]?retour|d[eé]part/i,
    appliquer: (b) => ({
      ...b,
      arrivee: NOM_A,
      arriveeId: ID_J_A,
      latitudeArrivee: LAT_A,
      longitudeArrivee: LON_A,
      typeSortie: "aller_simple",
      allerRetour: false,
    }),
  },
  {
    n: 4,
    champ: "arrivee",
    libelleChamp: /arriv|suggestion|trace|d[eé]part/i,
    appliquer: (b) => ({
      ...b,
      arrivee: NOM_A,
      arriveeId: ID_J_A,
      latitudeArrivee: LAT_A,
      longitudeArrivee: LON_A,
      typeSortie: "aller_retour",
      allerRetour: true,
    }),
  },
  {
    n: 5,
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
    n: 6,
    champ: "arrivee",
    libelleChamp: /arriv|r[eé]union|maurice|territoire|hors/i,
    appliquer: (b) => ({
      ...b,
      arrivee: "Port-Louis",
      arriveeId: undefined,
      latitudeArrivee: LAT_MAURICE,
      longitudeArrivee: LON_MAURICE,
      pointArrivee: pointMaurice(),
    }),
  },
  {
    n: 7,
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
    n: 8,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: "25:00",
      heureModifiee: true,
    }),
  },
  {
    n: 9,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: "matin",
      heureModifiee: true,
    }),
  },
  {
    n: 10,
    champ: "heure",
    libelleChamp: /heure/i,
    appliquer: (b) => ({
      ...b,
      heureDepart: HEURE_0729,
      heureModifiee: true,
    }),
  },
  {
    n: 11,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => {
      const c = { ...b };
      delete c.deniveleAccepte;
      c.deniveleAccepte = null;
      return c;
    },
  },
  {
    n: 12,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({ ...b, deniveleAccepte: 0 }),
  },
  {
    n: 13,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({ ...b, deniveleAccepte: -100 }),
  },
  {
    n: 14,
    champ: "denivele",
    libelleChamp: /d[eé]nivel/i,
    appliquer: (b) => ({ ...b, deniveleAccepte: "beaucoup" }),
  },
]);

describe("CASE-TRAIL-04 — saisie invalide refusée", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_04_saisie_invalide_refusee", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);
    // Les secondes (45) ne doivent pas compter dans la comparaison à la minute
    expect(HORLOGE_ISO).toContain(":45");

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);
    const base = rechercheValide();

    // Recherche valide d'abord acceptée avec un itinéraire
    const valide = await posterRecherche(client, base);
    expect(
      valide.statut,
      "recherche valide acceptée (précondition)",
    ).toBeGreaterThanOrEqual(200);
    expect(valide.statut).toBeLessThan(300);
    expect(
      contientItineraireOuProcheOuConseille(valide.corps),
      "la recherche valide contient un itinéraire",
    ).toBe(true);

    expect(ESSAIS_REFUSES).toHaveLength(14);

    for (const essai of ESSAIS_REFUSES) {
      const corps = essai.appliquer({ ...base });
      // Une seule erreur : le reste reste valide (sauf essai 4 : type aussi changé, prévu)
      const reponse = await posterRecherche(client, corps);

      const message = messageDuCorps(reponse.corps);
      expect(
        message.trim().length,
        `essai ${essai.n} : message non vide`,
      ).toBeGreaterThan(0);
      expect(
        essai.libelleChamp.test(message),
        `essai ${essai.n} : message indique le champ (${essai.champ}) — « ${message.slice(0, 120)} »`,
      ).toBe(true);

      expect(
        contientItineraireOuProcheOuConseille(reponse.corps),
        `essai ${essai.n} : aucun itinéraire / parcours proche / trajet conseillé`,
      ).toBe(false);

      if (essai.n === 3) {
        expect(
          /aller\s*[- ]?retour/i.test(message),
          "essai 3 : invite à choisir l'aller-retour",
        ).toBe(true);
        expect(
          /autre\s+(point\s+d[''])?arriv/i.test(message) ||
            /choisir.*arriv/i.test(message),
          "essai 3 : invite une autre arrivée",
        ).toBe(true);
      }

      if (essai.n === 4) {
        expect(
          /autre\s+(point\s+d[''])?arriv/i.test(message) ||
            /choisir.*arriv/i.test(message),
          "essai 4 : invite une autre arrivée",
        ).toBe(true);
        expect(
          /suggestion|trace/i.test(message),
          "essai 4 : invite la suggestion de trace (P-14)",
        ).toBe(true);
      }
    }

    // Heures acceptées (P-2)
    const modifiee0730 = await posterRecherche(client, {
      ...base,
      heureDepart: HEURE_0730,
      heureModifiee: true,
    });
    expect(modifiee0730.statut).toBeGreaterThanOrEqual(200);
    expect(modifiee0730.statut).toBeLessThan(300);
    expect(contientItineraireOuProcheOuConseille(modifiee0730.corps)).toBe(
      true,
    );
    expect(
      heureDepartUtilisee(modifiee0730.corps),
      "heure modifiée 07h30 → départ 07h30 (secondes ignorées)",
    ).toBe("07h30");

    const nonModifiee0729 = await posterRecherche(client, {
      ...base,
      heureDepart: HEURE_0729,
      heureModifiee: false,
    });
    expect(nonModifiee0729.statut).toBeGreaterThanOrEqual(200);
    expect(nonModifiee0729.statut).toBeLessThan(300);
    expect(contientItineraireOuProcheOuConseille(nonModifiee0729.corps)).toBe(
      true,
    );
    expect(
      heureDepartUtilisee(nonModifiee0729.corps),
      "heure non modifiée 07h29 → remplacée par 07h30 (minute en cours)",
    ).toBe("07h30");
    expect(heureDepartUtilisee(nonModifiee0729.corps)).not.toBe("07h29");
  });
});
