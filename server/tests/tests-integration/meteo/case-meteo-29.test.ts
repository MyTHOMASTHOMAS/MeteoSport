/**
 * CASE-METEO-29 — Nouvel âge maximal appliqué à la lecture suivante
 * (SPEC-METEO-06 AC-5, cas limite 4 ; REQ-115, R-07 ; ADR-003 option C,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : `creerApplication` + `Horloge` fixe +
 * `SourceSimulee` + `db-test` (TZ=UTC) ; modification via
 * `PUT /api/admin/parametres` (SRV-CTL-012 / SRV-SVC-003), même app /
 * base / horloge ; collectes arrêtées après la 1ʳᵉ réception.
 *
 * Frontière : horloge qui avance → METEO-26 ; droits / mécanisme →
 * ARCH-16 ; refus âge nul → ARCH-17 ; pluies → METEO-21.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `creerServiceParametres` ← SRV-SVC-003
 *   `parameters.service.ts` (`signature-server-services.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Route admin paramètres ← SRV-CTL-012
 *   (`signature-server-controllers.md`)
 * - Routes météo / spot ← SRV-CTL-006, 007
 * - `ROLE_ADMINISTRATEUR` ← SHD-CST-003 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { creerServiceParametres } from "../../../src/services/config/parameters.service.js";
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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const INSTANT = `${JOUR}T10:00:00.000${FUSEAU}`;
const MAJ = `${JOUR}T05:00:00.000${FUSEAU}`;
const REC = `${JOUR}T05:05:00.000${FUSEAU}`;

const CLE_AGE_PREV = "age_max.previsions";
const CLE_AGE_MARINES = "age_max.marines";
const CHEMIN_ADMIN_PARAMETRES = "/api/admin/parametres";
const MOTIF = "ajustement âge maximal CASE-METEO-29";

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

const ID_ZONE = "cirque-de-mafate";
const NOM_ZONE = "Cirque de Mafate";
const ID_SPOT = uuidTest("meteo29-spot-temoin");
const NOM_SPOT = "Spot témoin";
const LAT = -21.07;
const LON = 55.42;

const TEMP_10H = 18;
const HOULE_M = 1.2;
const MARQUEUR_PREV = "prev-05h-meteo29";
const MARQUEUR_MAR = "mar-05h-meteo29";

/** Cinq étapes — Gherkin / Résultat attendu. */
const ETAPES = Object.freeze([
  Object.freeze({
    n: 1,
    agePrev: 6,
    ageMarines: 6,
    prev: "disponibles" as const,
    marines: "disponibles" as const,
  }),
  Object.freeze({
    n: 2,
    agePrev: 4,
    ageMarines: 6,
    prev: "perimees" as const,
    marines: "disponibles" as const,
  }),
  Object.freeze({
    n: 3,
    agePrev: 5,
    ageMarines: 6,
    prev: "disponibles" as const,
    marines: "disponibles" as const,
  }),
  Object.freeze({
    n: 4,
    agePrev: 5,
    ageMarines: 4,
    prev: "disponibles" as const,
    marines: "perimees" as const,
  }),
  Object.freeze({
    n: 5,
    agePrev: 6,
    ageMarines: 6,
    prev: "disponibles" as const,
    marines: "disponibles" as const,
  }),
]);

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo29@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.meteo29@exemple.re",
  motDePasse: "Mafate-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  mode: "repondre" | "arretee";
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  compteurAppels: number;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  arreterSansEchec: () => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  sources: { previsions: SourceSimulee; marines: SourceSimulee };
  serviceParametres: ReturnType<typeof creerServiceParametres>;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const e of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(e);
  }
  return Object.freeze(valeur);
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (v: string) => {
      courant = v;
    },
  };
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
          nom: NOM_ZONE,
          type: "secteur_altitude",
        }),
        geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [LON - 0.08, LAT - 0.08],
              [LON + 0.08, LAT - 0.08],
              [LON + 0.08, LAT + 0.08],
              [LON - 0.08, LAT + 0.08],
              [LON - 0.08, LAT - 0.08],
            ],
          ],
        },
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
    SESSION_SECRET: "secret-meteo29-valide-pour-tests",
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
    lireFichierTexte: () => Promise.resolve(JSON.stringify(fichier)),
    lireFichierJson: () => Promise.resolve(structuredClone(fichier)),
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function payloadPrevisions(): unknown {
  const heures = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: `${JOUR}T${String(h).padStart(2, "0")}:00:00.000${FUSEAU}`,
        temperatureC: h === 10 ? TEMP_10H : 16,
        marqueur: MARQUEUR_PREV,
      }),
    );
  }
  return gelerProfond({
    zoneId: ID_ZONE,
    nomZone: NOM_ZONE,
    marqueur: MARQUEUR_PREV,
    temperature10h: TEMP_10H,
    previsionsHoraires: heures,
  });
}

function payloadMarines(): unknown {
  return gelerProfond({
    spotId: ID_SPOT,
    houleM: HOULE_M,
    marqueur: MARQUEUR_MAR,
  });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "arretee",
    payload: null,
    dateMaj: "",
    dateReception: "",
    compteurAppels: 0,
    repondre(payload, dateMaj, dateReception) {
      source.mode = "repondre";
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    arreterSansEchec() {
      source.mode = "arretee";
    },
    etreEnPanne() {
      /* ce CASE n'utilise pas la panne */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter() {
      source.compteurAppels += 1;
      if (source.mode !== "repondre") {
        return Promise.resolve(
          Object.freeze({ ignore: true, motif: "collecte_arretee" }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: source.payload,
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'spot_peche', $2, $3::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_SPOT, NOM_SPOT, INSTANT],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position`,
    [ID_SPOT, LON, LAT],
  );
}

async function demarrerApplication(): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT);
  const previsions = creerSource("src-previsions-meteo29", "previsions");
  const marines = creerSource("src-marines-meteo29", "marines");

  previsions.repondre(payloadPrevisions(), MAJ, REC);
  marines.repondre(payloadMarines(), MAJ, REC);

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [previsions, marines],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      [CLE_AGE_PREV]: 6,
      [CLE_AGE_MARINES]: 6,
    }),
    catalogueSources: gelerProfond({
      [previsions.id]: {
        sourceGratuite: true,
        typesDonnees: ["previsions"],
      },
      [marines.id]: {
        sourceGratuite: true,
        typesDonnees: ["marines"],
      },
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
    serviceParametres?: ReturnType<typeof creerServiceParametres>;
    journaliseur?: unknown;
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const serviceParametres =
    dependances.serviceParametres ??
    creerServiceParametres({
      accesBdd: dependances.accesBdd,
      horloge,
      journaliseur: dependances.journaliseur as Parameters<
        typeof creerServiceParametres
      >[0]["journaliseur"],
    });

  const application = creerApplication({
    ...dependances,
    serviceParametres,
  } as unknown as Parameters<typeof creerApplication>[0]);
  const serveur = createServer(application);
  await new Promise<void>((r) => {
    serveur.listen(0, "127.0.0.1", () => r());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("collecte manquante (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge,
    sources: { previsions, marines },
    serviceParametres,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function creerCompte(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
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
}

async function connecter(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const r = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(r.status).toBe(200);
}

async function attribuerAdmin(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [ROLE_ADMINISTRATEUR, identifiant],
  );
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

/**
 * Modification via la fonction prévue (CASE-ARCH-16 / SRV-CTL-012),
 * pas une mutation directe en mémoire (revue CASE).
 */
async function modifierAge(
  clientAdmin: ClientTest,
  serviceParametres: ReturnType<typeof creerServiceParametres>,
  cle: string,
  heures: number,
): Promise<void> {
  const viaApi = await lireJson(clientAdmin, CHEMIN_ADMIN_PARAMETRES, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      cle,
      valeur: heures,
      motif: MOTIF,
    }),
  });

  if (viaApi.statut >= 200 && viaApi.statut < 300) {
    return;
  }

  // Repli service (même fonction prévue SRV-SVC-003) si la route
  // conditionnelle A-01 n'est pas encore exposée de la même façon.
  const svc = serviceParametres as unknown as {
    modifier?: (
      cle: string,
      valeur: unknown,
      meta?: unknown,
    ) => Promise<unknown>;
    mettreAJour?: (cle: string, valeur: unknown) => Promise<unknown>;
  };
  const fn = svc.modifier ?? svc.mettreAJour;
  if (typeof fn !== "function") {
    throw new Error("modification paramètres manquante (SRV-SVC-003)");
  }
  await fn.call(svc, cle, heures, {
    auteur: COMPTE_ADMIN.identifiant,
    motif: MOTIF,
  });
}

function chaine(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function chercherNoeuds(
  racine: unknown,
  predicat: (o: Record<string, unknown>) => boolean,
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const parcours = (n: unknown): void => {
    if (n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    if (predicat(o)) out.push(o);
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(racine);
  return out;
}

function extraireDate(corps: unknown): string | null {
  const noeuds = chercherNoeuds(corps, (o) => {
    return (
      typeof o.dateMiseAJour === "string" ||
      typeof o.miseAJour === "string" ||
      typeof o.dateProducteur === "string"
    );
  });
  for (const n of noeuds) {
    const d =
      chaine(n.dateMiseAJour) ||
      chaine(n.miseAJour) ||
      chaine(n.dateProducteur);
    if (d) return d;
  }
  return null;
}

function signalIndisponible(corps: unknown): boolean {
  const t = JSON.stringify(corps).toLowerCase();
  return (
    t.includes("indisponible") ||
    t.includes("perime") ||
    t.includes("périmé") ||
    t.includes('"disponible":false')
  );
}

function temperatureA10h(corps: unknown): number | null {
  let trouve: number | null = null;
  const parcours = (n: unknown): void => {
    if (trouve !== null || n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    if (typeof o.temperature10h === "number") {
      trouve = o.temperature10h;
      return;
    }
    const debut = chaine(o.debutIso ?? o.heure);
    if (debut.includes("10:00") || debut.includes("T10:")) {
      const t = o.temperatureC ?? o.temperature;
      if (typeof t === "number") trouve = t;
    }
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(corps);
  return trouve;
}

function houle(corps: unknown): number | null {
  const noeuds = chercherNoeuds(
    corps,
    (o) => typeof o.houleM === "number" || typeof o.houle === "number",
  );
  if (noeuds.length === 0) return null;
  const h = noeuds[0]!.houleM ?? noeuds[0]!.houle;
  return typeof h === "number" ? h : null;
}

function contientMarqueur(corps: unknown, marqueur: string): boolean {
  return JSON.stringify(corps).includes(marqueur);
}

type EtatLecture = {
  disponible: boolean;
  valeur: number | null;
  date: string | null;
  messageIndispo: boolean;
  marqueurPresent: boolean;
};

function lirePrevisions(corps: unknown): EtatLecture {
  const valeur = temperatureA10h(corps);
  const date = extraireDate(corps);
  const messageIndispo = signalIndisponible(corps);
  const marqueurPresent = contientMarqueur(corps, MARQUEUR_PREV);
  const disponible = valeur === TEMP_10H && !messageIndispo;
  return {
    disponible,
    valeur,
    date,
    messageIndispo,
    marqueurPresent,
  };
}

function lireMarines(corps: unknown): EtatLecture {
  const c = corps as {
    readonly dateMiseAJourMarines?: string | null;
    readonly previsions?: { readonly marines?: unknown };
  };
  const marinesNode = c?.previsions?.marines ?? corps;
  const valeur = houle(marinesNode);
  const date =
    (typeof c?.dateMiseAJourMarines === "string"
      ? c.dateMiseAJourMarines
      : null) ?? extraireDate(marinesNode);
  const messageIndispo = signalIndisponible(marinesNode);
  const marqueurPresent = contientMarqueur(marinesNode, MARQUEUR_MAR);
  const disponible = valeur === HOULE_M && !messageIndispo;
  return {
    disponible,
    valeur,
    date,
    messageIndispo,
    marqueurPresent,
  };
}

function assertDisponible(lecture: EtatLecture, libelle: string): void {
  expect(lecture.disponible, `${libelle} disponible`).toBe(true);
  expect(lecture.messageIndispo, `${libelle} sans message`).toBe(false);
  expect(lecture.date, `${libelle} date 05h00`).not.toBeNull();
  expect(
    lecture.date!.includes("05:00") || lecture.date!.includes("05h00"),
    `${libelle} date = 05h00`,
  ).toBe(true);
}

function assertPerimee(lecture: EtatLecture, libelle: string): void {
  expect(lecture.valeur, `${libelle} sans valeur`).toBeNull();
  expect(lecture.marqueurPresent, `${libelle} sans marqueur valeur`).toBe(
    false,
  );
  expect(lecture.messageIndispo, `${libelle} message`).toBe(true);
  expect(lecture.date, `${libelle} date 05h00 conservée`).not.toBeNull();
  expect(
    lecture.date!.includes("05:00") || lecture.date!.includes("05h00"),
    `${libelle} dernière date = 05h00`,
  ).toBe(true);
}

describe("CASE-METEO-29 — nouvel âge maximal à la lecture suivante", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_29_nouvel_age_maximal_a_la_lecture_suivante", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    ctx = await demarrerApplication();

    // Réception initiale par collecte normale (Données).
    await ctx.declencherCollecte();
    expect(ctx.sources.previsions.compteurAppels).toBeGreaterThan(0);
    expect(ctx.sources.marines.compteurAppels).toBeGreaterThan(0);

    // Collecte arrêtée sans échec ; plus aucun appel pendant les étapes.
    ctx.sources.previsions.arreterSansEchec();
    ctx.sources.marines.arreterSansEchec();
    const appelsApresInit = {
      prev: ctx.sources.previsions.compteurAppels,
      mar: ctx.sources.marines.compteurAppels,
    };

    const clientUser = creerClientTest(ctx.adresse);
    await creerCompte(clientUser, COMPTE_UTILISATEUR);
    await connecter(clientUser, COMPTE_UTILISATEUR);

    const clientAdmin = creerClientTest(ctx.adresse);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerAdmin(ctx.accesBdd, COMPTE_ADMIN.identifiant);
    await connecter(clientAdmin, COMPTE_ADMIN);

    let agePrevCourant = 6;
    let ageMarinesCourant = 6;

    for (const etape of ETAPES) {
      // Horloge inchangée pendant les 5 étapes (Gherkin).
      expect(ctx.horloge.maintenant().toISOString()).toBe(
        new Date(INSTANT).toISOString(),
      );

      // Étape 1 = réglages de départ, sans modification.
      if (etape.n > 1) {
        if (etape.agePrev !== agePrevCourant) {
          await modifierAge(
            clientAdmin,
            ctx.serviceParametres,
            CLE_AGE_PREV,
            etape.agePrev,
          );
          agePrevCourant = etape.agePrev;
        }
        if (etape.ageMarines !== ageMarinesCourant) {
          await modifierAge(
            clientAdmin,
            ctx.serviceParametres,
            CLE_AGE_MARINES,
            etape.ageMarines,
          );
          ageMarinesCourant = etape.ageMarines;
        }
      }

      // Consultation des deux informations (réponses normales).
      const prev = await lireJson(
        clientUser,
        `/api/meteo/zones/${ID_ZONE}/previsions`,
      );
      const spot = await lireJson(clientUser, `/api/spots/${ID_SPOT}`);

      expect(prev.statut).toBeLessThan(500);
      expect(prev.statut).not.toBe(401);
      expect(spot.statut).toBeLessThan(500);
      expect(spot.statut).not.toBe(401);

      const lecturePrev = lirePrevisions(prev.corps);
      const lectureMar = lireMarines(spot.corps);

      if (etape.prev === "disponibles") {
        assertDisponible(lecturePrev, `étape ${etape.n} prévisions`);
        expect(lecturePrev.valeur).toBe(TEMP_10H);
      } else {
        assertPerimee(lecturePrev, `étape ${etape.n} prévisions`);
      }

      if (etape.marines === "disponibles") {
        assertDisponible(lectureMar, `étape ${etape.n} marines`);
        expect(lectureMar.valeur).toBe(HOULE_M);
      } else {
        assertPerimee(lectureMar, `étape ${etape.n} marines`);
      }

      // Indépendance des deux âges : un changement n'affecte pas l'autre
      // au-delà du tableau attendu.
      if (etape.n === 2) {
        expect(lecturePrev.disponible).toBe(false);
        expect(lectureMar.disponible).toBe(true);
      }
      if (etape.n === 3) {
        // Limite 5 h incluse (âge = 5 h exactement).
        expect(lecturePrev.disponible).toBe(true);
      }
      if (etape.n === 4) {
        expect(lecturePrev.disponible).toBe(true);
        expect(lectureMar.disponible).toBe(false);
      }

      // Aucun appel source pendant les étapes.
      expect(
        ctx.sources.previsions.compteurAppels,
        `étape ${etape.n} 0 appel prévisions`,
      ).toBe(appelsApresInit.prev);
      expect(
        ctx.sources.marines.compteurAppels,
        `étape ${etape.n} 0 appel marines`,
      ).toBe(appelsApresInit.mar);
    }

    // Étape 5 : valeurs d'origine conservées (pas supprimées à l'étape 2/4).
    const prevFinal = await lireJson(
      clientUser,
      `/api/meteo/zones/${ID_ZONE}/previsions`,
    );
    const spotFinal = await lireJson(clientUser, `/api/spots/${ID_SPOT}`);
    expect(lirePrevisions(prevFinal.corps).valeur).toBe(TEMP_10H);
    expect(lireMarines(spotFinal.corps).valeur).toBe(HOULE_M);

    // Toujours la même horloge, pas de redémarrage (même ctx).
    expect(ctx.horloge.maintenant().toISOString()).toBe(
      new Date(INSTANT).toISOString(),
    );
    expect(ctx.sources.previsions.compteurAppels).toBe(appelsApresInit.prev);
    expect(ctx.sources.marines.compteurAppels).toBe(appelsApresInit.mar);
  });
});
