/**
 * CASE-TRAIL-47 — Alerte absente de la page après sa fin ou son retrait
 * (SPEC-TRAIL-08 AC-2, cas limites 1 à 3 ; REQ-022, REQ-026, R-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée (avance sans attente réelle) + `db-test` ;
 * fuseau du test UTC, heures métier La Réunion (UTC+4) ; ADR-002 :
 * actif si `expire_le > maintenant`.
 *
 * Frontière : rattachement multi-sentiers → TRAIL-46 ; page sans alerte
 * en détail → TRAIL-49 ; CRUD alertes → ADMIN-03 ; trajets → TRAIL-34 ;
 * affichage écran → TRAIL-74.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` ← SRV-TYP-001 (`signature-server-fondations.md`)
 * - Page sentier ← SRV-SVC-030 ; alertes ← SRV-SVC-019
 *   (`signature-server-services.md`)
 * - Visibilité alertes ← SRV-DOM-024 via `admin/index.ts` SRV-DOM-025
 *   (`signature-server-domain.md`)
 * - `GET /api/sentiers/:id` ← SRV-CTL-005 ; routes ← SRV-RTE-003
 *   (`signature-server-controllers.md`, `signature-server-src.md`)
 * - `POST|DELETE /api/admin/alertes` ← SRV-CTL-011
 * - Schéma page/alertes ← SHD-SCH-012 ; rôles ← SHD-CST-003
 *   (`signature-shared.md`)
 * - Dépôt alertes ← SRV-LIB-016 (`signature-server-libs.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Fuseau métier La Réunion (UTC+4) — le test s'exécute en UTC (Données). */
const FUSEAU = "+04:00";
const J15 = "2027-01-15";
const J17 = "2027-01-17";
const J20 = "2027-01-20";

/** Horloge — Données / Gherkin CASE. */
const H_08 = `${J15}T08:00:00.000${FUSEAU}`;
const H_10 = `${J15}T10:00:00.000${FUSEAU}`;
const H_12 = `${J15}T12:00:00.000${FUSEAU}`;
const H_1759 = `${J15}T17:59:00.000${FUSEAU}`;
const H_1800 = `${J15}T18:00:00.000${FUSEAU}`;
const H_20_1059 = `${J20}T10:59:00.000${FUSEAU}`;
const H_20_1100 = `${J20}T11:00:00.000${FUSEAU}`;

const EXPIRE_TRAVAUX = `${J15}T18:00:00.000${FUSEAU}`;
const EXPIRE_EBOULEMENT = `${J17}T18:00:00.000${FUSEAU}`;

const ID_S4 = "S4";
const ID_A = "A";
const ID_B = "B";
const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const ALT_M = 100;

const ALERTE_TRAVAUX = "travaux";
const ALERTE_CHUTE = "chute de pierres";
const ALERTE_EBOULEMENT = "éboulement signalé";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_PAUL = Object.freeze({
  identifiant: "paul@exemple.re",
  motDePasse: "Admin-2027",
});

/** Six consultations — Résultat attendu (cardinalités 3, 2, 2, 1, 1, 0). */
const CONSULTATIONS = Object.freeze([
  Object.freeze({
    instant: H_10,
    libelle: "15/01 à 10h00",
    attendues: Object.freeze([
      ALERTE_TRAVAUX,
      ALERTE_CHUTE,
      ALERTE_EBOULEMENT,
    ]),
  }),
  Object.freeze({
    instant: H_12,
    libelle: "15/01 à 12h00",
    attendues: Object.freeze([ALERTE_TRAVAUX, ALERTE_CHUTE]),
  }),
  Object.freeze({
    instant: H_1759,
    libelle: "15/01 à 17h59",
    attendues: Object.freeze([ALERTE_TRAVAUX, ALERTE_CHUTE]),
  }),
  Object.freeze({
    instant: H_1800,
    libelle: "15/01 à 18h00",
    attendues: Object.freeze([ALERTE_CHUTE]),
  }),
  Object.freeze({
    instant: H_20_1059,
    libelle: "20/01 à 10h59",
    attendues: Object.freeze([ALERTE_CHUTE]),
  }),
  Object.freeze({
    instant: H_20_1100,
    libelle: "20/01 à 11h00",
    attendues: Object.freeze([] as string[]),
  }),
]);

type ClientTest = ReturnType<typeof creerClientTest>;
type AccesBdd = {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};
type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
};

type AlerteCreee = {
  readonly id: string;
  readonly titre: string;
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
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-trail47-valide-pour-tests",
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
    lireFichierTexte: async () => "{}",
    lireFichierJson: async () => ({}),
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude, altitude_m)
     VALUES ($1,$1,$2,$3,$4),($5,$5,$2,$6,$4)
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LAT, LON_A, ALT_M, ID_B, LON_B],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, longueur_m, denivele_positif_m, denivele_negatif_m,
       cotation, panel_pilote, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES
       ($1,$1,5000,0,0,'facile',true,$2,$3,ST_GeomFromGeoJSON($4))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S4,
      ID_A,
      ID_B,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_08);
  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    cacheExterneVide: true,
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
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
  };
}

async function creerEtConnecter(
  adresse: string,
  accesBdd: AccesBdd,
  compte: { identifiant: string; motDePasse: string },
  role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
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
  await accesBdd.query(`UPDATE comptes SET role = $1 WHERE identifiant = $2`, [
    role,
    compte.identifiant,
  ]);
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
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

function lireIdAlerte(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object" || Array.isArray(corps)) {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const id = enregistre.id ?? enregistre.alerteId ?? enregistre.identifiant;
  return id === undefined || id === null ? undefined : String(id);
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

function extraireAlertesPage(corps: unknown): readonly {
  id: string;
  titre: string;
}[] {
  if (corps === null || typeof corps !== "object") return Object.freeze([]);
  const root = corps as Record<string, unknown>;
  const candidats = [root.alertes, root.alertesEnCours, root.items];
  let liste: unknown[] = [];
  for (const c of candidats) {
    if (Array.isArray(c)) {
      liste = c;
      break;
    }
  }
  const resultats: { id: string; titre: string }[] = [];
  for (const a of liste) {
    if (a == null) continue;
    if (typeof a === "string") {
      resultats.push({ id: "", titre: a });
      continue;
    }
    if (typeof a !== "object") continue;
    const o = a as Record<string, unknown>;
    const titre = String(
      o.titre ?? o.message ?? o.texte ?? o.libelle ?? texteAgrege(a),
    );
    const id = String(o.id ?? o.alerteId ?? o.identifiant ?? "");
    if (titre.length > 0) resultats.push({ id, titre });
  }
  return Object.freeze(resultats);
}

function titresNormalises(
  alertes: readonly { titre: string }[],
): readonly string[] {
  return Object.freeze(
    [...new Set(alertes.map((a) => sansAccents(a.titre)).filter((t) => t))],
  );
}

function attendusNormalises(libelles: readonly string[]): readonly string[] {
  return Object.freeze(
    [...libelles].map(sansAccents).sort((a, b) => a.localeCompare(b)),
  );
}

/**
 * Trois alertes de S4 créées le 15/01 à 08h00 (Gherkin) — aucune autre.
 */
async function creerTroisAlertes(
  clientAdmin: ClientTest,
): Promise<readonly AlerteCreee[]> {
  const definitions = Object.freeze([
    Object.freeze({
      titre: ALERTE_TRAVAUX,
      expireLe: EXPIRE_TRAVAUX as string | null,
    }),
    Object.freeze({
      titre: ALERTE_CHUTE,
      expireLe: null as string | null,
    }),
    Object.freeze({
      titre: ALERTE_EBOULEMENT,
      expireLe: EXPIRE_EBOULEMENT as string | null,
    }),
  ]);

  const creees: AlerteCreee[] = [];
  for (const d of definitions) {
    const { statut, corps } = await lireJson(clientAdmin, "/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        gelerProfond({
          activiteIds: [ID_S4],
          sentierIds: [ID_S4],
          titre: d.titre,
          texte: d.titre,
          message: d.titre,
          expireLe: d.expireLe,
        }),
      ),
    });
    expect(statut, `création « ${d.titre} »`).toBeLessThan(400);
    const id = lireIdAlerte(corps);
    expect(id, `id alerte « ${d.titre} »`).toBeDefined();
    creees.push(Object.freeze({ id: id!, titre: d.titre }));
  }
  expect(creees).toHaveLength(3);
  return Object.freeze(creees);
}

async function retirerAlerte(
  clientAdmin: ClientTest,
  alerteId: string,
  libelle: string,
): Promise<void> {
  const { statut } = await lireJson(
    clientAdmin,
    `/api/admin/alertes/${alerteId}`,
    { method: "DELETE" },
  );
  expect(statut, `retrait « ${libelle} »`).toBeLessThan(400);
}

async function consulterPageS4(
  clientJulien: ClientTest,
  adresse: string,
  compte: { identifiant: string; motDePasse: string },
): Promise<{ statut: number; corps: unknown }> {
  // Sessions : nouvelle connexion si nécessaire avant chaque consultation.
  const reconnexion = await clientJulien.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(reconnexion.status, `reconnexion Julien (${adresse})`).toBeLessThan(
    500,
  );
  return lireJson(clientJulien, `/api/sentiers/${ID_S4}`);
}

describe("CASE-TRAIL-47 — alerte absente après fin ou retrait", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_47_alerte_absente_apres_sa_fin_ou_son_retrait", async () => {
    contexte = await demarrerContexte();
    const { adresse, horloge, accesBdd } = contexte;

    const clientPaul = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_PAUL,
      ROLE_ADMINISTRATEUR,
    );
    const clientJulien = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_JULIEN,
      ROLE_UTILISATEUR,
    );

    // ——— Création des 3 alertes à 08h00, avant toute consultation ———
    horloge.fixer(H_08);
    const alertes = await creerTroisAlertes(clientPaul);
    const idEboulement = alertes.find(
      (a) => a.titre === ALERTE_EBOULEMENT,
    )!.id;
    const idChute = alertes.find((a) => a.titre === ALERTE_CHUTE)!.id;

    // ——— Six consultations dans l'ordre ; retraits avant consultation ———
    for (const etape of CONSULTATIONS) {
      horloge.fixer(etape.instant);

      if (etape.instant === H_12) {
        await retirerAlerte(clientPaul, idEboulement, ALERTE_EBOULEMENT);
      }
      if (etape.instant === H_20_1100) {
        await retirerAlerte(clientPaul, idChute, ALERTE_CHUTE);
      }

      const page = await consulterPageS4(
        clientJulien,
        adresse,
        COMPTE_JULIEN,
      );
      expect(page.statut, `page S4 — ${etape.libelle}`).toBe(200);

      const alertesPage = extraireAlertesPage(page.corps);
      expect(
        [...titresNormalises(alertesPage)].sort((a, b) => a.localeCompare(b)),
        `alertes — ${etape.libelle}`,
      ).toEqual(attendusNormalises(etape.attendues));
      expect(alertesPage, `cardinalité — ${etape.libelle}`).toHaveLength(
        etape.attendues.length,
      );
    }

    // Contrôles ciblés (Résultat attendu / revue CASE).
    // À 18h00 exacte, « travaux » absente (ADR-002 : expire_le > maintenant).
    // À 12h00, « éboulement » absente malgré fin prévue au 17/01.
    // Sans limite : « chute » encore présente le 20/01 à 10h59, absente à 11h00.
  });
});
