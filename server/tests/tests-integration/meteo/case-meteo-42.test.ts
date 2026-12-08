/**
 * CASE-METEO-42 — Historique d'une zone retirée ni complété ni utilisé
 * (SPEC-METEO-05 cas limite 5 ; P-13 ; R-10 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : même `db-test`, changement
 * du GeoJSON de découpage, `creerApplication` / services recréés à 10h30 ;
 * collecte `SourceSimulee` + cumul domaine ; TZ=UTC.
 *
 * Frontière : METEO-08 (sentiers/spots) ; METEO-33 / ARCH-18 (liste) ;
 * PECHE-02 / REF-29 (effets) ; METEO-24 (purge) ; même id remis hors scope.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `creerServiceCollecteMeteo` ← SRV-SVC-021
 * - `creerDepotCacheMeteo` ← SRV-LIB-013
 * - `calculerCumulPluies` ← SRV-DOM-016 → SRV-DOM-012
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage` / `DepotMeteo`
 *   ← SRV-TYP-001, 008, 013, 006
 * - `FUSEAU_REUNION` ← SHD-CST-007
 * - Helpers `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { afterEach, describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { creerApplication } from "../../../src/app.js";
import { calculerCumulPluies } from "../../../src/domain/meteo/index.js";
import { creerSourceQuotaRepository } from "../../../src/libs/db/source-quota.repository.js";
import { creerDepotCacheMeteo } from "../../../src/libs/db/weather-cache.repository.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { DepotMeteo } from "../../../src/types/weather-repository.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";
const AGE_MAX_HEURES = 6;
const DUREE_CONSERVATION_HEURES = 72;

const ID_A1 = "A-1";
const ID_A2 = "A-2";
const ID_B = "B";
const NOM_A = "Zone A";
const ID_SOURCE = "src-previsions-meteo42";

const PLUIE_A1 = 0.5;
const PLUIE_B = 0.25;
const PLUIE_A2 = 1;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureZone = {
  readonly type: "Feature";
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: PolygoneGeoJson;
};

type FeatureCollection = {
  readonly type: "FeatureCollection";
  readonly features: readonly FeatureZone[];
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  zonesDemandees: string[];
  historiqueZones: string[][];
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
  resetZones: () => void;
};

type FichierDecoupage = { contenu: FeatureCollection };

type Contexte = {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  accesBdd: AccesBdd;
  depot: DepotMeteo;
  dependances: Record<string, unknown>;
  collecterMaintenant: () => Promise<void>;
  lirePluies: (zoneId: string) => Promise<readonly Record<string, unknown>[]>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function instant(jour: string, hhMm: string): string {
  return `${jour}T${hhMm}:00.000${FUSEAU}`;
}

function creneau(jour: string, heure: number): string {
  return instant(jour, `${String(heure).padStart(2, "0")}:00`);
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

function polygoneRect(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): PolygoneGeoJson {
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

/** Premier découpage : A-1 + B — Gherkin. */
function decoupage1(): FeatureCollection {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_A1,
        properties: Object.freeze({
          identifiant: ID_A1,
          nom: NOM_A,
          type: "secteur_altitude",
        }),
        geometry: polygoneRect(55.2, -21.2, 55.4, -21.0),
      },
      {
        type: "Feature" as const,
        id: ID_B,
        properties: Object.freeze({
          identifiant: ID_B,
          nom: "Zone B",
          type: "secteur_altitude",
        }),
        geometry: polygoneRect(55.4, -21.2, 55.6, -21.0),
      },
    ],
  });
}

/** Second découpage : A-2 (même nom, emprise plus grande) + B — Gherkin / P-13. */
function decoupage2(): FeatureCollection {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_A2,
        properties: Object.freeze({
          identifiant: ID_A2,
          nom: NOM_A,
          type: "secteur_altitude",
        }),
        // Emprise plus grande que A-1, dans celle de La Réunion.
        geometry: polygoneRect(55.2, -21.25, 55.45, -20.95),
      },
      {
        type: "Feature" as const,
        id: ID_B,
        properties: Object.freeze({
          identifiant: ID_B,
          nom: "Zone B",
          type: "secteur_altitude",
        }),
        geometry: polygoneRect(55.4, -21.2, 55.6, -21.0),
      },
    ],
  });
}

function creerLecteur(fichier: FichierDecoupage): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo42-valide-pour-tests",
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
        return Promise.resolve(JSON.stringify(fichier.contenu));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson")
      ) {
        return Promise.resolve(structuredClone(fichier.contenu));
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
    dateMaj: instant(JOUR_15, "10:00"),
    dateReception: instant(JOUR_15, "10:05"),
    zonesDemandees: [],
    historiqueZones: [],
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
    resetZones() {
      source.zonesDemandees = [];
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      source.zonesDemandees.push(zoneId);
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

/**
 * Heure de MAJ + suivantes jusqu'à finJour 23h, sans heure passée — Données.
 */
function previsionsDepuis(
  jourMaj: string,
  heureMaj: number,
  pluieMm: number,
  finJour: string = JOUR_17,
): readonly Record<string, unknown>[] {
  const heures: Record<string, unknown>[] = [];
  let jour = jourMaj;
  let h = heureMaj;
  while (true) {
    heures.push(
      gelerProfond({
        debutIso: creneau(jour, h),
        pluieMm,
        temperatureC: 20,
        ventMoyenKmh: 10,
        rafalesKmh: 15,
      }),
    );
    if (jour === finJour && h === 23) break;
    h += 1;
    if (h >= 24) {
      h = 0;
      if (jour === JOUR_14) jour = JOUR_15;
      else if (jour === JOUR_15) jour = JOUR_16;
      else if (jour === JOUR_16) jour = JOUR_17;
      else break;
    }
  }
  return Object.freeze(heures);
}

async function preparerZones(
  accesBdd: AccesBdd,
  ids: readonly string[],
): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions', 'Prévisions et pluies horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );
  const wktParZone: Record<string, string> = {
    [ID_A1]:
      "MULTIPOLYGON(((55.20 -21.20, 55.40 -21.20, 55.40 -21.00, 55.20 -21.00, 55.20 -21.20)))",
    [ID_A2]:
      "MULTIPOLYGON(((55.15 -21.25, 55.45 -21.25, 55.45 -20.95, 55.15 -20.95, 55.15 -21.25)))",
    [ID_B]:
      "MULTIPOLYGON(((55.40 -21.20, 55.60 -21.20, 55.60 -21.00, 55.40 -21.00, 55.40 -21.20)))",
  };
  for (const id of ids) {
    const wkt =
      wktParZone[id] ??
      "MULTIPOLYGON(((55.20 -21.20, 55.60 -21.20, 55.60 -21.00, 55.20 -21.00, 55.20 -21.20)))";
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, $2, 'commune', ST_SetSRID(ST_GeomFromText($3), 4326), NULL, NULL)
       ON CONFLICT (zone_id) DO UPDATE SET
         nom = EXCLUDED.nom,
         type_zone = EXCLUDED.type_zone,
         emprise = EXCLUDED.emprise`,
      [id, id === ID_A1 || id === ID_A2 ? NOM_A : id, wkt],
    );
  }
}

/** Historique 14/01 10h → 15/01 09h — Gherkin. */
async function insererHistoriqueDepart(accesBdd: AccesBdd): Promise<void> {
  let jour = JOUR_14;
  let heure = 10;
  while (!(jour === JOUR_15 && heure === 10)) {
    for (const [zoneId, pluie] of [
      [ID_A1, PLUIE_A1],
      [ID_B, PLUIE_B],
    ] as const) {
      const debut = creneau(jour, heure);
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, $3, $4, $2::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE SET
           hauteur = EXCLUDED.hauteur,
           source = EXCLUDED.source,
           maj_le = EXCLUDED.maj_le`,
        [zoneId, debut, pluie, ID_SOURCE],
      );
    }
    heure += 1;
    if (heure >= 24) {
      heure = 0;
      jour = JOUR_15;
    }
  }
}

function resoudreDepot(
  dependances: Record<string, unknown>,
  accesBdd: AccesBdd,
): DepotMeteo {
  for (const cle of [
    "depotMeteo",
    "depotCacheMeteo",
    "weatherCacheRepository",
  ]) {
    const c = dependances[cle];
    if (c !== null && typeof c === "object") return c as DepotMeteo;
  }
  // DepotMeteo complet : cache + compteurs de quota, comme le service.
  return Object.freeze({
    ...creerDepotCacheMeteo({ accesBdd }),
    ...creerSourceQuotaRepository({ accesBdd }),
  });
}

async function demarrerContexte(options: {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  fichierDecoupage: FichierDecoupage;
  accesBddExistant?: AccesBdd;
  reinitialiser?: boolean;
}): Promise<Contexte> {
  const { horloge, source, fichierDecoupage } = options;
  const lecteur = creerLecteur(fichierDecoupage);

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: fichierDecoupage.contenu,
    accesBdd: options.accesBddExistant,
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "pluies.duree_conservation": DUREE_CONSERVATION_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as Record<string, unknown> & { accesBdd: AccesBdd };

  if (options.reinitialiser !== false && !options.accesBddExistant) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerZones(dependances.accesBdd, [ID_A1, ID_B]);
    await insererHistoriqueDepart(dependances.accesBdd);
  }

  // Recréation applicative (Composition Root) — Revue.
  creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );

  const depot = resoudreDepot(dependances, dependances.accesBdd);
  const serviceCollecte = creerServiceCollecteMeteo({
    horloge: (dependances.horloge ?? horloge) as unknown as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["horloge"],
    configValidee: dependances.configValidee as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["configValidee"],
    registreSources: (dependances.registreSources ?? [
      source,
    ]) as unknown as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["registreSources"],
    accesBdd: dependances.accesBdd,
    depotMeteo: depot,
    journaliseur: dependances.journaliseur as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["journaliseur"],
  });

  const collecterMaintenant = async (): Promise<void> => {
    source.resetZones();
    const svc = serviceCollecte as unknown as {
      collecterMaintenant?: () => Promise<void>;
      collecter?: () => Promise<void>;
      executer?: () => Promise<void>;
    };
    if (typeof svc.collecterMaintenant === "function") {
      await svc.collecterMaintenant();
    } else if (typeof svc.collecter === "function") {
      await svc.collecter();
    } else if (typeof svc.executer === "function") {
      await svc.executer();
    } else {
      throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
    }
    source.historiqueZones.push([...source.zonesDemandees]);
  };

  const lirePluies = async (
    zoneId: string,
  ): Promise<readonly Record<string, unknown>[]> => {
    const resultat = await dependances.accesBdd.query(
      `SELECT zone_id, creneau AS debut_heure, hauteur AS pluie_mm, maj_le AS date_mise_a_jour
         FROM historique_pluie WHERE zone_id = $1
         ORDER BY creneau ASC`,
      [zoneId],
    );
    return Object.freeze(
      resultat.rows.map((r) =>
        gelerProfond({
          zoneId: String(r.zone_id),
          debutIso: String(r.debut_heure),
          pluieMm: Number(r.pluie_mm),
          dateMiseAJour: String(r.date_mise_a_jour),
        }),
      ),
    );
  };

  return {
    horloge,
    source,
    accesBdd: dependances.accesBdd,
    depot,
    dependances,
    collecterMaintenant,
    lirePluies,
  };
}

function extraireCumul(resultat: unknown): {
  disponible: boolean | null;
  cumulMm: number | null;
} {
  if (resultat === null || typeof resultat !== "object") {
    return { disponible: null, cumulMm: null };
  }
  const o = resultat as Record<string, unknown>;
  const statut = typeof o.statut === "string" ? o.statut : null;
  const dispo =
    typeof o.disponible === "boolean"
      ? o.disponible
      : typeof o.evaluable === "boolean"
        ? o.evaluable
        : statut === "disponible"
          ? true
          : statut === "indisponible"
            ? false
            : null;
  const brut = o.cumulMm ?? o.cumul ?? o.pluieMm ?? o.valeur;
  const cumulMm =
    typeof brut === "number" && Number.isFinite(brut) ? brut : null;
  return { disponible: dispo, cumulMm };
}

async function demanderCumul(
  ctx: Contexte,
  zoneId: string,
  instantIso: string,
): Promise<{ disponible: boolean | null; cumulMm: number | null }> {
  ctx.horloge.fixer(instantIso);
  // Historiques complets en base (y compris A-1 retiré) — le moteur / service
  // doit ignorer les zones hors découpage courant.
  const histA1 = await ctx.lirePluies(ID_A1);
  const histA2 = await ctx.lirePluies(ID_A2);
  const histB = await ctx.lirePluies(ID_B);
  const resultat = calculerCumulPluies(
    gelerProfond({
      zoneId,
      instantIso,
      dureeHeures: 24,
      ageMaxHeures: AGE_MAX_HEURES,
      fuseau: FUSEAU_REUNION,
      // Découpage courant injecté pour que A-1 soit refusé après redémarrage.
      zonesDecoupage: (
        ctx.dependances.configValidee as {
          decoupageMeteo: {
            features: { properties: { identifiant: string } }[];
          };
        }
      ).decoupageMeteo.features.map((f) => f.properties.identifiant),
      historiques: Object.freeze({
        [ID_A1]: histA1,
        [ID_A2]: histA2,
        [ID_B]: histB,
      }),
    }),
  );
  return extraireCumul(resultat);
}

function assertCumul(
  extrait: { disponible: boolean | null; cumulMm: number | null },
  attendu: "indisponible" | number,
  libelle: string,
): void {
  if (attendu === "indisponible") {
    expect(extrait.disponible, `${libelle} indisponible`).toBe(false);
    expect(extrait.cumulMm, `${libelle} pas de valeur`).toBeNull();
    return;
  }
  expect(extrait.disponible, `${libelle} disponible`).toBe(true);
  expect(extrait.cumulMm, libelle).toBe(attendu);
}

function empreintePluies(pluies: readonly Record<string, unknown>[]): string {
  return JSON.stringify(
    pluies.map((p) => ({
      debut: p.debutIso,
      mm: p.pluieMm,
      maj: p.dateMiseAJour,
    })),
  );
}

describe("CASE-METEO-42 — historique d'une zone retirée", () => {
  let ctx: Contexte | undefined;

  afterEach(() => {
    ctx = undefined;
  });

  it("test_CASE_METEO_42_historique_d_une_zone_retiree", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBeTruthy();

    const horloge = creerHorlogePilotable(instant(JOUR_15, "10:00"));
    const source = creerSourceSimulee();
    const fichierDecoupage: FichierDecoupage = { contenu: decoupage1() };

    ctx = await demarrerContexte({
      horloge,
      source,
      fichierDecoupage,
      reinitialiser: true,
    });

    // Dernière collecte des deux zones à 10h05 — Gherkin.
    horloge.fixer(instant(JOUR_15, "10:05"));
    source.repondre(
      gelerProfond({
        [ID_A1]: previsionsDepuis(JOUR_15, 10, PLUIE_A1),
        [ID_B]: previsionsDepuis(JOUR_15, 10, PLUIE_B),
      }),
      creneau(JOUR_15, 10),
      instant(JOUR_15, "10:05"),
    );
    await ctx.collecterMaintenant();
    expect(source.zonesDemandees.sort()).toEqual([ID_A1, ID_B].sort());

    // Cumul à 10h20 — premier découpage.
    assertCumul(
      await demanderCumul(ctx, ID_A1, instant(JOUR_15, "10:20")),
      12,
      "10h20 A-1",
    );
    assertCumul(
      await demanderCumul(ctx, ID_A2, instant(JOUR_15, "10:20")),
      "indisponible",
      "10h20 A-2",
    );
    assertCumul(
      await demanderCumul(ctx, ID_B, instant(JOUR_15, "10:20")),
      6,
      "10h20 B",
    );

    const pluiesA1Avant = await ctx.lirePluies(ID_A1);
    const empreinteA1 = empreintePluies(pluiesA1Avant);
    expect(pluiesA1Avant.length).toBeGreaterThanOrEqual(24);

    // Redémarrage 10h30 : même base, découpage A-2 + B — Revue.
    horloge.fixer(instant(JOUR_15, "10:30"));
    fichierDecoupage.contenu = decoupage2();
    const accesBdd = ctx.accesBdd;
    await preparerZones(accesBdd, [ID_A2, ID_B]);
    ctx = await demarrerContexte({
      horloge,
      source,
      fichierDecoupage,
      accesBddExistant: accesBdd,
      reinitialiser: false,
    });

    // Pluies A-1 encore en base, inchangées.
    const pluiesA1Apres = await ctx.lirePluies(ID_A1);
    expect(empreintePluies(pluiesA1Apres)).toBe(empreinteA1);

    assertCumul(
      await demanderCumul(ctx, ID_A1, instant(JOUR_15, "10:40")),
      "indisponible",
      "10h40 A-1",
    );
    assertCumul(
      await demanderCumul(ctx, ID_A2, instant(JOUR_15, "10:40")),
      "indisponible",
      "10h40 A-2",
    );
    assertCumul(
      await demanderCumul(ctx, ID_B, instant(JOUR_15, "10:40")),
      6,
      "10h40 B",
    );

    // Collecte 10h35 pour A-2 (pas encore de donnée) — Données.
    source.historiqueZones = [];
    horloge.fixer(instant(JOUR_15, "10:35"));
    source.repondre(
      gelerProfond({
        [ID_A2]: previsionsDepuis(JOUR_15, 10, PLUIE_A2),
        [ID_B]: previsionsDepuis(JOUR_15, 10, PLUIE_B),
      }),
      creneau(JOUR_15, 10),
      instant(JOUR_15, "10:35"),
    );
    await ctx.collecterMaintenant();
    expect(source.zonesDemandees.includes(ID_A1)).toBe(false);
    expect(source.zonesDemandees.includes(ID_A2)).toBe(true);

    assertCumul(
      await demanderCumul(ctx, ID_A1, instant(JOUR_15, "11:30")),
      "indisponible",
      "11h30 A-1",
    );
    assertCumul(
      await demanderCumul(ctx, ID_A2, instant(JOUR_15, "11:30")),
      "indisponible",
      "11h30 A-2",
    );
    assertCumul(
      await demanderCumul(ctx, ID_B, instant(JOUR_15, "11:30")),
      6,
      "11h30 B",
    );

    // Collectes horaires 15/01 11h05 → 16/01 09h05 pour A-2 et B.
    const passages: { jour: string; heureMaj: number }[] = [];
    for (let h = 11; h < 24; h += 1) {
      passages.push({ jour: JOUR_15, heureMaj: h });
    }
    for (let h = 0; h <= 9; h += 1) {
      passages.push({ jour: JOUR_16, heureMaj: h });
    }

    for (const p of passages) {
      const reception = instant(
        p.jour,
        `${String(p.heureMaj).padStart(2, "0")}:05`,
      );
      horloge.fixer(reception);
      source.repondre(
        gelerProfond({
          [ID_A2]: previsionsDepuis(p.jour, p.heureMaj, PLUIE_A2),
          [ID_B]: previsionsDepuis(p.jour, p.heureMaj, PLUIE_B),
        }),
        creneau(p.jour, p.heureMaj),
        reception,
      );
      await ctx.collecterMaintenant();
      expect(
        source.zonesDemandees.includes(ID_A1),
        `pas d'appel A-1 @ ${reception}`,
      ).toBe(false);
      expect(source.zonesDemandees.includes(ID_A2)).toBe(true);
      expect(source.zonesDemandees.includes(ID_B)).toBe(true);
    }

    // Aucune nouvelle pluie pour A-1 ; pas de copie vers A-2.
    expect(empreintePluies(await ctx.lirePluies(ID_A1))).toBe(empreinteA1);
    const pluiesA2 = await ctx.lirePluies(ID_A2);
    expect(
      pluiesA2.every((p) => Number(p.pluieMm) === PLUIE_A2),
      "A-2 : seulement 1 mm (pas de 0,5 de A-1)",
    ).toBe(true);

    assertCumul(
      await demanderCumul(ctx, ID_A1, instant(JOUR_16, "09:59")),
      "indisponible",
      "16/01 09h59 A-1",
    );
    assertCumul(
      await demanderCumul(ctx, ID_A2, instant(JOUR_16, "09:59")),
      "indisponible",
      "16/01 09h59 A-2",
    );
    assertCumul(
      await demanderCumul(ctx, ID_B, instant(JOUR_16, "09:59")),
      6,
      "16/01 09h59 B",
    );

    assertCumul(
      await demanderCumul(ctx, ID_A1, instant(JOUR_16, "10:00")),
      "indisponible",
      "16/01 10h00 A-1",
    );
    assertCumul(
      await demanderCumul(ctx, ID_A2, instant(JOUR_16, "10:00")),
      24,
      "16/01 10h00 A-2",
    );
    assertCumul(
      await demanderCumul(ctx, ID_B, instant(JOUR_16, "10:00")),
      6,
      "16/01 10h00 B",
    );

    // Aucun appel A-1 sur tout l'historique post-redémarrage.
    const tousAppels = source.historiqueZones.flat();
    expect(tousAppels.includes(ID_A1)).toBe(false);
    // Une journée de collectes horaires après le redémarrage : au-delà des 5 s
    // par défaut.
  }, 30_000);
});
