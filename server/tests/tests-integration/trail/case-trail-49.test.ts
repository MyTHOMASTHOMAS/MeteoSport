/**
 * CASE-TRAIL-49 — Page d'un sentier sans alerte en cours
 * (SPEC-TRAIL-08 AC-4 ; REQ-026).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée + `db-test` ; TZ=UTC ; heures La Réunion (UTC+4).
 *
 * Frontière : multi-alertes → TRAIL-46 ; moment disparition → TRAIL-47 ;
 * spot pêche → PECHE ; affichage écran → TRAIL-74 ; accès anonyme → AUTH-11.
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
 * - Schéma page/alertes ← SHD-SCH-012 ; rôles ← SHD-CST-003 ;
 *   états ← SHD-CST-004 (`signature-shared.md`)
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
import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU = "+04:00";
const J14 = "2027-01-14";
const J15 = "2027-01-15";
const J16 = "2027-01-16";

/** Horloge — Données / Gherkin. */
const H_14_10 = `${J14}T10:00:00.000${FUSEAU}`;
const H_EXPIRE_TRAVAUX = `${J14}T18:00:00.000${FUSEAU}`;
const H_09 = `${J15}T09:00:00.000${FUSEAU}`;
const H_10 = `${J15}T10:00:00.000${FUSEAU}`;
const H_ETAT = `${J15}T06:00:00.000${FUSEAU}`;
const EXPIRE_EBOULEMENT = `${J16}T18:00:00.000${FUSEAU}`;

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

const ID_S1 = uuidTest("trail49-sentier-s1");
const ID_S2 = uuidTest("trail49-sentier-s2");
const ID_S3 = uuidTest("trail49-sentier-s3");
const ID_S4 = uuidTest("trail49-sentier-s4");
const ID_P1 = uuidTest("trail49-spot-p1");

const ID_A = uuidTest("trail49-j-a");
const ID_B = uuidTest("trail49-j-b");
const ID_C = uuidTest("trail49-j-c");
const ID_D = uuidTest("trail49-j-d");
const ID_E = uuidTest("trail49-j-e");
const ID_F = uuidTest("trail49-j-f");
const ID_G = uuidTest("trail49-j-g");
const ID_H = uuidTest("trail49-j-h");

const LAT = -21.1;
const LON = Object.freeze({
  A: 55.3,
  B: 55.35,
  C: 55.4,
  D: 55.45,
  E: 55.5,
  F: 55.55,
  G: 55.6,
  H: 55.65,
});
const ALT_M = 100;
const LAT_SPOT = -21.01;
const LON_SPOT = 55.27;

const ALERTE_TRAVAUX = "travaux";
const ALERTE_ARBRE = "arbre tombé";
const ALERTE_EBOULEMENT = "éboulement signalé";
const ALERTE_PONT = "pont fragile";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail49@exemple.re",
  motDePasse: "Admin-2027",
});

const SENTIERS = Object.freeze([ID_S1, ID_S2, ID_S3, ID_S4]);

type ClientTest = ReturnType<typeof creerClientTest>;
type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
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
    SESSION_SECRET: "secret-trail49-valide-pour-tests",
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

/** Quatre sentiers ouverts + un spot sans lien (Données CASE). */
async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail49"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($12, $3, $4), 4326)),
       ($13, ST_SetSRID(ST_MakePoint($14, $3, $4), 4326)),
       ($15, ST_SetSRID(ST_MakePoint($16, $3, $4), 4326)),
       ($17, ST_SetSRID(ST_MakePoint($18, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON.A,
      LAT,
      ALT_M,
      ID_B,
      LON.B,
      ID_C,
      LON.C,
      ID_D,
      LON.D,
      ID_E,
      LON.E,
      ID_F,
      LON.F,
      ID_G,
      LON.G,
      ID_H,
      LON.H,
    ],
  );

  const segments = Object.freeze([
    Object.freeze({
      id: ID_S1,
      nom: "S1",
      dep: ID_A,
      arr: ID_B,
      lon1: LON.A,
      lon2: LON.B,
    }),
    Object.freeze({
      id: ID_S2,
      nom: "S2",
      dep: ID_C,
      arr: ID_D,
      lon1: LON.C,
      lon2: LON.D,
    }),
    Object.freeze({
      id: ID_S3,
      nom: "S3",
      dep: ID_E,
      arr: ID_F,
      lon1: LON.E,
      lon2: LON.F,
    }),
    Object.freeze({
      id: ID_S4,
      nom: "S4",
      dep: ID_G,
      arr: ID_H,
      lon1: LON.G,
      lon2: LON.H,
    }),
  ]);

  for (const s of segments) {
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', $2, $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.nom, H_ETAT],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace,
         longueur, denivele_positif, denivele_negatif
       ) VALUES (
         $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 3000, 0, 0
       ) ON CONFLICT (id) DO NOTHING`,
      [
        s.id,
        geoLine([
          { lon: s.lon1, lat: LAT, alt: ALT_M },
          { lon: s.lon2, lat: LAT, alt: ALT_M },
        ]),
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3)
       ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
      [s.dep, s.arr, s.id],
    );
  }

  await accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, 'src-etat-trail49', $2, $3::timestamptz),
       ($4, 'src-etat-trail49', $2, $3::timestamptz),
       ($5, 'src-etat-trail49', $2, $3::timestamptz),
       ($6, 'src-etat-trail49', $2, $3::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
    [ID_S1, ETAT_SENTIER_OUVERT, H_ETAT, ID_S2, ID_S3, ID_S4],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'spot_peche', $2, $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_P1, "Spot-P1", H_ETAT],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [ID_P1, LON_SPOT, LAT_SPOT],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_14_10);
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

function identifiantSentierPage(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object" || Array.isArray(corps)) {
    return undefined;
  }
  const o = corps as Record<string, unknown>;
  const candidats = [
    o.id,
    o.sentierId,
    o.identifiant,
    o.sentier,
    (o.sentier as Record<string, unknown> | undefined)?.id,
  ];
  for (const c of candidats) {
    if (c !== undefined && c !== null && enTexte(c).length > 0) {
      return enTexte(c);
    }
  }
  return undefined;
}

async function creerAlerte(
  clientAdmin: ClientTest,
  titre: string,
  activiteIds: readonly string[],
  expireLe: string | null,
): Promise<string> {
  const { statut, corps } = await lireJson(clientAdmin, "/api/admin/alertes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      gelerProfond({
        activiteIds: [...activiteIds],
        sentierIds: activiteIds.filter((id) => id.startsWith("S")),
        spotIds: activiteIds.filter((id) => id.startsWith("P")),
        titre,
        texte: titre,
        message: titre,
        expireLe,
      }),
    ),
  });
  expect(statut, `création « ${titre} »`).toBeLessThan(400);
  const id = lireIdAlerte(corps);
  expect(id, `id « ${titre} »`).toBeDefined();
  return id!;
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

async function alertePresenteEnBase(
  accesBdd: AccesBdd,
  alerteId: string,
): Promise<{ existe: boolean; retiree: boolean }> {
  const resultat = await accesBdd.query(
    `SELECT id, retire_le FROM alerte WHERE id = $1`,
    [alerteId],
  );
  const row = resultat.rows[0];
  if (!row) return { existe: false, retiree: false };
  return { existe: true, retiree: row.retire_le != null };
}

describe("CASE-TRAIL-49 — page d'un sentier sans alerte", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_49_page_d_un_sentier_sans_alerte", async () => {
    contexte = await demarrerContexte();
    const { adresse, horloge, accesBdd } = contexte;

    const clientAdmin = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_ADMIN,
      ROLE_ADMINISTRATEUR,
    );
    const clientJulien = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_JULIEN,
      ROLE_UTILISATEUR,
    );

    // ——— S2 : « travaux » créée le 14/01, fin prévue 18h00 ———
    horloge.fixer(H_14_10);
    const idTravaux = await creerAlerte(
      clientAdmin,
      ALERTE_TRAVAUX,
      [ID_S2],
      H_EXPIRE_TRAVAUX,
    );

    // ——— S3 : « arbre tombé » sans limite, retirée à 09h00 ———
    horloge.fixer(H_09);
    const idArbre = await creerAlerte(
      clientAdmin,
      ALERTE_ARBRE,
      [ID_S3],
      null,
    );
    await retirerAlerte(clientAdmin, idArbre, ALERTE_ARBRE);

    // ——— S4 : « éboulement signalé » en cours ; spot : « pont fragile » ———
    const idEboulement = await creerAlerte(
      clientAdmin,
      ALERTE_EBOULEMENT,
      [ID_S4],
      EXPIRE_EBOULEMENT,
    );
    const idPont = await creerAlerte(
      clientAdmin,
      ALERTE_PONT,
      [ID_P1],
      null,
    );

    // S1 : aucune alerte depuis sa création (rien à créer).

    // ——— Consultation à 10h00 (Données / Gherkin) ———
    horloge.fixer(H_10);

    const pages: Record<string, { statut: number; corps: unknown }> = {};
    for (const sid of SENTIERS) {
      pages[sid] = await lireJson(clientJulien, `/api/sentiers/${sid}`);
    }

    // Quatre pages accessibles et concernent le bon sentier.
    for (const sid of SENTIERS) {
      expect(pages[sid]!.statut, `accessibilité ${sid}`).toBe(200);
      expect(
        identifiantSentierPage(pages[sid]!.corps),
        `identifiant page ${sid}`,
      ).toBe(sid);
    }

    // S1, S2, S3 : aucune alerte ; S4 : seulement « éboulement signalé ».
    expect(extraireAlertesPage(pages[ID_S1]!.corps)).toHaveLength(0);
    expect(extraireAlertesPage(pages[ID_S2]!.corps)).toHaveLength(0);
    expect(extraireAlertesPage(pages[ID_S3]!.corps)).toHaveLength(0);

    const alertesS4 = extraireAlertesPage(pages[ID_S4]!.corps);
    expect(alertesS4).toHaveLength(1);
    expect(sansAccents(alertesS4[0]!.titre)).toContain(
      sansAccents(ALERTE_EBOULEMENT),
    );

    // Alertes terminée / retirée / spot absentes des pages sentiers.
    for (const sid of SENTIERS) {
      const texte = sansAccents(texteAgrege(pages[sid]!.corps));
      expect(texte.includes(sansAccents(ALERTE_TRAVAUX)), `${sid}/travaux`).toBe(
        false,
      );
      expect(texte.includes(sansAccents(ALERTE_ARBRE)), `${sid}/arbre`).toBe(
        false,
      );
      expect(texte.includes(sansAccents(ALERTE_PONT)), `${sid}/pont`).toBe(
        false,
      );
    }

    // Terminée et retirée existent toujours en base (revue CASE).
    const travauxBase = await alertePresenteEnBase(accesBdd, idTravaux);
    expect(travauxBase.existe).toBe(true);
    const arbreBase = await alertePresenteEnBase(accesBdd, idArbre);
    expect(arbreBase.existe).toBe(true);
    expect(arbreBase.retiree).toBe(true);

    // Contrôle de cohérence : éboulement et pont encore en base.
    expect((await alertePresenteEnBase(accesBdd, idEboulement)).existe).toBe(
      true,
    );
    expect((await alertePresenteEnBase(accesBdd, idPont)).existe).toBe(true);
  });
});
