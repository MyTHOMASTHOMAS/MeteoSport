/**
 * CASE-METEO-15 — Nouveau jour après minuit au rechargement
 * (SPEC-METEO-03 AC-5, cas limite 4 ; REQ-031, R-18 ;
 * ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` pilotable + `SourceSimulee` + `db-test` (TZ=UTC) ;
 * même app/session pour 5 consultations ; jour = La Réunion, pas UTC.
 *
 * Frontière : contenu vues → METEO-11 ; manquantes → METEO-13 ;
 * heures passées → METEO-14 ; passage minuit → METEO-16 ;
 * collecte planifiée → METEO-05 ; auto-refresh hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 `app.js` (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - `GET /api/meteo/zones/:id/previsions` ← SRV-CTL-006
 *   (`signature-server-controllers.md`)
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
const FUSEAU = "+04:00";
const AGE_MAX_HEURES = 6;
const ID_ZONE = "Z1";
const ID_SOURCE = "src-previsions-meteo15";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo15@exemple.re",
  motDePasse: "Sentier-2027",
});

/** Températures constantes par jour — Gherkin. */
const PREMIERE = Object.freeze({
  majIso: `2027-01-15T23:00:00.000${FUSEAU}`,
  receptionIso: `2027-01-15T23:10:00.000${FUSEAU}`,
  jours: Object.freeze({
    "2027-01-15": 25,
    "2027-01-16": 26,
    "2027-01-17": 27,
  }),
});

const SECONDE = Object.freeze({
  majIso: `2027-01-16T00:00:00.000${FUSEAU}`,
  receptionIso: `2027-01-16T00:05:00.000${FUSEAU}`,
  jours: Object.freeze({
    "2027-01-16": 21,
    "2027-01-17": 22,
    "2027-01-18": 23,
  }),
});

type AttenteJour = {
  readonly date: string;
  readonly temperatureC: number | "indisponible";
};

type Consultation = {
  readonly instant: string;
  readonly jours: readonly AttenteJour[];
  /** Après minuit : aucune heure du 15/01. */
  readonly sans15janvier: boolean;
  /** 18/01 partiel (consultation 00h00). */
  readonly synthese18Partielle?: boolean;
};

const CONSULTATIONS: readonly Consultation[] = Object.freeze([
  Object.freeze({
    instant: `2027-01-15T23:59:00.000${FUSEAU}`,
    sans15janvier: false,
    jours: Object.freeze([
      Object.freeze({ date: "2027-01-15", temperatureC: 25 }),
      Object.freeze({ date: "2027-01-16", temperatureC: 26 }),
      Object.freeze({ date: "2027-01-17", temperatureC: 27 }),
    ]),
  }),
  Object.freeze({
    instant: `2027-01-16T00:00:00.000${FUSEAU}`,
    sans15janvier: true,
    synthese18Partielle: true,
    jours: Object.freeze([
      Object.freeze({ date: "2027-01-16", temperatureC: 26 }),
      Object.freeze({ date: "2027-01-17", temperatureC: 27 }),
      Object.freeze({
        date: "2027-01-18",
        temperatureC: "indisponible" as const,
      }),
    ]),
  }),
  Object.freeze({
    instant: `2027-01-16T00:06:00.000${FUSEAU}`,
    sans15janvier: true,
    jours: Object.freeze([
      Object.freeze({ date: "2027-01-16", temperatureC: 21 }),
      Object.freeze({ date: "2027-01-17", temperatureC: 22 }),
      Object.freeze({ date: "2027-01-18", temperatureC: 23 }),
    ]),
  }),
  Object.freeze({
    instant: `2027-01-16T03:59:00.000${FUSEAU}`,
    sans15janvier: true,
    jours: Object.freeze([
      Object.freeze({ date: "2027-01-16", temperatureC: 21 }),
      Object.freeze({ date: "2027-01-17", temperatureC: 22 }),
      Object.freeze({ date: "2027-01-18", temperatureC: 23 }),
    ]),
  }),
  Object.freeze({
    instant: `2027-01-16T04:00:00.000${FUSEAU}`,
    sans15janvier: true,
    jours: Object.freeze([
      Object.freeze({ date: "2027-01-16", temperatureC: 21 }),
      Object.freeze({ date: "2027-01-17", temperatureC: 22 }),
      Object.freeze({ date: "2027-01-18", temperatureC: 23 }),
    ]),
  }),
]);

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureCollection = {
  readonly type: "FeatureCollection";
  readonly features: readonly unknown[];
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: string;
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  horloge: HorlogePilotable;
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

function debutCreneau(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${jour}T${hh}:00:00.000${FUSEAU}`;
}

function previsionsHoraires(
  tempsParJour: Readonly<Record<string, number>>,
): readonly Record<string, unknown>[] {
  const heures: Record<string, unknown>[] = [];
  for (const [jour, temperatureC] of Object.entries(tempsParJour)) {
    for (let h = 0; h < 24; h += 1) {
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

function decoupageZ1(): FeatureCollection {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      Object.freeze({
        type: "Feature" as const,
        id: ID_ZONE,
        properties: Object.freeze({
          identifiant: ID_ZONE,
          nom: ID_ZONE,
          type: "commune",
        }),
        geometry: Object.freeze({
          type: "Polygon" as const,
          coordinates: [
            [
              [55.4, -21.1],
              [55.5, -21.1],
              [55.5, -21.0],
              [55.4, -21.0],
              [55.4, -21.1],
            ],
          ],
        }) as unknown as PolygoneGeoJson,
      }),
    ],
  });
}

function creerLecteur(fichier: FeatureCollection): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo15-valide-pour-tests",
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
    payload: null,
    dateMaj: PREMIERE.majIso,
    dateReception: PREMIERE.receptionIso,
    repondre(payload, dateMaj, dateReception) {
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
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
          Object.assign(new Error(`zone inconnue ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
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

async function demarrerApplication(): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(PREMIERE.receptionIso);
  const source = creerSourceSimulee();
  const lecteur = creerLecteur(decoupageZ1());

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: decoupageZ1(),
    registreSources: [source],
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
    horloge,
    source,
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
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin);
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

function listeJours(corps: unknown): unknown[] {
  const o = commeObjet(corps);
  if (!o) return [];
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

function dateJour(jour: unknown): string {
  const o = commeObjet(jour);
  if (!o) return enTexte(jour ?? "");
  const d = o.date ?? o.jour ?? o.dateLocale ?? o.jourLocal;
  return typeof d === "string" ? d.slice(0, 10) : "";
}

function heuresDuJour(jour: unknown): unknown[] {
  const o = commeObjet(jour);
  if (!o) return [];
  const heures = o.heures ?? o.previsionsHoraires ?? o.vueHoraire ?? o.creneaux;
  return Array.isArray(heures) ? heures : [];
}

function syntheseDuJour(jour: unknown): Record<string, unknown> | null {
  const o = commeObjet(jour);
  if (!o) return null;
  return commeObjet(o.synthese ?? o.resume ?? o.agregats ?? o.parJour);
}

function estPartielle(synthese: Record<string, unknown> | null): boolean {
  if (!synthese) return true;
  const p =
    synthese.partielle ??
    synthese.incomplete ??
    synthese.estPartielle ??
    synthese.synthesePartielle;
  return p === true;
}

function estIndisponible(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined) return true;
  if (typeof valeur === "string") {
    const s = valeur.toLowerCase();
    return (
      s.includes("indisponible") ||
      s.includes("manquant") ||
      s.includes("absent")
    );
  }
  if (typeof valeur === "object") {
    const o = valeur as Record<string, unknown>;
    if (o.indisponible === true || o.disponible === false) return true;
  }
  return false;
}

function temperatureRepresentative(jour: unknown): number | "indisponible" {
  const heures = heuresDuJour(jour);
  if (heures.length === 0) {
    return "indisponible";
  }

  let toutesIndispo = true;
  let temperature: number | null = null;

  for (const creneau of heures) {
    const o = commeObjet(creneau);
    if (!o) continue;
    if (
      o.indisponible === true ||
      o.disponible === false ||
      o.statut === "indisponible" ||
      o.couvert === false
    ) {
      continue;
    }
    const t = o.temperatureC ?? o.temperature ?? o.tempC;
    if (typeof t === "number") {
      toutesIndispo = false;
      temperature = t;
      break;
    }
    if (estIndisponible(t)) {
      continue;
    }
  }

  if (toutesIndispo || temperature === null) {
    // Jour présent mais toutes heures indisponibles.
    const syn = syntheseDuJour(jour);
    const tMin =
      syn?.temperatureMinC ?? syn?.temperatureMinimale ?? syn?.tempMinC;
    if (estIndisponible(tMin) || syn === null) {
      return "indisponible";
    }
    if (typeof tMin === "number") return tMin;
    return "indisponible";
  }
  return temperature;
}

/** Jour de La Réunion (UTC+4) d'un instant ISO, quel que soit son décalage. */
function jourReunion(iso: string): string {
  return new Date(Date.parse(iso) + 4 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Une heure de prévision du 15/01 (heure de La Réunion) est-elle renvoyée ?
 * Seuls les jours et les heures de prévision comptent : la date de mise à
 * jour de la première prévision (15/01 à 23h00) reste une date du 15/01.
 */
function contientHeure15Janvier(corps: unknown): boolean {
  for (const jour of listeJours(corps)) {
    if (dateJour(jour) === "2027-01-15") {
      return true;
    }
    for (const heure of heuresDuJour(jour)) {
      const o = heure as Record<string, unknown>;
      const debut = o.debutIso ?? o.debut ?? o.heure;
      if (typeof debut === "string" && jourReunion(debut) === "2027-01-15") {
        return true;
      }
    }
  }
  return false;
}

async function consulterZ1(client: ClientTest): Promise<unknown> {
  const { statut, corps } = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE}/previsions`,
  );
  expect(statut).toBe(200);
  return corps;
}

function assertConsultation(corps: unknown, consultation: Consultation): void {
  const jours = listeJours(corps);
  expect(jours, `3 jours @ ${consultation.instant}`).toHaveLength(3);

  const dates = jours.map(dateJour);
  expect(dates).toEqual(consultation.jours.map((j) => j.date));

  for (let i = 0; i < consultation.jours.length; i += 1) {
    const attendu = consultation.jours[i]!;
    const obtenu = temperatureRepresentative(jours[i]);
    if (attendu.temperatureC === "indisponible") {
      expect(obtenu, `${attendu.date} indisponible`).toBe("indisponible");
      // Pas de répétition des 27 °C du 17/01 sur le 18/01.
      expect(obtenu).not.toBe(27);
      expect(obtenu).not.toBe(26);
    } else {
      expect(obtenu, `${attendu.date} temp`).toBe(attendu.temperatureC);
    }
  }

  if (consultation.sans15janvier) {
    expect(
      contientHeure15Janvier(corps),
      `pas d'heure du 15/01 @ ${consultation.instant}`,
    ).toBe(false);
  }

  if (consultation.synthese18Partielle) {
    const jour18 = jours.find((j) => dateJour(j) === "2027-01-18");
    expect(jour18).toBeDefined();
    const heures = heuresDuJour(jour18);
    expect(heures, "24 heures du 18/01 présentes").toHaveLength(24);
    for (const h of heures) {
      const o = commeObjet(h);
      const temp = o?.temperatureC ?? o?.temperature ?? o?.tempC;
      const entierIndispo =
        o?.indisponible === true ||
        o?.disponible === false ||
        o?.statut === "indisponible" ||
        o?.couvert === false;
      expect(
        entierIndispo || estIndisponible(temp),
        "heure 18/01 indisponible",
      ).toBe(true);
      expect(temp === 27 || temp === 26 || temp === 25).toBe(false);
    }
    expect(
      estPartielle(syntheseDuJour(jour18)),
      "synthèse 18/01 partielle",
    ).toBe(true);
  }
}

describe("CASE-METEO-15 — nouveau jour après minuit", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_15_nouveau_jour_apres_minuit", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    ctx = await demarrerApplication();

    // Première collecte à 23h10 — Gherkin.
    ctx.horloge.fixer(PREMIERE.receptionIso);
    ctx.source.repondre(
      gelerProfond({
        [ID_ZONE]: previsionsHoraires(PREMIERE.jours),
      }),
      PREMIERE.majIso,
      PREMIERE.receptionIso,
    );
    await ctx.declencherCollecte();

    const client = await creerEtConnecter(ctx.adresse);

    // Consultation 1 : 23h59 (première prévision).
    ctx.horloge.fixer(CONSULTATIONS[0]!.instant);
    assertConsultation(await consulterZ1(client), CONSULTATIONS[0]!);

    // Consultation 2 : 00h00 — nouveau jour, encore première prévision.
    ctx.horloge.fixer(CONSULTATIONS[1]!.instant);
    assertConsultation(await consulterZ1(client), CONSULTATIONS[1]!);

    // Seconde collecte à 00h05 — Données.
    ctx.horloge.fixer(SECONDE.receptionIso);
    ctx.source.repondre(
      gelerProfond({
        [ID_ZONE]: previsionsHoraires(SECONDE.jours),
      }),
      SECONDE.majIso,
      SECONDE.receptionIso,
    );
    await ctx.declencherCollecte();

    // Consultations 3–5 : 00h06, 03h59, 04h00 (jour UTC ≠ jour Réunion).
    for (const consultation of CONSULTATIONS.slice(2)) {
      ctx.horloge.fixer(consultation.instant);
      assertConsultation(await consulterZ1(client), consultation);
    }
  });
});
