/**
 * CASE-ADMIN-04 — Propagation transverse des alertes en cours (REQ-026) et
 * alertes réglementaires du littoral (REQ-027, R-11) — SPEC-ADMIN-04
 * AC-1a..AC-1c, AC-2..AC-4.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API transverse (ADR-011 pts 2, 6, 14) : `creerApplication`
 * + `Horloge.maintenant()` pilotable ; création admin `SRV-CTL-011` /
 * `SRV-SVC-019` / `SRV-LIB-016` ; restitution via `SRV-CTL-005`/`004`/
 * `007`/`008`, `SRV-SVC-030`/`027`/`029`/`032`/`031`/`033`, moteur
 * `SRV-DOM-024` ; schémas `SHD-SCH-012` / `SHD-SCH-006` / `SHD-SCH-013`.
 * Hors portée : rendu React (`CASE-TRAIL-*`, `CASE-PECHE-*`) et confirmation
 * GPX (`CASE-GPX-03`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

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
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Instant initial CASE : 2026-12-01T08:00:00+04:00 */
const INSTANT_INITIAL_ISO = "2026-12-01T08:00:00.000+04:00";
/** Échéance +2 h → 10:00 (disparition via Horloge) */
const EXPIRE_10H00_ISO = "2026-12-01T10:00:00.000+04:00";
/** Après échéance (cas limite 3) */
const INSTANT_10H01_ISO = "2026-12-01T10:01:00.000+04:00";

const ID_S1 = "aaaaaaaa-0001-4000-8000-000000000001";
const ID_S2 = "aaaaaaaa-0002-4000-8000-000000000002";
const ID_S_FERME = "aaaaaaaa-0003-4000-8000-000000000003";
const ID_PARCOURS_S1 = "dddddddd-0001-4000-8000-000000000001";
const ID_P1 = "bbbbbbbb-0001-4000-8000-000000000001";
const ID_P2 = "bbbbbbbb-0002-4000-8000-000000000002";
const ID_JONCTION_A = "cccccccc-000a-4000-8000-00000000000a";
const ID_JONCTION_B = "cccccccc-000b-4000-8000-00000000000b";
const ID_JONCTION_C = "cccccccc-000c-4000-8000-00000000000c";
const ID_JONCTION_D = "cccccccc-000d-4000-8000-00000000000d";
const SOURCE_ETAT_SENTIER = "onf-sentiers";

/** Positions WGS 84 à La Réunion (jeu minimal). */
const POSITION_A = Object.freeze({ latitude: -20.9305, longitude: 55.3352 });
const POSITION_B = Object.freeze({ latitude: -20.9355, longitude: 55.3402 });
const POSITION_C = Object.freeze({ latitude: -20.9455, longitude: 55.3502 });
const POSITION_D = Object.freeze({ latitude: -20.9505, longitude: 55.3552 });
const POSITION_P1 = Object.freeze({ latitude: -21.01, longitude: 55.27 });
const POSITION_P2 = Object.freeze({ latitude: -21.05, longitude: 55.22 });

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.admin04@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.admin04@exemple.re",
  motDePasse: "Mafate-2025",
});

/** Exemples Gherkin / Données CASE. */
const TITRE_ALERTE_S1 = "Passage glissant";
const TITRE_RISQUE_REQUIN = "Risque requin";
const TITRE_RESERVE_MARINE = "Réserve naturelle marine";
const TEXTE_RISQUE_REQUIN =
  "Risque requin — Vérifiez la réglementation locale sur place";
const INVITATION_FRAGMENT = "réglementation locale";

/** POST création alerte S1 sans limite (Gherkin). */
const CORPS_ALERTE_S1 = Object.freeze({
  activiteIds: Object.freeze([ID_S1]),
  expireLe: null,
  contenu: TITRE_ALERTE_S1,
});

/** Alerte littoral P1 — modèle unique R-11 (Données / AC-3, AC-4). */
const CORPS_ALERTE_LITTORAL_REQUIN = Object.freeze({
  activiteIds: Object.freeze([ID_P1]),
  expireLe: null,
  contenu: TEXTE_RISQUE_REQUIN,
});

const CORPS_ALERTE_LITTORAL_RESERVE = Object.freeze({
  activiteIds: Object.freeze([ID_P1]),
  expireLe: null,
  contenu: `${TITRE_RESERVE_MARINE} — Vérifiez la réglementation locale sur place`,
});

/** Alerte temporaire S1 pour test d'échéance (cas limite 3). */
const CORPS_ALERTE_S1_TEMPORAIRE = Object.freeze({
  activiteIds: Object.freeze([ID_S1]),
  expireLe: EXPIRE_10H00_ISO,
  contenu: TITRE_ALERTE_S1,
});

/** Alerte temporaire P1 pour test d'échéance. */
const CORPS_ALERTE_P1_TEMPORAIRE = Object.freeze({
  activiteIds: Object.freeze([ID_P1]),
  expireLe: EXPIRE_10H00_ISO,
  contenu: TEXTE_RISQUE_REQUIN,
});

/** Critères recherche / trajet conseillé (même forme que CASE-ADMIN-02). */
const CORPS_RECHERCHE_S1 = Object.freeze({
  depart: POSITION_A,
  arrivee: POSITION_B,
  heureDepart: INSTANT_INITIAL_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 500,
});

const CORPS_TRAJET_CONSEILLE = Object.freeze({
  depart: POSITION_C,
  arrivee: POSITION_D,
  heureDepart: INSTANT_INITIAL_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 500,
});

/** Demande recommandation pêche / comparateur (SHD-SCH-009 / SHD-SCH-010). */
const CORPS_RECOMMANDATION_PECHE = Object.freeze({
  depart: POSITION_P1,
  dureeMinutes: 120,
  heureDebut: null,
});

const CORPS_COMPARATEUR = Object.freeze({
  depart: POSITION_P1,
  dureeMinutes: 120,
  heureDebut: null,
});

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

function lireEtatEffectif(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  if (typeof enregistre.etat === "string") {
    return enregistre.etat;
  }
  const etatObjet =
    enregistre.etatEffectif ?? enregistre.etatSentier ?? enregistre.etat;
  if (etatObjet !== null && typeof etatObjet === "object") {
    const interne = etatObjet as Record<string, unknown>;
    if (typeof interne.etat === "string") {
      return interne.etat;
    }
  }
  return undefined;
}

function corpsContientTexte(corps: unknown, fragment: string): boolean {
  const fragmentMinuscule = fragment.toLowerCase();
  return JSON.stringify(corps).toLowerCase().includes(fragmentMinuscule);
}

function presenceInvitationReglementaire(corps: unknown): boolean {
  if (corpsContientTexte(corps, INVITATION_FRAGMENT)) {
    return true;
  }
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const candidats = [
      enregistre.invitationReglementationLocale,
      enregistre.invitationReglementaire,
      enregistre.invitationLittoral,
      enregistre.invitation_reglementation_locale,
    ];
    for (const candidat of candidats) {
      if (candidat === true) {
        return true;
      }
      if (typeof candidat === "string" && candidat.trim().length > 0) {
        return true;
      }
    }
  }
  return false;
}

function activiteNommeeDansCorps(
  corps: unknown,
  activiteId: string,
  nom: string,
): boolean {
  const texte = JSON.stringify(corps);
  if (texte.includes(activiteId) || texte.includes(nom)) {
    return true;
  }
  return false;
}

function compterAlertesSurOccurrence(
  corps: unknown,
  activiteId: string,
): number {
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const id =
      enregistre.id ??
      enregistre.sentierId ??
      enregistre.spotId ??
      enregistre.activiteId ??
      enregistre.identifiant;
    if (String(id) !== activiteId) {
      continue;
    }
    return extraireListeAlertes(enregistre).length;
  }
  return extraireListeAlertes(corps).length;
}

describe("CASE-ADMIN-04 — propagation transverse alertes et littoral", () => {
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
   * Jeu minimal CASE : S1 ouvert, S2, spots côtiers P1/P2 (REQ-032).
   * Aligné sur `tdd/docs/mpd.sql`.
   */
  async function preparerReferentiel(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       )
       VALUES ($1, 'ONF Réunion', 'État des sentiers', 'horaire', NULL, 'usage test', 'source officielle test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_ETAT_SENTIER],
    );
    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, 500), 4326)),
         ($4, ST_SetSRID(ST_MakePoint($5, $6, 700), 4326)),
         ($7, ST_SetSRID(ST_MakePoint($8, $9, 500), 4326)),
         ($10, ST_SetSRID(ST_MakePoint($11, $12, 700), 4326))`,
      [
        ID_JONCTION_A,
        POSITION_A.longitude,
        POSITION_A.latitude,
        ID_JONCTION_B,
        POSITION_B.longitude,
        POSITION_B.latitude,
        ID_JONCTION_C,
        POSITION_C.longitude,
        POSITION_C.latitude,
        ID_JONCTION_D,
        POSITION_D.longitude,
        POSITION_D.latitude,
      ],
    );
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $6::timestamptz),
         ($2, 'sentier', 'S2', $6::timestamptz),
         ($3, 'sentier', 'S_FERME', $6::timestamptz),
         ($4, 'spot_peche', 'P1', $6::timestamptz),
         ($5, 'spot_peche', 'P2', $6::timestamptz)`,
      [ID_S1, ID_S2, ID_S_FERME, ID_P1, ID_P2, INSTANT_INITIAL_ISO],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace,
         longueur, denivele_positif, denivele_negatif
       )
       VALUES
         (
           $1, 'sentier', 'moyen',
           ST_SetSRID(ST_MakeLine(ST_MakePoint($4, $5, 500), ST_MakePoint($6, $7, 700)), 4326),
           750.0, 200.0, 0.0
         ),
         (
           $2, 'sentier', 'moyen',
           ST_SetSRID(ST_MakeLine(ST_MakePoint($6, $7, 700), ST_MakePoint($4, $5, 500)), 4326),
           750.0, 0.0, 200.0
         ),
         (
           $3, 'sentier', 'moyen',
           ST_SetSRID(ST_MakeLine(ST_MakePoint($8, $9, 500), ST_MakePoint($10, $11, 700)), 4326),
           750.0, 200.0, 0.0
         )`,
      [
        ID_S1,
        ID_S2,
        ID_S_FERME,
        POSITION_A.longitude,
        POSITION_A.latitude,
        POSITION_B.longitude,
        POSITION_B.latitude,
        POSITION_C.longitude,
        POSITION_C.latitude,
        POSITION_D.longitude,
        POSITION_D.latitude,
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3), ($2, $4), ($1, $4), ($5, $7), ($6, $7)`,
      [
        ID_JONCTION_A,
        ID_JONCTION_B,
        ID_S1,
        ID_S2,
        ID_JONCTION_C,
        ID_JONCTION_D,
        ID_S_FERME,
      ],
    );
    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES ($1, 'Panel pilote S1'), ($2, 'Panel pilote ferme')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_S1, "dddddddd-0002-4000-8000-000000000002"],
    );
    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES ($1, 1, $2), ($3, 1, $4)
       ON CONFLICT (parcours_id, ordre) DO NOTHING`,
      [
        ID_PARCOURS_S1,
        ID_S1,
        "dddddddd-0002-4000-8000-000000000002",
        ID_S_FERME,
      ],
    );
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $2, $3, $4::timestamptz),
         ($5, $2, $6, $4::timestamptz)`,
      [
        ID_S1,
        SOURCE_ETAT_SENTIER,
        ETAT_SENTIER_OUVERT,
        INSTANT_INITIAL_ISO,
        ID_S_FERME,
        ETAT_SENTIER_FERME,
      ],
    );
    await accesBdd.query(
      `INSERT INTO spot_peche (
         id, type_activite, position, commune, secteur_pluie_zone_id
       )
       VALUES
         ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 5), 4326), 'Saint-Paul', NULL),
         ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 5), 4326), 'Saint-Paul', NULL)`,
      [
        ID_P1,
        POSITION_P1.longitude,
        POSITION_P1.latitude,
        ID_P2,
        POSITION_P2.longitude,
        POSITION_P2.latitude,
      ],
    );
  }

  async function preparerComptesConnectes(): Promise<{
    clientUtilisateur: ClientTest;
    clientAdmin: ClientTest;
  }> {
    const clientUtilisateur = creerClientTest(adresse);
    const clientAdmin = creerClientTest(adresse);

    await creerCompte(clientUtilisateur, COMPTE_UTILISATEUR);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await attribuerRole(COMPTE_UTILISATEUR.identifiant, ROLE_UTILISATEUR);

    await connecter(clientUtilisateur, COMPTE_UTILISATEUR);
    await connecter(clientAdmin, COMPTE_ADMIN);

    return { clientUtilisateur, clientAdmin };
  }

  async function creerAlerteAdmin(
    clientAdmin: ClientTest,
    corps: unknown,
  ): Promise<string> {
    const reponse = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    expect(reponse.status).toBeLessThan(400);
    const id = lireIdAlerte(await reponse.json());
    expect(id).toBeDefined();
    return id!;
  }

  async function getJson(
    client: ClientTest,
    chemin: string,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch(chemin, {
      method: "GET",
      headers: { "content-type": "application/json" },
    });
    return { statut: reponse.status, corps: await reponse.json() };
  }

  async function postJson(
    client: ClientTest,
    chemin: string,
    corps: unknown,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    return { statut: reponse.status, corps: await reponse.json() };
  }

  it("test_CASE_ADMIN_04_propagation_alertes_sentier_et_trajets", async () => {
    await preparerReferentiel();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();

    const idAlerteS1 = await creerAlerteAdmin(clientAdmin, CORPS_ALERTE_S1);

    // AC-1c : GET /api/sentiers/:id — alerte présente, état « ouvert » (pas R-02)
    const pageS1 = await getJson(clientUtilisateur, `/api/sentiers/${ID_S1}`);
    expect(pageS1.statut).toBe(200);
    expect(trouverAlerte(pageS1.corps, idAlerteS1)).toBeDefined();
    expect(corpsContientTexte(pageS1.corps, TITRE_ALERTE_S1)).toBe(true);
    expect(lireEtatEffectif(pageS1.corps)).toBe(ETAT_SENTIER_OUVERT);

    // AC-1b / AC-2 : POST /api/trail/recherche incluant S1
    const recherche = await postJson(
      clientUtilisateur,
      "/api/trail/recherche",
      CORPS_RECHERCHE_S1,
    );
    expect(recherche.statut).toBe(200);
    expect(trouverAlerte(recherche.corps, idAlerteS1)).toBeDefined();
    expect(corpsContientTexte(recherche.corps, TITRE_ALERTE_S1)).toBe(true);

    // AC-1b / AC-2 : POST /api/trail/trajet-conseille
    const trajetConseille = await postJson(
      clientUtilisateur,
      "/api/trail/trajet-conseille",
      CORPS_TRAJET_CONSEILLE,
    );
    expect(trajetConseille.statut).toBe(200);
    expect(trouverAlerte(trajetConseille.corps, idAlerteS1)).toBeDefined();
    expect(corpsContientTexte(trajetConseille.corps, TITRE_ALERTE_S1)).toBe(
      true,
    );

    // Clause conditionnelle SPEC-COMP-01 : si le comparateur nomme S1
    const comparateur = await postJson(
      clientUtilisateur,
      "/api/comparateur",
      CORPS_COMPARATEUR,
    );
    expect(comparateur.statut).toBeLessThan(500);
    if (
      comparateur.statut === 200 &&
      activiteNommeeDansCorps(comparateur.corps, ID_S1, "S1")
    ) {
      expect(trouverAlerte(comparateur.corps, idAlerteS1)).toBeDefined();
    }
  });

  it("test_CASE_ADMIN_04_propagation_alertes_spot_et_recommandation", async () => {
    await preparerReferentiel();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();

    const idAlerteP1 = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_LITTORAL_REQUIN,
    );

    // AC-1a / AC-2 : GET /api/spots/:id (P1)
    const pageP1 = await getJson(clientUtilisateur, `/api/spots/${ID_P1}`);
    expect(pageP1.statut).toBe(200);
    expect(trouverAlerte(pageP1.corps, idAlerteP1)).toBeDefined();
    expect(corpsContientTexte(pageP1.corps, TITRE_RISQUE_REQUIN)).toBe(true);

    // AC-1a / AC-2 : POST /api/peche/recommandation proposant P1
    const recommandation = await postJson(
      clientUtilisateur,
      "/api/peche/recommandation",
      CORPS_RECOMMANDATION_PECHE,
    );
    expect(recommandation.statut).toBe(200);
    expect(trouverAlerte(recommandation.corps, idAlerteP1)).toBeDefined();
    expect(corpsContientTexte(recommandation.corps, TITRE_RISQUE_REQUIN)).toBe(
      true,
    );

    // Clause conditionnelle SPEC-COMP-01 : si le comparateur nomme P1
    const comparateur = await postJson(
      clientUtilisateur,
      "/api/comparateur",
      CORPS_COMPARATEUR,
    );
    expect(comparateur.statut).toBeLessThan(500);
    if (
      comparateur.statut === 200 &&
      activiteNommeeDansCorps(comparateur.corps, ID_P1, "P1")
    ) {
      expect(trouverAlerte(comparateur.corps, idAlerteP1)).toBeDefined();
    }
  });

  it("test_CASE_ADMIN_04_alertes_littoral_invitation_et_modele_unique_r11", async () => {
    await preparerReferentiel();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();

    // AC-4 : même endpoint POST /api/admin/alertes (R-11, sans traitement spécial)
    const idRequin = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_LITTORAL_REQUIN,
    );
    const idReserve = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_LITTORAL_RESERVE,
    );

    // AC-3 / AC-4 : page spot — alertes + invitation réglementaire sur place
    const pageP1 = await getJson(clientUtilisateur, `/api/spots/${ID_P1}`);
    expect(pageP1.statut).toBe(200);
    expect(trouverAlerte(pageP1.corps, idRequin)).toBeDefined();
    expect(trouverAlerte(pageP1.corps, idReserve)).toBeDefined();
    expect(corpsContientTexte(pageP1.corps, TITRE_RISQUE_REQUIN)).toBe(true);
    expect(corpsContientTexte(pageP1.corps, TITRE_RESERVE_MARINE)).toBe(true);
    expect(presenceInvitationReglementaire(pageP1.corps)).toBe(true);

    // AC-3 : recommandation spot
    const recommandation = await postJson(
      clientUtilisateur,
      "/api/peche/recommandation",
      CORPS_RECOMMANDATION_PECHE,
    );
    expect(recommandation.statut).toBe(200);
    expect(trouverAlerte(recommandation.corps, idRequin)).toBeDefined();
    expect(trouverAlerte(recommandation.corps, idReserve)).toBeDefined();
    expect(presenceInvitationReglementaire(recommandation.corps)).toBe(true);

    // Clause conditionnelle SPEC-COMP-01 / AC-3
    const comparateur = await postJson(
      clientUtilisateur,
      "/api/comparateur",
      CORPS_COMPARATEUR,
    );
    expect(comparateur.statut).toBeLessThan(500);
    if (
      comparateur.statut === 200 &&
      activiteNommeeDansCorps(comparateur.corps, ID_P1, "P1")
    ) {
      expect(
        trouverAlerte(comparateur.corps, idRequin) !== undefined ||
          trouverAlerte(comparateur.corps, idReserve) !== undefined,
      ).toBe(true);
      expect(presenceInvitationReglementaire(comparateur.corps)).toBe(true);
    }
  });

  it("test_CASE_ADMIN_04_disparition_apres_retrait_ou_echeance", async () => {
    await preparerReferentiel();
    const { clientUtilisateur, clientAdmin } = await preparerComptesConnectes();

    // Cas limite 1 : S2 / P2 sans alerte → alertes: []
    const pageS2 = await getJson(clientUtilisateur, `/api/sentiers/${ID_S2}`);
    expect(pageS2.statut).toBe(200);
    expect(extraireListeAlertes(pageS2.corps)).toEqual([]);
    expect(compterAlertesSurOccurrence(pageS2.corps, ID_S2)).toBe(0);

    const pageP2 = await getJson(clientUtilisateur, `/api/spots/${ID_P2}`);
    expect(pageP2.statut).toBe(200);
    expect(extraireListeAlertes(pageP2.corps)).toEqual([]);
    expect(compterAlertesSurOccurrence(pageP2.corps, ID_P2)).toBe(0);

    const idAlerteS1 = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_S1_TEMPORAIRE,
    );
    const idAlerteP1 = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_P1_TEMPORAIRE,
    );

    async function assertAlertesPresentesSurCinqEndpoints(): Promise<void> {
      const pageS1 = await getJson(clientUtilisateur, `/api/sentiers/${ID_S1}`);
      expect(pageS1.statut).toBe(200);
      expect(trouverAlerte(pageS1.corps, idAlerteS1)).toBeDefined();

      const recherche = await postJson(
        clientUtilisateur,
        "/api/trail/recherche",
        CORPS_RECHERCHE_S1,
      );
      expect(recherche.statut).toBe(200);
      expect(trouverAlerte(recherche.corps, idAlerteS1)).toBeDefined();

      const trajet = await postJson(
        clientUtilisateur,
        "/api/trail/trajet-conseille",
        CORPS_TRAJET_CONSEILLE,
      );
      expect(trajet.statut).toBe(200);
      expect(trouverAlerte(trajet.corps, idAlerteS1)).toBeDefined();

      const pageP1 = await getJson(clientUtilisateur, `/api/spots/${ID_P1}`);
      expect(pageP1.statut).toBe(200);
      expect(trouverAlerte(pageP1.corps, idAlerteP1)).toBeDefined();

      const recommandation = await postJson(
        clientUtilisateur,
        "/api/peche/recommandation",
        CORPS_RECOMMANDATION_PECHE,
      );
      expect(recommandation.statut).toBe(200);
      expect(trouverAlerte(recommandation.corps, idAlerteP1)).toBeDefined();
    }

    async function assertAlertesAbsentesSurCinqEndpoints(): Promise<void> {
      const pageS1 = await getJson(clientUtilisateur, `/api/sentiers/${ID_S1}`);
      expect(pageS1.statut).toBe(200);
      expect(trouverAlerte(pageS1.corps, idAlerteS1)).toBeUndefined();
      expect(extraireListeAlertes(pageS1.corps)).toEqual([]);

      const recherche = await postJson(
        clientUtilisateur,
        "/api/trail/recherche",
        CORPS_RECHERCHE_S1,
      );
      expect(recherche.statut).toBe(200);
      expect(trouverAlerte(recherche.corps, idAlerteS1)).toBeUndefined();

      const trajet = await postJson(
        clientUtilisateur,
        "/api/trail/trajet-conseille",
        CORPS_TRAJET_CONSEILLE,
      );
      expect(trajet.statut).toBe(200);
      expect(trouverAlerte(trajet.corps, idAlerteS1)).toBeUndefined();

      const pageP1 = await getJson(clientUtilisateur, `/api/spots/${ID_P1}`);
      expect(pageP1.statut).toBe(200);
      expect(trouverAlerte(pageP1.corps, idAlerteP1)).toBeUndefined();
      expect(extraireListeAlertes(pageP1.corps)).toEqual([]);

      const recommandation = await postJson(
        clientUtilisateur,
        "/api/peche/recommandation",
        CORPS_RECOMMANDATION_PECHE,
      );
      expect(recommandation.statut).toBe(200);
      expect(trouverAlerte(recommandation.corps, idAlerteP1)).toBeUndefined();
    }

    // Présentes tant qu'en cours (Résultat attendu : 100 %)
    await assertAlertesPresentesSurCinqEndpoints();

    // Cas limite 2 : DELETE → plus « en cours », absentes des 5 endpoints
    const retraitS1 = await clientAdmin.fetch(
      `/api/admin/alertes/${idAlerteS1}`,
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
      },
    );
    expect(retraitS1.status).toBeLessThan(400);

    const retraitP1 = await clientAdmin.fetch(
      `/api/admin/alertes/${idAlerteP1}`,
      {
        method: "DELETE",
        headers: { "content-type": "application/json" },
      },
    );
    expect(retraitP1.status).toBeLessThan(400);

    await assertAlertesAbsentesSurCinqEndpoints();

    // Cas limite 3 : recréation + avance Horloge au-delà de expire_le
    horloge.fixer(INSTANT_INITIAL_ISO);
    const idAlerteS1Bis = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_S1_TEMPORAIRE,
    );
    const idAlerteP1Bis = await creerAlerteAdmin(
      clientAdmin,
      CORPS_ALERTE_P1_TEMPORAIRE,
    );

    const pageAvantEcheance = await getJson(
      clientUtilisateur,
      `/api/sentiers/${ID_S1}`,
    );
    expect(trouverAlerte(pageAvantEcheance.corps, idAlerteS1Bis)).toBeDefined();

    horloge.fixer(INSTANT_10H01_ISO);

    const pageS1Apres = await getJson(
      clientUtilisateur,
      `/api/sentiers/${ID_S1}`,
    );
    expect(pageS1Apres.statut).toBe(200);
    expect(trouverAlerte(pageS1Apres.corps, idAlerteS1Bis)).toBeUndefined();
    expect(extraireListeAlertes(pageS1Apres.corps)).toEqual([]);

    const rechercheApres = await postJson(
      clientUtilisateur,
      "/api/trail/recherche",
      CORPS_RECHERCHE_S1,
    );
    expect(trouverAlerte(rechercheApres.corps, idAlerteS1Bis)).toBeUndefined();

    const trajetApres = await postJson(
      clientUtilisateur,
      "/api/trail/trajet-conseille",
      CORPS_TRAJET_CONSEILLE,
    );
    expect(trouverAlerte(trajetApres.corps, idAlerteS1Bis)).toBeUndefined();

    const pageP1Apres = await getJson(clientUtilisateur, `/api/spots/${ID_P1}`);
    expect(trouverAlerte(pageP1Apres.corps, idAlerteP1Bis)).toBeUndefined();
    expect(extraireListeAlertes(pageP1Apres.corps)).toEqual([]);

    const recommandationApres = await postJson(
      clientUtilisateur,
      "/api/peche/recommandation",
      CORPS_RECOMMANDATION_PECHE,
    );
    expect(
      trouverAlerte(recommandationApres.corps, idAlerteP1Bis),
    ).toBeUndefined();
  });
});
