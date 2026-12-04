/**
 * CASE-AUTH-79 — Suppression en libre-service refusée pour un compte administrateur
 * (SPEC-AUTH-10 cas limite 4, ADR-004 « Rôles », P-6, ADR-002, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * rôles via commandes équipe SRV-CLI-004 / SRV-SVC-015 (sans SQL direct) ;
 * forçage SRV-CTL-010 / SRV-SVC-018 ; suppression SRV-CTL-003 / SRV-SVC-014.
 * Hors portée : AUTH-45/47/60, ECR-CPT-05, formulation exacte du message.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";
import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import {
  ajouterRoleAdministrateur,
  retirerRoleAdministrateur,
} from "../../../src/cli/admin-role.cli.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Horloge CASE : 15/01/2027 10h00 La Réunion. */
const INSTANT_DEPART_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_DEPART_UTC = "2027-01-15T06:00:00.000Z";
const EXPIRE_FORCAGE_ISO = "2027-01-16T18:00:00.000+04:00";

/** Données CASE-AUTH-79. */
const NADIA = Object.freeze({
  identifiant: "nadia@exemple.re",
  motDePasse: "Volcan-2028",
  age: 38,
  poids: 65.8,
  taille: 168.6,
  vma: 14.7,
} as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const ID_JONCTION_A = "a0000000-0079-4000-8000-000000000001";
const ID_JONCTION_B = "a0000000-0079-4000-8000-000000000002";
const ID_SENTIER = "b0000000-0079-4000-8000-000000000001";
const MOTIF_FORCAGE = "CASE-AUTH-79 forçage Nadia";

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  premiereDemande: 403,
  comptesApresRefus: 1,
  rolesApresRefus: 2,
  rolesApresCommande: 1,
  comptesALaFin: 0,
  forcagesConserves: 1,
} as const);


type ClientTest = ReturnType<typeof creerClientTest>;

type EmpreinteCompte = {
  id: string;
  identifiant: string;
  hashMotDePasse: string;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
  roles: readonly string[];
};

type EmpreinteForcage = {
  id: string;
  sentierId: string;
  auteurId: string | null;
  motif: string | null;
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

function nombre(valeur: unknown): number | null {
  if (valeur === null || valeur === undefined) {
    return null;
  }
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : null;
  }
  return null;
}

function estConnecte(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (typeof session.connecte === "boolean") {
    return session.connecte;
  }
  if (typeof session.estConnecte === "boolean") {
    return session.estConnecte;
  }
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

function extraireMessage(corps: unknown): string {
  if (typeof corps === "string") {
    return corps;
  }
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const enregistre = corps as Record<string, unknown>;
  for (const cle of ["message", "motif", "erreur", "error", "detail"]) {
    const valeur = enregistre[cle];
    if (typeof valeur === "string") {
      return valeur;
    }
  }
  return JSON.stringify(corps);
}

function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function messageExpliqueRefusAdmin(message: string): boolean {
  const normalise = normaliserTexte(message);
  const parleAdmin =
    normalise.includes("administrateur") || normalise.includes("admin");
  const parleSuppression =
    normalise.includes("supprim") ||
    normalise.includes("effac") ||
    normalise.includes("suppression");
  return parleAdmin && parleSuppression;
}

function messageSansFuiteInterComptes(message: string): boolean {
  const normalise = normaliserTexte(message);
  // Aucune donnée d'un autre compte dans le message (seul Nadia existe ici ;
  // on refuse aussi toute fuite d'identifiant / valeurs de profil).
  if (normalise.includes("julien@") || normalise.includes("sarah@")) {
    return false;
  }
  if (normalise.includes(String(NADIA.poids))) {
    return false;
  }
  if (normalise.includes(String(NADIA.vma))) {
    return false;
  }
  return true;
}

async function parseJson(reponse: Response): Promise<{
  statut: number;
  corps: unknown;
}> {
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

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(
    await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function assurerSession(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  let session = await getJson(client, CHEMIN_SESSION);
  if (!estConnecte(session.corps)) {
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    session = await getJson(client, CHEMIN_SESSION);
  }
  expect(estConnecte(session.corps)).toBe(true);
}

async function lireIdCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string | null> {
  const resultat = await accesBdd.query(
    `SELECT id FROM compte WHERE lower(email) = lower($1) LIMIT 1`,
    [identifiant],
  );
  const id = resultat.rows[0]?.id;
  if (id === undefined || id === null) {
    return null;
  }
  return enTexte(id);
}

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte`,
  );
  return nombre(resultat.rows[0]?.total) ?? 0;
}

async function lireRolesCompte(
  accesBdd: AccesBdd,
  compteId: string,
): Promise<string[]> {
  const roles = new Set<string>();
  const resultat = await accesBdd.query(
    `SELECT code_role FROM compte_role WHERE CAST(compte_id AS text) = $1`,
    [compteId],
  );
  for (const ligne of resultat.rows) {
    if (typeof ligne.code_role === "string" && ligne.code_role.length > 0) {
      roles.add(ligne.code_role);
    }
  }
  return [...roles].sort();
}

async function lireEmpreinteCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EmpreinteCompte> {
  const resultat = await accesBdd.query(
    `SELECT
       c.id,
       c.email,
       c.mot_de_passe_empreinte,
       p.age,
       p.poids,
       p.taille,
       p.vma
     FROM compte c
     LEFT JOIN profil_forme p ON CAST(p.compte_id AS text) = CAST(c.id AS text)
     WHERE lower(c.email) = lower($1)
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }

  const hash =
    typeof ligne.mot_de_passe_empreinte === "string"
      ? ligne.mot_de_passe_empreinte
      : "";

  const id = String(ligne.id);
  const roles = await lireRolesCompte(accesBdd, id);

  return gelerProfond({
    id,
    identifiant: String(ligne.email),
    hashMotDePasse: hash,
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    roles,
  });
}

async function lireForcageActif(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<EmpreinteForcage | undefined> {
  const resultat = await accesBdd.query(
    `SELECT id, sentier_id, auteur_id, motif, retire_le
     FROM forcage_etat
     WHERE CAST(sentier_id AS text) = $1
       AND retire_le IS NULL
     ORDER BY pose_le DESC NULLS LAST
     LIMIT 1`,
    [sentierId],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    return undefined;
  }
  return gelerProfond({
    id: String(ligne.id),
    sentierId: String(ligne.sentier_id),
    auteurId:
      ligne.auteur_id === null || ligne.auteur_id === undefined
        ? null
        : enTexte(ligne.auteur_id),
    motif: typeof ligne.motif === "string" ? ligne.motif : null,
  });
}

async function compterForcagesActifs(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total
     FROM forcage_etat
     WHERE CAST(sentier_id AS text) = $1
       AND retire_le IS NULL`,
    [sentierId],
  );
  return nombre(resultat.rows[0]?.total) ?? 0;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, 0), 4326)),
       ($4, ST_SetSRID(ST_MakePoint($5, $6, 0), 4326))`,
    [ID_JONCTION_A, 55.3352, -20.9305, ID_JONCTION_B, 55.3402, -20.9355],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [ID_SENTIER, "Sentier Nadia AUTH-79", INSTANT_DEPART_ISO],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES (
       $1,
       'sentier',
       'facile',
       ST_SetSRID(
         ST_MakeLine(
           ST_MakePoint($2, $3, 0),
           ST_MakePoint($4, $5, 0)
         ),
         4326
       ),
       1000,
       0,
       0
     )`,
    [ID_SENTIER, 55.3352, -20.9305, 55.3402, -20.9355],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $2), ($3, $2)`,
    [ID_JONCTION_A, ID_SENTIER, ID_JONCTION_B],
  );
}

function empreintesIdentiques(
  a: EmpreinteCompte,
  b: EmpreinteCompte,
): boolean {
  return (
    a.id === b.id &&
    a.identifiant === b.identifiant &&
    a.hashMotDePasse === b.hashMotDePasse &&
    a.age === b.age &&
    a.poids === b.poids &&
    a.taille === b.taille &&
    a.vma === b.vma &&
    a.roles.length === b.roles.length &&
    a.roles.every((role, index) => role === b.roles[index])
  );
}

describe("CASE-AUTH-79 — suppression compte administrateur refusée puis possible", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let dependances: unknown;
  let instantCourant: Date;
  let horloge: Horloge;

  function avancerHorloge(iso: string): void {
    instantCourant = new Date(iso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_DEPART_UTC);

    dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;

    const application = creerApplication((dependances) as Parameters<typeof creerApplication>[0]);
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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    avancerHorloge(INSTANT_DEPART_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_79_suppression_compte_administrateur_refusee", async () => {
    await preparerReferentiel(accesBdd);

    // Étant donné Nadia — inscription (rôle utilisateur), connectée, non bloquée
    const clientNadia = creerClientTest(adresse);
    const inscription = await postJson(clientNadia, CHEMIN_INSCRIPTION, {
      identifiant: NADIA.identifiant,
      motDePasse: NADIA.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Et l'équipe ajoute le rôle administrateur (commande prévue, sans SQL)
    await ajouterRoleAdministrateur(NADIA.identifiant, (dependances) as Parameters<typeof ajouterRoleAdministrateur>[1]);

    await assurerSession(clientNadia, NADIA);

    const profil = await putJson(clientNadia, CHEMIN_PROFIL, {
      age: NADIA.age,
      poids: NADIA.poids,
      taille: NADIA.taille,
      vma: NADIA.vma,
    });
    expect(profil.statut).toBeGreaterThanOrEqual(200);
    expect(profil.statut).toBeLessThan(300);

    const idNadia = await lireIdCompte(accesBdd, NADIA.identifiant);
    expect(idNadia).not.toBeNull();

    // Et un forçage créé par Nadia
    const forcageCree = await putJson(
      clientNadia,
      `/api/admin/sentiers/${ID_SENTIER}/forcage`,
      {
        etat: ETAT_SENTIER_FERME,
        expireLe: EXPIRE_FORCAGE_ISO,
        motif: MOTIF_FORCAGE,
      },
    );
    expect(forcageCree.statut).toBeGreaterThanOrEqual(200);
    expect(forcageCree.statut).toBeLessThan(300);

    const forcageAvant = await lireForcageActif(accesBdd, ID_SENTIER);
    expect(forcageAvant).toBeDefined();
    expect(forcageAvant!.auteurId).toBe(idNadia);

    const empreinteAvant = await lireEmpreinteCompte(
      accesBdd,
      NADIA.identifiant,
    );
    expect(empreinteAvant.roles).toEqual(
      [ROLE_ADMINISTRATEUR, "pratiquant"].sort(),
    );
    expect(empreinteAvant.age).toBe(NADIA.age);
    expect(empreinteAvant.poids).toBe(NADIA.poids);
    expect(empreinteAvant.taille).toBe(NADIA.taille);
    expect(empreinteAvant.vma).toBe(NADIA.vma);
    expect(empreinteAvant.roles).toHaveLength(RESULTAT_ATTENDU.rolesApresRefus);

    // Quand — première demande de suppression avec le bon mot de passe
    const premiereSuppression = await postJson(
      clientNadia,
      CHEMIN_SUPPRESSION,
      { motDePasse: NADIA.motDePasse },
    );

    // Alors — refus 403, message explicite (admin), sans fuite inter-comptes
    expect(premiereSuppression.statut).toBe(RESULTAT_ATTENDU.premiereDemande);
    const messageRefus = extraireMessage(premiereSuppression.corps);
    expect(messageExpliqueRefusAdmin(messageRefus)).toBe(true);
    expect(messageSansFuiteInterComptes(messageRefus)).toBe(true);

    // Et compte, rôles, données et forçage inchangés
    expect(await compterComptes(accesBdd)).toBe(
      RESULTAT_ATTENDU.comptesApresRefus,
    );
    const empreinteApresRefus = await lireEmpreinteCompte(
      accesBdd,
      NADIA.identifiant,
    );
    expect(empreintesIdentiques(empreinteApresRefus, empreinteAvant)).toBe(
      true,
    );
    expect(empreinteApresRefus.roles).toHaveLength(
      RESULTAT_ATTENDU.rolesApresRefus,
    );

    const forcageApresRefus = await lireForcageActif(accesBdd, ID_SENTIER);
    expect(forcageApresRefus).toBeDefined();
    expect(forcageApresRefus!.id).toBe(forcageAvant!.id);
    expect(forcageApresRefus!.auteurId).toBe(idNadia);
    expect(forcageApresRefus!.motif).toBe(MOTIF_FORCAGE);

    // Et sa session est toujours ouverte (consultation profil, même client)
    const sessionApresRefus = await getJson(clientNadia, CHEMIN_SESSION);
    expect(estConnecte(sessionApresRefus.corps)).toBe(true);
    const profilApresRefus = await getJson(clientNadia, CHEMIN_PROFIL);
    expect(profilApresRefus.statut).toBeGreaterThanOrEqual(200);
    expect(profilApresRefus.statut).toBeLessThan(300);

    // Quand — l'équipe retire le rôle administrateur (commande prévue)
    await retirerRoleAdministrateur(NADIA.identifiant, (dependances) as Parameters<typeof retirerRoleAdministrateur>[1]);

    const rolesApresCommande = await lireRolesCompte(accesBdd, idNadia!);
    expect(rolesApresCommande).toEqual(["pratiquant"]);
    expect(rolesApresCommande).toHaveLength(
      RESULTAT_ATTENDU.rolesApresCommande,
    );

    // Et Nadia demande de nouveau la suppression avec la même session
    // (pas de reconnexion — ADR-004 : retrait effectif dès la requête suivante)
    const secondeSuppression = await postJson(
      clientNadia,
      CHEMIN_SUPPRESSION,
      { motDePasse: NADIA.motDePasse },
    );

    // Alors — suppression acceptée, compte absent
    expect(secondeSuppression.statut).toBeGreaterThanOrEqual(200);
    expect(secondeSuppression.statut).toBeLessThan(300);
    expect(await compterComptes(accesBdd)).toBe(
      RESULTAT_ATTENDU.comptesALaFin,
    );
    expect(await lireIdCompte(accesBdd, NADIA.identifiant)).toBeNull();

    // Et forçage conservé, sans lien avec un compte (auteur_id NULL, ADR-002)
    expect(await compterForcagesActifs(accesBdd, ID_SENTIER)).toBe(
      RESULTAT_ATTENDU.forcagesConserves,
    );
    const forcageFinal = await lireForcageActif(accesBdd, ID_SENTIER);
    expect(forcageFinal).toBeDefined();
    expect(forcageFinal!.id).toBe(forcageAvant!.id);
    expect(forcageFinal!.auteurId).toBeNull();
    expect(forcageFinal!.motif).toBe(MOTIF_FORCAGE);
  });
});
