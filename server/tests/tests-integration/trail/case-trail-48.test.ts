/**
 * CASE-TRAIL-48 — Une alerte sur la page ne désactive pas le sentier
 * (SPEC-TRAIL-08 AC-3, cas limite 4 ; R-02, R-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée + `SourceSimulee` (états) + `db-test` ; TZ=UTC.
 *
 * Frontière : liste alertes page → TRAIL-46 ; alertes trajets → TRAIL-34 ;
 * classement candidats → TRAIL-43 ; règles sécurité → TRAIL-20 ;
 * affichage écran → TRAIL-74 ; état page (hors portée spec).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Page ← SRV-SVC-030 ; recherche ← SRV-SVC-027 ;
 *   conseillé ← SRV-SVC-029 ; alertes ← SRV-SVC-019
 *   (`signature-server-services.md`)
 * - État ← SRV-DOM-046 ; advised ← SRV-DOM-048 via `trail/index.ts` ;
 *   visibilité ← SRV-DOM-024 via `admin/index.ts`
 *   (`signature-server-domain.md`)
 * - `GET /api/sentiers/:id` ← SRV-CTL-005 ;
 *   `POST /api/trail/recherche|trajet-conseille` ← SRV-CTL-004 ;
 *   `POST /api/admin/alertes` ← SRV-CTL-011
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_*` ← SHD-CST-004 ;
 *   `ROLE_*` ← SHD-CST-003 ; schémas ← SHD-SCH-012/006
 *   (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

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

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const LENDEMAIN = "2027-01-16";

/** Horloge — Données CASE. */
const H_10 = `${JOUR}T10:00:00.000${FUSEAU}`;
const H_12 = `${JOUR}T12:00:00.000${FUSEAU}`;
const H_ETAT = `${JOUR}T06:00:00.000${FUSEAU}`;
const EXPIRE_ALERTE = `${LENDEMAIN}T18:00:00.000${FUSEAU}`;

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

const ID_S4 = uuidTest("trail48-sentier-s4");
const ID_S5 = uuidTest("trail48-sentier-s5");
const ID_S7 = uuidTest("trail48-sentier-s7");

const ID_A = uuidTest("trail48-j-a");
const ID_B = uuidTest("trail48-j-b");
const ID_RE_A = uuidTest("trail48-j-re-a");
const ID_RE_B = uuidTest("trail48-j-re-b");
const ID_PN_A = uuidTest("trail48-j-pn-a");
const ID_PN_B = uuidTest("trail48-j-pn-b");

const ID_LPM = uuidTest("trail48-parcours-lpm");
const ID_RE = uuidTest("trail48-parcours-re");
const ID_PN = uuidTest("trail48-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_RE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_RE_A = 55.5;
const LON_RE_B = 55.55;
const LON_PN_A = 55.6;
const LON_PN_B = 55.65;
const ALT_M = 100;

const LONGUEUR_S4_M = 5_000;
const LONGUEUR_S7_M = 6_000;
const LONGUEUR_S5_M = 6_000;
const DENIVELE_ACCEPTE = 500;

const ALERTE_EBOULEMENT = "éboulement signalé";

const COMPTE_USER = Object.freeze({
  identifiant: "utilisateur.trail48@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail48@exemple.re",
  motDePasse: "Admin-2027",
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
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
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
    SESSION_SECRET: "secret-trail48-valide-pour-tests",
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

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: H_ETAT,
    recDefaut: H_ETAT,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      const sid = String(
        secteur.sentierId ?? secteur.zoneId ?? secteur.id ?? "",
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

/**
 * Référentiel CASE : S4 (LPM 5 km), S7 Roche Écrite 6 km ouvert,
 * S5 Piton fermé ; dénivelés 0, cotation facile ; aucune règle sécurité.
 */
async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail48"],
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
      ID_RE_A,
      LON_RE_A,
      ID_RE_B,
      LON_RE_B,
      ID_PN_A,
      LON_PN_A,
      ID_PN_B,
      LON_PN_B,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S4', $4::timestamptz),
       ($2, 'sentier', 'S7', $4::timestamptz),
       ($3, 'sentier', 'S5', $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S4, ID_S7, ID_S5, H_ETAT],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0),
       ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), $5, 0, 0),
       ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($9), 4326), $8, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S4,
      LONGUEUR_S4_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S7,
      LONGUEUR_S7_M,
      geoLine([
        { lon: LON_RE_A, lat: LAT, alt: ALT_M },
        { lon: LON_RE_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      LONGUEUR_S5_M,
      geoLine([
        { lon: LON_PN_A, lat: LAT, alt: ALT_M },
        { lon: LON_PN_B, lat: LAT, alt: ALT_M },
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
    [ID_A, ID_B, ID_RE_A, ID_RE_B, ID_PN_A, ID_PN_B, ID_S4, ID_S7, ID_S5],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom) VALUES ($1,$2),($3,$4),($5,$6)
     ON CONFLICT (id) DO NOTHING`,
    [ID_LPM, NOM_LPM, ID_RE, NOM_RE, ID_PN, NOM_PN],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($3, 1, $4), ($5, 1, $6)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_LPM, ID_S4, ID_RE, ID_S7, ID_PN, ID_S5],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_10);
  const sourceEtat = creerSource("src-etat-trail48", "etat_sentiers");

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    registreSources: [sourceEtat],
    ordreCollecte: [sourceEtat.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.etat_sentiers": 24,
    }),
    catalogueSources: gelerProfond({
      [sourceEtat.id]: {
        sourceGratuite: true,
        typesDonnees: ["etat_sentiers"],
      },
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
    sourceEtat,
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

function pageContientAlerte(corps: unknown, libelle: string): boolean {
  return sansAccents(texteAgrege(corps)).includes(sansAccents(libelle));
}

function criteresRecherche(): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart: H_12,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function appliquerEtats(
  ctx: Contexte,
  etatS4: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
): Promise<void> {
  // Piton fermé dans les deux essais ; Roche ouverte ; seul S4 change.
  ctx.sourceEtat.repondreSecteur(
    ID_S4,
    gelerProfond({ sentierId: ID_S4, etat: etatS4 }),
    H_ETAT,
    H_ETAT,
  );
  ctx.sourceEtat.repondreSecteur(
    ID_S7,
    gelerProfond({ sentierId: ID_S7, etat: ETAT_SENTIER_OUVERT }),
    H_ETAT,
    H_ETAT,
  );
  ctx.sourceEtat.repondreSecteur(
    ID_S5,
    gelerProfond({ sentierId: ID_S5, etat: ETAT_SENTIER_FERME }),
    H_ETAT,
    H_ETAT,
  );

  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  await ctx.accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, $8, $2, $3::timestamptz),
       ($4, $8, $5, $3::timestamptz),
       ($6, $8, $7, $3::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
    [
      ID_S4,
      etatS4,
      H_ETAT,
      ID_S7,
      ETAT_SENTIER_OUVERT,
      ID_S5,
      ETAT_SENTIER_FERME,
      ctx.sourceEtat.id,
    ],
  );
}

async function creerAlerteEboulement(clientAdmin: ClientTest): Promise<string> {
  const { statut, corps } = await lireJson(clientAdmin, "/api/admin/alertes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      gelerProfond({
        activiteIds: [ID_S4],
        expireLe: EXPIRE_ALERTE,
        contenu: ALERTE_EBOULEMENT,
      }),
    ),
  });
  expect(statut, "création alerte").toBeLessThan(400);
  const id = lireIdAlerte(corps);
  expect(id).toBeDefined();
  return id!;
}

async function alerteEncoreEnBase(
  accesBdd: AccesBdd,
  alerteId: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT id, retire_le FROM alerte WHERE id = $1`,
    [alerteId],
  );
  const row = resultat.rows[0];
  if (!row) return false;
  return row.retire_le == null;
}

function extraireTrajet(
  corps: unknown,
  clefs: readonly string[],
): Record<string, unknown> | null {
  if (corps === null || typeof corps !== "object") return null;
  const o = corps as Record<string, unknown>;
  for (const k of clefs) {
    const v = o[k];
    if (v != null && typeof v === "object") {
      return v as Record<string, unknown>;
    }
  }
  return null;
}

function infoSentier(
  trajet: Record<string, unknown> | null,
  sentierId: string,
): Record<string, unknown> | null {
  if (!trajet) return null;
  for (const cle of [
    "sentiers",
    "passages",
    "troncons",
    "etatsSentiers",
    "etats",
  ]) {
    const liste = trajet[cle];
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sentierId) return o;
    }
  }
  return null;
}

function lireEtat(info: Record<string, unknown> | null): string {
  if (!info) return "";
  const brutInitial =
    info.etatAffiche ?? info.libelleEtat ?? info.etat ?? info.libelle;
  // Contrat : sentiers[].etat est un objet { etat, miseAJour, ... }.
  const brut =
    brutInitial !== null &&
    typeof brutInitial === "object" &&
    "etat" in brutInitial
      ? brutInitial.etat
      : brutInitial;
  const t = sansAccents(enTexte(brut ?? ""));
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert")) return "ouvert";
  return t;
}

function estDesactive(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  if (info.estDesactive === true || info.desactive === true) return true;
  const e = lireEtat(info);
  return e === "ferme" || e === "desactive";
}

function estRocheEcrite(conseille: Record<string, unknown> | null): boolean {
  if (!conseille) return false;
  const texte = sansAccents(texteAgrege(conseille));
  if (texte.includes("roche") && texte.includes("ecrite")) return true;
  if (texte.includes(sansAccents(ID_S7))) return true;
  const nom = enTexte(
    conseille.nom ?? conseille.parcoursNom ?? conseille.libelle ?? "",
  );
  return sansAccents(nom).includes("roche");
}

function aTrajetConseille(conseille: Record<string, unknown> | null): boolean {
  return conseille != null && Object.keys(conseille).length > 0;
}

async function obtenirRechercheEtConseille(client: ClientTest): Promise<{
  corps: unknown;
  choisi: Record<string, unknown> | null;
  conseille: Record<string, unknown> | null;
}> {
  const r = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteresRecherche()),
  });
  expect(r.statut).toBe(200);

  let corps = r.corps;
  const choisi = extraireTrajet(corps, [
    "trajetChoisi",
    "trajet",
    "itineraire",
  ]);
  let conseille = extraireTrajet(corps, [
    "trajetConseille",
    "conseille",
    "itineraireConseille",
  ]);

  // Second appel éventuel pour le trajet conseillé (revue CASE).
  const tc = await lireJson(client, "/api/trail/trajet-conseille", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteresRecherche()),
  });
  expect(tc.statut).toBeLessThan(400);
  const depuisAppel = extraireTrajet(tc.corps, [
    "trajetConseille",
    "conseille",
    "itineraire",
    "trajet",
  ]);
  if (depuisAppel && Object.keys(depuisAppel).length > 0) {
    conseille = depuisAppel;
    corps = { ...(corps as object), trajetConseille: conseille };
  } else if (
    tc.corps != null &&
    typeof tc.corps === "object" &&
    !Array.isArray(tc.corps) &&
    Object.keys(tc.corps).length > 0 &&
    !("message" in tc.corps && Object.keys(tc.corps).length === 1)
  ) {
    // Réponse dédiée sans enveloppe connue — conserver si non vide.
    const messageSeul =
      typeof (tc.corps as Record<string, unknown>).message === "string" &&
      Object.keys(tc.corps).length <= 2;
    if (!messageSeul && !conseille) {
      conseille = tc.corps as Record<string, unknown>;
    }
  }

  return { corps, choisi, conseille };
}

/**
 * Un essai : états → alerte → page → recherche → assertions.
 * Entre les essais, seul l'état reçu de S4 change (revue CASE).
 */
async function executerEssai(
  ctx: Contexte,
  clientAdmin: ClientTest,
  clientUser: ClientTest,
  etatS4: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
  attendu: {
    etatTrajet: "ouvert" | "ferme";
    desactive: boolean;
    trajetConseille: boolean;
  },
): Promise<void> {
  ctx.horloge.fixer(H_10);
  await appliquerEtats(ctx, etatS4);

  const alerteId = await creerAlerteEboulement(clientAdmin);

  // Page avant recherche — ne doit pas changer l'état (revue).
  const page = await lireJson(clientUser, `/api/sentiers/${ID_S4}`);
  expect(page.statut).toBe(200);
  expect(pageContientAlerte(page.corps, ALERTE_EBOULEMENT)).toBe(true);
  expect(await alerteEncoreEnBase(ctx.accesBdd, alerteId)).toBe(true);

  const { choisi, conseille } = await obtenirRechercheEtConseille(clientUser);
  expect(choisi, "trajet choisi").toBeTruthy();

  const infoS4 = infoSentier(choisi, ID_S4);
  expect(lireEtat(infoS4)).toBe(attendu.etatTrajet);
  expect(estDesactive(infoS4)).toBe(attendu.desactive);

  if (attendu.trajetConseille) {
    expect(aTrajetConseille(conseille)).toBe(true);
    expect(estRocheEcrite(conseille)).toBe(true);
  } else {
    expect(aTrajetConseille(conseille)).toBe(false);
  }

  // Alerte toujours en base après consultation et recherche (revue).
  expect(await alerteEncoreEnBase(ctx.accesBdd, alerteId)).toBe(true);
}

describe("CASE-TRAIL-48 — alerte sur la page sans désactivation", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_48_alerte_sur_la_page_sans_desactivation", async () => {
    // Essai 1 — S4 ouvert : alerte présente, pas de désactivation, 0 conseillé.
    contexte = await demarrerContexte();
    let clientAdmin = await creerEtConnecter(
      contexte.adresse,
      contexte.accesBdd,
      COMPTE_ADMIN,
      ROLE_ADMINISTRATEUR,
    );
    let clientUser = await creerEtConnecter(
      contexte.adresse,
      contexte.accesBdd,
      COMPTE_USER,
      ROLE_UTILISATEUR,
    );

    await executerEssai(
      contexte,
      clientAdmin,
      clientUser,
      ETAT_SENTIER_OUVERT,
      {
        etatTrajet: "ouvert",
        desactive: false,
        trajetConseille: false,
      },
    );

    await contexte.fermer();
    contexte = undefined;

    // Essai 2 — seules données rétablies ; seul l'état de S4 change → fermé.
    contexte = await demarrerContexte();
    clientAdmin = await creerEtConnecter(
      contexte.adresse,
      contexte.accesBdd,
      COMPTE_ADMIN,
      ROLE_ADMINISTRATEUR,
    );
    clientUser = await creerEtConnecter(
      contexte.adresse,
      contexte.accesBdd,
      COMPTE_USER,
      ROLE_UTILISATEUR,
    );

    await executerEssai(contexte, clientAdmin, clientUser, ETAT_SENTIER_FERME, {
      etatTrajet: "ferme",
      desactive: true,
      trajetConseille: true,
    });
  });
});
