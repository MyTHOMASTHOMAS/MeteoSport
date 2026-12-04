/**
 * CASE-TRAIL-46 — Toutes les alertes en cours sur la page d'un sentier
 * (SPEC-TRAIL-08 AC-1 ; REQ-026, R-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée + `db-test` + alertes admin ; TZ=UTC.
 *
 * Frontière : alerte terminée/retirée/sans limite → TRAIL-47 ;
 * effet sur l'état → TRAIL-48 ; page sans alerte → TRAIL-49 ;
 * affichage écran → TRAIL-74 ; trajets → TRAIL-34 ;
 * création/rattachement → ADMIN-03 ; accès sans compte → AUTH-11.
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
 * - `POST /api/admin/alertes` ← SRV-CTL-011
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
const JOUR = "2027-01-15";
const LENDEMAIN = "2027-01-16";
const SURLENDEMAIN = "2027-01-17";

/** Horloge — Données CASE (création 08h00, consultation 10h00, La Réunion). */
const H_08 = `${JOUR}T08:00:00.000${FUSEAU}`;
const H_10 = `${JOUR}T10:00:00.000${FUSEAU}`;
const H_ETAT = `${JOUR}T06:00:00.000${FUSEAU}`;
const EXPIRE_EBOULEMENT = `${LENDEMAIN}T18:00:00.000${FUSEAU}`;
const EXPIRE_CHUTE = `${JOUR}T20:00:00.000${FUSEAU}`;
const EXPIRE_ARBRE = `${SURLENDEMAIN}T08:00:00.000${FUSEAU}`;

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

const ID_S4 = uuidTest("trail46-sentier-s4");
const ID_S5 = uuidTest("trail46-sentier-s5");
const ID_S6 = uuidTest("trail46-sentier-s6");

const ID_A = uuidTest("trail46-j-a");
const ID_B = uuidTest("trail46-j-b");
const ID_C = uuidTest("trail46-j-c");
const ID_D = uuidTest("trail46-j-d");
const ID_E = uuidTest("trail46-j-e");
const ID_F = uuidTest("trail46-j-f");

const ID_LPM = uuidTest("trail46-parcours-lpm");
const ID_PN = uuidTest("trail46-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_PN = "Piton des Neiges";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const LON_D = 55.45;
const LON_E = 55.5;
const LON_F = 55.55;
const ALT_M = 100;

const ALERTE_EBOULEMENT = "éboulement signalé";
const ALERTE_TRAVAUX = "travaux";
const ALERTE_CHUTE = "chute de pierres";
const ALERTE_PONT = "pont fragile";
const ALERTE_ARBRE = "arbre tombé";

/** Résultat attendu — listes d'alertes par page (ordre indifférent). */
const ATTENDU_S4 = Object.freeze([
  ALERTE_EBOULEMENT,
  ALERTE_TRAVAUX,
  ALERTE_CHUTE,
]);
const ATTENDU_S5 = Object.freeze([ALERTE_CHUTE, ALERTE_PONT]);
const ATTENDU_S6 = Object.freeze([ALERTE_ARBRE]);

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_PAUL = Object.freeze({
  identifiant: "paul@exemple.re",
  motDePasse: "Admin-2027",
});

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
  readonly sentiers: readonly string[];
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
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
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
    SESSION_SECRET: "secret-trail46-valide-pour-tests",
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

/**
 * Référentiel CASE : S4 (panel LPM), S5 (panel Piton), S6 hors panel ;
 * états « ouvert » à jour (Données — non assertés ici).
 */
async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail46"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($12, $3, $4), 4326)),
       ($13, ST_SetSRID(ST_MakePoint($14, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON_A,
      LAT,
      ALT_M,
      ID_B,
      LON_B,
      ID_C,
      LON_C,
      ID_D,
      LON_D,
      ID_E,
      LON_E,
      ID_F,
      LON_F,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S4', $4::timestamptz),
       ($2, 'sentier', 'S5', $4::timestamptz),
       ($3, 'sentier', 'S6', $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S4, ID_S5, ID_S6, H_ETAT],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 5000, 0, 0),
       ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 8000, 0, 0),
       ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 3000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S4,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      geoLine([
        { lon: LON_C, lat: LAT, alt: ALT_M },
        { lon: LON_D, lat: LAT, alt: ALT_M },
      ]),
      ID_S6,
      geoLine([
        { lon: LON_E, lat: LAT, alt: ALT_M },
        { lon: LON_F, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $7), ($2, $7),
       ($3, $8), ($4, $8),
       ($5, $9), ($6, $9)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_C, ID_D, ID_E, ID_F, ID_S4, ID_S5, ID_S6],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom) VALUES ($1,$2),($3,$4)
     ON CONFLICT (id) DO NOTHING`,
    [ID_LPM, NOM_LPM, ID_PN, NOM_PN],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($3, 1, $4)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_LPM, ID_S4, ID_PN, ID_S5],
  );

  await accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, 'src-etat-trail46', $2, $3::timestamptz),
       ($4, 'src-etat-trail46', $2, $3::timestamptz),
       ($5, 'src-etat-trail46', $2, $3::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
    [ID_S4, ETAT_SENTIER_OUVERT, H_ETAT, ID_S5, ID_S6],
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

/** Alertes de la page sentier (SHD-SCH-012) — liste complète, ordre libre. */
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
  return Object.freeze([
    ...new Set(alertes.map((a) => sansAccents(a.titre)).filter((t) => t)),
  ]);
}

function attendusNormalises(libelles: readonly string[]): readonly string[] {
  return Object.freeze(
    [...libelles].map(sansAccents).sort((a, b) => a.localeCompare(b)),
  );
}

function contientTitre(
  alertes: readonly { titre: string }[],
  libelle: string,
): boolean {
  const cible = sansAccents(libelle);
  return alertes.some((a) => sansAccents(a.titre).includes(cible));
}

function idAlerteParTitre(
  alertes: readonly { id: string; titre: string }[],
  libelle: string,
): string | undefined {
  const cible = sansAccents(libelle);
  const trouvee = alertes.find((a) => sansAccents(a.titre).includes(cible));
  return trouvee?.id && trouvee.id.length > 0 ? trouvee.id : undefined;
}

/**
 * Cinq alertes CASE à 08h00 — « chute de pierres » = une seule alerte
 * rattachée à S4 et S5 (revue CASE).
 */
async function creerCinqAlertes(
  clientAdmin: ClientTest,
): Promise<readonly AlerteCreee[]> {
  const definitions = Object.freeze([
    Object.freeze({
      titre: ALERTE_EBOULEMENT,
      sentiers: Object.freeze([ID_S4]),
      expireLe: EXPIRE_EBOULEMENT,
    }),
    Object.freeze({
      titre: ALERTE_TRAVAUX,
      sentiers: Object.freeze([ID_S4]),
      expireLe: null as string | null,
    }),
    Object.freeze({
      titre: ALERTE_CHUTE,
      sentiers: Object.freeze([ID_S4, ID_S5]),
      expireLe: EXPIRE_CHUTE,
    }),
    Object.freeze({
      titre: ALERTE_PONT,
      sentiers: Object.freeze([ID_S5]),
      expireLe: null as string | null,
    }),
    Object.freeze({
      titre: ALERTE_ARBRE,
      sentiers: Object.freeze([ID_S6]),
      expireLe: EXPIRE_ARBRE,
    }),
  ]);

  const creees: AlerteCreee[] = [];
  for (const d of definitions) {
    const { statut, corps } = await lireJson(
      clientAdmin,
      "/api/admin/alertes",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            activiteIds: [...d.sentiers],
            sentierIds: [...d.sentiers],
            titre: d.titre,
            texte: d.titre,
            message: d.titre,
            expireLe: d.expireLe,
          }),
        ),
      },
    );
    expect(statut, `création « ${d.titre} »`).toBeLessThan(400);
    const id = lireIdAlerte(corps);
    expect(id, `id alerte « ${d.titre} »`).toBeDefined();
    creees.push(
      Object.freeze({
        id: id!,
        titre: d.titre,
        sentiers: d.sentiers,
      }),
    );
  }
  expect(creees).toHaveLength(5);
  return Object.freeze(creees);
}

describe("CASE-TRAIL-46 — alertes en cours sur la page du sentier", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_46_alertes_en_cours_sur_la_page_du_sentier", async () => {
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

    // ——— Création des 5 alertes à 08h00 (Gherkin / Données) ———
    horloge.fixer(H_08);
    const alertesCreees = await creerCinqAlertes(clientPaul);
    const idChuteCreee = alertesCreees.find(
      (a) => a.titre === ALERTE_CHUTE,
    )!.id;

    // ——— Consultation directe à 10h00, sans recherche (Résultat attendu) ———
    horloge.fixer(H_10);

    const pageS4 = await lireJson(clientJulien, `/api/sentiers/${ID_S4}`);
    const pageS5 = await lireJson(clientJulien, `/api/sentiers/${ID_S5}`);
    const pageS6 = await lireJson(clientJulien, `/api/sentiers/${ID_S6}`);

    expect(pageS4.statut, "page S4").toBe(200);
    expect(pageS5.statut, "page S5").toBe(200);
    expect(pageS6.statut, "page S6 hors panel").toBe(200);

    const alertesS4 = extraireAlertesPage(pageS4.corps);
    const alertesS5 = extraireAlertesPage(pageS5.corps);
    const alertesS6 = extraireAlertesPage(pageS6.corps);

    // Listes complètes, ordre indifférent (revue CASE).
    expect(
      [...titresNormalises(alertesS4)].sort((a, b) => a.localeCompare(b)),
    ).toEqual(attendusNormalises(ATTENDU_S4));
    expect(
      [...titresNormalises(alertesS5)].sort((a, b) => a.localeCompare(b)),
    ).toEqual(attendusNormalises(ATTENDU_S5));
    expect(
      [...titresNormalises(alertesS6)].sort((a, b) => a.localeCompare(b)),
    ).toEqual(attendusNormalises(ATTENDU_S6));

    // Aucune alerte d'un autre sentier (Résultat attendu : 0 croisées).
    expect(contientTitre(alertesS4, ALERTE_PONT)).toBe(false);
    expect(contientTitre(alertesS4, ALERTE_ARBRE)).toBe(false);
    expect(contientTitre(alertesS5, ALERTE_EBOULEMENT)).toBe(false);
    expect(contientTitre(alertesS5, ALERTE_TRAVAUX)).toBe(false);
    expect(contientTitre(alertesS5, ALERTE_ARBRE)).toBe(false);
    expect(contientTitre(alertesS6, ALERTE_EBOULEMENT)).toBe(false);
    expect(contientTitre(alertesS6, ALERTE_TRAVAUX)).toBe(false);
    expect(contientTitre(alertesS6, ALERTE_CHUTE)).toBe(false);
    expect(contientTitre(alertesS6, ALERTE_PONT)).toBe(false);

    // « chute de pierres » = une seule alerte, rattachée à S4 et S5.
    const idChuteS4 = idAlerteParTitre(alertesS4, ALERTE_CHUTE);
    const idChuteS5 = idAlerteParTitre(alertesS5, ALERTE_CHUTE);
    expect(idChuteS4, "id chute sur S4").toBe(idChuteCreee);
    expect(idChuteS5, "id chute sur S5").toBe(idChuteCreee);
    expect(idChuteS4).toBe(idChuteS5);

    // Cardinalités (Résultat attendu : 3, 2 et 1 ; 5/5 encore en cours à 10h00).
    expect(alertesS4).toHaveLength(3);
    expect(alertesS5).toHaveLength(2);
    expect(alertesS6).toHaveLength(1);
    expect(alertesCreees).toHaveLength(5);
  });
});
