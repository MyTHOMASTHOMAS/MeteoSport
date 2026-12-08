/**
 * CASE-ARCH-16 — Paramétrage externalisé sans recompilation
 * (scalaires métier via API admin + découpage GeoJSON / réglages techniques
 * au redémarrage) — SPEC-ARCH-05 AC-1, REQ-108, REQ-115, ADR-003, ADR-011.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Trois scénarios indépendants (A/B/C) dans le même fichier.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md`)
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001,
 *   `signature-server-fondations.md`)
 * - `AppConfig` / `configValidee` ← `server/src/types/app-config.types.ts`
 *   (SRV-TYP-014) ; découpage GeoJSON validé SRV-CFG-003
 *   (`signature-server-config.md`)
 * - Route `GET|PUT /api/admin/parametres` ← SRV-CTL-012 /
 *   SRV-RTE-008 (`signature-server-controllers.md`) ; schéma motif
 *   SHD-SCH-013 (`signature-shared.md`)
 * - Jeu figé / historique ← SRV-SVC-003 `parameters.service.ts` +
 *   SRV-LIB-017 `parameter.repository.ts` (`signature-server-services.md`,
 *   `signature-server-libs.md`) ; catalogue SRV-CFG-002
 * - Calcul trail exposant la trace paramètres ← `POST /api/trail/recherche`
 *   SRV-CTL-004 / SHD-SCH-006+007
 * - Rôle admin ← `@meteosport/shared/constants/role.constants`
 *   (SHD-CST-003, `signature-shared.md`)
 * Helpers hors inventaire (ADR-011) : `creerClientTest`,
 * `creerDependancesTest`, `reinitialiserBaseTest` ← `server/tests/helpers/`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";
import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { AppConfig } from "../../../src/types/app-config.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6, TZ=UTC). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Motif d'audit exigé à la modification (ADR-003 point 4). */
const MOTIF_MODIFICATION = "ajustement CASE-ARCH-16 sans recompilation";

/**
 * Scalaire métier REQ-115 / SPEC-CALC-05 (Données CASE : ex. distance max
 * point d'eau). Clé alignée sur le catalogue `parameter-catalog.config.ts`
 * (domaine CALC, SRV-CFG-002).
 */
const CLE_DISTANCE_MAX_POINT_EAU = "CALC.distance_max_point_eau_m";

/** Route admin paramètres (SRV-CTL-012, signature-server-controllers.md). */
const CHEMIN_ADMIN_PARAMETRES = "/api/admin/parametres";

/** Recherche, validation et génération GPX (calcul qui applique le scalaire). */
const CHEMIN_RECHERCHE_TRAIL = "/api/trail/recherche";
const CHEMIN_VALIDATION_GPX = "/api/gpx/validation";
const CHEMIN_TELECHARGEMENT_GPX = "/api/gpx/telechargement";

/** Mini-référentiel : sentier S1 de A vers B et point d'eau témoin. */
const ID_S1 = "0a16a16a-0000-4000-8000-000000000001";
const ID_J_A = "0a16a16a-0000-4000-8000-0000000000a1";
const ID_J_B = "0a16a16a-0000-4000-8000-0000000000b1";
const ID_POINT_EAU = "0a16a16a-0000-4000-8000-0000000000e1";
const NOM_POINT_EAU = "Source ARCH16";
const ZONE_SECTEUR = "arch16-zone-secteur";
const SOURCE_METEO = "open-meteo-forecast";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const PT_A = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_B = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
/** ~122 m au sud de B (0,0011° de latitude), point du tracé le plus proche. */
const PT_POINT_EAU = Object.freeze({ lon: 55.3502, lat: -20.9416, alt: 200 });
const DISTANCE_POINT_EAU_M = 122;
/** P1 : rayon qui exclut le point d'eau témoin (P0 du catalogue l'inclut). */
const VALEUR_P1 = 80;
const HEURE_DEPART = "2027-01-15T10:00:00.000+04:00";
const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T10:00:00.000+04:00",
  "2027-01-15T11:00:00.000+04:00",
  "2027-01-15T12:00:00.000+04:00",
]);
const GEOJSON_EMPRISE_REUNION = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.2, -21.4],
        [55.85, -21.4],
        [55.85, -20.85],
        [55.2, -20.85],
        [55.2, -21.4],
      ],
    ],
  ],
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.arch16@exemple.re",
  motDePasse: "Mafate-2025",
});

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "usager.arch16@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Identifiants de zones pour le scénario C (découpage GeoJSON REQ-108). */
const ZONE_INITIALE = "ZONE-ARCH16-P0";
const ZONE_APRES_RECHARGEMENT = "ZONE-ARCH16-P1";

/** Résultat attendu calculé à la main (CASE-ARCH-16). */
const RESULTAT_ATTENDU = Object.freeze({
  recompilationsRequises: 0,
  scenarioAEffetImmediat: true,
  scenarioBIsolationPourcent: 100,
  scenarioCPriseEffetPostCreerApplication: true,
});

type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeParametre = {
  cle: string;
  valeur: unknown;
  libelle?: string;
  domaine?: string;
};

type EntreeHistorique = {
  cle?: string;
  auteur?: unknown;
  date?: unknown;
  ancienneValeur?: unknown;
  nouvelleValeur?: unknown;
  motif?: unknown;
};

type DependancesApplication = {
  horloge: Horloge;
  configValidee: AppConfig;
  registreSources: unknown;
  transportCourriel: unknown;
  journaliseur: unknown;
  clientIA: unknown;
  validateurXsdGpx: unknown;
  accesBdd: AccesBdd;
  [cle: string]: unknown;
};

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return (
    typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
  );
}

function extraireListeParametres(corps: unknown): EntreeParametre[] {
  if (Array.isArray(corps)) {
    return corps.filter(estEnregistrement) as EntreeParametre[];
  }
  if (!estEnregistrement(corps)) {
    return [];
  }
  const candidats = [corps.parametres, corps.jeu, corps.items, corps.valeurs];
  for (const candidat of candidats) {
    if (Array.isArray(candidat)) {
      return candidat.filter(estEnregistrement) as EntreeParametre[];
    }
  }
  if (typeof corps.cle === "string") {
    return [corps as EntreeParametre];
  }
  return [];
}

function extraireHistorique(corps: unknown): EntreeHistorique[] {
  if (!estEnregistrement(corps)) {
    return [];
  }
  const brut = corps.historique ?? corps.historiqueModifications;
  if (!Array.isArray(brut)) {
    return [];
  }
  return brut.filter(estEnregistrement);
}

function lireValeurParametre(
  liste: readonly EntreeParametre[],
  cle: string,
): unknown {
  const trouve = liste.find((entree) => entree.cle === cle);
  expect(
    trouve,
    `paramètre catalogue absent du jeu seed : ${cle}`,
  ).toBeDefined();
  return trouve!.valeur;
}

/** Le fichier GPX contient-il le point d'eau témoin (`wpt` nommé) ? */
function contientPointEauTemoin(gpx: string): boolean {
  // Waypoint repéré par son nom ; le fichier y ajoute la mention « (indicatif) ».
  return gpx.includes(`<name>${NOM_POINT_EAU}`);
}

function clonerConfig(config: AppConfig): AppConfig {
  return structuredClone(config);
}

function avecDecoupageZones(config: AppConfig, zoneId: string): AppConfig {
  const clone = clonerConfig(config);
  const decoupage = {
    type: "FeatureCollection",
    features: [
      Object.freeze({
        type: "Feature",
        id: zoneId,
        properties: Object.freeze({
          identifiant: zoneId,
          nom: zoneId,
          type: "commune",
        }),
        geometry: Object.freeze({
          type: "Polygon",
          coordinates: [
            [
              [55.2, -21.2],
              [55.4, -21.2],
              [55.4, -20.9],
              [55.2, -20.9],
              [55.2, -21.2],
            ],
          ],
        }),
      }),
    ],
  };
  const cible = clone as unknown as Record<string, unknown>;
  if (estEnregistrement(cible.decoupageMeteo)) {
    cible.decoupageMeteo = decoupage;
  } else if (estEnregistrement(cible.weatherZones)) {
    cible.weatherZones = decoupage;
  } else if (estEnregistrement(cible.zonesMeteo)) {
    cible.zonesMeteo = decoupage;
  } else {
    cible.decoupageMeteo = decoupage;
  }
  return Object.freeze(clone);
}

async function demarrerApplicationSurPort(
  dependances: DependancesApplication,
): Promise<{ adresse: string; fermer: () => Promise<void>; serveur: Server }> {
  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;
  const adresse = `http://127.0.0.1:${port}`;
  const fermer = () =>
    new Promise<void>((resolve, reject) => {
      serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
    });
  return { adresse, fermer, serveur };
}

describe("CASE-ARCH-16 — paramétrage externalisé sans recompilation", () => {
  let dependancesBase: DependancesApplication;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let adresse: string;
  let fermerServeur: () => Promise<void>;

  /** Barrière pour figer un calcul en cours (scénario B, ADR-003 point 5). */
  let barriereCalcul: Promise<void> | null;
  let libererBarriereCalcul: (() => void) | null;
  let calculsEnAttenteApresSnapshot: number;

  beforeAll(() => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    dependancesBase = creerDependancesTest({
      horloge,
    }) as unknown as DependancesApplication;
    accesBdd = dependancesBase.accesBdd;
  });

  beforeEach(async () => {
    barriereCalcul = null;
    libererBarriereCalcul = null;
    calculsEnAttenteApresSnapshot = 0;
    await reinitialiserBaseTest(accesBdd);
  });

  afterAll(async () => {
    if (fermerServeur) {
      await fermerServeur();
    }
  });

  async function preparerServeur(
    dependances: DependancesApplication = dependancesBase,
  ): Promise<string> {
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined as unknown as () => Promise<void>;
    }
    const demarre = await demarrerApplicationSurPort(dependances);
    adresse = demarre.adresse;
    fermerServeur = demarre.fermer;
    return adresse;
  }

  async function creerCompte(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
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
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRoleAdmin(identifiant: string): Promise<void> {
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR, identifiant],
    );
  }

  async function preparerClients(): Promise<{
    clientAdmin: ClientTest;
    clientUsager: ClientTest;
  }> {
    const clientAdmin = creerClientTest(adresse);
    const clientUsager = creerClientTest(adresse);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await creerCompte(clientUsager, COMPTE_UTILISATEUR);
    await attribuerRoleAdmin(COMPTE_ADMIN.identifiant);
    await connecter(clientAdmin, COMPTE_ADMIN);
    await connecter(clientUsager, COMPTE_UTILISATEUR);
    return { clientAdmin, clientUsager };
  }

  async function lireCatalogueParametres(clientAdmin: ClientTest): Promise<{
    parametres: EntreeParametre[];
    historique: EntreeHistorique[];
  }> {
    const reponse = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "GET",
    });
    expect(reponse.status).toBe(200);
    const corps = await reponse.json();
    return {
      parametres: extraireListeParametres(corps),
      historique: extraireHistorique(corps),
    };
  }

  async function publierParametre(
    clientAdmin: ClientTest,
    cle: string,
    valeur: unknown,
  ): Promise<Response> {
    return clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          cle,
          valeur,
          motif: MOTIF_MODIFICATION,
        }),
      ),
    });
  }

  function ligneZ(
    points: readonly { lon: number; lat: number; alt: number }[],
  ): string {
    return JSON.stringify({
      type: "LineString",
      coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
    });
  }

  /**
   * Mini-référentiel : un sentier S1 ouvert de A vers B, météo connue, et un
   * point d'eau témoin à ~120 m de B, non rattaché au sentier (retenu selon
   * la seule distance au tracé).
   */
  async function preparerReferentiel(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ($1, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', NULL, 'CC BY 4.0', 'Source test'),
         ($2, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_METEO, SOURCE_ETATS_SENTIERS],
    );
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur ARCH 16', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', 0, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'vent', 10, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO NOTHING`,
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_FIXE],
      );
    }
    const basePluieMs =
      Math.floor(Date.parse(INSTANT_FIXE) / 3_600_000) * 3_600_000;
    for (let h = 1; h <= 48; h += 1) {
      const creneau = new Date(basePluieMs - h * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO NOTHING`,
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_FIXE],
      );
    }
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'S1', $2::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, INSTANT_FIXE],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ligneZ([PT_A, PT_B])],
    );
    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_J_A,
        PT_A.lon,
        PT_A.lat,
        PT_A.alt,
        ID_J_B,
        PT_B.lon,
        PT_B.lat,
        PT_B.alt,
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3)
       ON CONFLICT DO NOTHING`,
      [ID_J_A, ID_J_B, ID_S1],
    );
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO NOTHING`,
      [ID_S1, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_FIXE],
    );
    await accesBdd.query(
      `INSERT INTO point_eau (id, position, nom, source_maj_le)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326), $5, NULL)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_POINT_EAU,
        PT_POINT_EAU.lon,
        PT_POINT_EAU.lat,
        PT_POINT_EAU.alt,
        NOM_POINT_EAU,
      ],
    );
  }

  /** Recherche A→B puis validation du trajet choisi (prérequis du fichier). */
  async function rechercherEtValider(clientUsager: ClientTest): Promise<void> {
    const recherche = await clientUsager.fetch(CHEMIN_RECHERCHE_TRAIL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: { latitude: PT_A.lat, longitude: PT_A.lon },
        arrivee: { latitude: PT_B.lat, longitude: PT_B.lon },
        heureDepart: HEURE_DEPART,
        heureModifiee: false,
        typeSortie: "aller_simple",
        deniveleAccepte: 1500,
      }),
    });
    expect(recherche.status, "recherche trail").toBe(200);
    const validation = await clientUsager.fetch(CHEMIN_VALIDATION_GPX, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "trajet_choisi" }),
    });
    expect(validation.status, "validation du trajet choisi").toBe(200);
  }

  /** Génère le fichier GPX : calcul qui applique la distance max point d'eau. */
  async function telechargerGpx(clientUsager: ClientTest): Promise<string> {
    const reponse = await clientUsager.fetch(CHEMIN_TELECHARGEMENT_GPX, {
      method: "GET",
    });
    const texte = await reponse.text();
    expect(reponse.status, `téléchargement GPX : ${texte.slice(0, 200)}`).toBe(
      200,
    );
    return texte;
  }

  /**
   * Suspend la génération GPX à la lecture des points d'eau de l'export, après
   * le chargement de son jeu de paramètres (ADR-003 point 5), sans simuler la
   * logique de figement elle-même. Chaque génération liste tous les points
   * d'eau deux fois : à la réévaluation du trajet (avant les paramètres de
   * l'export), puis à l'export ; seule la seconde lecture est suspendue.
   */
  function instrumenterBarrierePointsEau(
    dependances: DependancesApplication,
  ): DependancesApplication {
    const accesOrigine = dependances.accesBdd;
    let listesCompletes = 0;
    const accesInstrumente: AccesBdd = {
      ...accesOrigine,
      query: async (texte: string, valeurs?: readonly unknown[]) => {
        if (barriereCalcul !== null && /FROM point_eau ORDER BY/u.test(texte)) {
          listesCompletes += 1;
          if (listesCompletes % 2 === 0) {
            calculsEnAttenteApresSnapshot += 1;
            await barriereCalcul;
          }
        }
        return accesOrigine.query(texte, valeurs);
      },
    };
    return { ...dependances, accesBdd: accesInstrumente };
  }

  function armerBarriereCalcul(): void {
    barriereCalcul = new Promise<void>((resolve) => {
      libererBarriereCalcul = resolve;
    });
    calculsEnAttenteApresSnapshot = 0;
  }

  function libererCalculsEnCours(): void {
    expect(libererBarriereCalcul).not.toBeNull();
    libererBarriereCalcul!();
    barriereCalcul = null;
    libererBarriereCalcul = null;
  }

  async function attendreSnapshotEnCours(minimum = 1): Promise<void> {
    const echeance = Date.now() + 5_000;
    while (calculsEnAttenteApresSnapshot < minimum) {
      expect(Date.now()).toBeLessThan(echeance);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 10);
      });
    }
  }

  it("test_CASE_ARCH_16_scalar_param_immediate_effect", async () => {
    await preparerServeur(dependancesBase);
    const { clientAdmin, clientUsager } = await preparerClients();
    await preparerReferentiel();

    // Étant donné — catalogue initial des paramètres métier (seed db-test)
    const { parametres: catalogueInitial } =
      await lireCatalogueParametres(clientAdmin);
    const valeurP0 = lireValeurParametre(
      catalogueInitial,
      CLE_DISTANCE_MAX_POINT_EAU,
    );
    // Le point d'eau témoin est dans le rayon P0 et hors du rayon P1.
    expect(typeof valeurP0).toBe("number");
    expect(valeurP0 as number).toBeGreaterThan(DISTANCE_POINT_EAU_M);
    const valeurP1 = VALEUR_P1;

    await rechercherEtValider(clientUsager);
    const fichierAvant = await telechargerGpx(clientUsager);
    expect(
      contientPointEauTemoin(fichierAvant),
      "point d'eau à ~120 m retenu sous P0",
    ).toBe(true);

    // Quand — administrateur modifie le scalaire REQ-115 via PUT /api/admin/...
    const publication = await publierParametre(
      clientAdmin,
      CLE_DISTANCE_MAX_POINT_EAU,
      valeurP1,
    );
    expect(publication.status).toBe(200);

    // Alors — le calcul suivant utilise P1 sans redémarrage ni recompilation
    const fichierApres = await telechargerGpx(clientUsager);
    expect(
      contientPointEauTemoin(fichierApres),
      "point d'eau à ~120 m écarté sous P1",
    ).toBe(false);

    // Et — modification tracée dans l'historique d'audit (ADR-003 point 4)
    const { historique } = await lireCatalogueParametres(clientAdmin);
    const entreeAudit = historique.find(
      (entree) =>
        (entree.cle === undefined ||
          entree.cle === CLE_DISTANCE_MAX_POINT_EAU) &&
        entree.motif === MOTIF_MODIFICATION &&
        Object.is(entree.ancienneValeur, valeurP0) &&
        Object.is(entree.nouvelleValeur, valeurP1),
    );
    expect(
      entreeAudit,
      "historique d'audit attendu pour la publication P0→P1",
    ).toBeDefined();
    expect(entreeAudit!.date).toBeDefined();
    expect(entreeAudit!.auteur).toBeDefined();

    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
    expect(RESULTAT_ATTENDU.scenarioAEffetImmediat).toBe(true);
  });

  it("test_CASE_ARCH_16_in_flight_calculation_keeps_snapshot", async () => {
    await preparerServeur(instrumenterBarrierePointsEau(dependancesBase));
    const { clientAdmin, clientUsager } = await preparerClients();
    await preparerReferentiel();

    const { parametres: catalogueInitial } =
      await lireCatalogueParametres(clientAdmin);
    const valeurP0 = lireValeurParametre(
      catalogueInitial,
      CLE_DISTANCE_MAX_POINT_EAU,
    );
    expect(valeurP0 as number).toBeGreaterThan(DISTANCE_POINT_EAU_M);
    await rechercherEtValider(clientUsager);

    // Étant donné — génération démarrée avec le jeu P0, suspendue après
    // lecture des paramètres (lecture des points d'eau)
    armerBarriereCalcul();
    const promesseCalculEnCours = telechargerGpx(clientUsager);
    await attendreSnapshotEnCours(1);

    // Quand — administrateur publie P1 pendant que ce calcul est encore en cours
    const publication = await publierParametre(
      clientAdmin,
      CLE_DISTANCE_MAX_POINT_EAU,
      VALEUR_P1,
    );
    expect(publication.status).toBe(200);

    // Nouveau calcul démarré après P1 (suspendu au même point)
    const promesseCalculSuivant = telechargerGpx(clientUsager);
    await attendreSnapshotEnCours(2);

    libererCalculsEnCours();
    const [fichierEnCours, fichierSuivant] = await Promise.all([
      promesseCalculEnCours,
      promesseCalculSuivant,
    ]);

    // Alors — le calcul en cours conserve P0 jusqu'à sa fin
    const enCoursSurP0 = contientPointEauTemoin(fichierEnCours);
    expect(enCoursSurP0, "calcul en cours : point d'eau retenu (P0)").toBe(
      true,
    );

    // Et — seul le nouveau calcul démarré après P1 consomme P1
    const suivantSurP1 = !contientPointEauTemoin(fichierSuivant);
    expect(suivantSurP1, "calcul suivant : point d'eau écarté (P1)").toBe(true);

    const isolationPourcent = enCoursSurP0 && suivantSurP1 ? 100 : 0;
    expect(isolationPourcent).toBe(RESULTAT_ATTENDU.scenarioBIsolationPourcent);
    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
  });

  it("test_CASE_ARCH_16_geojson_or_technical_param_reload", async () => {
    // Étant donné — découpage météo GeoJSON initial (REQ-108) dans configValidee
    const configInitiale = avecDecoupageZones(
      dependancesBase.configValidee,
      ZONE_INITIALE,
    );
    const dependancesP0: DependancesApplication = {
      ...dependancesBase,
      configValidee: configInitiale,
    };
    await preparerServeur(dependancesP0);

    const clientP0 = creerClientTest(adresse);
    await creerCompte(clientP0, COMPTE_UTILISATEUR);
    await connecter(clientP0, COMPTE_UTILISATEUR);

    const meteoP0 = await clientP0.fetch(
      `/api/meteo/zones/${ZONE_INITIALE}/previsions`,
      { method: "GET" },
    );
    expect(meteoP0.status).toBeLessThan(500);
    expect(meteoP0.status).not.toBe(404);

    const meteoAbsenteP0 = await clientP0.fetch(
      `/api/meteo/zones/${ZONE_APRES_RECHARGEMENT}/previsions`,
      { method: "GET" },
    );
    expect(meteoAbsenteP0.status).toBe(404);

    // Quand — fichier GeoJSON modifié puis application réinstanciée (creerApplication)
    await fermerServeur();
    fermerServeur = undefined as unknown as () => Promise<void>;

    const configRechargee = avecDecoupageZones(
      dependancesBase.configValidee,
      ZONE_APRES_RECHARGEMENT,
    );
    expect(configRechargee).not.toEqual(configInitiale);

    const dependancesP1: DependancesApplication = {
      ...dependancesBase,
      configValidee: configRechargee,
    };
    await preparerServeur(dependancesP1);

    const clientP1 = creerClientTest(adresse);
    await creerCompte(clientP1, COMPTE_UTILISATEUR);
    await connecter(clientP1, COMPTE_UTILISATEUR);

    // Alors — nouveau découpage prend effet sans modification ni recompilation du code
    const meteoP1 = await clientP1.fetch(
      `/api/meteo/zones/${ZONE_APRES_RECHARGEMENT}/previsions`,
      { method: "GET" },
    );
    expect(meteoP1.status).toBeLessThan(500);
    expect(meteoP1.status).not.toBe(404);

    const meteoObsolete = await clientP1.fetch(
      `/api/meteo/zones/${ZONE_INITIALE}/previsions`,
      { method: "GET" },
    );
    expect(meteoObsolete.status).toBe(404);

    expect(RESULTAT_ATTENDU.scenarioCPriseEffetPostCreerApplication).toBe(true);
    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
  });
});
