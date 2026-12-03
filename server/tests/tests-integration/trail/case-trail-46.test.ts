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

const ID_S4 = "S4";
const ID_S5 = "S5";
const ID_S6 = "S6";

const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";
const ID_F = "F";

const ID_LPM = "la-possession-mafate";
const ID_PN = "piton-des-neiges";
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
  readonly sentiers: readonly string[];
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
    lireFichierTexte: async () => "{}",
    lireFichierJson: async () => ({}),
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

/**
 * Référentiel CASE : S4 (panel LPM), S5 (panel Piton), S6 hors panel ;
 * états « ouvert » à jour (Données — non assertés ici).
 */
async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude, altitude_m)
     VALUES
       ($1,$1,$2,$3,$4),($5,$5,$2,$6,$4),
       ($7,$7,$2,$8,$4),($9,$9,$2,$10,$4),
       ($11,$11,$2,$12,$4),($13,$13,$2,$14,$4)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LAT,
      LON_A,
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
    `INSERT INTO sentiers (
       id, nom, longueur_m, denivele_positif_m, denivele_negatif_m,
       cotation, panel_pilote, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES
       ($1,$1,5000,0,0,'facile',true,$2,$3,ST_GeomFromGeoJSON($4)),
       ($5,$5,8000,0,0,'facile',true,$6,$7,ST_GeomFromGeoJSON($8)),
       ($9,$9,3000,0,0,'facile',false,$10,$11,ST_GeomFromGeoJSON($12))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S4,
      ID_A,
      ID_B,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      ID_C,
      ID_D,
      geoLine([
        { lon: LON_C, lat: LAT, alt: ALT_M },
        { lon: LON_D, lat: LAT, alt: ALT_M },
      ]),
      ID_S6,
      ID_E,
      ID_F,
      geoLine([
        { lon: LON_E, lat: LAT, alt: ALT_M },
        { lon: LON_F, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilotes (id, nom) VALUES ($1,$2),($3,$4)
     ON CONFLICT (id) DO NOTHING`,
    [ID_LPM, NOM_LPM, ID_PN, NOM_PN],
  );
  await accesBdd.query(
    `INSERT INTO parcours_pilotes_sentiers (parcours_id, sentier_id, ordre)
     VALUES ($1,$2,1),($3,$4,1)
     ON CONFLICT DO NOTHING`,
    [ID_LPM, ID_S4, ID_PN, ID_S5],
  );

  await accesBdd.query(
    `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le, mise_a_jour_le)
     VALUES ($1,$2,$3,$3),($4,$2,$3,$3),($5,$2,$3,$3)
     ON CONFLICT (sentier_id) DO UPDATE
       SET etat = EXCLUDED.etat, recue_le = EXCLUDED.recue_le,
           mise_a_jour_le = EXCLUDED.mise_a_jour_le`,
    [ID_S4, ETAT_SENTIER_OUVERT, H_ETAT, ID_S5, ID_S6],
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
    const { statut, corps } = await lireJson(clientAdmin, "/api/admin/alertes", {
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
    });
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
