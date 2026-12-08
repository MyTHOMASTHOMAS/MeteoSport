/**
 * CASE-TRAIL-24 — Même difficulté pour tous les profils
 * (SPEC-TRAIL-06 AC-2, cas limite 3 ; REQ-006, R-20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée + `db-test` ; trois sessions ; TZ=UTC.
 *
 * Frontière : agrégation difficulté → TRAIL-23 ; cotation absente →
 * TRAIL-25 ; temps / VMA défaut → CALC-01/03 ; niveaux VMA → CALC-06/07 ;
 * affichage → TRAIL-70.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `LecteurDonneesDemarrage` ← SRV-TYP-001, 013
 *   (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; évaluation ← SRV-SVC-025 ;
 *   contexte calcul ← SRV-SVC-024 ; graphe ← SRV-SVC-017
 *   (`signature-server-services.md`)
 * - Difficulté ← SRV-DOM-047 ; temps ← SRV-DOM-033
 *   via index (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004 ;
 *   `PUT /api/moi/profil` ← SRV-CTL-002
 *   (`signature-server-controllers.md`)
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 ;
 *   schémas ← SHD-SCH-005/006/007 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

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

/** Horloge injectée — Données CASE (La Réunion UTC+4). */
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;

/** Départ 08h00 modifié — Données CASE. */
const HEURE_DEPART = `${JOUR}T08:00:00.000${FUSEAU}`;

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

const ID_A = uuidTest("trail24-j-a");
const ID_B = uuidTest("trail24-j-b");
const ID_C = uuidTest("trail24-j-c");
const ID_S1 = uuidTest("trail24-sentier-s1");
const ID_S2 = uuidTest("trail24-sentier-s2");

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const ALT_M = 100;

/** S1 et S2 : 10 km chacun, plats — Données. */
const LONGUEUR_M = 10_000;
const DENIVELE_ACCEPTE_M = 500;

const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";
const DIFFICULTE_ATTENDUE = COTATION_DIFFICILE;

/** VMA par défaut — Données (Nadia). */
const VMA_DEFAUT_KMH = 12;
/** Vitesse = 50 % de la VMA — Données. */
const FACTEUR_VITESSE_VMA = 0.5;

/**
 * Temps avant arrondi — Résultat attendu.
 * 20 km ÷ (VMA × 0,5) → Julien 2 h, Sarah 4 h, Nadia 3 h 20.
 */
const TEMPS_JULIEN_MIN = 120;
const TEMPS_SARAH_MIN = 240;
const TEMPS_NADIA_MIN = 200;

/** Comptes — Gherkin / Données (consentement à l'inscription). */
const JULIEN = Object.freeze({
  identifiant: "julien.trail24@exemple.re",
  motDePasse: "User-Julien-2027",
  age: 25,
  poids: 60,
  taille: 170,
  vma: 20,
});

const SARAH = Object.freeze({
  identifiant: "sarah.trail24@exemple.re",
  motDePasse: "User-Sarah-2027",
  age: 60,
  poids: 90,
  taille: 180,
  vma: 10,
});

const NADIA = Object.freeze({
  identifiant: "nadia.trail24@exemple.re",
  motDePasse: "User-Nadia-2027",
});

/**
 * Paliers de test — un niveau distinct par VMA utilisée (10 / 12 / 20).
 * Revue : les trois VMA → trois niveaux, difficulté identique.
 */
const PALIERS_VMA = Object.freeze([
  Object.freeze({ niveau: "debutant", vmaMinKmh: 0, vmaMaxKmh: 11 }),
  Object.freeze({ niveau: "intermediaire", vmaMinKmh: 11, vmaMaxKmh: 15 }),
  Object.freeze({ niveau: "confirme", vmaMinKmh: 15, vmaMaxKmh: 99 }),
]);

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
};

type ProfilUtilisateur = {
  nom: string;
  compte: { identifiant: string; motDePasse: string };
  profil: { age: number; poids: number; taille: number; vma: number } | null;
  tempsAttenduMin: number;
  niveauAttendu: string;
};

const UTILISATEURS: readonly ProfilUtilisateur[] = Object.freeze([
  Object.freeze({
    nom: "Julien",
    compte: Object.freeze({
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    }),
    profil: Object.freeze({
      age: JULIEN.age,
      poids: JULIEN.poids,
      taille: JULIEN.taille,
      vma: JULIEN.vma,
    }),
    tempsAttenduMin: TEMPS_JULIEN_MIN,
    niveauAttendu: "confirme",
  }),
  Object.freeze({
    nom: "Sarah",
    compte: Object.freeze({
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
    }),
    profil: Object.freeze({
      age: SARAH.age,
      poids: SARAH.poids,
      taille: SARAH.taille,
      vma: SARAH.vma,
    }),
    tempsAttenduMin: TEMPS_SARAH_MIN,
    niveauAttendu: "debutant",
  }),
  Object.freeze({
    nom: "Nadia",
    compte: Object.freeze({
      identifiant: NADIA.identifiant,
      motDePasse: NADIA.motDePasse,
    }),
    profil: null,
    tempsAttenduMin: TEMPS_NADIA_MIN,
    niveauAttendu: "intermediaire",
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
    SESSION_SECRET: "secret-trail24-valide-pour-tests",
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
    lireFichierTexte: () => Promise.resolve(JSON.stringify(decoupage)),
    lireFichierJson: () => Promise.resolve(structuredClone(decoupage)),
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LON_A, LAT, ALT_M, ID_B, LON_B, ID_C, LON_C],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $3::timestamptz),
       ($2, 'sentier', 'S2', $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, HORLOGE_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $2, 0, 0),
       ($5, 'sentier', $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326), $2, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_M,
      COTATION_MOYEN,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S2,
      COTATION_DIFFICILE,
      geoLine([
        { lon: LON_B, lat: LAT, alt: ALT_M },
        { lon: LON_C, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $4), ($2, $4), ($2, $5), ($3, $5)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_C, ID_S1, ID_S2],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    registreSources: [],
    ordreCollecte: [],
    cacheExterneVide: true,
    iaActive: false,
    parametresMetier: Object.freeze({
      "vma.defaut_kmh": VMA_DEFAUT_KMH,
      "vitesse.facteur_vma": FACTEUR_VITESSE_VMA,
      "paliers.vma": PALIERS_VMA,
      "echelle.cotation": Object.freeze(["facile", "moyen", "difficile"]),
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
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

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
  };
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

async function inscrireEtConnecter(
  adresse: string,
  compte: { identifiant: string; motDePasse: string },
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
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
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(c.status, `connexion ${compte.identifiant}`).toBe(200);
  return client;
}

async function renseignerProfil(
  client: ClientTest,
  profil: { age: number; poids: number; taille: number; vma: number },
): Promise<void> {
  const reponse = await client.fetch("/api/moi/profil", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      age: profil.age,
      poids: profil.poids,
      taille: profil.taille,
      vma: profil.vma,
    }),
  });
  expect(reponse.status, "profil enregistré").toBe(200);
}

/** Critères identiques pour les trois — Données CASE (sans difficulté max). */
function criteresRecherche(): Record<string, unknown> {
  return {
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart: HEURE_DEPART,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE_M,
    difficulteMaximale: null,
  };
}

async function rechercher(
  client: ClientTest,
): Promise<{ statut: number; corps: unknown }> {
  return lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteresRecherche()),
  });
}

function extraireTrajet(corps: unknown): Record<string, unknown> {
  expect(corps, "corps de réponse").toBeTruthy();
  const o = corps as Record<string, unknown>;
  return (
    (o.trajetChoisi as Record<string, unknown>) ??
    (o.itineraire as Record<string, unknown>) ??
    o
  );
}

function idsSentiers(trajet: Record<string, unknown>): string[] {
  const passages = (trajet.sentiers ??
    trajet.passages ??
    trajet.troncons ??
    []) as Record<string, unknown>[];
  expect(Array.isArray(passages), "passages du trajet").toBe(true);
  return passages.map((p) => enTexte(p.sentierId ?? p.sentier ?? oId(p)));
}

function oId(p: Record<string, unknown>): unknown {
  return p.idSentier ?? p.id ?? "";
}

function cotationSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): string {
  for (const liste of [trajet.sentiers, trajet.passages, trajet.troncons]) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id !== sentierId) continue;
      const c = o.cotation ?? o.difficulte;
      if (c === undefined) continue;
      expect(typeof c, `cotation ${sentierId}`).toBe("string");
      return typeof c === "string" ? c : "";
    }
  }
  throw new Error(`cotation absente pour ${sentierId}`);
}

function difficulteParcours(
  trajet: Record<string, unknown>,
  corps: unknown,
): string {
  const o = corps as Record<string, unknown>;
  const resultats =
    (trajet.resultats as Record<string, unknown>) ??
    (trajet.evaluation as Record<string, unknown>) ??
    (o.resultats as Record<string, unknown>) ??
    {};
  const d =
    (trajet.difficulte as Record<string, unknown> | undefined)
      ?.cotationGlobale ??
    trajet.difficulte ??
    trajet.difficulteGlobale ??
    trajet.cotationMaximale ??
    resultats.difficulte ??
    resultats.difficulteGlobale;
  expect(typeof d, "difficulté du parcours").toBe("string");
  return String(d);
}

function aMentionDifficulteDedduite(
  trajet: Record<string, unknown>,
  corps: unknown,
): boolean {
  const o = corps as Record<string, unknown>;
  const resultats =
    (trajet.resultats as Record<string, unknown>) ??
    (o.resultats as Record<string, unknown>) ??
    {};
  const candidats = [
    trajet,
    ...(trajet.difficulte && typeof trajet.difficulte === "object"
      ? [trajet.difficulte as Record<string, unknown>]
      : []),
    resultats,
    o,
  ];

  for (const c of candidats) {
    if (c.mentionDifficulteDedduite === true) return true;
    if (c.difficulteDedduite === true) return true;
    const typeMention = c.typeMention ?? c.mentionType;
    if (
      typeof typeMention === "string" &&
      typeMention.toLowerCase().includes("deduit")
    ) {
      return true;
    }
    const mention = c.mention ?? c.mentionDifficulte;
    if (mention && typeof mention === "object") {
      const m = mention as Record<string, unknown>;
      const t = enTexte(
        m.type ?? m.code ?? m.texte ?? m.libelle ?? "",
      ).toLowerCase();
      if (t.includes("deduit") || t.includes("déduit")) return true;
    }
    if (typeof mention === "string") {
      const t = mention.toLowerCase();
      if (t.includes("deduit") || t.includes("déduit")) return true;
    }
  }
  return false;
}

/**
 * Temps de parcours avant arrondi (minutes).
 * Ne pas inventer : lire le résultat du moteur (ADR-008 / CASE).
 */
function tempsParcoursMinutes(
  trajet: Record<string, unknown>,
  corps: unknown,
): number {
  const o = corps as Record<string, unknown>;
  const resultats =
    (trajet.resultats as Record<string, unknown>) ??
    (trajet.evaluation as Record<string, unknown>) ??
    (trajet.calcul as Record<string, unknown>) ??
    (o.resultats as Record<string, unknown>) ??
    {};

  const candidats: unknown[] = [
    trajet.tempsTotalBrutMin,
    trajet.dureeEstimeeMinutes,
    trajet.dureeMinutes,
    trajet.tempsParcoursMinutes,
    resultats.tempsTotalBrutMin,
    resultats.dureeEstimeeMinutes,
    resultats.dureeMinutes,
    resultats.tempsParcoursMinutes,
    resultats.tempsTotalMin,
  ];

  for (const nested of [resultats.temps, resultats.estimation, trajet.temps]) {
    if (nested && typeof nested === "object") {
      const n = nested as Record<string, unknown>;
      candidats.push(
        n.tempsTotalBrutMin,
        n.dureeTotaleMinutes,
        n.dureeEstimeeMinutes,
        n.dureeMinutes,
        n.tempsParcoursMinutes,
      );
      if (typeof n.dureeEstimeeH === "number") {
        candidats.push(n.dureeEstimeeH * 60);
      }
      if (typeof n.dureeHeures === "number") {
        candidats.push(n.dureeHeures * 60);
      }
    }
  }

  if (typeof trajet.dureeEstimeeH === "number") {
    candidats.push(trajet.dureeEstimeeH * 60);
  }
  if (typeof resultats.dureeEstimeeH === "number") {
    candidats.push(resultats.dureeEstimeeH * 60);
  }

  for (const c of candidats) {
    if (typeof c === "number" && Number.isFinite(c)) return c;
  }
  throw new Error("temps de parcours absent du résultat (avant arrondi)");
}

function niveauEffectif(
  trajet: Record<string, unknown>,
  corps: unknown,
): string | null {
  const o = corps as Record<string, unknown>;
  const resultats =
    (trajet.resultats as Record<string, unknown>) ??
    (o.resultats as Record<string, unknown>) ??
    {};
  const n =
    trajet.niveau ??
    trajet.niveauEffectif ??
    resultats.niveau ??
    resultats.niveauEffectif ??
    o.niveau;
  return n == null ? null : enTexte(n).toLowerCase();
}

type SnapshotDifficulte = {
  ids: string[];
  cotationS1: string;
  cotationS2: string;
  difficulte: string;
  mention: boolean;
  tempsMin: number;
  niveau: string | null;
};

function snapshot(corps: unknown): SnapshotDifficulte {
  const trajet = extraireTrajet(corps);
  return {
    ids: idsSentiers(trajet),
    cotationS1: cotationSentier(trajet, ID_S1),
    cotationS2: cotationSentier(trajet, ID_S2),
    difficulte: difficulteParcours(trajet, corps),
    mention: aMentionDifficulteDedduite(trajet, corps),
    tempsMin: tempsParcoursMinutes(trajet, corps),
    niveau: niveauEffectif(trajet, corps),
  };
}

describe("CASE-TRAIL-24 — difficulté identique pour tous les profils", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_24_difficulte_identique_pour_tous_les_profils", async () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "fuseau processus UTC (ADR-011)",
    ).toMatch(/UTC/i);

    // Préconditions profils distincts / Nadia vide — revue.
    expect(JULIEN.age).not.toBe(SARAH.age);
    expect(JULIEN.poids).not.toBe(SARAH.poids);
    expect(JULIEN.taille).not.toBe(SARAH.taille);
    expect(JULIEN.vma).not.toBe(SARAH.vma);
    expect(JULIEN.vma).not.toBe(VMA_DEFAUT_KMH);
    expect(SARAH.vma).not.toBe(VMA_DEFAUT_KMH);
    expect(
      new Set([JULIEN.vma, SARAH.vma, VMA_DEFAUT_KMH]).size,
      "trois VMA → trois paliers",
    ).toBe(3);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(
      new Date(HORLOGE_ISO).toISOString(),
    );

    const snapshots: SnapshotDifficulte[] = [];

    for (const utilisateur of UTILISATEURS) {
      // Une session par compte — revue.
      const client = await inscrireEtConnecter(
        contexte.adresse,
        utilisateur.compte,
      );
      if (utilisateur.profil != null) {
        await renseignerProfil(client, utilisateur.profil);
      }

      const { statut, corps } = await rechercher(client);
      expect(statut, `recherche ${utilisateur.nom}`).toBe(200);

      const s = snapshot(corps);
      expect(
        s.ids.filter((id) => id === ID_S1 || id === ID_S2),
        `${utilisateur.nom} : sentiers S1 puis S2`,
      ).toEqual([ID_S1, ID_S2]);
      expect(s.cotationS1, `${utilisateur.nom} : cotation S1`).toBe(
        COTATION_MOYEN,
      );
      expect(s.cotationS2, `${utilisateur.nom} : cotation S2`).toBe(
        COTATION_DIFFICILE,
      );
      expect(s.difficulte, `${utilisateur.nom} : difficulté`).toBe(
        DIFFICULTE_ATTENDUE,
      );
      expect(s.mention, `${utilisateur.nom} : mention déduite`).toBe(true);
      expect(s.tempsMin, `${utilisateur.nom} : temps avant arrondi`).toBe(
        utilisateur.tempsAttenduMin,
      );

      if (s.niveau != null) {
        expect(
          s.niveau,
          `${utilisateur.nom} : niveau distinct selon VMA`,
        ).toContain(utilisateur.niveauAttendu.toLowerCase());
      }

      snapshots.push(s);
    }

    expect(snapshots).toHaveLength(3);

    // Même trajets / cotations / difficulté / mention — 0 différence.
    expect(snapshots[0]!.ids).toEqual(snapshots[1]!.ids);
    expect(snapshots[1]!.ids).toEqual(snapshots[2]!.ids);
    expect(snapshots[0]!.cotationS1).toBe(snapshots[1]!.cotationS1);
    expect(snapshots[1]!.cotationS1).toBe(snapshots[2]!.cotationS1);
    expect(snapshots[0]!.cotationS2).toBe(snapshots[1]!.cotationS2);
    expect(snapshots[1]!.cotationS2).toBe(snapshots[2]!.cotationS2);
    expect(snapshots[0]!.difficulte).toBe(snapshots[1]!.difficulte);
    expect(snapshots[1]!.difficulte).toBe(snapshots[2]!.difficulte);
    expect(snapshots[0]!.mention).toBe(true);
    expect(snapshots[1]!.mention).toBe(true);
    expect(snapshots[2]!.mention).toBe(true);

    // Trois temps distincts prouvent l'effet du profil (et VMA défaut Nadia).
    expect(snapshots[0]!.tempsMin).toBe(TEMPS_JULIEN_MIN);
    expect(snapshots[1]!.tempsMin).toBe(TEMPS_SARAH_MIN);
    expect(snapshots[2]!.tempsMin).toBe(TEMPS_NADIA_MIN);
    expect(
      new Set(snapshots.map((s) => s.tempsMin)).size,
      "trois temps différents",
    ).toBe(3);

    // Niveaux distincts si exposés — difficulté reste identique.
    const niveaux = snapshots
      .map((s) => s.niveau)
      .filter((n): n is string => n != null);
    if (niveaux.length === 3) {
      expect(new Set(niveaux).size, "trois niveaux distincts").toBe(3);
    }
  });
});
