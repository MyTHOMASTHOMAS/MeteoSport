/**
 * CASE-TRAIL-61 — Arrivée tardive signalée sans refuser la recherche
 * (SPEC-TRAIL-01 cas limite 8 ; SPEC-CALC-01 cas limite 6 ;
 * REQ-002, R-18 ; signalement coucher = décision équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` +
 * `db-test` ; TZ=UTC ; coucher du soleil calculé par le code réel.
 *
 * Frontière : calcul temps → CALC-01/04 ; affichage → TRAIL-77 ;
 * heure passée → TRAIL-04 ; prévision manquante → METEO-18 / TRAIL-45.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `LecteurDonneesDemarrage` ← SRV-TYP-001, 013
 *   (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; évaluation ← SRV-SVC-025 ;
 *   contexte calcul ← SRV-SVC-024 ; graphe ← SRV-SVC-017
 *   (`signature-server-services.md`)
 * - Temps / signalements ← SRV-DOM-033 via `domain/calc/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - SHD-SCH-005/006/007 ; SHD-CST-007 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const JOUR_SUIVANT = "2027-01-16";

/** Horloge : 15/01/2027 10h00 La Réunion. */
const HORLOGE_ISO = `${JOUR}T10:00:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T06:00:00.000Z";

const RECEPTION_METEO = `${JOUR}T09:00:00.000${FUSEAU}`;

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

const ID_ZONE = "Z-AB";
const ID_SENTIER = uuidTest("trail61-sentier-ab");
const ID_J_A = uuidTest("trail61-j-a");
const ID_J_B = uuidTest("trail61-j-b");
const NOM_A = "A";
const NOM_B = "B";
const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.45;
const ALT_M = 100;
const LONGUEUR_M = 15_000;
const DENIVELE_ACCEPTE = 500;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail61@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: TypeDonneeSource;
  payloads: Map<string, { payload: unknown; maj: string; rec: string }>;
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
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type Essai = {
  label: string;
  heureDepart: string;
  arriveeAttendue: { jour: string; heure: string };
  /** true / false = exigé ; null = non vérifié (hors portée CASE). */
  signalCoucher: boolean | null;
  signalMinuit: boolean;
};

const ESSAIS: readonly Essai[] = Object.freeze([
  Object.freeze({
    label: "14h00 → 17h00",
    heureDepart: `${JOUR}T14:00:00.000${FUSEAU}`,
    arriveeAttendue: Object.freeze({ jour: JOUR, heure: "17h00" }),
    signalCoucher: false,
    signalMinuit: false,
  }),
  Object.freeze({
    label: "17h00 → 20h00",
    heureDepart: `${JOUR}T17:00:00.000${FUSEAU}`,
    arriveeAttendue: Object.freeze({ jour: JOUR, heure: "20h00" }),
    signalCoucher: true,
    signalMinuit: false,
  }),
  Object.freeze({
    label: "22h00 → 01h00 J+1",
    heureDepart: `${JOUR}T22:00:00.000${FUSEAU}`,
    arriveeAttendue: Object.freeze({ jour: JOUR_SUIVANT, heure: "01h00" }),
    // 2ᵉ signalement coucher si après minuit : hors portée
    signalCoucher: null,
    signalMinuit: true,
  }),
]);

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

function polygoneZone() {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [LON_A - 0.09, LAT - 0.1],
        [LON_B + 0.1, LAT - 0.1],
        [LON_B + 0.1, LAT + 0.1],
        [LON_A - 0.09, LAT + 0.1],
        [LON_A - 0.09, LAT - 0.1],
      ],
    ],
  });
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
          nom: ID_ZONE,
          type: "secteur_altitude",
        }),
        geometry: polygoneZone(),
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
    SESSION_SECRET: "secret-trail61-valide-pour-tests",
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

/** Prévisions disponibles 15 et 16/01 — Données CASE (pas de coucher imposé). */
function payloadPrevisions(): unknown {
  const heures: unknown[] = [];
  for (const jour of [JOUR, JOUR_SUIVANT]) {
    for (let h = 0; h < 24; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: `${jour}T${String(h).padStart(2, "0")}:00:00.000${FUSEAU}`,
          temperatureC: 24,
          pluieMmH: 0,
          zoneId: ID_ZONE,
        }),
      );
    }
  }
  return gelerProfond({ zoneId: ID_ZONE, previsionsHoraires: heures });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    payloads: new Map(),
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      const sid = String(secteur.zoneId ?? secteur.spotId ?? secteur.id ?? "");
      const cible =
        source.payloads.get(sid) ?? source.payloads.values().next().value;
      return Promise.resolve(
        gelerProfond({
          donnees: cible?.payload ?? null,
          dateMiseAJour: cible?.maj ?? RECEPTION_METEO,
          dateReception: cible?.rec ?? RECEPTION_METEO,
          natureDate: "producteur",
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_A, LON_A, LAT, ALT_M, ID_J_B, LON_B],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SENTIER, "Sentier plat A-B", RECEPTION_METEO],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_SENTIER,
      LONGUEUR_M,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_A, LAT, ALT_M],
          [LON_B, LAT, ALT_M],
        ],
      }),
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_A, ID_J_B, ID_SENTIER],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);
  const previsions = creerSource("open-meteo-forecast", "previsions");
  previsions.repondreSecteur(
    ID_ZONE,
    payloadPrevisions(),
    RECEPTION_METEO,
    RECEPTION_METEO,
  );

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [previsions],
    ordreCollecte: [previsions.id],
    cacheExterneVide: true,
    // Paramètres qui donnent 5 km/h (Données) — pas de coucher imposé
    parametresMetier: Object.freeze({
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      "age_max.previsions": 48,
    }),
    catalogueSources: gelerProfond({
      [previsions.id]: {
        sourceGratuite: true,
        typesDonnees: ["previsions"],
      },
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
  await new Promise<void>((r) => {
    serveur.listen(0, "127.0.0.1", () => r());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function connecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["trail", "peche"],
    }),
  });
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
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

async function rechercher(
  client: ClientTest,
  heureDepart: string,
): Promise<{ statut: number; corps: unknown }> {
  return lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      depart: NOM_A,
      arrivee: NOM_B,
      departId: ID_J_A,
      arriveeId: ID_J_B,
      heureDepart,
      heureModifiee: true,
      typeSortie: "aller_simple",
      allerRetour: false,
      deniveleAccepte: DENIVELE_ACCEPTE,
    }),
  });
}

function texteComplet(corps: unknown): string {
  return JSON.stringify(corps ?? {}).toLowerCase();
}

function contientItineraire(corps: unknown): boolean {
  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;
  return (
    o.itineraire != null ||
    o.itineraires != null ||
    o.trajetChoisi != null ||
    o.passages != null ||
    o.troncons != null
  );
}

/**
 * Extrait date + heure d'arrivée estimée en fuseau La Réunion (pas UTC).
 */
function arriveeEstimee(
  corps: unknown,
): { jour: string; heure: string } | null {
  const cles = [
    "heureArriveeEstimee",
    "heure_arrivee_estimee",
    "heureArrivee",
    "heure_arrivee",
    "arriveeEstimee",
    "arriveeEstimeeIso",
    "finEstimee",
    "heureFin",
  ];
  const candidats: unknown[] = [];
  const candidatsFallback: unknown[] = [];
  const visites = new Set<unknown>();

  const visiter = (n: unknown, profondeur: number): void => {
    if (
      n == null ||
      typeof n !== "object" ||
      visites.has(n) ||
      profondeur > 10
    ) {
      return;
    }
    visites.add(n);
    if (Array.isArray(n)) {
      for (const e of n) visiter(e, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    for (const c of cles) {
      if (c in o && o[c] != null) candidats.push(o[c]);
    }
    // Dernier passage (repli si pas d'heure d'arrivée globale)
    if ("heurePassage" in o || "finPassage" in o || "finIso" in o) {
      candidatsFallback.push(o.finPassage ?? o.finIso ?? o.heurePassage);
    }
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  visiter(corps, 0);

  for (const c of [...candidats, ...candidatsFallback]) {
    if (c == null) continue;
    const texte = enTexte(c);
    const d = new Date(texte);
    if (
      !Number.isNaN(d.getTime()) &&
      (texte.includes("T") || texte.includes("Z"))
    ) {
      // Jour civil à La Réunion (UTC+4) — pas la date UTC machine
      const decale = new Date(d.getTime() + 4 * 60 * 60 * 1000);
      const y = decale.getUTCFullYear();
      const m = String(decale.getUTCMonth() + 1).padStart(2, "0");
      const j = String(decale.getUTCDate()).padStart(2, "0");
      const h = String(decale.getUTCHours()).padStart(2, "0");
      const min = String(decale.getUTCMinutes()).padStart(2, "0");
      return { jour: `${y}-${m}-${j}`, heure: `${h}h${min}` };
    }
    const matchJour = texte.match(/(\d{4}-\d{2}-\d{2})|(\d{2}\/\d{2}\/\d{4})/);
    const matchH = texte.match(/(\d{1,2})\s*[h:]\s*(\d{2})/i);
    if (matchH) {
      let jour = JOUR;
      if (matchJour) {
        if (matchJour[1]) jour = matchJour[1];
        else if (matchJour[2]) {
          const [jj, mm, aa] = matchJour[2].split("/");
          jour = `${aa}-${mm}-${jj}`;
        }
      }
      return {
        jour,
        heure: `${matchH[1]!.padStart(2, "0")}h${matchH[2]}`,
      };
    }
  }
  return null;
}

function signalCoucherSoleil(corps: unknown): boolean {
  const t = texteComplet(corps);
  const o = corps as Record<string, unknown> | null;
  if (o && typeof o === "object") {
    for (const cle of [
      "arriveeApresCoucherSoleil",
      "signalementCoucherSoleil",
      "apresCoucherSoleil",
      "alerteCoucherSoleil",
    ]) {
      if (o[cle] === true) return true;
    }
    const sig = o.signalements ?? o.avertissements ?? o.alerts;
    if (Array.isArray(sig)) {
      const joint = JSON.stringify(sig).toLowerCase();
      if (
        /coucher|soleil|sunset|nuit/.test(joint) &&
        !/minuit|midnight|journ[eé]e/.test(joint)
      ) {
        return /coucher|soleil|sunset/.test(joint);
      }
      if (/coucher|soleil|sunset/.test(joint)) return true;
    }
  }
  return (
    (/apr[eè]s\s+le\s+coucher|coucher\s+du\s+soleil|apres_coucher|after.?sunset/.test(
      t,
    ) &&
      !/minuit|sortie\s+[aà]\s+la\s+journ/.test(t)) ||
    /arriveeaprescouchersoleil":\s*true|signalementcouchersoleil":\s*true/.test(
      t,
    )
  );
}

function signalApresMinuit(corps: unknown): boolean {
  const t = texteComplet(corps);
  const o = corps as Record<string, unknown> | null;
  if (o && typeof o === "object") {
    for (const cle of [
      "arriveeApresMinuit",
      "signalementApresMinuit",
      "apresMinuit",
      "horsSortieJournee",
      "horsCadreJournee",
    ]) {
      if (o[cle] === true) return true;
    }
    const sig = o.signalements ?? o.avertissements ?? o.alerts;
    if (Array.isArray(sig)) {
      const joint = JSON.stringify(sig).toLowerCase();
      if (/minuit|midnight|journ[eé]e|journee/.test(joint)) return true;
    }
  }
  return /apr[eè]s\s+minuit|hors\s+du\s+cadre|sortie\s+[aà]\s+la\s+journ|apres_minuit|after.?midnight|horscadre|arriveeapresminuit":\s*true/.test(
    t,
  );
}

describe("CASE-TRAIL-61 — arrivée tardive signalée sans refus", () => {
  let contexte: Contexte | null = null;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = null;
    }
  });

  it("test_CASE_TRAIL_61_arrivee_tardive_signalee_sans_refus", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    // 22h Réunion → 18h UTC même jour civil UTC (Résultat attendu)
    expect(new Date(`${JOUR}T22:00:00.000${FUSEAU}`).toISOString()).toBe(
      "2027-01-15T18:00:00.000Z",
    );
    expect(
      new Date(`${JOUR_SUIVANT}T01:00:00.000${FUSEAU}`).toISOString(),
    ).toBe("2027-01-15T21:00:00.000Z");

    contexte = await demarrerContexte();
    await contexte.declencherCollecte();
    const client = await connecter(contexte.adresse);

    expect(ESSAIS).toHaveLength(3);

    for (const essai of ESSAIS) {
      const reponse = await rechercher(client, essai.heureDepart);

      expect(
        reponse.statut,
        `${essai.label} : recherche acceptée (pas de refus)`,
      ).toBeGreaterThanOrEqual(200);
      expect(reponse.statut).toBeLessThan(300);
      expect(reponse.statut).not.toBe(400);
      expect(reponse.statut).not.toBe(422);
      expect(
        contientItineraire(reponse.corps),
        `${essai.label} : itinéraire renvoyé`,
      ).toBe(true);

      const arrivee = arriveeEstimee(reponse.corps);
      expect(arrivee, `${essai.label} : arrivée estimée présente`).toBeTruthy();
      expect(
        arrivee!.jour,
        `${essai.label} : date d'arrivée (jour La Réunion, pas UTC)`,
      ).toBe(essai.arriveeAttendue.jour);
      expect(arrivee!.heure, `${essai.label} : heure d'arrivée`).toBe(
        essai.arriveeAttendue.heure,
      );

      // Minuit déterminé en fuseau Réunion : le 16/01 à 01h00 n'est pas le 15 UTC
      if (essai.signalMinuit) {
        expect(arrivee!.jour).toBe(JOUR_SUIVANT);
        expect(arrivee!.jour).not.toBe(JOUR);
      }

      const coucher = signalCoucherSoleil(reponse.corps);
      const minuit = signalApresMinuit(reponse.corps);

      if (essai.signalCoucher !== null) {
        expect(coucher, `${essai.label} : signalement coucher du soleil`).toBe(
          essai.signalCoucher,
        );
      }
      expect(
        minuit,
        `${essai.label} : signalement après minuit / hors journée`,
      ).toBe(essai.signalMinuit);

      // Distinction : à 20h, coucher oui et minuit non
      if (essai.signalCoucher === true) {
        expect(minuit, "coucher ≠ minuit").toBe(false);
      }
      // À 17h00 : aucun des deux
      if (essai.signalCoucher === false && essai.signalMinuit === false) {
        expect(coucher || minuit, "arrivée 17h00 : rien à signaler").toBe(
          false,
        );
      }
    }
  });
});
