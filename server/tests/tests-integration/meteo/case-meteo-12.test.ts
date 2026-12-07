/**
 * CASE-METEO-12 — Prévisions datées des zones d'un itinéraire et d'un spot
 * (SPEC-METEO-03 AC-2, REQ-031, REQ-104 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC) ; recherche trail pour
 * obtenir les zones (sans les fournir) ; lectures cache sans nouvel appel
 * source.
 *
 * Frontière : contenu vues → METEO-11 ; heures passées → METEO-14 ;
 * coupure tronçon → METEO-39 ; zone spot → METEO-38 ; passages →
 * METEO-16/17 ; hors zone → METEO-10 ; périmée → METEO-26..28 ;
 * page spot → PECHE-03 ; écran → METEO-40.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 `app.js` (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Routes trail / météo / spot ← SRV-CTL-004, 006, 007
 *   (`signature-server-controllers.md` ; `GET /api/meteo/zones/:id/previsions`,
 *   `POST /api/trail/recherche`, `GET /api/spots/:id`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT_ISO = `${JOUR}T08:00:00.000${FUSEAU}`;
const RECEPTION_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
const DEPART_ISO = `${JOUR}T09:00:00.000${FUSEAU}`;
const AGE_MAX_HEURES = 6;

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

const ID_SOURCE = "src-previsions-meteo12";
const ID_SPOT = uuidTest("meteo12-spot-temoin");
const NOM_SPOT = "Spot témoin";
const ID_SENTIER = uuidTest("meteo12-sentier-z1-z2-z1-z3");
const NOM_SENTIER = "S-itineraire-Z1-Z2-Z1-Z3";
const ID_J_DEPART = uuidTest("meteo12-jonction-a");
const ID_J_ARRIVEE = uuidTest("meteo12-jonction-b");

const LAT = -21.05;
const ALT_M = 100;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo12@exemple.re",
  motDePasse: "Sentier-2027",
});

/** Zones et dates producteur — Gherkin / Données. */
const ZONES = Object.freeze({
  Z1: Object.freeze({
    id: "Z1",
    majIso: `${JOUR}T05:00:00.000${FUSEAU}`,
    temps09: Object.freeze({
      "2027-01-15": 20,
      "2027-01-16": 21,
      "2027-01-17": 22,
    }),
    lonMin: 55.4,
    lonMax: 55.45,
  }),
  Z2: Object.freeze({
    id: "Z2",
    majIso: `${JOUR}T06:00:00.000${FUSEAU}`,
    temps09: Object.freeze({
      "2027-01-15": 16,
      "2027-01-16": 17,
      "2027-01-17": 18,
    }),
    lonMin: 55.45,
    lonMax: 55.5,
  }),
  Z3: Object.freeze({
    id: "Z3",
    majIso: `${JOUR}T05:30:00.000${FUSEAU}`,
    temps09: Object.freeze({
      "2027-01-15": 12,
      "2027-01-16": 13,
      "2027-01-17": 14,
    }),
    lonMin: 55.5,
    lonMax: 55.55,
  }),
  Z4: Object.freeze({
    id: "Z4",
    majIso: `${JOUR}T06:30:00.000${FUSEAU}`,
    temps09: Object.freeze({
      "2027-01-15": 28,
      "2027-01-16": 29,
      "2027-01-17": 30,
    }),
    lonMin: 55.55,
    lonMax: 55.6,
  }),
});

const ZONES_ITINERAIRE = Object.freeze(["Z1", "Z2", "Z3"] as const);
const HEURES_PAR_ZONE = 64;
const SYNTHESES_ITINERAIRE = 9;
const SYNTHESES_SPOT = 3;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureZone = {
  readonly type: "Feature";
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: PolygoneGeoJson;
};

type FeatureCollection = {
  readonly type: "FeatureCollection";
  readonly features: readonly FeatureZone[];
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: string;
  compteurAppels: number;
  repondre: (payload: unknown) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
  payload: unknown;
  resetCompteur: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  source: SourceSimulee;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (v: string) => {
      instant = new Date(v);
    },
  };
}

function polygoneRect(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): PolygoneGeoJson {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ],
  });
}

function decoupageQuatreZones(): FeatureCollection {
  const features: FeatureZone[] = Object.values(ZONES).map((z) =>
    gelerProfond({
      type: "Feature" as const,
      id: z.id,
      properties: Object.freeze({
        identifiant: z.id,
        nom: z.id,
        type: "commune",
      }),
      geometry: polygoneRect(z.lonMin, LAT - 0.05, z.lonMax, LAT + 0.05),
    }),
  );
  return gelerProfond({
    type: "FeatureCollection" as const,
    features,
  });
}

function debutCreneau(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${jour}T${hh}:00:00.000${FUSEAU}`;
}

/** Prévisions horaires complètes sur 3 jours — Données CASE. */
function previsionsHorairesZone(
  temps09: Readonly<Record<string, number>>,
): readonly Record<string, unknown>[] {
  const jours = ["2027-01-15", "2027-01-16", "2027-01-17"] as const;
  const heures: Record<string, unknown>[] = [];
  for (const jour of jours) {
    for (let h = 0; h < 24; h += 1) {
      const temperatureC = h === 9 ? temps09[jour]! : 10 + (temps09[jour]! % 5);
      heures.push(
        gelerProfond({
          debutIso: debutCreneau(jour, h),
          heure: `${String(h).padStart(2, "0")}:00`,
          temperatureC,
          pluieMm: 0,
          ventMoyenKmh: 10,
          rafalesKmh: 15,
          ensoleillement: h,
        }),
      );
    }
  }
  return Object.freeze(heures);
}

function creerLecteur(fichier: FeatureCollection): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo12-valide-pour-tests",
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
    lireFichierTexte: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson")
      ) {
        return Promise.resolve(JSON.stringify(fichier));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson")
      ) {
        return Promise.resolve(structuredClone(fichier));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function creerSourceSimulee(): SourceSimulee {
  const source: SourceSimulee = {
    id: ID_SOURCE,
    typeDonnee: "previsions",
    compteurAppels: 0,
    payload: null,
    repondre(payload) {
      source.payload = payload;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    resetCompteur() {
      source.compteurAppels = 0;
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      source.compteurAppels += 1;
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const payload = source.payload as Record<string, unknown> | null;
      const parZone =
        payload && typeof payload === "object" ? payload[zoneId] : undefined;
      if (parZone === undefined || parZone === null) {
        return Promise.reject(
          Object.assign(new Error(`zone inconnue ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      const bloc = parZone as {
        dateMiseAJour: string;
        previsionsHoraires: unknown;
      };
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: bloc.dateMiseAJour,
          dateReception: RECEPTION_ISO,
          natureDate: "producteur",
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: bloc.previsionsHoraires,
          }),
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
     VALUES ($1, 'Source test prévisions', 'Prévisions horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );

  // Tracé Z1 → Z2 → Z1 → Z3 (aller) ; jonctions aux extrémités.
  const lonZ1 = (ZONES.Z1.lonMin + ZONES.Z1.lonMax) / 2;
  const lonZ2 = (ZONES.Z2.lonMin + ZONES.Z2.lonMax) / 2;
  const lonZ3 = (ZONES.Z3.lonMin + ZONES.Z3.lonMax) / 2;
  const lonZ4 = (ZONES.Z4.lonMin + ZONES.Z4.lonMax) / 2;

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($3, $2, $6), 4326)),
       ($4, ST_SetSRID(ST_MakePoint($5, $2, $6), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_DEPART, LAT, lonZ1, ID_J_ARRIVEE, lonZ3, ALT_M],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $5::timestamptz),
       ($3, 'spot_peche', $4, $5::timestamptz)
     ON CONFLICT (id) DO UPDATE SET
       nom = EXCLUDED.nom,
       maj_le = EXCLUDED.maj_le`,
    [ID_SENTIER, NOM_SENTIER, ID_SPOT, NOM_SPOT, INSTANT_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 15000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_SENTIER,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [lonZ1, LAT, ALT_M],
          [lonZ2, LAT, ALT_M],
          [lonZ1, LAT, ALT_M],
          [lonZ3, LAT, ALT_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_DEPART, ID_J_ARRIVEE, ID_SENTIER],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($3, $2, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO UPDATE SET
       position = EXCLUDED.position,
       secteur_pluie_zone_id = NULL`,
    [ID_SPOT, LAT, lonZ4],
  );
}

async function demarrerApplication(options: {
  source: SourceSimulee;
}): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT_ISO);
  const lecteur = creerLecteur(decoupageQuatreZones());

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: decoupageQuatreZones(),
    registreSources: [options.source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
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
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    source: options.source,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["trail", "peche"],
    }),
  });
  expect(inscription.status).toBeLessThan(500);

  const connexion = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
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
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

/** Zones uniques extraites de la réponse itinéraire (pas fournies à la main). */
function extraireZonesItineraire(corps: unknown): string[] {
  const ids = new Set<string>();

  const parcours = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== "object") {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) parcours(e);
      return;
    }
    const o = noeud as Record<string, unknown>;
    const candidats = [
      o.zoneId,
      o.zone,
      o.identifiantZone,
      (o.zoneMeteo as { identifiant?: unknown } | undefined)?.identifiant,
      (o.zoneMeteo as { id?: unknown } | undefined)?.id,
    ];
    for (const c of candidats) {
      if (typeof c === "string" && /^Z[1-4]$/.test(c)) {
        ids.add(c);
      }
    }
    for (const enfant of Object.values(o)) parcours(enfant);
  };

  parcours(corps);
  return [...ids].sort();
}

function listeJours(corps: unknown): unknown[] {
  const o = commeObjet(corps);
  if (!o) {
    return [];
  }
  const previsions = commeObjet(o.previsions) ?? o;
  const jours =
    previsions.jours ??
    previsions.previsionsParJour ??
    previsions.joursPrevisions ??
    previsions.horizon ??
    o.jours ??
    o.previsionsParJour;
  return Array.isArray(jours) ? jours : [];
}

function heuresDuJour(jour: unknown): unknown[] {
  const o = commeObjet(jour);
  if (!o) {
    return [];
  }
  const heures = o.heures ?? o.previsionsHoraires ?? o.vueHoraire ?? o.creneaux;
  return Array.isArray(heures) ? heures : [];
}

function compterHeures(corps: unknown): number {
  let total = 0;
  for (const jour of listeJours(corps)) {
    total += heuresDuJour(jour).length;
  }
  // Réponse plate éventuelle.
  if (total === 0) {
    const o = commeObjet(corps);
    const heures =
      o?.heures ?? o?.previsionsHoraires ?? o?.vueHoraire ?? o?.creneaux;
    if (Array.isArray(heures)) {
      return heures.length;
    }
  }
  return total;
}

function compterSyntheses(corps: unknown): number {
  let n = 0;
  for (const jour of listeJours(corps)) {
    const o = commeObjet(jour);
    if (o && (o.synthese || o.resume || o.agregats || o.parJour)) {
      n += 1;
    }
  }
  return n;
}

function extraireDateMiseAJour(corps: unknown): string | null {
  const o = commeObjet(corps);
  if (!o) {
    return null;
  }
  const candidats = [
    o.dateMiseAJour,
    o.miseAJour,
    o.dateProducteur,
    (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    (o.previsions as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    (o.dateDonnee as { valeur?: unknown } | undefined)?.valeur,
    // Contrat partagé : `DateDonnee` ({ date, nature }) de la fraîcheur.
    (o.fraicheur as { dateDonnee?: { date?: unknown } | null } | undefined)
      ?.dateDonnee?.date,
  ];
  for (const c of candidats) {
    if (typeof c === "string" && c.length > 0) {
      return c;
    }
  }
  return null;
}

function temperatureA09hPourJour(
  corps: unknown,
  jourAttendu: string,
): number | null {
  const jours = listeJours(corps);
  for (const jour of jours) {
    const o = commeObjet(jour);
    const dateBrute = enTexte(o?.date ?? o?.jour ?? o?.dateLocale ?? "");
    if (!dateBrute.startsWith(jourAttendu)) {
      // Peut être une liste plate : on continue le parcours créneau.
      continue;
    }
    for (const creneau of heuresDuJour(jour)) {
      const c = commeObjet(creneau);
      if (!c) continue;
      const heure = enTexte(
        c.heure ?? c.heureLocale ?? c.creneau ?? c.debutIso ?? "",
      );
      // Contrat : heure locale de La Réunion en nombre (`heureLocale`).
      const est09 =
        c.heureLocale === 9 ||
        heure.includes("09:00") ||
        heure.includes("09h00") ||
        /T09:00/.test(heure);
      if (!est09) continue;
      const t = c.temperatureC ?? c.temperature ?? c.tempC;
      if (typeof t === "number") return t;
    }
  }

  // Parcours global si structure plate.
  let trouve: number | null = null;
  const parcours = (noeud: unknown): void => {
    if (trouve !== null || noeud === null || typeof noeud !== "object") {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) parcours(e);
      return;
    }
    const o = noeud as Record<string, unknown>;
    const debut = enTexte(o.debutIso ?? o.heure ?? o.creneau ?? "");
    if (
      debut.includes(jourAttendu) &&
      (debut.includes("09:00") || debut.includes("T09:"))
    ) {
      const t = o.temperatureC ?? o.temperature ?? o.tempC;
      if (typeof t === "number") {
        trouve = t;
      }
    }
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(corps);
  return trouve;
}

/** Même instant, quel que soit le décalage horaire écrit. */
function memeInstant(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
}

describe("CASE-METEO-12 — prévisions datées itinéraire et spot", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_12_previsions_des_zones_de_l_itineraire_et_du_spot", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const source = creerSourceSimulee();
    source.repondre(
      gelerProfond({
        Z1: {
          dateMiseAJour: ZONES.Z1.majIso,
          previsionsHoraires: previsionsHorairesZone(ZONES.Z1.temps09),
        },
        Z2: {
          dateMiseAJour: ZONES.Z2.majIso,
          previsionsHoraires: previsionsHorairesZone(ZONES.Z2.temps09),
        },
        Z3: {
          dateMiseAJour: ZONES.Z3.majIso,
          previsionsHoraires: previsionsHorairesZone(ZONES.Z3.temps09),
        },
        Z4: {
          dateMiseAJour: ZONES.Z4.majIso,
          previsionsHoraires: previsionsHorairesZone(ZONES.Z4.temps09),
        },
      }),
    );

    ctx = await demarrerApplication({ source });
    await ctx.declencherCollecte();
    expect(source.compteurAppels).toBeGreaterThan(0);

    // Consultations : aucun nouvel appel source (Résultat attendu).
    source.resetCompteur();
    const client = await creerEtConnecter(ctx.adresse);

    // --- Itinéraire via recherche (zones non fournies à la main) ---
    const { statut: statutRecherche, corps: corpsItineraire } = await lireJson(
      client,
      "/api/trail/recherche",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          departId: ID_J_DEPART,
          arriveeId: ID_J_ARRIVEE,
          heureDepart: DEPART_ISO,
          typeSortie: "aller_retour",
          // Dénivelé large : la contrainte de dénivelé est hors du cas.
          deniveleAccepte: 5000,
        }),
      },
    );
    expect(statutRecherche).toBeLessThan(500);
    expect(statutRecherche).not.toBe(401);

    const zonesItineraire = extraireZonesItineraire(corpsItineraire);
    expect(zonesItineraire, "Z1 Z2 Z3 une seule fois, sans Z4").toEqual([
      ...ZONES_ITINERAIRE,
    ]);
    expect(zonesItineraire.includes("Z4")).toBe(false);
    expect(new Set(zonesItineraire).size).toBe(3);

    const previsionsItineraire: Record<string, unknown> = {};
    let totalHeuresItineraire = 0;
    let totalSynthesesItineraire = 0;

    for (const zoneId of zonesItineraire) {
      const { statut, corps } = await lireJson(
        client,
        `/api/meteo/zones/${zoneId}/previsions`,
      );
      expect(statut, `prévisions ${zoneId}`).toBe(200);
      previsionsItineraire[zoneId] = corps;

      const heures = compterHeures(corps);
      expect(heures, `${zoneId} : 64 heures`).toBe(HEURES_PAR_ZONE);
      totalHeuresItineraire += heures;

      const syntheses = compterSyntheses(corps);
      expect(syntheses, `${zoneId} : 3 synthèses`).toBe(3);
      totalSynthesesItineraire += syntheses;

      const zoneDef = ZONES[zoneId as keyof typeof ZONES];
      const maj = extraireDateMiseAJour(corps);
      expect(maj, `${zoneId} date MAJ présente`).not.toBeNull();
      expect(
        memeInstant(maj!, zoneDef.majIso),
        `${zoneId} date producteur (pas réception 07h00)`,
      ).toBe(true);
      expect(memeInstant(maj!, RECEPTION_ISO), `${zoneId} ≠ réception`).toBe(
        false,
      );
      expect(memeInstant(maj!, INSTANT_ISO), `${zoneId} ≠ horloge`).toBe(false);

      expect(temperatureA09hPourJour(corps, "2027-01-15")).toBe(
        zoneDef.temps09["2027-01-15"],
      );
      expect(temperatureA09hPourJour(corps, "2027-01-16")).toBe(
        zoneDef.temps09["2027-01-16"],
      );
      expect(temperatureA09hPourJour(corps, "2027-01-17")).toBe(
        zoneDef.temps09["2027-01-17"],
      );
    }

    expect(totalHeuresItineraire).toBe(3 * HEURES_PAR_ZONE);
    expect(totalSynthesesItineraire).toBe(SYNTHESES_ITINERAIRE);

    // --- Spot témoin → Z4 uniquement ---
    const { statut: statutSpot, corps: corpsSpot } = await lireJson(
      client,
      `/api/spots/${ID_SPOT}`,
    );
    expect(statutSpot).toBeLessThan(500);
    expect(statutSpot).not.toBe(401);

    // Prévisions du spot : page ou endpoint zone dédié.
    let corpsPrevSpot: unknown = corpsSpot;
    const zonesSpot = extraireZonesItineraire(corpsSpot).filter((z) =>
      z.startsWith("Z"),
    );
    if (zonesSpot.length > 0) {
      expect(zonesSpot).toEqual(["Z4"]);
    }

    // Si la page n'embarque pas les 64 heures, lire l'endpoint zone.
    if (compterHeures(corpsPrevSpot) !== HEURES_PAR_ZONE) {
      const { statut, corps } = await lireJson(
        client,
        `/api/meteo/zones/Z4/previsions`,
      );
      expect(statut).toBe(200);
      corpsPrevSpot = corps;
    }

    expect(compterHeures(corpsPrevSpot), "spot : 64 heures").toBe(
      HEURES_PAR_ZONE,
    );
    expect(compterSyntheses(corpsPrevSpot), "spot : 3 synthèses").toBe(
      SYNTHESES_SPOT,
    );

    const majZ4 = extraireDateMiseAJour(corpsPrevSpot);
    expect(majZ4).not.toBeNull();
    expect(memeInstant(majZ4!, ZONES.Z4.majIso)).toBe(true);
    expect(memeInstant(majZ4!, RECEPTION_ISO)).toBe(false);
    expect(memeInstant(majZ4!, INSTANT_ISO)).toBe(false);

    expect(temperatureA09hPourJour(corpsPrevSpot, "2027-01-15")).toBe(28);
    expect(temperatureA09hPourJour(corpsPrevSpot, "2027-01-16")).toBe(29);
    expect(temperatureA09hPourJour(corpsPrevSpot, "2027-01-17")).toBe(30);

    // Aucun appel source pendant les consultations.
    expect(source.compteurAppels, "0 appel source en consultation").toBe(0);

    // Dates distinctes entre zones (pas une date unique inventée).
    const majs = ZONES_ITINERAIRE.map((id) =>
      extraireDateMiseAJour(previsionsItineraire[id]),
    );
    expect(new Set(majs).size).toBe(3);
  });
});
