/**
 * CASE-METEO-22 — Historique des pluies absent des réponses aux écrans
 * (SPEC-METEO-05 AC-4, R-10, CDC §6 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14, 18) : `creerApplication` +
 * registre `SRV-RTE-010` + `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC).
 * Historique utilisé (règle / clarté) mais jamais exposé.
 *
 * Frontière : enregistrement/cumul → METEO-19/20 ; règles → TRAIL-20 ;
 * verdict → CALC-26 ; clarté → PECHE-02 ; droits → AUTH-11 / ADMIN-01 ;
 * journaux hors scope.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 `app.js` (`signature-server-src.md`)
 * - `registreRoutes` ← SRV-RTE-010 `route-registry.routes.js`
 * - `Horloge` / `SourceExterne` / `DefinitionRoute`
 *   ← SRV-TYP-001, 008, 015 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  NIVEAU_ACCES_ADMINISTRATEUR,
  NIVEAU_ACCES_PUBLIC,
  NIVEAU_ACCES_UTILISATEUR,
  ROLE_ADMINISTRATEUR,
} from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Vue d'inspection permissive de `DefinitionRoute` : variantes de noms de champs tolérées par le CASE. */
type DefinitionRouteInspecte = DefinitionRoute & {
  readonly path?: unknown;
};

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_13 = "2027-01-13";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";
const INSTANT_ISO = `${JOUR_15}T08:00:00.000${FUSEAU}`;
const AGE_MAX_HEURES = 6;
const DUREE_CUMUL_H = 48;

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

const ID_ZONE = "Z1";
const ID_SOURCE = "src-previsions-meteo22";
const ID_SENTIER = uuidTest("meteo22-sentier-panel-z1");
const NOM_SENTIER = "S-panel-z1";
const ID_SPOT = uuidTest("meteo22-spot-z1");
const ID_J_DEPART = uuidTest("meteo22-j-a");
const ID_J_ARRIVEE = uuidTest("meteo22-j-b");
const ID_PARCOURS_PILOTE = uuidTest("meteo22-parcours-pilote");
const ID_CRITERE = uuidTest("meteo22-critere-pluie");
const ID_ALERTE = uuidTest("meteo22-alerte");

/** Pluies reconnaissables — Gherkin / Données. */
const PLUIE_A = 71.37;
const PLUIE_B = 83.67;
const PLUIE_C = 64.29;
const CUMUL_AB = 155.04;
const CUMUL_AC = 135.66;
const CUMUL_BC = 147.96;
const CUMUL_48H = 219.33;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo22@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.meteo22@exemple.re",
  motDePasse: "Mafate-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = SourceExterne & {
  readonly id: string;
  payload: unknown;
  dateMaj: string;
  repondre: (payload: unknown, dateMaj: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type DemandeRoute = {
  readonly corps?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** Compte à utiliser ; défaut selon niveauAcces. */
  readonly compte?: "utilisateur" | "admin" | "anonyme" | "jetable";
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  source: SourceSimulee;
  dependances: Record<string, unknown>;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function creneauLocal(jour: string, heure: number): string {
  return `${jour}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (iso: string) => {
      courant = iso;
    },
  };
}

function cleRoute(methode: string, chemin: string): string {
  return `${methode.toUpperCase()} ${chemin}`;
}

/** Variantes numériques recherchées — Données (point, virgule, 1 décimale). */
function variantesNombre(n: number): string[] {
  const point = String(n);
  const virgule = point.replace(".", ",");
  const arrondi1 = (Math.round(n * 10) / 10).toFixed(1);
  const arrondi1Virgule = arrondi1.replace(".", ",");
  return Object.freeze([point, virgule, arrondi1, arrondi1Virgule]) as string[];
}

const VALEURS_RECHERCHEES: readonly string[] = Object.freeze([
  ...variantesNombre(PLUIE_A),
  ...variantesNombre(PLUIE_B),
  ...variantesNombre(PLUIE_C),
  ...variantesNombre(CUMUL_AB),
  ...variantesNombre(CUMUL_AC),
  ...variantesNombre(CUMUL_BC),
  ...variantesNombre(CUMUL_48H),
]);

/** Formats date 13/01/2027 — Revue (FR + ISO, après conversion Réunion). */
const DATES_13_JANVIER: readonly string[] = Object.freeze([
  "13/01/2027",
  "13-01-2027",
  "2027-01-13",
  "2027-01-13T",
  "13 janvier 2027",
  "13/1/2027",
]);

function creerSourceSimulee(): SourceSimulee {
  const source: SourceSimulee = {
    id: ID_SOURCE,
    typeDonnee: "previsions",
    payload: null,
    dateMaj: INSTANT_ISO,
    repondre(payload, dateMaj) {
      source.payload = payload;
      source.dateMaj = dateMaj;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const payload = source.payload as Record<string, unknown> | null;
      const parZone =
        payload && typeof payload === "object" ? payload[zoneId] : undefined;
      if (parZone === undefined || parZone === null) {
        return Promise.reject(
          Object.assign(new Error(`zone ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: INSTANT_ISO,
          natureDate: "producteur",
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: parZone,
          }),
        }),
      );
    },
  };
  return source;
}

/** Prévisions affichées 15/01 08h → 17/01 23h, 1 mm/h — Données (sans 13/01). */
function previsionsAffichees(): readonly Record<string, unknown>[] {
  const heures: Record<string, unknown>[] = [];
  const jours = [JOUR_15, JOUR_16, JOUR_17] as const;
  for (const jour of jours) {
    const hDebut = jour === JOUR_15 ? 8 : 0;
    const hFin = jour === JOUR_17 ? 23 : 23;
    for (let h = hDebut; h <= hFin; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: creneauLocal(jour, h),
          pluieMm: 1,
          temperatureC: 22,
          ventMoyenKmh: 12,
          rafalesKmh: 20,
          ensoleillement: h,
        }),
      );
    }
  }
  return Object.freeze(heures);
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

  await accesBdd.query(
    `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
     VALUES (
       $1, $2, 'commune',
       ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.20 -21.20, 55.50 -21.20, 55.50 -21.00, 55.20 -21.00, 55.20 -21.20)))'), 4326),
       NULL, NULL
     )
     ON CONFLICT (zone_id) DO UPDATE SET
       nom = EXCLUDED.nom,
       type_zone = EXCLUDED.type_zone,
       emprise = EXCLUDED.emprise`,
    [ID_ZONE, ID_ZONE],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint(55.3, -21.1, 100), 4326)),
       ($2, ST_SetSRID(ST_MakePoint(55.4, -21.1, 100), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_DEPART, ID_J_ARRIVEE],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $5::timestamptz),
       ($3, 'spot_peche', $4, $5::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_SENTIER, NOM_SENTIER, ID_SPOT, "Spot Z1", INSTANT_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       2000, 50, 50
     )
     ON CONFLICT (id) DO UPDATE SET trace = EXCLUDED.trace`,
    [
      ID_SENTIER,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [55.3, -21.1, 100],
          [55.4, -21.1, 100],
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
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Parcours pilote METEO-22')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );

  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_PARCOURS_PILOTE, ID_SENTIER],
  );

  // Règle « pluies récentes » validée, seuil 50 mm / 48 h — Données.
  await accesBdd.query(
    `INSERT INTO critere_securite (
       id, sentier_id, sensibilite, condition, zone_id, valide_recette
     ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
     ON CONFLICT (id) DO UPDATE SET
       condition = EXCLUDED.condition,
       zone_id = EXCLUDED.zone_id,
       valide_recette = EXCLUDED.valide_recette`,
    [
      ID_CRITERE,
      ID_SENTIER,
      "pluie",
      JSON.stringify({
        identifiant: "pluies-recentes",
        libelle: "pluies récentes",
        donnee: "pluie",
        agregat: "cumul",
        operateur: ">",
        seuil: 50,
        periodeHeures: DUREE_CUMUL_H,
      }),
      ID_ZONE,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint(55.35, -21.1, 0), 4326), NULL, $2)
     ON CONFLICT (id) DO UPDATE SET secteur_pluie_zone_id = EXCLUDED.secteur_pluie_zone_id`,
    [ID_SPOT, ID_ZONE],
  );
}

/**
 * Historique 48 h terminées (13/01 08h → 15/01 07h) — Gherkin.
 * Pluies reconnaissables + 0 mm ailleurs ; MAJ = début ; âge max 6 h.
 */
async function preparerHistoriquePluies(accesBdd: AccesBdd): Promise<void> {
  const pluiesSpeciales = new Map<string, number>([
    [`${JOUR_13}|12`, PLUIE_A],
    [`${JOUR_13}|13`, PLUIE_B],
    [`${JOUR_15}|3`, PLUIE_C],
  ]);

  let jour = JOUR_13;
  let heure = 8;
  while (!(jour === JOUR_15 && heure === 8)) {
    const cle = `${jour}|${heure}`;
    const pluieMm = pluiesSpeciales.get(cle) ?? 0;
    const debutIso = creneauLocal(jour, heure);
    await accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, $3, $4, $5::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE SET
         hauteur = EXCLUDED.hauteur,
         source = EXCLUDED.source,
         maj_le = EXCLUDED.maj_le`,
      [ID_ZONE, debutIso, pluieMm, ID_SOURCE, debutIso],
    );
    heure += 1;
    if (heure >= 24) {
      heure = 0;
      jour = jour === JOUR_13 ? JOUR_14 : JOUR_15;
    }
  }
}

async function demarrerApplication(): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT_ISO);
  const source = creerSourceSimulee();

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageRectangles([
      { identifiant: ID_ZONE, emprise: [55.2, -21.2, 55.5, -21.0] },
    ]),
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "pluies.duree_conservation": 72,
      "clarte.seuil_mauvaise_mm": 30,
      "clarte.periode_heures": DUREE_CUMUL_H,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as Record<string, unknown> & {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  };

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);
  await preparerHistoriquePluies(dependances.accesBdd);

  source.repondre(
    gelerProfond({ [ID_ZONE]: previsionsAffichees() }),
    INSTANT_ISO,
  );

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
      return;
    }
    if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
      return;
    }
    throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    source,
    dependances,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function lireJson(
  client: ClientTest,
  chemin: string,
  init?: RequestInit,
): Promise<{
  statut: number;
  texte: string;
  corps: unknown;
  headers: Headers;
}> {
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
  return {
    statut: reponse.status,
    texte,
    corps,
    headers: reponse.headers,
  };
}

async function inscrireEtConnecter(
  adresse: string,
  compte: { identifiant: string; motDePasse: string },
  options: { admin?: boolean; accesBdd?: AccesBdd } = {},
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await lireJson(client, "/api/auth/inscription", {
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
  expect(inscription.statut).toBeLessThan(500);

  if (options.admin && options.accesBdd) {
    await options.accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $2 FROM compte WHERE lower(email) = lower($1)
       ON CONFLICT DO NOTHING`,
      [compte.identifiant, ROLE_ADMINISTRATEUR],
    );
  }

  const connexion = await lireJson(client, "/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(connexion.statut).toBe(200);
  return client;
}

function serialiserReponse(
  texte: string,
  corps: unknown,
  headers: Headers,
): string {
  const parts: string[] = [texte];
  headers.forEach((valeur, cle) => {
    parts.push(`${cle}: ${valeur}`);
  });
  if (corps !== null && typeof corps === "object") {
    parts.push(JSON.stringify(corps));
  }
  return parts.join("\n");
}

function contientMotif(haystack: string, motif: string): boolean {
  return haystack.toLowerCase().includes(motif.toLowerCase());
}

function reponseContientValeursInterdites(
  texte: string,
  corps: unknown,
  headers: Headers,
): { trouve: boolean; motif?: string } {
  const blob = serialiserReponse(texte, corps, headers);
  for (const v of VALEURS_RECHERCHEES) {
    if (contientMotif(blob, v)) {
      return { trouve: true, motif: v };
    }
  }
  for (const d of DATES_13_JANVIER) {
    if (contientMotif(blob, d)) {
      return { trouve: true, motif: d };
    }
  }
  // Liste de pluies passées / historique
  if (
    /historique[_ ]?pluie|pluies[_ ]passees|rain[_ ]history|cumul[_ ]pluie/i.test(
      blob,
    )
  ) {
    return { trouve: true, motif: "historique/pluies passées" };
  }
  return { trouve: false };
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function texteContient(valeur: unknown, motif: RegExp): boolean {
  const textes: string[] = [];
  const visiter = (v: unknown): void => {
    if (typeof v === "string") textes.push(v);
    else if (Array.isArray(v)) for (const e of v) visiter(e);
    else if (v !== null && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) visiter(x);
    }
  };
  visiter(valeur);
  return textes.some((t) => motif.test(t));
}

function reglePluiesSignaleeSansValeur(corps: unknown): boolean {
  if (!texteContient(corps, /pluies?\s*r[ée]centes/i)) return false;
  const interdit = reponseContientValeursInterdites(
    typeof corps === "string" ? corps : JSON.stringify(corps ?? {}),
    corps,
    new Headers(),
  );
  return !interdit.trouve;
}

function clarteMauvaiseSansPluie(corps: unknown): boolean {
  const o = commeObjet(corps);
  const blob = JSON.stringify(corps ?? {});
  const aMauvaise =
    /mauvaise/i.test(blob) ||
    (o !== null &&
      enTexte(
        o.clarte ??
          o.clarteEau ??
          (o.estimation as { clarte?: unknown } | undefined)?.clarte ??
          "",
      )
        .toLowerCase()
        .includes("mauvais"));
  const aEstimation = /estimation/i.test(blob);
  const interdit = reponseContientValeursInterdites(blob, corps, new Headers());
  return aMauvaise && aEstimation && !interdit.trouve;
}

/**
 * Une demande valide par route du registre — Revue.
 * Une route ajoutée sans entrée ici fait échouer le test.
 */
function catalogueDemandesValides(): Map<string, DemandeRoute> {
  const m = new Map<string, DemandeRoute>();
  const u = (corps?: unknown): DemandeRoute =>
    Object.freeze({ compte: "utilisateur" as const, corps });
  const a = (corps?: unknown): DemandeRoute =>
    Object.freeze({ compte: "admin" as const, corps });
  const p = (corps?: unknown): DemandeRoute =>
    Object.freeze({ compte: "anonyme" as const, corps });

  m.set(cleRoute("GET", "/api/session"), p());
  m.set(cleRoute("GET", "/api/sante"), p());
  m.set(
    cleRoute("POST", "/api/auth/inscription"),
    Object.freeze({
      compte: "anonyme" as const,
      corps: Object.freeze({
        identifiant: `inscrit.meteo22.${Date.now()}@exemple.re`,
        motDePasse: "Sentier-2027",
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: Object.freeze(["trail", "peche"]),
      }),
    }),
  );
  m.set(
    cleRoute("POST", "/api/auth/connexion"),
    p(
      Object.freeze({
        identifiant: COMPTE_UTILISATEUR.identifiant,
        motDePasse: COMPTE_UTILISATEUR.motDePasse,
      }),
    ),
  );
  m.set(cleRoute("POST", "/api/auth/deconnexion"), u());
  m.set(
    cleRoute("POST", "/api/auth/reinitialisation"),
    p(Object.freeze({ identifiant: COMPTE_UTILISATEUR.identifiant })),
  );
  m.set(
    cleRoute("POST", "/api/auth/reinitialisation/confirmation"),
    p(
      Object.freeze({
        jeton: "jeton-test-meteo22",
        motDePasse: "Nouveau-2027",
      }),
    ),
  );
  m.set(cleRoute("GET", "/api/moi/profil"), u());
  m.set(
    cleRoute("PUT", "/api/moi/profil"),
    u(Object.freeze({ vma: 12, poidsKg: 70, tailleCm: 175, ageAns: 30 })),
  );
  m.set(
    cleRoute("PUT", "/api/moi/classement"),
    u(Object.freeze({ classementSports: Object.freeze(["peche", "trail"]) })),
  );
  m.set(cleRoute("GET", "/api/moi/consentement"), u());
  m.set(
    cleRoute("PUT", "/api/moi/consentement"),
    u(Object.freeze({ consentement: true })),
  );
  m.set(cleRoute("DELETE", "/api/moi/consentement"), u());
  m.set(cleRoute("GET", "/api/moi/export"), u());
  m.set(
    cleRoute("PUT", "/api/moi/mot-de-passe"),
    u(
      Object.freeze({
        motDePasseActuel: COMPTE_UTILISATEUR.motDePasse,
        nouveauMotDePasse: COMPTE_UTILISATEUR.motDePasse,
      }),
    ),
  );
  m.set(
    cleRoute("POST", "/api/moi/suppression"),
    Object.freeze({
      compte: "jetable" as const,
      corps: Object.freeze({ motDePasse: "Sentier-2027" }),
    }),
  );
  m.set(
    cleRoute("POST", "/api/trail/recherche"),
    u(
      Object.freeze({
        departId: ID_J_DEPART,
        arriveeId: ID_J_ARRIVEE,
        heureDepart: INSTANT_ISO,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    ),
  );
  m.set(
    cleRoute("POST", "/api/trail/suggestion"),
    u(
      Object.freeze({
        mode: "distance",
        distanceKm: 8,
        heureDepart: INSTANT_ISO,
      }),
    ),
  );
  m.set(
    cleRoute("POST", "/api/trail/ajustement"),
    u(
      Object.freeze({
        sentierRetireId: ID_SENTIER,
        heureDepart: INSTANT_ISO,
      }),
    ),
  );
  m.set(
    cleRoute("POST", "/api/trail/trajet-conseille"),
    u(Object.freeze({ heureDepart: INSTANT_ISO })),
  );
  m.set(cleRoute("GET", `/api/sentiers/:id`), u());
  m.set(cleRoute("GET", `/api/meteo/zones/:id/previsions`), u());
  m.set(
    cleRoute("POST", "/api/peche/recommandation"),
    u(
      Object.freeze({
        debutIso: INSTANT_ISO,
        finIso: `${JOUR_15}T12:00:00.000${FUSEAU}`,
        position: Object.freeze({ latitude: -21.1, longitude: 55.35 }),
        rayonKm: 20,
      }),
    ),
  );
  m.set(cleRoute("GET", `/api/spots/:id`), u());
  m.set(
    cleRoute("POST", "/api/comparateur"),
    u(
      Object.freeze({
        debutIso: INSTANT_ISO,
        finIso: `${JOUR_15}T12:00:00.000${FUSEAU}`,
      }),
    ),
  );
  m.set(
    cleRoute("POST", "/api/gpx/validation"),
    u(Object.freeze({ confirmerEcarts: true })),
  );
  m.set(cleRoute("GET", "/api/gpx/telechargement"), u());
  m.set(
    cleRoute("PUT", "/api/admin/sentiers/:id/forcage"),
    a(
      Object.freeze({
        etat: "ouvert",
        motif: "test-meteo22",
        echeanceIso: `${JOUR_15}T18:00:00.000${FUSEAU}`,
      }),
    ),
  );
  m.set(cleRoute("DELETE", "/api/admin/sentiers/:id/forcage"), a());
  m.set(cleRoute("GET", "/api/admin/alertes"), a());
  m.set(
    cleRoute("POST", "/api/admin/alertes"),
    a(
      Object.freeze({
        message: "alerte-test-meteo22",
        debutIso: INSTANT_ISO,
        finIso: `${JOUR_15}T18:00:00.000${FUSEAU}`,
        sentierIds: Object.freeze([ID_SENTIER]),
      }),
    ),
  );
  m.set(
    cleRoute("PUT", "/api/admin/alertes/:id"),
    a(Object.freeze({ message: "alerte-modifiee-meteo22" })),
  );
  m.set(cleRoute("DELETE", "/api/admin/alertes/:id"), a());
  m.set(cleRoute("GET", "/api/admin/parametres"), a());
  m.set(
    cleRoute("PUT", "/api/admin/parametres"),
    a(
      Object.freeze({
        cle: "age_max.previsions",
        valeur: AGE_MAX_HEURES,
        motif: "test-meteo22",
      }),
    ),
  );
  m.set(cleRoute("GET", "/api/reglages-affichage"), u());

  return m;
}

function materialiserChemin(chemin: string): string {
  if (chemin.includes("/spots/")) {
    return chemin.replace(/:id\b/g, ID_SPOT);
  }
  if (chemin.includes("/zones/")) {
    return chemin.replace(/:id\b/g, ID_ZONE);
  }
  if (chemin.includes("/alertes/")) {
    return chemin.replace(/:id\b/g, ID_ALERTE);
  }
  if (chemin.includes("/sentiers/")) {
    return chemin.replace(/:id\b/g, ID_SENTIER);
  }
  return chemin.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, ID_SENTIER);
}

function routeLitHistoriqueOuCumul(route: DefinitionRouteInspecte): boolean {
  const chemin = String(route.chemin ?? route.path ?? "").toLowerCase();
  const desc = String(route.description ?? "").toLowerCase();
  return (
    /historique.*pluie|pluie.*historique|cumul.*pluie|pluie.*cumul|rain[-_ ]history/.test(
      chemin,
    ) || /historique.*pluie|cumul.*pluie|rain[-_ ]history/.test(desc)
  );
}

describe("CASE-METEO-22 — historique des pluies jamais exposé", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_22_historique_des_pluies_jamais_expose", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // Auto-contrôle de la recherche — Revue (trouve pluies/dates dans un faux corps).
    const fauxCorps = {
      note: `Pluie ${PLUIE_A} mm le 13/01/2027, cumul ${CUMUL_48H}`,
    };
    const auto = reponseContientValeursInterdites(
      JSON.stringify(fauxCorps),
      fauxCorps,
      new Headers({ "x-test": String(PLUIE_B) }),
    );
    expect(auto.trouve, "la recherche doit détecter les pluies/dates").toBe(
      true,
    );

    ctx = await demarrerApplication();
    await ctx.declencherCollecte();

    const clientUser = await inscrireEtConnecter(
      ctx.adresse,
      COMPTE_UTILISATEUR,
    );
    const clientAdmin = await inscrireEtConnecter(ctx.adresse, COMPTE_ADMIN, {
      admin: true,
      accesBdd: ctx.accesBdd,
    });

    // --- L'historique est utilisé (sans exposer les valeurs) ---
    const recherche = await lireJson(clientUser, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departId: ID_J_DEPART,
        arriveeId: ID_J_ARRIVEE,
        heureDepart: INSTANT_ISO,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    });
    expect(recherche.statut).toBeLessThan(500);
    expect(recherche.statut).not.toBe(401);
    expect(
      reglePluiesSignaleeSansValeur(recherche.corps),
      "règle pluies récentes signalée sans valeur",
    ).toBe(true);

    const recommandation = await lireJson(
      clientUser,
      "/api/peche/recommandation",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          debutIso: INSTANT_ISO,
          finIso: `${JOUR_15}T12:00:00.000${FUSEAU}`,
          position: { latitude: -21.1, longitude: 55.35 },
          rayonKm: 20,
        }),
      },
    );
    expect(recommandation.statut).toBeLessThan(500);
    expect(recommandation.statut).not.toBe(401);
    expect(
      clarteMauvaiseSansPluie(recommandation.corps),
      "clarté mauvaise en estimation sans valeur de pluie",
    ).toBe(true);

    // --- Aucune route ne lit l'historique / un cumul ---
    const registre = registreRoutes;
    expect(registre.length).toBeGreaterThan(0);
    const routesHistorique = registre.filter(routeLitHistoriqueOuCumul);
    expect(
      routesHistorique,
      "0 route pour lire l'historique ou un cumul",
    ).toEqual([]);

    // --- Chaque route : demande valide + succès + aucune valeur interdite ---
    const demandes = catalogueDemandesValides();
    for (const route of registre) {
      const methode = String(
        route.methode ?? (route as { readonly method?: unknown }).method ?? "",
      ).toUpperCase();
      const cheminModele = String(
        route.chemin ?? (route as { readonly path?: unknown }).path ?? "",
      );
      const cle = cleRoute(methode, cheminModele);
      const demande = demandes.get(cle);
      expect(
        demande,
        `demande valide manquante pour ${cle} (nouvelle route ?)`,
      ).toBeDefined();

      const chemin = materialiserChemin(cheminModele);
      let client: ClientTest;
      if (demande!.compte === "admin") {
        client = clientAdmin;
      } else if (demande!.compte === "anonyme") {
        client = creerClientTest(ctx.adresse);
      } else if (demande!.compte === "jetable") {
        const idJetable = `jetable.${Date.now()}@exemple.re`;
        client = await inscrireEtConnecter(ctx.adresse, {
          identifiant: idJetable,
          motDePasse: "Sentier-2027",
        });
      } else {
        client = clientUser;
      }

      // Après déconnexion éventuelle, reconnecter l'utilisateur.
      if (
        cle === cleRoute("POST", "/api/auth/deconnexion") ||
        cle === cleRoute("POST", "/api/auth/connexion")
      ) {
        // ok
      }

      const init: RequestInit = { method: methode };
      const headers: Record<string, string> = {
        ...(demande!.headers ?? {}),
      };
      if (demande!.corps !== undefined) {
        headers["content-type"] = "application/json";
        init.body = JSON.stringify(demande!.corps);
      }
      init.headers = headers;

      const reponse = await lireJson(client, chemin, init);

      // Demande réussie (pas 401/403/5xx) — Gherkin.
      expect(reponse.statut, `${cle} réussit`).toBeGreaterThanOrEqual(200);
      expect(reponse.statut, `${cle} réussit`).toBeLessThan(500);
      if (
        demande!.compte === "utilisateur" ||
        demande!.compte === "admin" ||
        demande!.compte === "jetable"
      ) {
        expect(reponse.statut, `${cle} pas 401`).not.toBe(401);
        expect(reponse.statut, `${cle} pas 403`).not.toBe(403);
      }

      const fuite = reponseContientValeursInterdites(
        reponse.texte,
        reponse.corps,
        reponse.headers,
      );
      expect(
        fuite.trouve,
        `${cle} ne doit pas contenir ${fuite.motif ?? "valeur interdite"}`,
      ).toBe(false);

      // Reconnecter l'utilisateur après déconnexion.
      if (cle === cleRoute("POST", "/api/auth/deconnexion")) {
        const reconnexion = await lireJson(clientUser, "/api/auth/connexion", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            identifiant: COMPTE_UTILISATEUR.identifiant,
            motDePasse: COMPTE_UTILISATEUR.motDePasse,
          }),
        });
        expect(reconnexion.statut).toBe(200);
      }
    }

    // Cohérence catalogue ↔ registre (toute entrée catalogue hors registre = oubli inverse OK ;
    // toute route registre sans entrée = déjà assertée ci-dessus).
    for (const cle of demandes.keys()) {
      const presente = registre.some((r) => {
        const m = String(
          r.methode ?? (r as { readonly method?: unknown }).method ?? "",
        ).toUpperCase();
        const c = String(
          r.chemin ?? (r as { readonly path?: unknown }).path ?? "",
        );
        return cleRoute(m, c) === cle;
      });
      expect(presente, `entrée catalogue orpheline ${cle}`).toBe(true);
    }

    // Niveaux d'accès du registre couverts (public / utilisateur / admin).
    const niveaux = new Set(
      registre.map(
        (r) =>
          r.niveauAcces ??
          (r as { readonly accessLevel?: unknown }).accessLevel,
      ),
    );
    expect(niveaux.has(NIVEAU_ACCES_PUBLIC)).toBe(true);
    expect(niveaux.has(NIVEAU_ACCES_UTILISATEUR)).toBe(true);
    expect(niveaux.has(NIVEAU_ACCES_ADMINISTRATEUR)).toBe(true);
  });
});
