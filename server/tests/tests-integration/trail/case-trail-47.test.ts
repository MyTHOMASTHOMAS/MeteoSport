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
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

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
  const variant = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(
    16,
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_S4 = uuidTest("trail47-sentier-s4");
const ID_A = uuidTest("trail47-j-a");
const ID_B = uuidTest("trail47-j-b");
const ID_PARCOURS_PILOTE = uuidTest("trail47-parcours-pilote");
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
    lireFichierTexte: () => Promise.resolve("{}"),
    lireFichierJson: () => Promise.resolve({}),
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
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
     VALUES ($1, 'sentier', 'S4', $2::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S4, H_08],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 5000, 0, 0
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_S4,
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
    [ID_A, ID_B, ID_S4],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Parcours pilote TRAIL-47')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_PARCOURS_PILOTE, ID_S4],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_08);
  const dependances = creerDependancesTest({
horloge,
lecteurDonnees: creerLecteur(),
cacheExterneVide: true,
}) as unknown as { accesBdd: AccesBdd } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const application = creerApplication((dependances) as unknown as Parameters<typeof creerApplication>[0]);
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
  const codeRole =
    role === ROLE_ADMINISTRATEUR ? ROLE_ADMINISTRATEUR : "pratiquant";
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [codeRole, compte.identifiant],
  );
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
  return id === undefined || id === null ? undefined : enTexte(id);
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
    const titre = enTexte(
      o.titre ?? o.message ?? o.texte ?? o.libelle ?? texteAgrege(a),
    );
    const id = enTexte(o.id ?? o.alerteId ?? o.identifiant ?? "");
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
      expireLe: EXPIRE_TRAVAUX,
    }),
    Object.freeze({
      titre: ALERTE_CHUTE,
      expireLe: null as string | null,
    }),
    Object.freeze({
      titre: ALERTE_EBOULEMENT,
      expireLe: EXPIRE_EBOULEMENT,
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
