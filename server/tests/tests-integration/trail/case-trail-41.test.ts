/**
 * CASE-TRAIL-41 — Plage de distance incomplète ou invalide refusée
 * (SPEC-TRAIL-04 AC-6, cas limites 2 et 3 ; REQ-010).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `db-test` ; TZ processus = UTC.
 *
 * Frontière : autres critères suggestion → TRAIL-33 ; distance+niveau →
 * TRAIL-52 ; aucune trace dans plage valide → TRAIL-17 ; longueur →
 * TRAIL-14 ; affichage erreurs → TRAIL-78.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `LecteurDonneesDemarrage` ← SRV-TYP-001, 013
 *   (`signature-server-fondations.md`)
 * - Suggestion ← SRV-SVC-028 ; graphe ← SRV-SVC-017
 *   (`signature-server-services.md`)
 * - Suggestion ← SRV-DOM-044 via `domain/trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/suggestion` ← SRV-CTL-004 ; validation ← SRV-MDW-006
 *   (`signature-server-controllers.md`)
 * - Schémas ← SHD-SCH-005 ; fuseau ← SHD-CST-007 ;
 *   modes ← SHD-CST-004 (`signature-shared.md`)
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

/** Horloge : 15/01/2027 07h30 La Réunion (Données). */
const HORLOGE_ISO = `${JOUR}T07:30:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T03:30:00.000Z";

const HEURE_08H = `${JOUR}T08:00:00.000${FUSEAU}`;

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

const ID_ZONE = "Z-DIST";
const ID_A = uuidTest("trail41-j-a");
const ID_B = uuidTest("trail41-j-b");
const ID_S1 = uuidTest("trail41-sentier-s1");

const LAT_A = -20.93;
const LON_A = 55.34;
const LAT_B = -20.94;
const LON_B = 55.36;
const ALT_M = 200;
const LONGUEUR_S1_M = 5000;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail41@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
};

type EssaiPlage = {
  n: number;
  /** `undefined` = champ non envoyé (« absent ») ; jamais remplacé par 0. */
  minimumKm: number | string | undefined;
  maximumKm: number | string | undefined;
};

/**
 * 10 plages refusées (Gherkin) — unité km (Données).
 * « absent » = valeur non envoyée.
 */
const PLAGES_REFUSEES: readonly EssaiPlage[] = Object.freeze([
  Object.freeze({ n: 1, minimumKm: undefined, maximumKm: 6 }),
  Object.freeze({ n: 2, minimumKm: 4, maximumKm: undefined }),
  Object.freeze({ n: 3, minimumKm: undefined, maximumKm: undefined }),
  Object.freeze({ n: 4, minimumKm: 0, maximumKm: 6 }),
  Object.freeze({ n: 5, minimumKm: 4, maximumKm: 0 }),
  Object.freeze({ n: 6, minimumKm: -1, maximumKm: 6 }),
  Object.freeze({ n: 7, minimumKm: 4, maximumKm: -1 }),
  Object.freeze({ n: 8, minimumKm: "long", maximumKm: 6 }),
  Object.freeze({ n: 9, minimumKm: 4, maximumKm: "long" }),
  Object.freeze({ n: 10, minimumKm: 6, maximumKm: 4 }),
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
    SESSION_SECRET: "secret-trail41-valide-pour-tests",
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
       ($1, ST_SetSRID(ST_MakePoint($3, $2, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($7, $6, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LAT_A, LON_A, ALT_M, ID_B, LAT_B, LON_B],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', 'S1', $2::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, HORLOGE_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_S1_M,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_A, LAT_A, ALT_M],
          [LON_B, LAT_B, ALT_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_S1],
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

/**
 * Demande valide (Données) : depuis A, 08h00 modifiée, aller simple,
 * mode distance, 4–6 km, sans filtre. Sans champs de plage ici —
 * ils sont ajoutés par `avecPlage`.
 */
function champsCommunsValides(): Record<string, unknown> {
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
  };
}

function suggestionValide4a6(): Record<string, unknown> {
  return {
    ...champsCommunsValides(),
    distanceMinKm: 4,
    distanceMaxKm: 6,
    distanceMinM: 4000,
    distanceMaxM: 6000,
  };
}

/**
 * Construit le corps avec la plage demandée.
 * `undefined` → champ non envoyé (revue CASE : pas remplacé par 0).
 */
function avecPlage(
  minimumKm: number | string | undefined,
  maximumKm: number | string | undefined,
): Record<string, unknown> {
  const corps: Record<string, unknown> = { ...champsCommunsValides() };

  if (minimumKm !== undefined) {
    corps.distanceMinKm = minimumKm;
    if (typeof minimumKm === "number") {
      corps.distanceMinM = minimumKm * 1000;
    } else {
      corps.distanceMinM = minimumKm;
    }
  }
  // sinon : distanceMinKm / distanceMinM absents

  if (maximumKm !== undefined) {
    corps.distanceMaxKm = maximumKm;
    if (typeof maximumKm === "number") {
      corps.distanceMaxM = maximumKm * 1000;
    } else {
      corps.distanceMaxM = maximumKm;
    }
  }

  // Garantir l'absence explicite (pas de null / 0 de substitution)
  expect("distanceMinKm" in corps || minimumKm === undefined).toBe(true);
  expect("distanceMaxKm" in corps || maximumKm === undefined).toBe(true);
  if (minimumKm === undefined) {
    expect(corps).not.toHaveProperty("distanceMinKm");
    expect(corps).not.toHaveProperty("distanceMinM");
  }
  if (maximumKm === undefined) {
    expect(corps).not.toHaveProperty("distanceMaxKm");
    expect(corps).not.toHaveProperty("distanceMaxM");
  }

  return corps;
}

async function posterSuggestion(
  client: ClientTest,
  corps: Record<string, unknown>,
): Promise<{ statut: number; corps: unknown }> {
  return lireJson(client, "/api/trail/suggestion", {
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
      /distance|plage|min|max|message|champ/i.test(k + v)
    ) {
      parts.push(v);
    }
  }
  return parts.join(" \n ");
}

function contientTraceOuProche(corps: unknown): boolean {
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  const cles = [
    "trace",
    "traces",
    "itineraire",
    "itineraires",
    "trajetChoisi",
    "traceProche",
    "parcoursProche",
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
    /"trace"\s*:\s*\{/.test(texte) ||
    /"traceproche"\s*:\s*\{/.test(texte)
  );
}

function estAccepteeAvecTrace(statut: number, corps: unknown): boolean {
  if (statut < 200 || statut >= 300) return false;
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  if (o.acceptee === false || o.refusee === true || o.erreur === true) {
    return false;
  }
  return contientTraceOuProche(corps);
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
    )
      ids.push(sid);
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

/**
 * Suggestion valide dans la plage (pas une trace proche).
 * Échoue si `dansLaPlage === false` / `traceProche` seule / type proche.
 */
function estSuggestionValideDansLaPlage(corps: unknown): boolean {
  if (!contientTraceOuProche(corps)) return false;
  const o = corps as Record<string, unknown>;

  // Trace proche seule → pas une suggestion dans la plage
  if (
    (o.traceProche != null || o.parcoursProche != null) &&
    o.trace == null &&
    o.itineraire == null &&
    o.trajetChoisi == null
  ) {
    return false;
  }
  if (o.dansLaPlage === false || o.suggestionValide === false) return false;
  if (o.aucuneTraceDansPlage === true) return false;

  const trace = (o.trace ?? o.itineraire ?? o.trajetChoisi ?? o) as Record<
    string,
    unknown
  >;
  const type = enTexte(trace.type ?? trace.typeTrajet ?? "").toLowerCase();
  if (type.includes("proche")) return false;
  if (trace.dansLaPlage === false || trace.estTraceProche === true)
    return false;

  return idsSentiersDuCorps(corps).includes(ID_S1);
}

describe("CASE-TRAIL-41 — plage de distance invalide refusée", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_41_plage_de_distance_invalide_refusee", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);

    // ------------------------------------------------------------------
    // Précondition : demande valide 4–6 km acceptée avec S1
    // ------------------------------------------------------------------
    const valide = await posterSuggestion(client, suggestionValide4a6());
    expect(
      estAccepteeAvecTrace(valide.statut, valide.corps),
      "demande 4–6 km acceptée",
    ).toBe(true);
    expect(idsSentiersDuCorps(valide.corps)).toContain(ID_S1);
    expect(
      estSuggestionValideDansLaPlage(valide.corps),
      "S1 est une suggestion dans la plage (précondition)",
    ).toBe(true);

    // ------------------------------------------------------------------
    // 10 plages refusées — autres champs restent ceux de la demande valide
    // ------------------------------------------------------------------
    expect(PLAGES_REFUSEES).toHaveLength(10);

    for (const essai of PLAGES_REFUSEES) {
      const corps = avecPlage(essai.minimumKm, essai.maximumKm);
      // Autres champs = demande valide (revue CASE)
      expect(corps.depart).toBe(ID_A);
      expect(corps.heureDepart).toBe(HEURE_08H);
      expect(corps.heureModifiee).toBe(true);
      expect(corps.mode).toBe("distance");
      expect(corps.typeSortie).toBe("aller_simple");

      const reponse = await posterSuggestion(client, corps);
      const message = messageDuCorps(reponse.corps);

      expect(
        message.trim().length,
        `essai ${essai.n} : message non vide`,
      ).toBeGreaterThan(0);
      expect(
        /distance|plage|minimum|maximum|min|max/i.test(message),
        `essai ${essai.n} : message sur la plage de distance — « ${message.slice(0, 120)} »`,
      ).toBe(true);

      expect(
        contientTraceOuProche(reponse.corps),
        `essai ${essai.n} : aucune trace (même proche)`,
      ).toBe(false);
    }

    // ------------------------------------------------------------------
    // Minimum = maximum = 5 km : acceptée, S1 suggestion valide (pas proche)
    // ------------------------------------------------------------------
    const egale = await posterSuggestion(client, avecPlage(5, 5));
    expect(
      estAccepteeAvecTrace(egale.statut, egale.corps),
      "plage 5–5 km acceptée",
    ).toBe(true);
    expect(idsSentiersDuCorps(egale.corps)).toContain(ID_S1);
    expect(
      estSuggestionValideDansLaPlage(egale.corps),
      "S1 suggestion dans la plage, pas trace proche",
    ).toBe(true);

    const oEgale = egale.corps as Record<string, unknown>;
    expect(oEgale.dansLaPlage).not.toBe(false);
    expect(oEgale.aucuneTraceDansPlage).not.toBe(true);
    // Pas seulement une trace proche sans suggestion
    if (oEgale.traceProche != null && oEgale.trace == null) {
      expect(
        false,
        "5–5 km ne doit pas renvoyer uniquement une trace proche",
      ).toBe(true);
    }
  });
});
