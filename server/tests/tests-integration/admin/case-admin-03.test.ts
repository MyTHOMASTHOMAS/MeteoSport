/**
 * CASE-ADMIN-03 — Création, modification, retrait, rattachements et durée
 * des alertes (REQ-022, R-11) — SPEC-ADMIN-03 AC-1..AC-5.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge.maintenant()` pilotable ; alertes `SRV-CTL-011` / `SRV-SVC-019` /
 * `SRV-LIB-016` / `SRV-DOM-024` ; schémas `SHD-SCH-013` ; rôles `SHD-CST-003`.
 * Hors portée : affichage pages / littoral (`CASE-ADMIN-04`), conservation
 * après réimport (`CASE-REF-*` / `SPEC-REF-04` AC-4).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Instant initial CASE : 2026-12-01T08:00:00+04:00 */
const INSTANT_INITIAL_ISO = "2026-12-01T08:00:00.000+04:00";
/** Échéance +2 h → 10:00 (Données CASE) */
const EXPIRE_10H00_ISO = "2026-12-01T10:00:00.000+04:00";
/** Test échéance à 10:01 (Données CASE) */
const INSTANT_10H01_ISO = "2026-12-01T10:01:00.000+04:00";

const ID_S1 = "aaaaaaaa-0001-4000-8000-000000000001";
const ID_P1 = "bbbbbbbb-0001-4000-8000-000000000001";
const ID_JONCTION_A = "cccccccc-000a-4000-8000-00000000000a";
const ID_JONCTION_B = "cccccccc-000b-4000-8000-00000000000b";
const ID_ACTIVITE_ABSENTE = "dddddddd-9999-4000-8000-999999999999";

/** Positions WGS 84 à La Réunion (jeu minimal). */
const POSITION_A = Object.freeze({ latitude: -20.9305, longitude: 55.3352 });
const POSITION_B = Object.freeze({ latitude: -20.9355, longitude: 55.3402 });
const POSITION_P1 = Object.freeze({ latitude: -21.01, longitude: 55.27 });

const COMPTE_ORDINAIRE = Object.freeze({
  identifiant: "ordinaire.admin03@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.admin03@exemple.re",
  motDePasse: "Mafate-2025",
});

/** POST création rattachée à [S1, P1], durée 2 h (Gherkin / Données). */
const CORPS_CREATION_S1_P1 = Object.freeze({
  activiteIds: Object.freeze([ID_S1, ID_P1]),
  expireLe: EXPIRE_10H00_ISO,
});

/** PUT : sans limite + ne garder que [S1] (Gherkin). */
const CORPS_MODIF_SANS_LIMITE_S1 = Object.freeze({
  activiteIds: Object.freeze([ID_S1]),
  expireLe: null,
});

/** Création sans activité — rejet 400 (Données / cas limite 5). */
const CORPS_SANS_ACTIVITE = Object.freeze({
  activiteIds: Object.freeze([] as string[]),
  expireLe: EXPIRE_10H00_ISO,
});

/** Rattachement par secteur géographique global — rejet 400 (cas limite 4). */
const CORPS_SECTEUR_GLOBAL = Object.freeze({
  activiteIds: Object.freeze([ID_S1]),
  expireLe: EXPIRE_10H00_ISO,
  secteurId: "secteur-ouest",
});

/** Activité absente du référentiel — rejet 404 (cas limite 3). */
const CORPS_ACTIVITE_ABSENTE = Object.freeze({
  activiteIds: Object.freeze([ID_ACTIVITE_ABSENTE]),
  expireLe: EXPIRE_10H00_ISO,
});

/** Seconde alerte temporaire (échéance via Horloge, AC-4). */
const CORPS_SECONDE_TEMPORAIRE = Object.freeze({
  activiteIds: Object.freeze([ID_P1]),
  expireLe: EXPIRE_10H00_ISO,
});

/** Quatre opérations admin alertes (Résultat attendu / Données). */
const OPERATIONS_ALERTES = Object.freeze([
  Object.freeze({
    methode: "GET" as const,
    chemin: () => "/api/admin/alertes",
    corps: undefined,
  }),
  Object.freeze({
    methode: "POST" as const,
    chemin: () => "/api/admin/alertes",
    corps: CORPS_CREATION_S1_P1,
  }),
  Object.freeze({
    methode: "PUT" as const,
    chemin: (id: string) => `/api/admin/alertes/${id}`,
    corps: CORPS_MODIF_SANS_LIMITE_S1,
  }),
  Object.freeze({
    methode: "DELETE" as const,
    chemin: (id: string) => `/api/admin/alertes/${id}`,
    corps: undefined,
  }),
]);

type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
};

type ClientTest = ReturnType<typeof creerClientTest>;

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

function collecterNoeuds(valeur: unknown, acc: unknown[] = []): unknown[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  acc.push(valeur);
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterNoeuds(element, acc);
    }
  } else if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterNoeuds(contenu, acc);
    }
  }
  return acc;
}

function lireIdAlerte(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object" || Array.isArray(corps)) {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const id = enregistre.id ?? enregistre.alerteId ?? enregistre.identifiant;
  return id === undefined || id === null ? undefined : enTexte(id);
}

function extraireListeAlertes(corps: unknown): Record<string, unknown>[] {
  if (Array.isArray(corps)) {
    return corps.filter(
      (element): element is Record<string, unknown> =>
        element !== null &&
        typeof element === "object" &&
        !Array.isArray(element),
    );
  }
  if (corps !== null && typeof corps === "object") {
    const enregistre = corps as Record<string, unknown>;
    const candidats = [enregistre.alertes, enregistre.items, enregistre.data];
    for (const candidat of candidats) {
      if (Array.isArray(candidat)) {
        return candidat.filter(
          (element): element is Record<string, unknown> =>
            element !== null &&
            typeof element === "object" &&
            !Array.isArray(element),
        );
      }
    }
  }
  return [];
}

function trouverAlerte(
  corps: unknown,
  alerteId: string,
): Record<string, unknown> | undefined {
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const id =
      enregistre.id ??
      enregistre.alerteId ??
      enregistre.identifiant ??
      enregistre.alerte_id;
    if (String(id) === alerteId) {
      return enregistre;
    }
  }
  return undefined;
}

function lireActiviteIds(alerte: Record<string, unknown>): string[] {
  const brut =
    alerte.activiteIds ??
    alerte.activitesIds ??
    alerte.rattachements ??
    alerte.activites;
  if (!Array.isArray(brut)) {
    return [];
  }
  const ids: string[] = [];
  for (const element of brut) {
    if (typeof element === "string") {
      ids.push(element);
      continue;
    }
    if (element !== null && typeof element === "object") {
      const enregistre = element as Record<string, unknown>;
      const id =
        enregistre.id ??
        enregistre.activiteId ??
        enregistre.sentierId ??
        enregistre.spotId;
      if (id !== undefined && id !== null) {
        ids.push(enTexte(id));
      }
    }
  }
  return ids;
}

function alerteMarqueeEnCours(alerte: Record<string, unknown>): boolean {
  if (alerte.enCours === false || alerte.en_cours === false) {
    return false;
  }
  if (alerte.enCours === true || alerte.en_cours === true) {
    return true;
  }
  if (alerte.retireLe !== undefined && alerte.retireLe !== null) {
    return false;
  }
  if (alerte.retire_le !== undefined && alerte.retire_le !== null) {
    return false;
  }
  return true;
}

describe("CASE-ADMIN-03 — gestion alertes rattachements et durée", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_INITIAL_ISO);
    const dependances = creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    horloge.fixer(INSTANT_INITIAL_ISO);
    await reinitialiserBaseTest(accesBdd);
  });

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

  async function attribuerRole(
    identifiant: string,
    role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
  ): Promise<void> {
    if (role === ROLE_ADMINISTRATEUR) {
      await accesBdd.query(
        `INSERT INTO compte_role (compte_id, code_role)
         SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
         ON CONFLICT DO NOTHING`,
        [ROLE_ADMINISTRATEUR, identifiant],
      );
      return;
    }
    await accesBdd.query(
      `DELETE FROM compte_role
        WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))
          AND code_role = $2`,
      [identifiant, ROLE_ADMINISTRATEUR],
    );
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, 'pratiquant' FROM compte WHERE lower(email) = lower($1)
       ON CONFLICT DO NOTHING`,
      [identifiant],
    );
  }

  /**
   * Jeu minimal CASE : sentier S1 + spot de pêche P1 (REQ-032).
   * Aligné sur `tdd/docs/mpd.sql`.
   */
  async function preparerReferentielS1P1(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, 500), 4326)),
         ($4, ST_SetSRID(ST_MakePoint($5, $6, 700), 4326))`,
      [
        ID_JONCTION_A,
        POSITION_A.longitude,
        POSITION_A.latitude,
        ID_JONCTION_B,
        POSITION_B.longitude,
        POSITION_B.latitude,
      ],
    );
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', $2, $3::timestamptz),
         ($4, 'spot_peche', $5, $3::timestamptz)`,
      [ID_S1, "S1", INSTANT_INITIAL_ISO, ID_P1, "P1"],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace,
         longueur, denivele_positif, denivele_negatif
       )
       VALUES (
         $1, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint($2, $3, 500), ST_MakePoint($4, $5, 700)), 4326),
         750.0, 200.0, 0.0
       )`,
      [
        ID_S1,
        POSITION_A.longitude,
        POSITION_A.latitude,
        POSITION_B.longitude,
        POSITION_B.latitude,
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3)`,
      [ID_JONCTION_A, ID_JONCTION_B, ID_S1],
    );
    await accesBdd.query(
      `INSERT INTO spot_peche (
         id, type_activite, position, commune, secteur_pluie_zone_id
       )
       VALUES (
         $1, 'spot_peche',
         ST_SetSRID(ST_MakePoint($2, $3, 5), 4326),
         'Saint-Paul', NULL
       )`,
      [ID_P1, POSITION_P1.longitude, POSITION_P1.latitude],
    );
  }

  async function listerAlertesAdmin(
    client: ClientTest,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch("/api/admin/alertes", {
      method: "GET",
      headers: { "content-type": "application/json" },
    });
    return { statut: reponse.status, corps: await reponse.json() };
  }

  async function lireAlerteEnBase(
    alerteId: string,
  ): Promise<Record<string, unknown> | undefined> {
    const resultat = await accesBdd.query(
      `SELECT id, expire_le, retire_le, debut
         FROM alerte
        WHERE id = $1`,
      [alerteId],
    );
    return resultat.rows[0];
  }

  async function compterAlertesEnCoursEnBase(
    maintenantIso: string,
  ): Promise<number> {
    const resultat = await accesBdd.query(
      `SELECT COUNT(*)::int AS n
         FROM alerte
        WHERE retire_le IS NULL
          AND (expire_le IS NULL OR expire_le > $1::timestamptz)`,
      [maintenantIso],
    );
    return Number(resultat.rows[0]!.n);
  }

  function idsEnCoursDansListe(corps: unknown): string[] {
    return extraireListeAlertes(corps)
      .filter((alerte) => alerteMarqueeEnCours(alerte))
      .map((alerte) =>
        String(alerte.id ?? alerte.alerteId ?? alerte.identifiant),
      );
  }

  it("test_CASE_ADMIN_03_gestion_alertes_rattachements_et_duree", async () => {
    await preparerReferentielS1P1();

    const clientAnonyme = creerClientTest(adresse);
    const clientOrdinaire = creerClientTest(adresse);
    const clientAdmin = creerClientTest(adresse);

    await creerCompte(clientOrdinaire, COMPTE_ORDINAIRE);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await attribuerRole(COMPTE_ORDINAIRE.identifiant, ROLE_UTILISATEUR);

    await connecter(clientOrdinaire, COMPTE_ORDINAIRE);
    await connecter(clientAdmin, COMPTE_ADMIN);

    // --- AC-1 / AC-2 / AC-3 : création rattachée à [S1, P1], durée 2 h ---
    const reponseCreation = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_CREATION_S1_P1),
    });
    expect(reponseCreation.status).toBeLessThan(400);
    const corpsCreation = await reponseCreation.json();
    const idAlerte1 = lireIdAlerte(corpsCreation);
    expect(idAlerte1).toBeDefined();

    const alerte1Base = await lireAlerteEnBase(idAlerte1!);
    expect(alerte1Base).toBeDefined();
    expect(alerte1Base!.retire_le).toBeNull();
    expect(new Date(String(alerte1Base!.expire_le)).toISOString()).toBe(
      new Date(EXPIRE_10H00_ISO).toISOString(),
    );
    expect(new Date(String(alerte1Base!.debut)).toISOString()).toBe(
      new Date(INSTANT_INITIAL_ISO).toISOString(),
    );

    const listeApresCreation = await listerAlertesAdmin(clientAdmin);
    expect(listeApresCreation.statut).toBe(200);
    const alerte1Liste = trouverAlerte(listeApresCreation.corps, idAlerte1!);
    expect(alerte1Liste).toBeDefined();
    expect(alerteMarqueeEnCours(alerte1Liste!)).toBe(true);
    expect(lireActiviteIds(alerte1Liste!).sort()).toEqual(
      [ID_S1, ID_P1].sort(),
    );
    expect(await compterAlertesEnCoursEnBase(INSTANT_INITIAL_ISO)).toBe(1);

    // --- AC-1 / AC-3 : modification sans limite, rattachements → [S1] ---
    const reponseModif = await clientAdmin.fetch(
      `/api/admin/alertes/${idAlerte1}`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_MODIF_SANS_LIMITE_S1),
      },
    );
    expect(reponseModif.status).toBeLessThan(400);

    const alerte1ApresModif = await lireAlerteEnBase(idAlerte1!);
    expect(alerte1ApresModif).toBeDefined();
    expect(alerte1ApresModif!.expire_le).toBeNull();
    expect(alerte1ApresModif!.retire_le).toBeNull();

    const listeApresModif = await listerAlertesAdmin(clientAdmin);
    const alerte1ListeModifiee = trouverAlerte(
      listeApresModif.corps,
      idAlerte1!,
    );
    expect(alerte1ListeModifiee).toBeDefined();
    expect(lireActiviteIds(alerte1ListeModifiee!)).toEqual([ID_S1]);

    // --- AC-2 cas limites 4 et 5 : rejets 400 (0 alerte créée) ---
    const compteAvantRejets =
      await compterAlertesEnCoursEnBase(INSTANT_INITIAL_ISO);

    const reponseSansActivite = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_SANS_ACTIVITE),
    });
    expect(reponseSansActivite.status).toBe(400);

    const reponseDernierRattachement = await clientAdmin.fetch(
      `/api/admin/alertes/${idAlerte1}`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          activiteIds: [],
          expireLe: null,
        }),
      },
    );
    expect(reponseDernierRattachement.status).toBe(400);

    const reponseSecteurGlobal = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_SECTEUR_GLOBAL),
    });
    expect(reponseSecteurGlobal.status).toBe(400);

    expect(await compterAlertesEnCoursEnBase(INSTANT_INITIAL_ISO)).toBe(
      compteAvantRejets,
    );

    // --- cas limite 3 : activité hors référentiel → 404 ---
    const reponseActiviteAbsente = await clientAdmin.fetch(
      "/api/admin/alertes",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_ACTIVITE_ABSENTE),
      },
    );
    expect(reponseActiviteAbsente.status).toBe(404);
    expect(await compterAlertesEnCoursEnBase(INSTANT_INITIAL_ISO)).toBe(
      compteAvantRejets,
    );

    // --- AC-4 : seconde alerte temporaire + échéance Horloge à 10:01 ---
    const reponseSeconde = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_SECONDE_TEMPORAIRE),
    });
    expect(reponseSeconde.status).toBeLessThan(400);
    const idAlerte2 = lireIdAlerte(await reponseSeconde.json());
    expect(idAlerte2).toBeDefined();

    horloge.fixer(INSTANT_10H01_ISO);
    expect(await compterAlertesEnCoursEnBase(INSTANT_10H01_ISO)).toBe(1);

    const listeApresEcheance = await listerAlertesAdmin(clientAdmin);
    expect(listeApresEcheance.statut).toBe(200);
    const idsEnCoursApresEcheance = idsEnCoursDansListe(
      listeApresEcheance.corps,
    );
    expect(idsEnCoursApresEcheance).toContain(idAlerte1!);
    expect(idsEnCoursApresEcheance).not.toContain(idAlerte2!);
    expect(
      trouverAlerte(listeApresEcheance.corps, idAlerte2!) === undefined ||
        alerteMarqueeEnCours(
          trouverAlerte(listeApresEcheance.corps, idAlerte2!)!,
        ) === false,
    ).toBe(true);

    // --- AC-4 : DELETE alerte 1 → plus « en cours » ---
    // Retrait à 10h01, sans revenir en arrière : à 8h00 la seconde alerte
    // (échéance 10h00) serait de nouveau en cours.
    const reponseRetrait = await clientAdmin.fetch(
      `/api/admin/alertes/${idAlerte1}`,
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
      },
    );
    expect(reponseRetrait.status).toBeLessThan(400);

    const alerte1ApresRetrait = await lireAlerteEnBase(idAlerte1!);
    expect(alerte1ApresRetrait).toBeDefined();
    expect(alerte1ApresRetrait!.retire_le).not.toBeNull();
    expect(new Date(String(alerte1ApresRetrait!.retire_le)).toISOString()).toBe(
      new Date(INSTANT_10H01_ISO).toISOString(),
    );

    expect(await compterAlertesEnCoursEnBase(INSTANT_10H01_ISO)).toBe(0);

    const listeApresRetrait = await listerAlertesAdmin(clientAdmin);
    const idsEnCoursApresRetrait = idsEnCoursDansListe(listeApresRetrait.corps);
    expect(idsEnCoursApresRetrait).not.toContain(idAlerte1!);
    expect(idsEnCoursApresRetrait).not.toContain(idAlerte2!);

    // --- AC-5 : 401 anonyme / 403 ordinaire sur les 4 opérations ---
    const idTemoin = idAlerte1!;
    for (const operation of OPERATIONS_ALERTES) {
      const chemin =
        operation.methode === "GET" || operation.methode === "POST"
          ? operation.chemin()
          : operation.chemin(idTemoin);
      const init: RequestInit = {
        method: operation.methode,
        headers: { "content-type": "application/json" },
      };
      if (operation.corps !== undefined) {
        init.body = JSON.stringify(operation.corps);
      }

      const reponseAnonyme = await clientAnonyme.fetch(chemin, init);
      expect(reponseAnonyme.status).toBe(401);

      const reponseOrdinaire = await clientOrdinaire.fetch(chemin, init);
      expect(reponseOrdinaire.status).toBe(403);
    }
  });
});
