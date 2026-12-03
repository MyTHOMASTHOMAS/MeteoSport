/**
 * CASE-TRAIL-52 — Distance et niveau envoyés ensemble : demande refusée
 * (SPEC-TRAIL-04 AC-9, cas limite 4 ; REQ-010).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `db-test` ; TZ processus = UTC.
 *
 * Frontière : exclusivité formulaire → TRAIL-67 ; plage invalide →
 * TRAIL-41 ; longueur / durée → TRAIL-14 / 15 ; mode non précisé
 * (sans distance ni niveau) hors scope.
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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";

/** Horloge : 15/01/2027 07h30 La Réunion (Données). */
const HORLOGE_ISO = `${JOUR}T07:30:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T03:30:00.000Z";

/** Critères communs : 08h00 modifiée, aller simple, sans filtre (Données). */
const HEURE_08H = `${JOUR}T08:00:00.000${FUSEAU}`;

const ID_ZONE = "Z-EXCL";
const ID_A = "A";
const ID_B = "B";
const ID_S1 = "S1";

const LAT_A = -20.93;
const LON_A = 55.34;
const LAT_B = -20.94;
const LON_B = 55.36;
const ALT_M = 200;
const LONGUEUR_S1_M = 5000;

const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_CONFIRME = "confirme";

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail52@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type AccesBdd = {
  query: (sql: string, params?: unknown[]) => Promise<unknown>;
};

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  fermer: () => Promise<void>;
};

type ModeSuggestion = "distance" | "niveau";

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
          type: "secteur",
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
    SESSION_SECRET: "secret-trail52-valide-pour-tests",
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
    lireFichierTexte: async () => JSON.stringify(fichier),
    lireFichierJson: async () => structuredClone(fichier),
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude, altitude_m)
     VALUES ($1, $1, $2, $3, $4), ($5, $5, $6, $7, $4)
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LAT_A, LON_A, ALT_M, ID_B, LAT_B, LON_B],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, longueur_m, denivele_positif_m, denivele_negatif_m,
       cotation, panel_pilote, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, $1, $2, 0, 0, 'facile', false, $3, $4,
       ST_GeomFromGeoJSON($5)
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_S1_M,
      ID_A,
      ID_B,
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
    `INSERT INTO sentier_zones (sentier_id, zone_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [ID_S1, ID_ZONE],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);
  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    registreSources: [],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      // Plages (Données) : débutant 30 min – 1 h 30 ; confirmé 6 – 8 h
      "suggestion.plage_duree.debutant_min_min": 30,
      "suggestion.plage_duree.debutant_max_min": 90,
      "suggestion.plage_duree.confirme_min_min": 360,
      "suggestion.plage_duree.confirme_max_min": 480,
      "nombre_max_chemins_explores": 100,
    }),
  }) as { accesBdd: AccesBdd } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const application = creerApplication(dependances);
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

/** Critères communs (Données) : A, 08h00 modifiée, aller simple, sans filtre. */
function champsCommuns(): Record<string, unknown> {
  return {
    depart: ID_A,
    departId: ID_A,
    latitudeDepart: LAT_A,
    longitudeDepart: LON_A,
    heureDepart: HEURE_08H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
  };
}

function plageDistance4a6(): Record<string, unknown> {
  return {
    distanceMinKm: 4,
    distanceMaxKm: 6,
    distanceMinM: 4000,
    distanceMaxM: 6000,
  };
}

/** Demande acceptée : distance seule (Gherkin). */
function demandeDistanceSeule(): Record<string, unknown> {
  return {
    ...champsCommuns(),
    mode: "distance",
    ...plageDistance4a6(),
  };
}

/** Demande acceptée : niveau seul (Gherkin). */
function demandeNiveauSeul(niveau: string): Record<string, unknown> {
  return {
    ...champsCommuns(),
    mode: "niveau",
    niveauSouhaite: niveau,
    niveau,
  };
}

/**
 * Demande refusée : distance ET niveau (Gherkin).
 * Plage complète + niveau existant ; sans filtre.
 */
function demandeDeuxCriteres(
  niveau: string,
  mode?: ModeSuggestion,
): Record<string, unknown> {
  const corps: Record<string, unknown> = {
    ...champsCommuns(),
    ...plageDistance4a6(),
    niveauSouhaite: niveau,
    niveau,
  };
  if (mode !== undefined) {
    corps.mode = mode;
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
  if (typeof corps !== "object") return String(corps);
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
      /distance|niveau|message|exclus|ou|choix|critère|critere/i.test(k + v)
    ) {
      parts.push(v);
    }
  }
  return parts.join(" \n ");
}

/**
 * Message qui invite à choisir la distance **ou** le niveau
 * (formulation exacte hors scope — on vérifie l'intention).
 */
function messageInviteDistanceOuNiveau(message: string): boolean {
  const m = message.toLowerCase();
  const parleDistance = /distance/.test(m);
  const parleNiveau = /niveau/.test(m);
  const inviteChoix =
    /ou|soit|exclus|choisir|choix|un seul|l'un|pas les deux|simultan/.test(m);
  return parleDistance && parleNiveau && inviteChoix;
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
    if (n == null || typeof n !== "object" || visites.has(n) || profondeur > 10) {
      return;
    }
    visites.add(n);
    if (Array.isArray(n)) {
      for (const e of n) visiter(e, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    const sid = o.sentierId ?? o.sentier ?? o.idSentier;
    if (typeof sid === "string" && /^S\d+$/.test(sid)) ids.push(sid);
    if (typeof o.id === "string" && /^S\d+$/.test(o.id) && o.longueurM != null) {
      ids.push(o.id);
    }
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  visiter(corps, 0);
  return [...new Set(ids)];
}

function assertCriteresCommuns(corps: Record<string, unknown>): void {
  expect(corps.depart ?? corps.departId).toBe(ID_A);
  expect(corps.heureDepart).toBe(HEURE_08H);
  expect(corps.heureModifiee).toBe(true);
  expect(corps.typeSortie).toBe("aller_simple");
  expect(corps.allerRetour).toBe(false);
  expect(corps).not.toHaveProperty("deniveleAccepteM");
  expect(corps).not.toHaveProperty("difficulteMaximale");
}

function assertRefuseeSansTrace(
  reponse: { statut: number; corps: unknown },
  libelle: string,
): void {
  const message = messageDuCorps(reponse.corps);
  expect(
    message.trim().length,
    `${libelle} : message non vide`,
  ).toBeGreaterThan(0);
  expect(
    messageInviteDistanceOuNiveau(message),
    `${libelle} : message invite à choisir distance ou niveau — « ${message.slice(0, 160)} »`,
  ).toBe(true);
  expect(
    contientTraceOuProche(reponse.corps),
    `${libelle} : aucune trace (même proche)`,
  ).toBe(false);
  // Pas acceptée en ignorant un critère
  expect(
    estAccepteeAvecTrace(reponse.statut, reponse.corps),
    `${libelle} : demande refusée (pas acceptée)`,
  ).toBe(false);
}

describe("CASE-TRAIL-52 — distance et niveau ensemble refusés", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_52_distance_et_niveau_ensemble_refuses", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);

    // ------------------------------------------------------------------
    // Un seul critère — acceptées avec S1 (Gherkin / Résultat attendu)
    // ------------------------------------------------------------------
    const corpsDistance = demandeDistanceSeule();
    assertCriteresCommuns(corpsDistance);
    expect(corpsDistance).not.toHaveProperty("niveau");
    expect(corpsDistance).not.toHaveProperty("niveauSouhaite");

    const rDistance = await posterSuggestion(client, corpsDistance);
    expect(
      estAccepteeAvecTrace(rDistance.statut, rDistance.corps),
      "distance seule acceptée",
    ).toBe(true);
    expect(idsSentiersDuCorps(rDistance.corps)).toContain(ID_S1);

    const corpsNiveau = demandeNiveauSeul(NIVEAU_DEBUTANT);
    assertCriteresCommuns(corpsNiveau);
    expect(corpsNiveau).not.toHaveProperty("distanceMinKm");
    expect(corpsNiveau).not.toHaveProperty("distanceMaxKm");

    const rNiveau = await posterSuggestion(client, corpsNiveau);
    expect(
      estAccepteeAvecTrace(rNiveau.statut, rNiveau.corps),
      "niveau débutant seul accepté",
    ).toBe(true);
    expect(idsSentiersDuCorps(rNiveau.corps)).toContain(ID_S1);

    // ------------------------------------------------------------------
    // Deux critères — refusées (débutant : S1 respecte les deux ;
    // confirmé : S1 ne respecte que la distance)
    // ------------------------------------------------------------------
    const niveauxRefus = [NIVEAU_DEBUTANT, NIVEAU_CONFIRME] as const;

    for (const niveau of niveauxRefus) {
      // Sans champ mode (si le serveur le déduit des champs présents)
      const corpsSansMode = demandeDeuxCriteres(niveau);
      assertCriteresCommuns(corpsSansMode);
      expect(corpsSansMode.distanceMinKm).toBe(4);
      expect(corpsSansMode.distanceMaxKm).toBe(6);
      expect(corpsSansMode.niveauSouhaite ?? corpsSansMode.niveau).toBe(niveau);
      expect(corpsSansMode).not.toHaveProperty("mode");

      const rSansMode = await posterSuggestion(client, corpsSansMode);
      assertRefuseeSansTrace(
        rSansMode,
        `deux critères (${niveau}) sans mode`,
      );

      // Si un champ indique le mode : essayer distance puis niveau
      for (const mode of ["distance", "niveau"] as const) {
        const corpsAvecMode = demandeDeuxCriteres(niveau, mode);
        assertCriteresCommuns(corpsAvecMode);
        expect(corpsAvecMode.mode).toBe(mode);
        expect(corpsAvecMode.distanceMinKm).toBe(4);
        expect(corpsAvecMode.distanceMaxKm).toBe(6);
        expect(corpsAvecMode.niveauSouhaite ?? corpsAvecMode.niveau).toBe(
          niveau,
        );

        const r = await posterSuggestion(client, corpsAvecMode);
        assertRefuseeSansTrace(
          r,
          `deux critères (${niveau}) mode=${mode}`,
        );
      }
    }

    // Débutant + distance : refus même si S1 respecte les deux (pas ignore)
    const rDebutant = await posterSuggestion(
      client,
      demandeDeuxCriteres(NIVEAU_DEBUTANT, "distance"),
    );
    expect(idsSentiersDuCorps(rDebutant.corps)).not.toContain(ID_S1);
    expect(contientTraceOuProche(rDebutant.corps)).toBe(false);

    // Un seul critère reste accepté (pas de refus unilatéral d'un mode)
    const rDistanceFin = await posterSuggestion(client, demandeDistanceSeule());
    expect(
      estAccepteeAvecTrace(rDistanceFin.statut, rDistanceFin.corps),
      "distance seule toujours acceptée",
    ).toBe(true);
    const rNiveauFin = await posterSuggestion(
      client,
      demandeNiveauSeul(NIVEAU_DEBUTANT),
    );
    expect(
      estAccepteeAvecTrace(rNiveauFin.statut, rNiveauFin.corps),
      "niveau seul toujours accepté",
    ).toBe(true);
  });
});
