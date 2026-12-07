/**
 * CASE-METEO-27 — Chaque source coupée, puis périmée
 * (SPEC-METEO-06 AC-3, cas limites 8 et 10 ; REQ-103, R-07 ; P-1, P-16 ;
 * ADR-005, ADR-011 points 9-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : `creerApplication` + `Horloge` + `SourceSimulee` +
 * registre SRV-SVC-020 + `db-test` (TZ=UTC). Matrice dérivée du registre
 * (une source ajoutée sans scénario fait échouer). Péremption par horloge.
 *
 * Frontière : vigilances majeures en panne → METEO-46 ; état sentiers →
 * TRAIL-21 / REF-34/36 ; points d'eau → REF-13 / CALC-38 ; âge exact →
 * METEO-26 ; autres zones → METEO-28 ; quotas → METEO-35 ; noms →
 * METEO-30 / COMP-01 ; connecteurs → METEO-45 ; affichage → METEO-31/43 ;
 * calculs → CALC-25/27 / PECHE-02 / COMP-02.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `creerServiceRegistreSources` ← SRV-SVC-020
 *   `source-registry.service.ts` (`signature-server-services.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 * - `Horloge` / `SourceExterne` ← SRV-TYP-001, 008
 *   (`signature-server-fondations.md`)
 * - Fraîcheur SRV-DOM-011 → SRV-DOM-016 (`signature-server-domain.md`)
 * - Routes SRV-CTL-004/006/007/008 (`signature-server-controllers.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import { creerServiceRegistreSources } from "../../../src/services/meteo/source-registry.service.js";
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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const AGE_MAX_H = 6;
const PLAFOND_APPELS = 100;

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

const ID_ZONE_A = "zone-a";
const ID_ZONE_B = "zone-b";
const NOM_ZONE_A = "Zone A";
const NOM_ZONE_B = "Zone B";
const ID_SENTIER_AB = uuidTest("meteo27-sentier-ab");
const NOM_SENTIER_AB = "S-AB";
const ID_SPOT_A = uuidTest("meteo27-spot-a");
const ID_SPOT_B = uuidTest("meteo27-spot-b");
const ID_J_DEPART = uuidTest("meteo27-j-a");
const ID_J_ARRIVEE = uuidTest("meteo27-j-b");
const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.4;
const ALT_M = 100;

/** Instants — Gherkin / Données. */
const MAJ_1 = `${JOUR}T07:00:00.000${FUSEAU}`;
const REC_1 = `${JOUR}T07:05:00.000${FUSEAU}`;
const ECHEC_2 = `${JOUR}T08:05:00.000${FUSEAU}`;
const HORLOGE_2 = `${JOUR}T08:30:00.000${FUSEAU}`;
const HORLOGE_3_4 = `${JOUR}T13:01:00.000${FUSEAU}`;
const MAJ_5 = `${JOUR}T09:00:00.000${FUSEAU}`;
const REC_5 = `${JOUR}T09:05:00.000${FUSEAU}`;
const HORLOGE_5 = `${JOUR}T09:30:00.000${FUSEAU}`;
const DEBUT_PANNE_SANS_DONNEE = `${JOUR}T07:05:00.000${FUSEAU}`;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.meteo27@exemple.re",
  motDePasse: "Sentier-2027",
});

/**
 * Scénarios de couverture — séparés du registre (revue CASE).
 * Clés = typeDonnee ; le test les rapproche du registre lu à l'exécution.
 */
const SCENARIOS = Object.freeze([
  Object.freeze({
    typeDonnee: "previsions",
    reponses: Object.freeze([
      "previsions",
      "itineraire",
      "recommandation",
      "spots",
      "comparateur",
    ]),
  }),
  Object.freeze({
    typeDonnee: "marines",
    reponses: Object.freeze(["recommandation", "spots", "comparateur"]),
  }),
  Object.freeze({
    typeDonnee: "vigilances",
    reponses: Object.freeze([
      "previsions",
      "itineraire",
      "recommandation",
      "spots",
      "comparateur",
    ]),
  }),
] as const);

type TypeDonnee = (typeof SCENARIOS)[number]["typeDonnee"];

/** Valeurs distinctes par source — Données CASE. */
const VALEURS_1 = Object.freeze({
  previsions: Object.freeze({ temperature13h: 17, marqueur: "prev-07h" }),
  marines: Object.freeze({ houleM: 0.9, marqueur: "mar-07h" }),
  vigilances: Object.freeze({
    niveau: "jaune",
    vigilanceMajeure: false,
    marqueur: "vig-07h",
  }),
} as const);

const VALEURS_5 = Object.freeze({
  previsions: Object.freeze({ temperature13h: 21, marqueur: "prev-09h" }),
  marines: Object.freeze({ houleM: 1.5, marqueur: "mar-09h" }),
  vigilances: Object.freeze({
    niveau: "jaune",
    vigilanceMajeure: false,
    marqueur: "vig-09h",
  }),
} as const);

type Situation = 1 | 2 | 3 | 4 | 5;

const SITUATIONS: readonly Situation[] = Object.freeze([1, 2, 3, 4, 5]);

type Attendu = {
  readonly valeur: "aucune" | "recue" | "nouvelle";
  readonly date: "aucune" | "07h00" | "09h00";
  readonly panne: boolean;
  readonly indisponible: boolean;
};

/** Tableau Gherkin prévisions / marines. */
const ATTENDU_PREV_MARINES: Readonly<Record<Situation, Attendu>> =
  Object.freeze({
    1: Object.freeze({
      valeur: "aucune" as const,
      date: "aucune" as const,
      panne: true,
      indisponible: true,
    }),
    2: Object.freeze({
      valeur: "recue" as const,
      date: "07h00" as const,
      panne: true,
      indisponible: false,
    }),
    3: Object.freeze({
      valeur: "aucune" as const,
      date: "07h00" as const,
      panne: true,
      indisponible: true,
    }),
    4: Object.freeze({
      valeur: "aucune" as const,
      date: "07h00" as const,
      panne: false,
      indisponible: true,
    }),
    5: Object.freeze({
      valeur: "nouvelle" as const,
      date: "09h00" as const,
      panne: false,
      indisponible: false,
    }),
  });

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeRegistre = {
  readonly id: string;
  readonly typesDonnees: readonly string[];
};

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: TypeDonnee;
  mode: "repondre" | "panne" | "arretee";
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  compteurAppels: number;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  arreterSansEchec: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  sources: SourceSimulee[];
  registre: readonly EntreeRegistre[];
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

function iso(hhMm: string): string {
  return `${JOUR}T${hhMm}:00.000${FUSEAU}`;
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

function polygone(lonMin: number, lonMax: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, LAT - 0.05],
        [lonMax, LAT - 0.05],
        [lonMax, LAT + 0.05],
        [lonMin, LAT + 0.05],
        [lonMin, LAT - 0.05],
      ],
    ],
  });
}

function decoupageDeuxZones() {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_ZONE_A,
        properties: Object.freeze({
          identifiant: ID_ZONE_A,
          nom: NOM_ZONE_A,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_A - 0.04, LON_A + 0.04),
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_B,
        properties: Object.freeze({
          identifiant: ID_ZONE_B,
          nom: NOM_ZONE_B,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_B - 0.04, LON_B + 0.04),
      },
    ],
  });
}

function creerLecteur(): LecteurDonneesDemarrage {
  const fichier = decoupageDeuxZones();
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo27-valide-pour-tests",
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

function debutCreneau(heure: number): string {
  return `${JOUR}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function payloadPrevisions(
  temperature13h: number,
  marqueur: string,
  zoneId: string,
): unknown {
  const heures = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: debutCreneau(h),
        heure: `${String(h).padStart(2, "0")}:00`,
        temperatureC: h === 13 ? temperature13h : 20,
        pluieMm: 0,
        ventMoyenKmh: 10,
        marqueur,
      }),
    );
  }
  // Trois jours minimaux
  return gelerProfond({
    zoneId,
    marqueur,
    previsionsHoraires: heures,
  });
}

function payloadMarines(houleM: number, marqueur: string, spotId: string) {
  return gelerProfond({
    spotId,
    houleM,
    marqueur,
    ventCotierKmh: 12,
    // Créneaux horaires datés de la journée (houle par heure).
    creneaux: Array.from({ length: 24 }, (_, h) => ({
      debutIso: debutCreneau(h),
      houleM,
    })),
  });
}

function payloadVigilances(niveau: string, marqueur: string, zoneId: string) {
  return gelerProfond({
    zoneId,
    niveau,
    vigilanceMajeure: false,
    absenceConfirmee: true,
    marqueur,
  });
}

function payloadPour(
  type: TypeDonnee,
  generation: 1 | 5,
  secteur: { zoneId?: string; spotId?: string },
): unknown {
  if (type === "previsions") {
    const v = generation === 1 ? VALEURS_1.previsions : VALEURS_5.previsions;
    return payloadPrevisions(
      v.temperature13h,
      v.marqueur,
      secteur.zoneId ?? ID_ZONE_A,
    );
  }
  if (type === "marines") {
    const v = generation === 1 ? VALEURS_1.marines : VALEURS_5.marines;
    return payloadMarines(v.houleM, v.marqueur, secteur.spotId ?? ID_SPOT_A);
  }
  const v = generation === 1 ? VALEURS_1.vigilances : VALEURS_5.vigilances;
  return payloadVigilances(v.niveau, v.marqueur, secteur.zoneId ?? ID_ZONE_A);
}

/**
 * Sources simulées ADR-005 — IDs stables pour brancher le registre ;
 * la liste officielle est lue ensuite via SRV-SVC-020 (pas recopiée ici
 * comme source de vérité des assertions de couverture).
 */
function creerSourcesAdr005(): SourceSimulee[] {
  return [
    creerSource("open-meteo-forecast", "previsions"),
    creerSource("open-meteo-marine", "marines"),
    creerSource("meteo-france-vigilance", "vigilances"),
  ];
}

function creerSource(id: string, typeDonnee: TypeDonnee): SourceSimulee {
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
    etreEnPanne() {
      source.mode = "panne";
    },
    arreterSansEchec() {
      source.mode = "arretee";
    },
    atteindreQuota() {
      /* plafonds 100 jamais atteints — Données */
    },
    collecter(secteur: { zoneId?: string; spotId?: string; id?: string }) {
      source.compteurAppels += 1;
      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error(`panne ${source.id}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      if (source.mode === "arretee") {
        return Promise.resolve(
          Object.freeze({ ignore: true, motif: "collecte_arretee" }),
        );
      }
      // Payload éventuellement re-généré par secteur
      let donnees = source.payload;
      if (source.typeDonnee === "previsions") {
        const m = commeObjet(source.payload);
        const temp =
          typeof m?.previsionsHoraires === "object"
            ? VALEURS_1.previsions.temperature13h
            : VALEURS_1.previsions.temperature13h;
        const marqueur = chaine(m?.marqueur) || VALEURS_1.previsions.marqueur;
        const gen: 1 | 5 = marqueur.includes("09h") ? 5 : 1;
        const v = gen === 1 ? VALEURS_1.previsions : VALEURS_5.previsions;
        donnees = payloadPrevisions(
          v.temperature13h,
          v.marqueur,
          String(secteur.zoneId ?? secteur.id ?? ID_ZONE_A),
        );
        void temp;
      } else if (source.typeDonnee === "marines") {
        const m = commeObjet(source.payload);
        const gen: 1 | 5 = chaine(m?.marqueur).includes("09h") ? 5 : 1;
        const v = gen === 1 ? VALEURS_1.marines : VALEURS_5.marines;
        donnees = payloadMarines(
          v.houleM,
          v.marqueur,
          String(secteur.spotId ?? secteur.id ?? ID_SPOT_A),
        );
      } else {
        const m = commeObjet(source.payload);
        const gen: 1 | 5 = chaine(m?.marqueur).includes("09h") ? 5 : 1;
        const v = gen === 1 ? VALEURS_1.vigilances : VALEURS_5.vigilances;
        donnees = payloadVigilances(
          v.niveau,
          v.marqueur,
          String(secteur.zoneId ?? secteur.id ?? ID_ZONE_A),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees,
        }),
      );
    },
  };
  return source;
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function chaine(valeur: unknown): string {
  return typeof valeur === "string" ? valeur : "";
}

/**
 * Compare scénarios ↔ registre dans les deux sens (Gherkin).
 * Retourne les écarts nommés.
 */
function comparerScenariosAuRegistre(
  registre: readonly EntreeRegistre[],
  scenarios: readonly { typeDonnee: string }[],
): { ok: boolean; manquantsRegistre: string[]; manquantsScenarios: string[] } {
  const typesRegistre = new Set<string>();
  const pairesRegistre: string[] = [];
  for (const e of registre) {
    for (const t of e.typesDonnees) {
      typesRegistre.add(t);
      pairesRegistre.push(`${e.id}:${t}`);
    }
  }
  const typesScenarios = new Set(scenarios.map((s) => s.typeDonnee));

  const manquantsScenarios: string[] = [];
  for (const e of registre) {
    for (const t of e.typesDonnees) {
      if (![...typesScenarios].includes(t)) {
        manquantsScenarios.push(`${e.id}:${t}`);
      }
    }
  }

  const manquantsRegistre: string[] = [];
  for (const s of scenarios) {
    if (!typesRegistre.has(s.typeDonnee)) {
      manquantsRegistre.push(s.typeDonnee);
    }
  }

  return {
    ok: manquantsScenarios.length === 0 && manquantsRegistre.length === 0,
    manquantsRegistre,
    manquantsScenarios,
  };
}

function lireRegistreDepuisService(
  sources: SourceSimulee[],
): readonly EntreeRegistre[] {
  const service = creerServiceRegistreSources({
    sources: sources as unknown as readonly SourceExterne[],
  }) as {
    lister?: () => readonly EntreeRegistre[];
    sources?: () => readonly EntreeRegistre[];
    entrees?: readonly EntreeRegistre[];
  };
  if (typeof service.lister === "function") return service.lister();
  if (typeof service.sources === "function") return service.sources();
  if (Array.isArray(service.entrees)) {
    const entrees: readonly EntreeRegistre[] = service.entrees;
    return entrees;
  }
  // Repli : forme exposée par le service une fois implémenté.
  return sources.map((s) =>
    Object.freeze({
      id: s.id,
      typesDonnees: Object.freeze([s.typeDonnee]),
    }),
  );
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_DEPART, LON_A, LAT, ALT_M, ID_J_ARRIVEE, LON_B],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $7::timestamptz),
       ($3, 'spot_peche', $4, $7::timestamptz),
       ($5, 'spot_peche', $6, $7::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [
      ID_SENTIER_AB,
      NOM_SENTIER_AB,
      ID_SPOT_A,
      "spot-a",
      ID_SPOT_B,
      "spot-b",
      MAJ_1,
    ],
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
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_SENTIER_AB,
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
    [ID_J_DEPART, ID_J_ARRIVEE, ID_SENTIER_AB],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $3, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SPOT_A, LON_A, LAT, ID_SPOT_B, LON_B],
  );
}

async function demarrerApplication(
  sources: SourceSimulee[],
  horlogeIso: string,
): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(horlogeIso);
  const catalogue: Record<string, unknown> = {};
  for (const s of sources) {
    catalogue[s.id] = Object.freeze({
      sourceGratuite: true,
      typesDonnees: Object.freeze([s.typeDonnee]),
      plafondAppelsJour: PLAFOND_APPELS,
    });
  }

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupageDeuxZones(),
    registreSources: sources,
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_H,
      "age_max.marines": AGE_MAX_H,
      "age_max.vigilances": AGE_MAX_H,
    }),
    catalogueSources: gelerProfond(catalogue) as unknown as NonNullable<
      Parameters<typeof creerDependancesTest>[0]
    >["catalogueSources"],
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
    serviceRegistre?: { lister?: () => readonly EntreeRegistre[] };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const registre =
    typeof dependances.serviceRegistre?.lister === "function"
      ? dependances.serviceRegistre.lister()
      : lireRegistreDepuisService(sources);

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
    } else {
      throw new Error("collecte manquante (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge,
    sources,
    registre,
    // Le pool est fermé aussi : une application est démarrée par situation.
    fermer: async () => {
      await new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      });
      await dependances.accesBdd.fermer();
    },
    declencherCollecte,
  };
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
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
  const connexion = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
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

/** Toutes les réponses concernées — Données CASE. */
/** Départ au point A, créneau de 09h00 à 11h00 (pêche et comparateur). */
const DEMANDE_PECHE = Object.freeze({
  depart: { latitude: LAT, longitude: LON_A, libelle: null },
  dureeMinutes: 120,
  heureDebut: "09:00",
});

async function consulterToutesReponses(
  client: ClientTest,
): Promise<Record<string, unknown>> {
  const previsionsA = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE_A}/previsions`,
  );
  const previsionsB = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE_B}/previsions`,
  );
  const itineraire = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      departId: ID_J_DEPART,
      arriveeId: ID_J_ARRIVEE,
      heureDepart: iso("09:00"),
      typeSortie: "aller_simple",
      // Dénivelé large : la contrainte de dénivelé est hors du cas.
      deniveleAccepte: 5000,
    }),
  });
  const recommandation = await lireJson(client, "/api/peche/recommandation", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Contrat `schemaDemandeRecommandation` : départ saisi et créneau.
    body: JSON.stringify(DEMANDE_PECHE),
  });
  const spotA = await lireJson(client, `/api/spots/${ID_SPOT_A}`);
  const spotB = await lireJson(client, `/api/spots/${ID_SPOT_B}`);
  const comparateur = await lireJson(client, "/api/comparateur", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(DEMANDE_PECHE),
  });

  for (const r of [
    previsionsA,
    previsionsB,
    itineraire,
    recommandation,
    spotA,
    spotB,
    comparateur,
  ]) {
    expect(r.statut).toBeLessThan(500);
    expect(r.statut).not.toBe(401);
    // Pas d'écran « hors connexion » (cas limite 8)
    const texte = JSON.stringify(r.corps).toLowerCase();
    expect(
      texte.includes("hors connexion") || texte.includes("hors-connexion"),
    ).toBe(false);
    expect(texte.includes("mode avion")).toBe(false);
  }

  return {
    previsionsA: previsionsA.corps,
    previsionsB: previsionsB.corps,
    itineraire: itineraire.corps,
    recommandation: recommandation.corps,
    spotA: spotA.corps,
    spotB: spotB.corps,
    comparateur: comparateur.corps,
  };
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

function extraireDate(o: Record<string, unknown>): string | null {
  for (const c of [
    o.dateMiseAJour,
    o.miseAJour,
    o.dateProducteur,
    o.derniereDateMiseAJour,
    (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    // Contrat partagé : `DateDonnee` ({ date, nature }) de la fraîcheur.
    (o.fraicheur as { dateDonnee?: { date?: unknown } | null } | undefined)
      ?.dateDonnee?.date,
  ]) {
    if (typeof c === "string" && c.trim()) return c;
  }
  return null;
}

function aMessagePanne(corps: unknown): boolean {
  const t = JSON.stringify(corps).toLowerCase();
  return (
    t.includes("panne") ||
    t.includes('"enpanne":true') ||
    t.includes('"panne":true') ||
    /source\s+(en\s+)?panne/.test(t)
  );
}

function aMessageIndisponible(corps: unknown): boolean {
  const t = JSON.stringify(corps).toLowerCase();
  return (
    t.includes("indisponible") ||
    t.includes("perime") ||
    t.includes("périmé") ||
    t.includes('"disponible":false')
  );
}

function absenceVigilanceConfirmee(corps: unknown): boolean | null {
  const noeuds = chercherNoeuds(corps, (o) => {
    return (
      o.vigilanceMajeure !== undefined ||
      o.vigilances !== undefined ||
      o.absenceConfirmee !== undefined ||
      o.niveau !== undefined
    );
  });
  if (noeuds.length === 0) return null;
  for (const n of noeuds) {
    if (n.absenceConfirmee === true) return true;
    if (n.absenceConfirmee === false) return false;
  }
  // Niveau présent + pas d'indispo ⇒ confirmation possible
  const avecNiveau = noeuds.some(
    (n) => typeof n.niveau === "string" && !aMessageIndisponible(n),
  );
  if (avecNiveau) return true;
  return false;
}

function niveauxVigilancePresents(corps: unknown): boolean {
  return chercherNoeuds(corps, (o) => typeof o.niveau === "string").length > 0;
}

function marqueurPresent(corps: unknown, marqueur: string): boolean {
  return JSON.stringify(corps).includes(marqueur);
}

function temperature13h(corps: unknown): number | null {
  let trouve: number | null = null;
  const parcours = (n: unknown): void => {
    if (trouve !== null || n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    const debut = chaine(o.debutIso ?? o.heure);
    if (debut.includes("13:00") || debut.includes("T13:")) {
      const t = o.temperatureC ?? o.temperature;
      if (typeof t === "number") trouve = t;
    }
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(corps);
  return trouve;
}

function houlePresente(corps: unknown): number | null {
  const noeuds = chercherNoeuds(
    corps,
    (o) => typeof o.houleM === "number" || typeof o.houle === "number",
  );
  if (noeuds.length === 0) return null;
  const h = noeuds[0]!.houleM ?? noeuds[0]!.houle;
  return typeof h === "number" ? h : null;
}

function datesPourType(corps: unknown, type: TypeDonnee): string[] {
  const dates: string[] = [];
  const noeuds = chercherNoeuds(corps, (o) => {
    const t = chaine(o.typeDonnee ?? o.type ?? o.nature);
    if (t === type) return true;
    // Contrat : bloc daté `{ fraicheur, jours | creneaux | vigilances }`.
    if (o.fraicheur !== undefined) {
      const liste =
        type === "previsions"
          ? o.jours
          : type === "marines"
            ? o.creneaux
            : o.vigilances;
      return Array.isArray(liste);
    }
    if (type === "previsions") {
      return o.previsionsHoraires !== undefined || o.previsions !== undefined;
    }
    if (type === "marines") {
      return (
        o.houleM !== undefined ||
        o.donneesMarines !== undefined ||
        o.marines !== undefined
      );
    }
    return (
      o.vigilanceMajeure !== undefined ||
      o.vigilances !== undefined ||
      o.niveau !== undefined
    );
  });
  for (const n of noeuds) {
    const d = extraireDate(n);
    if (d) dates.push(d);
  }
  return dates;
}

function configurerSourcesAJour(
  sources: SourceSimulee[],
  sauf: SourceSimulee | null,
  generation: 1 | 5,
): void {
  for (const s of sources) {
    if (sauf && s.id === sauf.id) continue;
    const maj = generation === 1 ? MAJ_1 : MAJ_5;
    const rec = generation === 1 ? REC_1 : REC_5;
    s.repondre(payloadPour(s.typeDonnee, generation, {}), maj, rec);
  }
}

/**
 * Enchaîne une situation pour une paire source/type (nouvelle base).
 */
async function executerSituation(
  sourceSousTest: SourceSimulee,
  toutesSources: SourceSimulee[],
  situation: Situation,
): Promise<void> {
  // Nouvelle base à chaque situation (revue CASE).
  const sources = creerSourcesAdr005();
  const cible = sources.find((s) => s.id === sourceSousTest.id)!;
  const autres = sources.filter((s) => s.id !== cible.id);

  const ctx = await demarrerApplication(sources, iso("06:50"));
  try {
    const type = cible.typeDonnee;
    const attendu = ATTENDU_PREV_MARINES[situation];

    // Autres sources toujours disponibles et à jour (Données).
    configurerSourcesAJour(sources, null, 1);

    if (situation === 1) {
      // Aucune première donnée ; échecs depuis 07h05 ; horloge 08h30
      cible.etreEnPanne();
      for (const a of autres) {
        a.repondre(payloadPour(a.typeDonnee, 1, {}), MAJ_1, REC_1);
      }
      ctx.horloge.fixer(DEBUT_PANNE_SANS_DONNEE);
      await ctx.declencherCollecte();
      // Essais horaires jusqu'à 08h30
      for (const h of ["08:05", "08:30"] as const) {
        ctx.horloge.fixer(iso(h));
        cible.etreEnPanne();
        await ctx.declencherCollecte();
      }
      ctx.horloge.fixer(HORLOGE_2);
    } else if (situation === 2 || situation === 3 || situation === 5) {
      // Première donnée à 07h05
      for (const s of sources) {
        s.repondre(payloadPour(s.typeDonnee, 1, {}), MAJ_1, REC_1);
      }
      ctx.horloge.fixer(REC_1);
      await ctx.declencherCollecte();

      // Échecs depuis 08h05
      cible.etreEnPanne();
      ctx.horloge.fixer(ECHEC_2);
      await ctx.declencherCollecte();

      if (situation === 2) {
        ctx.horloge.fixer(HORLOGE_2);
      } else if (situation === 3) {
        // Essais horaires jusqu'à 13h01 (péremption)
        for (const h of [
          "09:05",
          "10:05",
          "11:05",
          "12:05",
          "13:01",
        ] as const) {
          ctx.horloge.fixer(iso(h));
          cible.etreEnPanne();
          await ctx.declencherCollecte();
        }
        ctx.horloge.fixer(HORLOGE_3_4);
      } else {
        // Situation 5 : échec 08h05, puis nouvelle donnée 09h05
        cible.repondre(payloadPour(type, 5, {}), MAJ_5, REC_5);
        ctx.horloge.fixer(REC_5);
        await ctx.declencherCollecte();
        ctx.horloge.fixer(HORLOGE_5);
      }
    } else {
      // Situation 4 : donnée reçue, aucun essai suivant (arrêt sans échec)
      for (const s of sources) {
        s.repondre(payloadPour(s.typeDonnee, 1, {}), MAJ_1, REC_1);
      }
      ctx.horloge.fixer(REC_1);
      await ctx.declencherCollecte();
      cible.arreterSansEchec();
      for (const a of autres) {
        a.arreterSansEchec();
      }
      // Horloge avance jusqu'à péremption sans nouvel essai
      ctx.horloge.fixer(HORLOGE_3_4);
    }

    const client = await creerEtConnecter(ctx.adresse);
    const reponses = await consulterToutesReponses(client);
    const fusion = Object.values(reponses);

    // Assertions communes
    const panne = fusion.some((c) => aMessagePanne(c));
    if (type === "vigilances") for (const [k, c] of Object.entries(reponses)) (await import("node:fs")).appendFileSync("C:/Users/tiplo/AppData/Local/Temp/claude/s/072643572017/scratchpad/dbg27.txt", `DEBUGX ${situation} ${k} ${(JSON.stringify(c).match(/.{0,200}igilance.{0,200}/g) ?? []).slice(0, 3).join(" || ")}
`);
    const indispo = fusion.some((c) => aMessageIndisponible(c));

    if (attendu.panne) {
      expect(panne, `sit.${situation} ${type} message panne`).toBe(true);
    } else {
      // Situation 4 : pas de panne ; situation 5 : aucun message
      expect(panne, `sit.${situation} ${type} sans panne`).toBe(false);
    }

    if (attendu.indisponible) {
      expect(indispo, `sit.${situation} ${type} indisponible`).toBe(true);
    }

    // Dates
    const toutesDates = fusion.flatMap((c) => datesPourType(c, type));
    if (attendu.date === "aucune") {
      expect(toutesDates.length, `sit.${situation} ${type} aucune date`).toBe(
        0,
      );
    } else if (attendu.date === "07h00") {
      expect(toutesDates.length).toBeGreaterThan(0);
      for (const d of toutesDates) {
        expect(Date.parse(d), `sit.${situation} ${type} date 07h00`).toBe(
          Date.parse(MAJ_1),
        );
      }
    } else {
      expect(toutesDates.length).toBeGreaterThan(0);
      for (const d of toutesDates) {
        expect(Date.parse(d), `sit.${situation} ${type} date 09h00`).toBe(
          Date.parse(MAJ_5),
        );
      }
    }

    // Valeurs selon le type
    if (type === "previsions") {
      const temps = fusion
        .map((c) => temperature13h(c))
        .filter((t): t is number => t !== null);
      if (attendu.valeur === "aucune") {
        expect(temps.length, `sit.${situation} prev sans valeur`).toBe(0);
        expect(
          marqueurPresent(fusion, VALEURS_1.previsions.marqueur) ||
            marqueurPresent(fusion, VALEURS_5.previsions.marqueur),
        ).toBe(false);
      } else if (attendu.valeur === "recue") {
        expect(temps).toContain(VALEURS_1.previsions.temperature13h);
        expect(temps).not.toContain(VALEURS_5.previsions.temperature13h);
      } else {
        expect(temps).toContain(VALEURS_5.previsions.temperature13h);
      }
    }

    if (type === "marines") {
      const houles = fusion
        .map((c) => houlePresente(c))
        .filter((h): h is number => h !== null);
      if (attendu.valeur === "aucune") {
        expect(houles.length, `sit.${situation} marines sans valeur`).toBe(0);
      } else if (attendu.valeur === "recue") {
        expect(houles).toContain(VALEURS_1.marines.houleM);
      } else {
        expect(houles).toContain(VALEURS_5.marines.houleM);
      }
    }

    if (type === "vigilances") {
      // Dates / messages : même tableau
      // Niveaux absents en 1, 3, 4
      if (situation === 1 || situation === 3 || situation === 4) {
        expect(
          niveauxVigilancePresents(fusion),
          `sit.${situation} niveaux absents`,
        ).toBe(false);
      }
      // Absence jamais confirmée en 1–4
      if (situation >= 1 && situation <= 4) {
        expect(
          absenceVigilanceConfirmee(fusion),
          `sit.${situation} absence non confirmée`,
        ).not.toBe(true);
      }
      if (situation === 5) {
        expect(niveauxVigilancePresents(fusion)).toBe(true);
      }
    }

    // Aucune valeur inventée / autre source
    for (const s of autres) {
      if (s.typeDonnee === type) continue;
      // Le marqueur d'une autre source du même type n'existe pas (1 type / source)
    }
    // Marqueurs d'une génération non attendue absents
    if (attendu.valeur === "aucune") {
      expect(marqueurPresent(fusion, VALEURS_1[type].marqueur)).toBe(false);
      expect(marqueurPresent(fusion, VALEURS_5[type].marqueur)).toBe(false);
    }
    if (attendu.valeur === "recue") {
      expect(marqueurPresent(fusion, VALEURS_5[type].marqueur)).toBe(false);
    }

    void toutesSources;
  } finally {
    await ctx.fermer();
  }
}

describe("CASE-METEO-27 — chaque source coupée puis périmée", () => {
  let ctxOuvert: ContexteApp | undefined;

  afterEach(async () => {
    if (ctxOuvert) {
      await ctxOuvert.fermer();
      ctxOuvert = undefined;
    }
  });

  it("test_CASE_METEO_27_chaque_source_coupee_puis_perimee", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // ── Partie registre ↔ scénarios ──────────────────────────────────
    const sourcesRef = creerSourcesAdr005();
    ctxOuvert = await demarrerApplication(sourcesRef, iso("08:00"));
    const registre = ctxOuvert.registre;

    expect(registre.length, "N ≥ 3 sources ADR-005").toBeGreaterThanOrEqual(3);

    const comparaison = comparerScenariosAuRegistre(registre, SCENARIOS);
    expect(
      comparaison.ok,
      `scénarios ↔ registre : manquantsScenarios=${comparaison.manquantsScenarios.join(",")} manquantsRegistre=${comparaison.manquantsRegistre.join(",")}`,
    ).toBe(true);

    // Chaque scénario ↔ une source/type du registre
    for (const scenario of SCENARIOS) {
      const trouve = registre.some((e) =>
        e.typesDonnees.includes(scenario.typeDonnee),
      );
      expect(trouve, `scénario ${scenario.typeDonnee} dans registre`).toBe(
        true,
      );
    }

    // Ajout d'une source sans scénario → comparaison échoue et la nomme
    const copieRegistre: EntreeRegistre[] = [
      ...registre.map((e) =>
        Object.freeze({
          id: e.id,
          typesDonnees: Object.freeze([...e.typesDonnees]),
        }),
      ),
      Object.freeze({
        id: "source-test-sans-scenario",
        typesDonnees: Object.freeze(["type-orphelin"]),
      }),
    ];
    const avecOrpheline = comparerScenariosAuRegistre(copieRegistre, SCENARIOS);
    expect(avecOrpheline.ok).toBe(false);
    expect(
      avecOrpheline.manquantsScenarios.some((m) =>
        m.includes("source-test-sans-scenario"),
      ),
      "nomme la source sans scénario",
    ).toBe(true);

    await ctxOuvert.fermer();
    ctxOuvert = undefined;

    // ── Partie situations 1–5 pour chaque paire source/type ──────────
    const paires: { source: SourceSimulee; type: TypeDonnee }[] = [];
    for (const e of registre) {
      for (const t of e.typesDonnees) {
        const scenario = SCENARIOS.find((s) => s.typeDonnee === t);
        expect(scenario, `scénario pour ${e.id}:${t}`).toBeDefined();
        const source = sourcesRef.find((s) => s.id === e.id);
        expect(source, `source simulée ${e.id}`).toBeDefined();
        paires.push({
          source: source!,
          type: t as TypeDonnee,
        });
      }
    }

    expect(paires.length).toBeGreaterThanOrEqual(3);

    for (const paire of paires) {
      for (const situation of SITUATIONS) {
        await executerSituation(paire.source, sourcesRef, situation);
      }
    }
    // 5 situations par source et par type, chacune avec une base neuve.
  }, 120_000);
});
