/**
 * CASE-TRAIL-03 — Autre date demandée : recherche faite pour le jour même
 * (SPEC-TRAIL-01 AC-3, cas limite 5 ; REQ-001, R-18).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` + `db-test` ; TZ processus = UTC.
 *
 * Frontière : date affichée formulaire → TRAIL-01 ; suggestion → TRAIL-33 ;
 * prévision par tronçon → METEO-16 ; calcul heures → CALC-04.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche trail ← SRV-SVC-027 ; évaluation ← SRV-SVC-025 ;
 *   graphe ← SRV-SVC-017 ; collecte ← SRV-SVC-021
 *   (`signature-server-services.md`)
 * - Routage / snapping ← SRV-DOM-041, 042 via `domain/trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - Schémas ← SHD-SCH-005/006/007 ; fuseau ← SHD-CST-007 ;
 *   datetime ← SHD-UTL-001 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_MEME = "2027-01-15";
const JOUR_VEILLE = "2027-01-14";
const JOUR_LENDEMAIN = "2027-01-16";

/** Horloge injectée : 15/01/2027 02h30 La Réunion = 14/01/2027 22h30 UTC. */
const HORLOGE_ISO = `${JOUR_MEME}T02:30:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-14T22:30:00.000Z";

/** Données météo reçues le 15/01/2027 à 02h00, encore à jour. */
const RECEPTION_METEO = `${JOUR_MEME}T02:00:00.000${FUSEAU}`;
const MAJ_METEO = `${JOUR_MEME}T02:00:00.000${FUSEAU}`;

const DEPART_07H = `${JOUR_MEME}T07:00:00.000${FUSEAU}`;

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

const ID_ZONE = "Z-A-B";
const ID_SENTIER = uuidTest("trail03-sentier-ab");
const ID_J_A = uuidTest("trail03-j-a");
const ID_J_B = uuidTest("trail03-j-b");
const NOM_A = "A";
const NOM_B = "B";
const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const ALT_M = 100;
const LONGUEUR_M = 5000;
const DENIVELE = 0;
const DENIVELE_ACCEPTE = 500;

/** Pluies prévues 07h00–08h59 (mm/h) — Données CASE. */
const PLUIE_14 = 5;
const PLUIE_15 = 2;
const PLUIE_16 = 9;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail03@exemple.re",
  motDePasse: "Sentier-2027",
});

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
  etreEnPanne: () => void;
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type ExempleDate = {
  dateDemandee: string;
  emplacement: "adresse" | "contenu";
};

const EXEMPLES: readonly ExempleDate[] = Object.freeze([
  Object.freeze({
    dateDemandee: "14/01/2027",
    emplacement: "adresse" as const,
  }),
  Object.freeze({
    dateDemandee: "14/01/2027",
    emplacement: "contenu" as const,
  }),
  Object.freeze({
    dateDemandee: "16/01/2027",
    emplacement: "adresse" as const,
  }),
  Object.freeze({
    dateDemandee: "16/01/2027",
    emplacement: "contenu" as const,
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

function polygoneZone() {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [LON_A - 0.05, LAT - 0.05],
        [LON_B + 0.05, LAT - 0.05],
        [LON_B + 0.05, LAT + 0.05],
        [LON_A - 0.05, LAT + 0.05],
        [LON_A - 0.05, LAT - 0.05],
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
    SESSION_SECRET: "secret-trail03-valide-pour-tests",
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

function creneau(jour: string, heure: number): string {
  return `${jour}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

/**
 * Prévisions horaires sur 3 jours : pluie distincte 07h–08h59 selon le jour.
 * Autres heures : 0 mm/h (hors portée du CASE).
 */
function payloadPrevisionsTroisJours(): unknown {
  const heures: unknown[] = [];
  for (const jour of [JOUR_VEILLE, JOUR_MEME, JOUR_LENDEMAIN]) {
    const pluie =
      jour === JOUR_VEILLE
        ? PLUIE_14
        : jour === JOUR_MEME
          ? PLUIE_15
          : PLUIE_16;
    for (let h = 0; h < 24; h += 1) {
      const pluieH = h === 7 || h === 8 ? pluie : 0;
      heures.push(
        gelerProfond({
          debutIso: creneau(jour, h),
          pluieMmH: pluieH,
          precipitationMmH: pluieH,
          pluie: pluieH,
          zoneId: ID_ZONE,
        }),
      );
    }
  }
  return gelerProfond({
    zoneId: ID_ZONE,
    previsionsHoraires: heures,
  });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: MAJ_METEO,
    recDefaut: RECEPTION_METEO,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    etreEnPanne() {
      source.mode = "panne";
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error(`panne ${source.id}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      const sid = String(
        secteur.zoneId ??
          secteur.spotId ??
          secteur.sentierId ??
          secteur.id ??
          "",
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
  // Un seul sentier plat 5 km, une zone, jonctions A et B (Données CASE)
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_A, LON_A, LAT, ALT_M, ID_J_B, LON_B],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SENTIER, "Sentier A-B", MAJ_METEO],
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
      DENIVELE,
      DENIVELE,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_A, LAT, ALT_M],
          [LON_B, LAT, ALT_M],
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
  const previsions = creerSource("open-meteo-forecast", "previsions");
  previsions.repondreSecteur(
    ID_ZONE,
    payloadPrevisionsTroisJours(),
    MAJ_METEO,
    RECEPTION_METEO,
  );

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [previsions],
    ordreCollecte: [previsions.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": 24,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
    }),
    catalogueSources: gelerProfond({
      [previsions.id]: {
        sourceGratuite: true,
        typesDonnees: ["previsions"],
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
    } else {
      throw new Error("collecte manquante (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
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

/** Critères communs — Données CASE (sans date). */
function criteresSansDate(): Record<string, unknown> {
  return {
    depart: NOM_A,
    arrivee: NOM_B,
    departId: ID_J_A,
    arriveeId: ID_J_B,
    heureDepart: DEPART_07H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
  };
}

function dateVersIsoJour(dateFr: string): string {
  const [j, m, a] = dateFr.split("/");
  return `${a}-${m}-${j}`;
}

async function envoyerRecherche(
  client: ClientTest,
  options: {
    dateDemandee?: string;
    emplacement?: "adresse" | "contenu";
  } = {},
): Promise<{ statut: number; corps: unknown }> {
  const corps = { ...criteresSansDate() };
  let chemin = "/api/trail/recherche";

  if (options.dateDemandee && options.emplacement === "contenu") {
    corps.date = dateVersIsoJour(options.dateDemandee);
    corps.dateSortie = dateVersIsoJour(options.dateDemandee);
    corps.jour = dateVersIsoJour(options.dateDemandee);
  }
  if (options.dateDemandee && options.emplacement === "adresse") {
    const iso = dateVersIsoJour(options.dateDemandee);
    chemin = `/api/trail/recherche?date=${encodeURIComponent(iso)}&dateSortie=${encodeURIComponent(iso)}`;
  }

  return lireJson(client, chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
}

function estAcceptee(statut: number, corps: unknown): boolean {
  if (statut < 200 || statut >= 300) return false;
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  if (o.acceptee === false) return false;
  if (
    "message" in o &&
    o.itineraire == null &&
    o.itineraires == null &&
    o.trajetChoisi == null
  ) {
    // Refus métier éventuel sous 2xx avec seulement un message
    if (o.erreur === true || o.refusee === true) return false;
  }
  // Acceptation : statut succès (itinéraire peut être imbriqué)
  return true;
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
      "heure" in o ||
      "passageIso" in o ||
      "debutIso" in o;
    const aPluie =
      "pluieMmH" in o ||
      "precipitationMmH" in o ||
      "pluie" in o ||
      "meteo" in o;
    if (aHeure && (aPluie || "date" in o || "jour" in o || "debutIso" in o)) {
      trouvés.push(o);
    }
    for (const v of Object.values(o)) visiter(v);
  };

  visiter(corps);
  return trouvés;
}

function dateDuPassage(passage: Record<string, unknown>): string | null {
  const candidats = [
    passage.date,
    passage.jour,
    passage.heurePassage,
    passage.heureEstimee,
    passage.debutPassage,
    passage.debutIso,
    passage.passageIso,
    passage.heure,
    (passage.meteo as Record<string, unknown> | undefined)?.date,
  ];
  for (const c of candidats) {
    if (c == null) continue;
    const texte = enTexte(c);
    if (texte.includes(JOUR_MEME) || texte.includes("15/01/2027")) {
      return JOUR_MEME;
    }
    if (texte.includes(JOUR_VEILLE) || texte.includes("14/01/2027")) {
      return JOUR_VEILLE;
    }
    if (texte.includes(JOUR_LENDEMAIN) || texte.includes("16/01/2027")) {
      return JOUR_LENDEMAIN;
    }
    const d = new Date(texte);
    if (!Number.isNaN(d.getTime())) {
      // Jour civil à La Réunion (UTC+4), pas UTC machine
      const decale = new Date(d.getTime() + 4 * 60 * 60 * 1000);
      const y = decale.getUTCFullYear();
      const m = String(decale.getUTCMonth() + 1).padStart(2, "0");
      const j = String(decale.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${j}`;
    }
  }
  return null;
}

function pluieDuPassage(passage: Record<string, unknown>): number | null {
  const directs = [
    passage.pluieMmH,
    passage.precipitationMmH,
    passage.pluie,
    passage.precipitations,
  ];
  for (const v of directs) {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  const meteo = passage.meteo;
  if (meteo && typeof meteo === "object") {
    const m = meteo as Record<string, unknown>;
    for (const cle of [
      "pluieMm",
      "pluieMmH",
      "precipitationMmH",
      "pluie",
      "precipitations",
    ]) {
      const v = m[cle];
      if (typeof v === "number") return v;
      if (
        typeof v === "string" &&
        v.trim() !== "" &&
        !Number.isNaN(Number(v))
      ) {
        return Number(v);
      }
    }
  }
  return null;
}

/**
 * Retire les identifiants techniques de demande pour comparer les résultats
 * métier (revue CASE).
 */
function normaliserResultatMetier(corps: unknown): unknown {
  const CLES_TECH = new Set([
    "idDemande",
    "demandeId",
    "requestId",
    "idRequete",
    "correlationId",
    "traceId",
    "horodatageReponse",
    "timestamp",
  ]);
  const visiter = (nœud: unknown): unknown => {
    if (Array.isArray(nœud)) return nœud.map(visiter);
    if (nœud == null || typeof nœud !== "object") return nœud;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(nœud as Record<string, unknown>)) {
      if (CLES_TECH.has(k)) continue;
      out[k] = visiter(v);
    }
    return out;
  };
  return visiter(corps);
}

function assertPassagesJourMemeEtPluie2(corps: unknown): void {
  const passages = collecterPassages(corps);
  expect(
    passages.length,
    "au moins un passage avec heure et météo/pluie",
  ).toBeGreaterThan(0);

  for (const p of passages) {
    const date = dateDuPassage(p);
    expect(
      date,
      "chaque passage daté du 15/01/2027 (jour même La Réunion, pas UTC)",
    ).toBe(JOUR_MEME);
    expect(date).not.toBe(JOUR_VEILLE);
    expect(date).not.toBe(JOUR_LENDEMAIN);

    const pluie = pluieDuPassage(p);
    if (pluie != null) {
      expect(pluie, "pluie prévue du 15/01 = 2 mm/h (pas 5 ni 9)").toBe(
        PLUIE_15,
      );
      expect(pluie).not.toBe(PLUIE_14);
      expect(pluie).not.toBe(PLUIE_16);
    }
  }

  // Au moins un passage porte explicitement la pluie 2 mm/h
  const avecPluie = passages
    .map(pluieDuPassage)
    .filter((v): v is number => v != null);
  expect(
    avecPluie.some((v) => v === PLUIE_15),
    "au moins un passage avec pluie 2 mm/h",
  ).toBe(true);
}

describe("CASE-TRAIL-03 — autre date ramenée au jour même", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_03_autre_date_ramenee_au_jour_meme", async () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "tests en UTC (ADR-011) ; jour même ≠ date UTC de l'horloge",
    ).toBe(FUSEAU_PROCESSUS);

    // Horloge injectée = 02h30 La Réunion ; en UTC c'est la veille 22h30
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    // Prévisions des trois jours enregistrées avant les recherches
    await contexte.declencherCollecte();

    const client = await connecter(contexte.adresse);

    // Référence : recherche sans date
    const sansDate = await envoyerRecherche(client);
    expect(
      estAcceptee(sansDate.statut, sansDate.corps),
      "recherche sans date acceptée",
    ).toBe(true);
    assertPassagesJourMemeEtPluie2(sansDate.corps);

    const reference = normaliserResultatMetier(sansDate.corps);

    // 4 exemples : 2 dates × 2 emplacements
    for (const exemple of EXEMPLES) {
      const reponse = await envoyerRecherche(client, {
        dateDemandee: exemple.dateDemandee,
        emplacement: exemple.emplacement,
      });

      expect(
        estAcceptee(reponse.statut, reponse.corps),
        `acceptée malgré date ${exemple.dateDemandee} dans ${exemple.emplacement}`,
      ).toBe(true);
      // Ne doit pas être refusée parce qu'une autre date est demandée
      expect(reponse.statut).not.toBe(400);
      expect(reponse.statut).not.toBe(422);

      assertPassagesJourMemeEtPluie2(reponse.corps);

      expect(
        normaliserResultatMetier(reponse.corps),
        `résultat identique à la recherche sans date (${exemple.dateDemandee} / ${exemple.emplacement})`,
      ).toEqual(reference);
    }
  });
});
