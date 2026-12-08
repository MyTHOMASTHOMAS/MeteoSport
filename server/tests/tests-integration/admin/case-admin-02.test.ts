/**
 * CASE-ADMIN-02 — Forçage, correction, saisie manuelle (CDC §1) et retrait
 * de l'état d'un sentier (R-08) — SPEC-ADMIN-02 AC-1..AC-5.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge.maintenant()` pilotable ; forçage `SRV-CTL-010` / `SRV-SVC-018` /
 * `SRV-LIB-015` / `SRV-DOM-023` ; constantes `SHD-CST-004` ; schémas
 * `SHD-SCH-013` (corps forçage) et `SHD-SCH-012` (page sentier).
 * Hors portée : conservation après réimport (`CASE-REF-*`), valeurs sources
 * sous-jacentes (`SPEC-REF-06`), règles de sécurité restrictives (`CASE-TRAIL-*`).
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
import { MOTIFS_INDISPONIBILITE_METEO } from "@meteosport/shared/constants/weather.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant initial CASE : 2026-12-01T08:00:00+04:00 */
const INSTANT_INITIAL_ISO = "2026-12-01T08:00:00.000+04:00";
/** Échéance forçage S1 (+6 h) — Données CASE */
const EXPIRE_S1_ISO = "2026-12-01T14:00:00.000+04:00";
/** +5 h 59 — forçage encore actif (Résultat attendu) */
const INSTANT_PLUS_5H59_ISO = "2026-12-01T13:59:00.000+04:00";
/** +6 h 01 — forçage expiré (Résultat attendu) */
const INSTANT_PLUS_6H01_ISO = "2026-12-01T14:01:00.000+04:00";

/** Motif journalisé R-08 — Données CASE */
const MOTIF_S1 = "Éboulement km 4";
/** Motif de saisie manuelle S2 (CDC §1) — distinct pour AC-5 */
const MOTIF_S2 = "Saisie manuelle sans source";

const ID_S1 = "aaaaaaaa-0001-4000-8000-000000000001";
const ID_S2 = "aaaaaaaa-0002-4000-8000-000000000002";
const ID_JONCTION_A = "cccccccc-000a-4000-8000-00000000000a";
const ID_JONCTION_B = "cccccccc-000b-4000-8000-00000000000b";
const ID_SENTIER_ABSENT = "bbbbbbbb-9999-4000-8000-999999999999";
const SOURCE_ETAT_SENTIER = "onf-sentiers";

/** Positions WGS 84 à La Réunion (jeu minimal reliant A —S1→ B). */
const POSITION_A = Object.freeze({ latitude: -20.9305, longitude: 55.3352 });
const POSITION_B = Object.freeze({ latitude: -20.9355, longitude: 55.3402 });

const COMPTE_ORDINAIRE = Object.freeze({
  identifiant: "ordinaire.admin02@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.admin02@exemple.re",
  motDePasse: "Mafate-2025",
});

/** PUT S1 : forçage « fermé » pour 6 h (Gherkin / Données). */
const CORPS_FORCAGE_S1 = Object.freeze({
  etat: ETAT_SENTIER_FERME,
  expireLe: EXPIRE_S1_ISO,
  motif: MOTIF_S1,
});

/** PUT S2 : saisie manuelle / correction sans source, sans limite (AC-4). */
const CORPS_FORCAGE_S2_SANS_LIMITE = Object.freeze({
  etat: ETAT_SENTIER_OUVERT,
  expireLe: null,
  motif: MOTIF_S2,
});

/** Critères `SHD-SCH-005` pour recherche / trajet conseillé (AC-5). */
const CORPS_RECHERCHE_S1 = Object.freeze({
  depart: POSITION_A,
  arrivee: POSITION_B,
  heureDepart: INSTANT_INITIAL_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 500,
});

const CORPS_TRAJET_CONSEILLE = Object.freeze({
  depart: POSITION_A,
  arrivee: POSITION_B,
  heureDepart: INSTANT_INITIAL_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 500,
});

type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
};

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

function cheminForcage(sentierId: string): string {
  return `/api/admin/sentiers/${sentierId}/forcage`;
}

const MOTIFS_INDISPO_SET = new Set<string>(MOTIFS_INDISPONIBILITE_METEO);

function contientCleAuteurOuMotif(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined) {
    return false;
  }
  if (Array.isArray(valeur)) {
    return valeur.some((element) => contientCleAuteurOuMotif(element));
  }
  if (typeof valeur === "object") {
    for (const [cle, contenu] of Object.entries(
      valeur as Record<string, unknown>,
    )) {
      const cleNormale = cle.toLowerCase();
      if (
        cleNormale === "auteur" ||
        cleNormale === "auteur_id" ||
        (cleNormale === "motif" &&
          !(typeof contenu === "string" && MOTIFS_INDISPO_SET.has(contenu)))
      ) {
        return true;
      }
      if (contientCleAuteurOuMotif(contenu)) {
        return true;
      }
    }
  }
  return false;
}

function assertSansAuteurNiMotif(corps: unknown, idAdmin: string): void {
  expect(contientCleAuteurOuMotif(corps)).toBe(false);
  const texte = JSON.stringify(corps);
  expect(texte).not.toContain(MOTIF_S1);
  expect(texte).not.toContain(MOTIF_S2);
  expect(texte).not.toContain(idAdmin);
  expect(texte).not.toContain(COMPTE_ADMIN.identifiant);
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

function trouverOccurrenceSentier(
  corps: unknown,
  sentierId: string,
): Record<string, unknown> | undefined {
  for (const noeud of collecterNoeuds(corps)) {
    if (noeud === null || typeof noeud !== "object" || Array.isArray(noeud)) {
      continue;
    }
    const enregistre = noeud as Record<string, unknown>;
    const id =
      enregistre.id ??
      enregistre.sentierId ??
      enregistre.identifiant ??
      enregistre.sentier_id;
    if (String(id) === sentierId) {
      return enregistre;
    }
  }
  return undefined;
}

describe("CASE-ADMIN-02 — forçage état sentier durée et confidentialité", () => {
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
    client: ReturnType<typeof creerClientTest>,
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
    client: ReturnType<typeof creerClientTest>,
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

  async function lireIdCompte(identifiant: string): Promise<string> {
    const resultat = await accesBdd.query(
      `SELECT id FROM compte WHERE lower(email) = lower($1)`,
      [identifiant],
    );
    expect(resultat.rows.length).toBe(1);
    return String(resultat.rows[0]!.id);
  }

  /**
   * Jeu minimal CASE : jonctions A/B, S1 (A→B, source « ouvert »), S2 sans source.
   * Aligné sur `tdd/docs/mpd.sql`.
   */
  async function preparerSentiersReferentiel(): Promise<void> {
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
         ($4, 'sentier', $5, $3::timestamptz)`,
      [ID_S1, "S1", INSTANT_INITIAL_ISO, ID_S2, "S2"],
    );
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace,
         longueur, denivele_positif, denivele_negatif
       )
       VALUES
         (
           $1, 'sentier', 'moyen',
           ST_SetSRID(ST_MakeLine(ST_MakePoint($3, $4, 500), ST_MakePoint($5, $6, 700)), 4326),
           750.0, 200.0, 0.0
         ),
         (
           $2, 'sentier', 'moyen',
           ST_SetSRID(ST_MakeLine(ST_MakePoint($5, $6, 700), ST_MakePoint($3, $4, 500)), 4326),
           750.0, 0.0, 200.0
         )`,
      [
        ID_S1,
        ID_S2,
        POSITION_A.longitude,
        POSITION_A.latitude,
        POSITION_B.longitude,
        POSITION_B.latitude,
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3), ($2, $4), ($1, $4)`,
      [ID_JONCTION_A, ID_JONCTION_B, ID_S1, ID_S2],
    );
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [ID_S1, SOURCE_ETAT_SENTIER, ETAT_SENTIER_OUVERT, INSTANT_INITIAL_ISO],
    );
  }

  async function simulerCollecteAutomatique(
    sentierId: string,
    etat: string,
  ): Promise<void> {
    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        sentierId,
        SOURCE_ETAT_SENTIER,
        etat,
        horloge.maintenant().toISOString(),
      ],
    );
  }

  async function lireForcageActif(
    sentierId: string,
  ): Promise<Record<string, unknown> | undefined> {
    const resultat = await accesBdd.query(
      `SELECT auteur_id, pose_le, motif, expire_le, retire_le, etat_force, sentier_id
         FROM forcage_etat
        WHERE sentier_id = $1
          AND retire_le IS NULL
        ORDER BY pose_le DESC
        LIMIT 1`,
      [sentierId],
    );
    return resultat.rows[0];
  }

  async function consulterPageSentier(
    client: ReturnType<typeof creerClientTest>,
    sentierId: string,
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch(`/api/sentiers/${sentierId}`, {
      method: "GET",
      headers: { "content-type": "application/json" },
    });
    return { statut: reponse.status, corps: await reponse.json() };
  }

  it("test_CASE_ADMIN_02_forcage_etat_sentier_duree_et_confidentialite", async () => {
    await preparerSentiersReferentiel();

    const clientAnonyme = creerClientTest(adresse);
    const clientOrdinaire = creerClientTest(adresse);
    const clientAdmin = creerClientTest(adresse);

    await creerCompte(clientOrdinaire, COMPTE_ORDINAIRE);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await attribuerRole(COMPTE_ORDINAIRE.identifiant, ROLE_UTILISATEUR);
    const idAdmin = await lireIdCompte(COMPTE_ADMIN.identifiant);

    await connecter(clientOrdinaire, COMPTE_ORDINAIRE);
    await connecter(clientAdmin, COMPTE_ADMIN);

    // --- AC-1 : refus anonyme 401, ordinaire 403, sentier absent 404 ---
    const reponseAnonyme = await clientAnonyme.fetch(cheminForcage(ID_S1), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_FORCAGE_S1),
    });
    expect(reponseAnonyme.status).toBe(401);

    const reponseOrdinaire = await clientOrdinaire.fetch(cheminForcage(ID_S1), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_FORCAGE_S1),
    });
    expect(reponseOrdinaire.status).toBe(403);

    const reponseAbsent = await clientAdmin.fetch(
      cheminForcage(ID_SENTIER_ABSENT),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_FORCAGE_S1),
      },
    );
    expect(reponseAbsent.status).toBe(404);

    // --- AC-2 / AC-3 : forçage S1 « fermé » pour 6 h, journalisé ---
    const reponseForcageS1 = await clientAdmin.fetch(cheminForcage(ID_S1), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_FORCAGE_S1),
    });
    expect(reponseForcageS1.status).toBeLessThan(400);

    const forcageS1 = await lireForcageActif(ID_S1);
    expect(forcageS1).toBeDefined();
    expect(String(forcageS1!.etat_force)).toBe(ETAT_SENTIER_FERME);
    expect(String(forcageS1!.auteur_id)).toBe(idAdmin);
    expect(String(forcageS1!.motif)).toBe(MOTIF_S1);
    expect(forcageS1!.retire_le).toBeNull();
    expect(new Date(String(forcageS1!.pose_le)).toISOString()).toBe(
      new Date(INSTANT_INITIAL_ISO).toISOString(),
    );
    expect(new Date(String(forcageS1!.expire_le)).toISOString()).toBe(
      new Date(EXPIRE_S1_ISO).toISOString(),
    );

    // État effectif à 08:00 : « fermé » masque la source « ouvert »
    const pageS1Initial = await consulterPageSentier(clientOrdinaire, ID_S1);
    expect(pageS1Initial.statut).toBe(200);
    expect(lireEtatEffectif(pageS1Initial.corps)).toBe(ETAT_SENTIER_FERME);
    assertSansAuteurNiMotif(pageS1Initial.corps, idAdmin);

    // --- AC-5 : POST /api/trail/recherche conforme SHD-SCH-005, 200, S1 « fermé » ---
    const reponseRecherche = await clientOrdinaire.fetch(
      "/api/trail/recherche",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_RECHERCHE_S1),
      },
    );
    expect(reponseRecherche.status).toBe(200);
    const corpsRecherche = await reponseRecherche.json();
    const sentierDansRecherche = trouverOccurrenceSentier(
      corpsRecherche,
      ID_S1,
    );
    expect(sentierDansRecherche).toBeDefined();
    expect(lireEtatEffectif(sentierDansRecherche)).toBe(ETAT_SENTIER_FERME);
    assertSansAuteurNiMotif(corpsRecherche, idAdmin);

    // --- AC-5 : POST /api/trail/trajet-conseille conforme SHD-SCH-005, 200 ---
    const reponseTrajetConseille = await clientOrdinaire.fetch(
      "/api/trail/trajet-conseille",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_TRAJET_CONSEILLE),
      },
    );
    expect(reponseTrajetConseille.status).toBe(200);
    const corpsTrajetConseille = await reponseTrajetConseille.json();
    assertSansAuteurNiMotif(corpsTrajetConseille, idAdmin);

    // À +5 h 59 le forçage reste prioritaire (Résultat attendu)
    horloge.fixer(INSTANT_PLUS_5H59_ISO);
    const pageS1AvantEcheance = await consulterPageSentier(
      clientOrdinaire,
      ID_S1,
    );
    expect(lireEtatEffectif(pageS1AvantEcheance.corps)).toBe(
      ETAT_SENTIER_FERME,
    );
    assertSansAuteurNiMotif(pageS1AvantEcheance.corps, idAdmin);

    // --- AC-4 : saisie manuelle S2 sans source, sans limite ; collecte « fermé » n'écrase pas ---
    horloge.fixer(INSTANT_INITIAL_ISO);
    const reponseForcageS2 = await clientAdmin.fetch(cheminForcage(ID_S2), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_FORCAGE_S2_SANS_LIMITE),
    });
    expect(reponseForcageS2.status).toBeLessThan(400);

    const forcageS2 = await lireForcageActif(ID_S2);
    expect(forcageS2).toBeDefined();
    expect(String(forcageS2!.etat_force)).toBe(ETAT_SENTIER_OUVERT);
    expect(forcageS2!.expire_le).toBeNull();
    expect(forcageS2!.retire_le).toBeNull();
    expect(String(forcageS2!.auteur_id)).toBe(idAdmin);
    expect(new Date(String(forcageS2!.pose_le)).toISOString()).toBe(
      new Date(INSTANT_INITIAL_ISO).toISOString(),
    );

    await simulerCollecteAutomatique(ID_S2, ETAT_SENTIER_FERME);

    const pageS2ApresCollecte = await consulterPageSentier(
      clientOrdinaire,
      ID_S2,
    );
    expect(pageS2ApresCollecte.statut).toBe(200);
    expect(lireEtatEffectif(pageS2ApresCollecte.corps)).toBe(
      ETAT_SENTIER_OUVERT,
    );
    assertSansAuteurNiMotif(pageS2ApresCollecte.corps, idAdmin);

    // --- AC-2 : échéance +6 h 01 sur S1 → reprise source automatique « ouvert » ---
    horloge.fixer(INSTANT_PLUS_6H01_ISO);
    const pageS1ApresEcheance = await consulterPageSentier(
      clientOrdinaire,
      ID_S1,
    );
    expect(lireEtatEffectif(pageS1ApresEcheance.corps)).toBe(
      ETAT_SENTIER_OUVERT,
    );
    assertSansAuteurNiMotif(pageS1ApresEcheance.corps, idAdmin);

    // --- AC-2 : DELETE forçage S2 → l'état forcé cesse ; source « fermé » s'applique ---
    horloge.fixer(INSTANT_INITIAL_ISO);
    const reponseRetraitS2 = await clientAdmin.fetch(cheminForcage(ID_S2), {
      method: "DELETE",
      headers: { "content-type": "application/json" },
    });
    expect(reponseRetraitS2.status).toBeLessThan(400);

    const forcageS2ApresRetrait = await accesBdd.query(
      `SELECT retire_le, expire_le, etat_force
         FROM forcage_etat
        WHERE sentier_id = $1
        ORDER BY pose_le DESC
        LIMIT 1`,
      [ID_S2],
    );
    expect(forcageS2ApresRetrait.rows[0]).toBeDefined();
    expect(forcageS2ApresRetrait.rows[0]!.retire_le).not.toBeNull();
    expect(
      new Date(String(forcageS2ApresRetrait.rows[0]!.retire_le)).toISOString(),
    ).toBe(new Date(INSTANT_INITIAL_ISO).toISOString());

    const pageS2ApresRetrait = await consulterPageSentier(
      clientOrdinaire,
      ID_S2,
    );
    expect(lireEtatEffectif(pageS2ApresRetrait.corps)).toBe(ETAT_SENTIER_FERME);
    assertSansAuteurNiMotif(pageS2ApresRetrait.corps, idAdmin);

    // AC-1 également sur DELETE : anonyme 401, ordinaire 403, absent 404
    const reponseDeleteAnonyme = await clientAnonyme.fetch(
      cheminForcage(ID_S1),
      { method: "DELETE", headers: { "content-type": "application/json" } },
    );
    expect(reponseDeleteAnonyme.status).toBe(401);

    const reponseDeleteOrdinaire = await clientOrdinaire.fetch(
      cheminForcage(ID_S1),
      { method: "DELETE", headers: { "content-type": "application/json" } },
    );
    expect(reponseDeleteOrdinaire.status).toBe(403);

    const reponseDeleteAbsent = await clientAdmin.fetch(
      cheminForcage(ID_SENTIER_ABSENT),
      { method: "DELETE", headers: { "content-type": "application/json" } },
    );
    expect(reponseDeleteAbsent.status).toBe(404);
  });
});
