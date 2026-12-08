/**
 * CASE-METEO-30 — Élément nommé dans chaque message d'indisponibilité
 * (SPEC-METEO-06 AC-6, SPEC-METEO-02 cas limite 2 ; REQ-103, R-07 ;
 * ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : `creerApplication` + `Horloge` + `SourceSimulee` +
 * `db-test` (TZ=UTC) ; messages lus dans les réponses normales ; une seule
 * donnée indisponible par situation (sauf partie « deux zones »).
 *
 * Frontière : comparateur → COMP-01 ; valeurs/dates panne → METEO-27 ;
 * sans zone → METEO-10 ; autres données → METEO-28 ; critère sentier →
 * TRAIL-21 ; R-09 → CALC-38 ; affichage → METEO-43/41 / TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 → SRV-DOM-016 (`signature-server-domain.md`)
 * - Routes trail / météo / spot ← SRV-CTL-004, 006, 007
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_OUVERT` ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import type { TypeDonneeSource } from "../../../src/types/weather-source.types.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const INSTANT = `${JOUR}T08:00:00.000${FUSEAU}`;
const MAJ = `${JOUR}T07:00:00.000${FUSEAU}`;
const REC = `${JOUR}T07:05:00.000${FUSEAU}`;
const DEPART = `${JOUR}T09:00:00.000${FUSEAU}`;
const AGE_MAX_H = 6;

/** Identifiants techniques ≠ noms — Données CASE. */
const ID_ZONE_MAFATE = "z-101";
const ID_ZONE_OUEST = "z-202";
const ID_ZONE_PLAINE = "z-303";
const NOM_ZONE_MAFATE = "Cirque de Mafate";
const NOM_ZONE_OUEST = "Côte Ouest";
const NOM_ZONE_PLAINE = "Plaine des Cafres";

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

const ID_S_BORD = uuidTest("meteo30-s-bord");
const ID_S_HAUT = uuidTest("meteo30-s-haut");
const ID_S_CRETES = uuidTest("meteo30-s-cretes");
const NOM_S_BORD = "Sentier du Bord";
const NOM_S_HAUT = "Sentier Haut";
const NOM_S_CRETES = "Sentier des Crêtes";

const ID_SPOT_TEMOIN = uuidTest("meteo30-spot-temoin");
const ID_SPOT_ISOLE = uuidTest("meteo30-spot-isole");
const NOM_SPOT_TEMOIN = "Spot Témoin";
const NOM_SPOT_ISOLE = "Spot Isolé";

const ID_J_DEPART = uuidTest("meteo30-j-depart");
const ID_J_1 = uuidTest("meteo30-j-1");
const ID_J_2 = uuidTest("meteo30-j-2");
const ID_J_ARRIVEE = uuidTest("meteo30-j-arrivee");

const PORTION_SANS_ZONE = "portion du km 2 au km 2,5";
const MENTION_HORS_ZONES = "hors des zones météo couvertes";

const TERMES_INTERDITS = Object.freeze(["ce secteur", "cette zone"] as const);

const TOUS_LES_NOMS = Object.freeze([
  NOM_ZONE_MAFATE,
  NOM_ZONE_OUEST,
  NOM_ZONE_PLAINE,
  NOM_S_BORD,
  NOM_S_HAUT,
  NOM_S_CRETES,
  NOM_SPOT_TEMOIN,
  NOM_SPOT_ISOLE,
] as const);

const TOUS_LES_IDS = Object.freeze([
  ID_ZONE_MAFATE,
  ID_ZONE_OUEST,
  ID_ZONE_PLAINE,
  ID_S_BORD,
  ID_S_HAUT,
  ID_S_CRETES,
  ID_SPOT_TEMOIN,
  ID_SPOT_ISOLE,
] as const);

const LAT = -21.1;
const LON_OUEST = 55.25;
const LON_MAFATE = 55.45;
const LON_PLAINE = 55.55;
const ALT_M = 400;

type Situation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

type AttenduMessage = {
  readonly n: Situation;
  readonly consultation: "itineraire" | "spot-temoin" | "spot-isole";
  readonly donneeIndispo: string;
  readonly nomsPresents: readonly string[];
  readonly horsZones: boolean;
  readonly typeDonnee: string; // libellé affiché (« prévisions »), pas le code source
};

const SITUATIONS: readonly AttenduMessage[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    consultation: "itineraire" as const,
    donneeIndispo: "prévisions",
    nomsPresents: Object.freeze([NOM_ZONE_MAFATE, NOM_S_HAUT, NOM_S_CRETES]),
    horsZones: false,
    typeDonnee: "prévisions",
  }),
  Object.freeze({
    n: 2 as const,
    consultation: "spot-temoin" as const,
    donneeIndispo: "prévisions",
    nomsPresents: Object.freeze([NOM_ZONE_OUEST, NOM_SPOT_TEMOIN]),
    horsZones: false,
    typeDonnee: "prévisions",
  }),
  Object.freeze({
    n: 3 as const,
    consultation: "itineraire" as const,
    donneeIndispo: "vigilances",
    nomsPresents: Object.freeze([NOM_ZONE_MAFATE, NOM_S_HAUT, NOM_S_CRETES]),
    horsZones: false,
    typeDonnee: "vigilances",
  }),
  Object.freeze({
    n: 4 as const,
    consultation: "spot-temoin" as const,
    donneeIndispo: "vigilances",
    nomsPresents: Object.freeze([NOM_ZONE_OUEST, NOM_SPOT_TEMOIN]),
    horsZones: false,
    typeDonnee: "vigilances",
  }),
  Object.freeze({
    n: 5 as const,
    consultation: "itineraire" as const,
    donneeIndispo: "météo",
    nomsPresents: Object.freeze([NOM_S_BORD, PORTION_SANS_ZONE]),
    horsZones: true,
    typeDonnee: "météo",
  }),
  Object.freeze({
    n: 6 as const,
    consultation: "spot-isole" as const,
    donneeIndispo: "météo",
    nomsPresents: Object.freeze([NOM_SPOT_ISOLE]),
    horsZones: true,
    typeDonnee: "météo",
  }),
  Object.freeze({
    n: 7 as const,
    consultation: "spot-temoin" as const,
    donneeIndispo: "données marines",
    nomsPresents: Object.freeze([NOM_SPOT_TEMOIN]),
    horsZones: false,
    typeDonnee: "marines",
  }),
  Object.freeze({
    n: 8 as const,
    consultation: "itineraire" as const,
    donneeIndispo: "état",
    nomsPresents: Object.freeze([NOM_S_HAUT]),
    horsZones: false,
    typeDonnee: "état",
  }),
  Object.freeze({
    n: 9 as const,
    consultation: "itineraire" as const,
    donneeIndispo: "points d'eau",
    nomsPresents: Object.freeze([NOM_S_BORD, NOM_S_HAUT, NOM_S_CRETES]),
    horsZones: false,
    typeDonnee: "points d'eau",
  }),
]);

const COMPTE = Object.freeze({
  identifiant: "utilisateur.meteo30@exemple.re",
  motDePasse: "Sentier-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  mode: "repondre" | "panne";
  secteursEnPanne: Set<string>;
  payloads: Map<string, unknown>;
  maj: string;
  rec: string;
  repondreSecteur: (id: string, payload: unknown) => void;
  panneGlobale: () => void;
  panneSecteur: (id: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  sources: Record<string, SourceSimulee>;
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

function creerHorlogePilotable(iso: string): HorlogePilotable {
  let courant = iso;
  return {
    maintenant: () => new Date(courant),
    fixer: (v: string) => {
      courant = v;
    },
  };
}

function polygone(
  lonMin: number,
  lonMax: number,
  latMin: number,
  latMax: number,
) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ],
  });
}

function decoupage(avecTrouOuest: boolean) {
  const geomOuest = avecTrouOuest
    ? {
        type: "MultiPolygon" as const,
        coordinates: [
          polygone(
            LON_OUEST - 0.03,
            LON_OUEST + (2 / 3) * 0.05,
            LAT - 0.05,
            LAT + 0.05,
          ).coordinates,
          polygone(
            LON_OUEST + (2.5 / 3) * 0.05,
            LON_OUEST + 0.05,
            LAT - 0.05,
            LAT + 0.05,
          ).coordinates,
        ],
      }
    : polygone(LON_OUEST - 0.03, LON_OUEST + 0.05, LAT - 0.05, LAT + 0.05);

  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_ZONE_OUEST,
        properties: Object.freeze({
          identifiant: ID_ZONE_OUEST,
          nom: NOM_ZONE_OUEST,
          type: "secteur_altitude",
        }),
        // Côte Ouest : sauf trou km 2–2,5 en situation 5
        geometry: geomOuest,
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_MAFATE,
        properties: Object.freeze({
          identifiant: ID_ZONE_MAFATE,
          nom: NOM_ZONE_MAFATE,
          type: "secteur_altitude",
        }),
        geometry: polygone(
          LON_OUEST + 0.05,
          LON_MAFATE + 0.05,
          LAT - 0.05,
          LAT + 0.05,
        ),
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_PLAINE,
        properties: Object.freeze({
          identifiant: ID_ZONE_PLAINE,
          nom: NOM_ZONE_PLAINE,
          type: "secteur_altitude",
        }),
        geometry: polygone(
          LON_PLAINE - 0.04,
          LON_PLAINE + 0.04,
          LAT - 0.05,
          LAT + 0.05,
        ),
      },
    ],
  });
}

function creerLecteur(avecTrouOuest: boolean): LecteurDonneesDemarrage {
  const fichier = decoupage(avecTrouOuest);
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo30-valide-pour-tests",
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

function payloadPrev(zoneId: string): unknown {
  return gelerProfond({
    zoneId,
    temperatureC: 20,
    previsionsHoraires: Object.freeze(
      ["09:00", "10:00", "11:00", "12:00"].map((h) =>
        Object.freeze({
          debutIso: `${JOUR}T${h}:00.000${FUSEAU}`,
          temperatureC: 20,
          pluieMm: 0,
          ventMoyenKmh: 10,
          rafalesKmh: 10,
        }),
      ),
    ),
  });
}

function payloadVig(zoneId: string): unknown {
  return gelerProfond({
    zoneId,
    vigilanceMajeure: false,
    niveau: "vert",
    absenceConfirmee: true,
  });
}

function payloadMarines(spotId: string): unknown {
  return gelerProfond({ spotId, houleM: 1.0 });
}

function payloadEtat(sentierId: string): unknown {
  return gelerProfond({ sentierId, etat: ETAT_SENTIER_OUVERT });
}

function payloadEau(): unknown {
  return gelerProfond({
    points: Object.freeze([
      Object.freeze({ id: "pe-1", sentierId: ID_S_BORD }),
      Object.freeze({ id: "pe-2", sentierId: ID_S_HAUT }),
      Object.freeze({ id: "pe-3", sentierId: ID_S_CRETES }),
    ]),
  });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    secteursEnPanne: new Set(),
    payloads: new Map(),
    maj: MAJ,
    rec: REC,
    repondreSecteur(sid, payload) {
      source.payloads.set(sid, payload);
      source.mode = "repondre";
    },
    panneGlobale() {
      source.mode = "panne";
      source.payloads.clear();
    },
    panneSecteur(sid) {
      source.secteursEnPanne.add(sid);
      source.payloads.delete(sid);
    },
    etreEnPanne() {
      source.panneGlobale();
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: {
      zoneId?: string;
      spotId?: string;
      sentierId?: string;
      id?: string;
    }) {
      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error(`panne ${source.id}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      const sid = String(
        secteur.zoneId ??
          secteur.spotId ??
          secteur.sentierId ??
          secteur.id ??
          "",
      );
      if (sid && source.secteursEnPanne.has(sid)) {
        return Promise.reject(
          Object.assign(new Error(`panne ${sid}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      const payload = source.payloads.get(sid) ?? source.payloads.get("*");
      if (payload === undefined) {
        return Promise.reject(
          Object.assign(new Error(`pas de donnée ${source.id}/${sid}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.maj,
          dateReception: source.rec,
          natureDate: "producteur",
          donnees: payload,
        }),
      );
    },
  };
  return source;
}

function configurerSourcesCompletes(
  sources: Record<string, SourceSimulee>,
): void {
  sources.previsions!.repondreSecteur(
    ID_ZONE_OUEST,
    payloadPrev(ID_ZONE_OUEST),
  );
  sources.previsions!.repondreSecteur(
    ID_ZONE_MAFATE,
    payloadPrev(ID_ZONE_MAFATE),
  );
  sources.previsions!.repondreSecteur(
    ID_ZONE_PLAINE,
    payloadPrev(ID_ZONE_PLAINE),
  );

  sources.vigilances!.repondreSecteur(ID_ZONE_OUEST, payloadVig(ID_ZONE_OUEST));
  sources.vigilances!.repondreSecteur(
    ID_ZONE_MAFATE,
    payloadVig(ID_ZONE_MAFATE),
  );
  sources.vigilances!.repondreSecteur(
    ID_ZONE_PLAINE,
    payloadVig(ID_ZONE_PLAINE),
  );

  sources.marines!.repondreSecteur(
    ID_SPOT_TEMOIN,
    payloadMarines(ID_SPOT_TEMOIN),
  );

  sources.etat!.repondreSecteur(ID_S_BORD, payloadEtat(ID_S_BORD));
  sources.etat!.repondreSecteur(ID_S_HAUT, payloadEtat(ID_S_HAUT));
  sources.etat!.repondreSecteur(ID_S_CRETES, payloadEtat(ID_S_CRETES));

  sources.points_eau!.repondreSecteur("*", payloadEau());
}

/**
 * Applique une seule indisponibilité — revue CASE.
 * N° 5 et 6 : pas de panne, point hors zone (géométrie).
 */
function appliquerIndisponibilite(
  sources: Record<string, SourceSimulee>,
  n: Situation | "deux-zones",
): void {
  configurerSourcesCompletes(sources);

  if (n === 1) {
    sources.previsions!.panneSecteur(ID_ZONE_MAFATE);
  } else if (n === 2) {
    sources.previsions!.panneSecteur(ID_ZONE_OUEST);
  } else if (n === 3) {
    sources.vigilances!.panneSecteur(ID_ZONE_MAFATE);
  } else if (n === 4) {
    sources.vigilances!.panneSecteur(ID_ZONE_OUEST);
  } else if (n === 5 || n === 6) {
    // Aucune panne — hors découpage
  } else if (n === 7) {
    sources.marines!.panneGlobale();
  } else if (n === 8) {
    sources.etat!.panneSecteur(ID_S_HAUT);
  } else if (n === 9) {
    sources.points_eau!.panneGlobale();
  } else {
    // Deux zones : prévisions Mafate + Côte Ouest
    sources.previsions!.panneSecteur(ID_ZONE_MAFATE);
    sources.previsions!.panneSecteur(ID_ZONE_OUEST);
  }
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  // Jonctions : départ (Ouest) → J1 → S_HAUT → J2 → S_CRETES → arrivée (Mafate)
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_J_DEPART,
      LON_OUEST,
      LAT,
      ALT_M,
      ID_J_1,
      LON_OUEST + 0.05,
      ID_J_2,
      LON_MAFATE,
      ID_J_ARRIVEE,
      LON_MAFATE + 0.02,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $11::timestamptz),
       ($3, 'sentier', $4, $11::timestamptz),
       ($5, 'sentier', $6, $11::timestamptz),
       ($7, 'spot_peche', $8, $11::timestamptz),
       ($9, 'spot_peche', $10, $11::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [
      ID_S_BORD,
      NOM_S_BORD,
      ID_S_HAUT,
      NOM_S_HAUT,
      ID_S_CRETES,
      NOM_S_CRETES,
      ID_SPOT_TEMOIN,
      NOM_SPOT_TEMOIN,
      ID_SPOT_ISOLE,
      NOM_SPOT_ISOLE,
      INSTANT,
    ],
  );

  // Sentier du Bord : traverse un trou sans zone (km 2–2,5)
  const lonTrouDebut = LON_OUEST + 0.025;
  const lonTrouFin = LON_OUEST + 0.035;
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       3000, 100, 100
     )
     ON CONFLICT (id) DO UPDATE SET trace = EXCLUDED.trace`,
    [
      ID_S_BORD,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_OUEST, LAT, ALT_M],
          [lonTrouDebut, LAT, ALT_M],
          [lonTrouFin, LAT, ALT_M],
          [LON_OUEST + 0.05, LAT, ALT_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES
       ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 50, 50),
       ($3, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 2000, 50, 50)
     ON CONFLICT (id) DO UPDATE SET trace = EXCLUDED.trace`,
    [
      ID_S_HAUT,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_OUEST + 0.05, LAT, ALT_M],
          [LON_MAFATE, LAT, ALT_M],
        ],
      }),
      ID_S_CRETES,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_MAFATE, LAT, ALT_M],
          [LON_MAFATE + 0.02, LAT, ALT_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $5), ($2, $5), ($2, $6), ($3, $6), ($3, $7), ($4, $7)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_J_DEPART,
      ID_J_1,
      ID_J_2,
      ID_J_ARRIVEE,
      ID_S_BORD,
      ID_S_HAUT,
      ID_S_CRETES,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position`,
    [
      ID_SPOT_TEMOIN,
      LON_OUEST,
      LAT,
      ID_SPOT_ISOLE,
      LON_PLAINE + 0.15,
      LAT + 0.2, // hors de toutes les zones
    ],
  );
}

async function demarrer(n: Situation | "deux-zones"): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT);
  const sources = {
    previsions: creerSource("src-prev", "previsions"),
    vigilances: creerSource("src-vig", "vigilances"),
    marines: creerSource("src-mar", "marines"),
    etat: creerSource("src-etat", "etat_sentiers"),
    points_eau: creerSource("src-eau", "points_eau"),
  };
  appliquerIndisponibilite(sources, n);

  const avecTrouOuest = n === 5;
  const registre = Object.values(sources);
  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(avecTrouOuest),
    decoupageMeteo: decoupage(avecTrouOuest),
    registreSources: registre,
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_H,
      "age_max.marines": AGE_MAX_H,
      "age_max.vigilances": AGE_MAX_H,
      "age_max.etat_sentiers": AGE_MAX_H,
    }),
    catalogueSources: gelerProfond(
      Object.fromEntries(
        registre.map((s) => [
          s.id,
          { sourceGratuite: true, typesDonnees: [s.typeDonnee] },
        ]),
      ),
    ),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const basePluieMs = Math.floor(Date.parse(INSTANT) / 3_600_000) * 3_600_000;
  const zonesPluie: string[] = [ID_ZONE_PLAINE];
  if (n !== 2 && n !== "deux-zones") zonesPluie.push(ID_ZONE_OUEST);
  if (n !== 1 && n !== "deux-zones") zonesPluie.push(ID_ZONE_MAFATE);
  for (const zoneId of zonesPluie) {
    for (let h = 1; h <= 48; h += 1) {
      const slot = new Date(basePluieMs - h * 3_600_000).toISOString();
      await dependances.accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, 'src-prev', $3::timestamptz)
         ON CONFLICT (zone_id, creneau) DO NOTHING`,
        [zoneId, slot, MAJ],
      );
    }
  }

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
    sources,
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

async function consulter(
  client: ClientTest,
  consultation: AttenduMessage["consultation"],
): Promise<unknown> {
  if (consultation === "itineraire") {
    const { statut, corps } = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departId: ID_J_DEPART,
        arriveeId: ID_J_ARRIVEE,
        heureDepart: DEPART,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    });
    expect(statut).toBeLessThan(500);
    expect(statut).not.toBe(401);
    return corps;
  }
  const id = consultation === "spot-temoin" ? ID_SPOT_TEMOIN : ID_SPOT_ISOLE;
  const { statut, corps } = await lireJson(client, `/api/spots/${id}`);
  expect(statut).toBeLessThan(500);
  expect(statut).not.toBe(401);
  return corps;
}

/**
 * Textes des messages d'indisponibilité dans la réponse
 * (champs message / motif / libelle / textes écran agrégés).
 */
function extraireTextesMessages(corps: unknown): string[] {
  const textes: string[] = [];
  const parcours = (n: unknown): void => {
    if (n === null || typeof n !== "object") {
      if (typeof n === "string" && n.length > 0) textes.push(n);
      return;
    }
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    const candidats = [
      o.message,
      o.messages,
      o.motif,
      o.libelle,
      o.texte,
      o.detail,
      o.indisponibilite,
      o.avertissement,
    ];
    for (const c of candidats) {
      if (typeof c === "string") textes.push(c);
      else if (Array.isArray(c)) {
        for (const e of c) {
          if (typeof e === "string") textes.push(e);
          else if (e && typeof e === "object") {
            const m = e as Record<string, unknown>;
            if (typeof m.message === "string") textes.push(m.message);
            if (typeof m.texte === "string") textes.push(m.texte);
            if (typeof m.libelle === "string") textes.push(m.libelle);
          }
        }
      } else if (c && typeof c === "object") {
        parcours(c);
      }
    }
    // Continuer le parcours pour structures imbriquées
    for (const [k, v] of Object.entries(o)) {
      if (
        k === "message" ||
        k === "messages" ||
        k === "motif" ||
        k === "libelle" ||
        k === "texte"
      ) {
        continue;
      }
      if (typeof v === "object") parcours(v);
    }
  };
  parcours(corps);

  // Repli : si aucun champ dédié, sérialiser les nœuds « indisponible »
  if (textes.length === 0) {
    const t = JSON.stringify(corps);
    if (/indisponible|hors des zones|perime|périmé/i.test(t)) {
      textes.push(t);
    }
  }
  return textes;
}

function texteComplet(messages: string[]): string {
  return messages.join("\n");
}

function contientNom(texte: string, nom: string): boolean {
  return texte.includes(nom);
}

function contientIgnoreCase(texte: string, fragment: string): boolean {
  return texte.toLowerCase().includes(fragment.toLowerCase());
}

function assertMessageSituation(corps: unknown, attendu: AttenduMessage): void {
  const messages = extraireTextesMessages(corps);
  expect(messages.length, `n°${attendu.n} au moins un message`).toBeGreaterThan(
    0,
  );
  const texte = texteComplet(messages);

  // Noms présents
  for (const nom of attendu.nomsPresents) {
    expect(contientNom(texte, nom), `n°${attendu.n} nomme « ${nom} »`).toBe(
      true,
    );
  }

  // Autres noms du test absents
  for (const nom of TOUS_LES_NOMS) {
    if (attendu.nomsPresents.includes(nom)) continue;
    // « portion… » n'est pas dans TOUS_LES_NOMS
    expect(
      contientNom(texte, nom),
      `n°${attendu.n} n'inclut pas « ${nom} »`,
    ).toBe(false);
  }

  // Identifiants techniques absents
  for (const id of TOUS_LES_IDS) {
    expect(
      contientNom(texte, id),
      `n°${attendu.n} pas d'id technique ${id}`,
    ).toBe(false);
  }

  // Termes interdits (insensible à la casse)
  for (const terme of TERMES_INTERDITS) {
    expect(
      contientIgnoreCase(texte, terme),
      `n°${attendu.n} pas « ${terme} »`,
    ).toBe(false);
  }

  // Type de donnée
  expect(
    contientIgnoreCase(texte, attendu.typeDonnee) ||
      contientIgnoreCase(texte, attendu.donneeIndispo),
    `n°${attendu.n} indique le type « ${attendu.typeDonnee} »`,
  ).toBe(true);

  // Hors zones
  if (attendu.horsZones) {
    expect(
      contientIgnoreCase(texte, MENTION_HORS_ZONES),
      `n°${attendu.n} mention hors zones`,
    ).toBe(true);
    expect(contientNom(texte, NOM_ZONE_MAFATE)).toBe(false);
    expect(contientNom(texte, NOM_ZONE_OUEST)).toBe(false);
    expect(contientNom(texte, NOM_ZONE_PLAINE)).toBe(false);
  }
}

describe("CASE-METEO-30 — élément nommé dans chaque message", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_30_element_nomme_dans_chaque_message", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // Les ids techniques ne contiennent aucun nom attendu (revue CASE).
    for (const id of TOUS_LES_IDS) {
      for (const nom of TOUS_LES_NOMS) {
        expect(id.toLowerCase().includes(nom.toLowerCase())).toBe(false);
      }
    }

    // ── 9 situations séparées ──────────────────────────────────────
    for (const sit of SITUATIONS) {
      ctx = await demarrer(sit.n);
      await ctx.declencherCollecte();
      const client = await connecter(ctx.adresse);
      const corps = await consulter(client, sit.consultation);
      assertMessageSituation(corps, sit);
      await ctx.fermer();
      ctx = undefined;
    }

    // ── Deux zones indisponibles à la fois ─────────────────────────
    ctx = await demarrer("deux-zones");
    await ctx.declencherCollecte();
    const client = await connecter(ctx.adresse);
    const corps = await consulter(client, "itineraire");
    const messages = extraireTextesMessages(corps);
    expect(messages.length, "au moins 2 messages").toBeGreaterThanOrEqual(2);

    const texteMafate = messages.find(
      (m) => m.includes(NOM_ZONE_MAFATE) && m.includes("prévisions"),
    );
    const texteOuest = messages.find(
      (m) => m.includes(NOM_ZONE_OUEST) && m.includes("prévisions"),
    );
    expect(texteMafate, "message Cirque de Mafate").toBeDefined();
    expect(texteOuest, "message Côte Ouest").toBeDefined();

    // Message Mafate : sentiers Haut + Crêtes, pas Bord
    expect(texteMafate!).toContain(NOM_S_HAUT);
    expect(texteMafate!).toContain(NOM_S_CRETES);
    expect(texteMafate!).not.toContain(NOM_S_BORD);
    expect(texteMafate!).not.toContain(NOM_ZONE_OUEST);

    // Message Ouest : Sentier du Bord, pas Haut/Crêtes
    expect(texteOuest!).toContain(NOM_S_BORD);
    expect(texteOuest!).not.toContain(NOM_S_HAUT);
    expect(texteOuest!).not.toContain(NOM_S_CRETES);
    expect(texteOuest!).not.toContain(NOM_ZONE_MAFATE);

    // Pas de mélange dans un seul message d'indisponibilité (hors résumé global du verdict)
    for (const m of messages.filter((msg) => !msg.startsWith("Verdict "))) {
      const aMafate = m.includes(NOM_ZONE_MAFATE);
      const aOuest = m.includes(NOM_ZONE_OUEST);
      expect(
        !(aMafate && aOuest),
        "pas de message qui mélange les deux zones",
      ).toBe(true);
    }

    for (const m of messages) {
      for (const terme of TERMES_INTERDITS) {
        expect(contientIgnoreCase(m, terme)).toBe(false);
      }
      for (const id of TOUS_LES_IDS) {
        expect(m.includes(id)).toBe(false);
      }
    }
  });
});
