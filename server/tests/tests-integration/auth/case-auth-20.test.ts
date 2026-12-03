/**
 * CASE-AUTH-20 — Mots de passe conservés sous forme non réversible
 * (SPEC-AUTH-04 AC-1, REQ-114, ADR-004, ADR-011 point 20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * transport courriel en mémoire — les trois moyens d'enregistrement
 * (inscription, réinitialisation, changement depuis le profil) sont exercés
 * via l'API, sans écriture directe du haché en base.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE-AUTH-20. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_INSCRIPTION = "Sentier-2026";
const MDP_REINITIALISATION = "Lagon-2027";
const MDP_PROFIL = "Volcan-2028";
const PREFIXE_ARGON2ID = "$argon2id$";
const MOTS_DE_PASSE_CLAIRS = Object.freeze([
  MDP_INSCRIPTION,
  MDP_REINITIALISATION,
  MDP_PROFIL,
] as const);

const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 / SRV-CTL-003 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

/** Résultat attendu, calculé à la main. */
const RESULTAT_ATTENDU = Object.freeze({
  valeursLues: 4,
  valeursArgon2id: 4,
  valeursDifferentes: 4,
  motsDePasseEnClair: 0,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type MessageCourriel = {
  destinataire?: string;
  to?: string | { address?: string };
  destinataires?: readonly string[];
  sujet?: string;
  subject?: string;
  texte?: string;
  text?: string;
  html?: string;
};

type TransportCourrielTest = {
  messages: MessageCourriel[];
  attendreEnvoi?: () => Promise<void>;
  synchroniser?: () => Promise<void>;
};

function corpsInscription(identifiant: string, motDePasse: string) {
  return Object.freeze({
    identifiant,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT_SPORTS,
  });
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
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

function contenuMessage(message: MessageCourriel): string {
  return [message.texte, message.text, message.html, message.sujet, message.subject]
    .filter((partie) => typeof partie === "string")
    .join("\n");
}

/**
 * Extrait le jeton / lien de réinitialisation du courriel uniquement
 * (pas de la base ni de la réponse HTTP — même règle que CASE-AUTH-15).
 */
function extraireJetonReinitialisation(message: MessageCourriel): string {
  const contenu = contenuMessage(message);
  const motifs = [
    /\/api\/auth\/reinitialisation\/confirmation[^?\s"'<>]*\?[^?\s"'<>]*jeton=([A-Za-z0-9._~-]+)/i,
    /[?&](?:jeton|token)=([A-Za-z0-9._~-]+)/i,
    /reinitialisation\/([A-Za-z0-9._~-]{8,})/i,
  ];
  for (const motif of motifs) {
    const match = contenu.match(motif);
    if (match?.[1]) {
      return match[1];
    }
  }
  throw new Error("jeton de réinitialisation introuvable dans le courriel");
}

/**
 * Lit la valeur enregistrée du mot de passe (SRV-LIB-009 / SRV-LIB-022).
 * Colonnes candidates alignées sur le dépôt des comptes.
 */
async function lireValeurMotDePasseEnregistree(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string> {
  const resultat = await accesBdd.query(
    `SELECT
       mot_de_passe_hache,
       hash_mot_de_passe,
       password_hash,
       mot_de_passe
     FROM comptes
     WHERE identifiant = $1
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  const candidats = [
    ligne.mot_de_passe_hache,
    ligne.hash_mot_de_passe,
    ligne.password_hash,
    ligne.mot_de_passe,
  ];
  for (const candidat of candidats) {
    if (typeof candidat === "string" && candidat.length > 0) {
      return candidat;
    }
  }
  throw new Error(`valeur de mot de passe absente pour ${identifiant}`);
}

/**
 * Cherche les mots de passe en clair dans toutes les tables du schéma public,
 * y compris la table des sessions (revue CASE-AUTH-20).
 */
async function compterOccurrencesClairesEnBase(
  accesBdd: AccesBdd,
  motsDePasse: readonly string[],
): Promise<number> {
  const colonnes = await accesBdd.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND data_type IN (
         'text',
         'character varying',
         'character',
         'json',
         'jsonb',
         'xml',
         'citext'
       )
     ORDER BY table_name, column_name`,
  );

  let occurrences = 0;
  for (const colonne of colonnes.rows) {
    const table = String(colonne.table_name);
    const champ = String(colonne.column_name);
    // Identifiants SQL issus du catalogue système (pas d'entrée utilisateur)
    const resultat = await accesBdd.query(
      `SELECT COUNT(*)::int AS total
       FROM "${table}"
       WHERE CAST("${champ}" AS text) LIKE $1
          OR CAST("${champ}" AS text) LIKE $2
          OR CAST("${champ}" AS text) LIKE $3`,
      motsDePasse.map((mdp) => `%${mdp}%`),
    );
    const total = resultat.rows[0]?.total;
    occurrences += typeof total === "number" ? total : Number(total ?? 0);
  }
  return occurrences;
}

function assertArgon2idDistinct(
  valeur: string,
  precedentes: readonly string[],
): void {
  expect(valeur.startsWith(PREFIXE_ARGON2ID)).toBe(true);
  for (const precedente of precedentes) {
    expect(valeur).not.toBe(precedente);
  }
}

describe("CASE-AUTH-20 — mots de passe conservés non réversibles", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let transportCourriel: TransportCourrielTest;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel =
      (
        dependances as {
          transportCourriel?: TransportCourrielTest;
          mailer?: TransportCourrielTest;
        }
      ).transportCourriel ??
      (dependances as { mailer: TransportCourrielTest }).mailer;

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
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
  });

  it("test_CASE_AUTH_20_mots_de_passe_conserves_non_reversibles", async () => {
    const valeursLues: string[] = [];

    // Étant donné — Julien et Sarah inscrits avec le même mot de passe Sentier-2026
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_INSCRIPTION),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const hashJulienInscription = await lireValeurMotDePasseEnregistree(
      accesBdd,
      IDENTIFIANT_JULIEN,
    );
    valeursLues.push(hashJulienInscription);
    assertArgon2idDistinct(hashJulienInscription, []);
    expect(
      await compterOccurrencesClairesEnBase(accesBdd, MOTS_DE_PASSE_CLAIRS),
    ).toBe(RESULTAT_ATTENDU.motsDePasseEnClair);

    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_INSCRIPTION),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Quand — on lit les valeurs enregistrées pour leurs mots de passe
    const hashSarahInscription = await lireValeurMotDePasseEnregistree(
      accesBdd,
      IDENTIFIANT_SARAH,
    );
    valeursLues.push(hashSarahInscription);

    // Alors — les deux valeurs commencent par $argon2id$ et sont différentes
    assertArgon2idDistinct(hashSarahInscription, [hashJulienInscription]);
    expect(
      await compterOccurrencesClairesEnBase(accesBdd, MOTS_DE_PASSE_CLAIRS),
    ).toBe(RESULTAT_ATTENDU.motsDePasseEnClair);

    // Quand — Julien choisit Lagon-2027 par réinitialisation
    const demandeReinit = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      { identifiant: IDENTIFIANT_JULIEN },
    );
    expect(demandeReinit.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);

    const jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: MDP_REINITIALISATION,
        nouveauMotDePasse: MDP_REINITIALISATION,
      },
    );
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    const hashJulienReinit = await lireValeurMotDePasseEnregistree(
      accesBdd,
      IDENTIFIANT_JULIEN,
    );
    valeursLues.push(hashJulienReinit);

    // Alors — valeur enregistrée commence par $argon2id$ et diffère des précédentes
    assertArgon2idDistinct(hashJulienReinit, [
      hashJulienInscription,
      hashSarahInscription,
    ]);
    expect(
      await compterOccurrencesClairesEnBase(accesBdd, MOTS_DE_PASSE_CLAIRS),
    ).toBe(RESULTAT_ATTENDU.motsDePasseEnClair);

    // Et — Julien change ensuite pour Volcan-2028 depuis son profil
    const clientProfil = creerClientTest(adresse);
    const connexion = await postJson(clientProfil, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_JULIEN,
      motDePasse: MDP_REINITIALISATION,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);

    const changement = await putJson(clientProfil, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MDP_REINITIALISATION,
      nouveauMotDePasse: MDP_PROFIL,
    });
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    const hashJulienProfil = await lireValeurMotDePasseEnregistree(
      accesBdd,
      IDENTIFIANT_JULIEN,
    );
    valeursLues.push(hashJulienProfil);

    // Alors — valeur enregistrée après chaque opération commence par $argon2id$
    // Et — elle est différente de toutes les valeurs précédentes
    assertArgon2idDistinct(hashJulienProfil, [
      hashJulienInscription,
      hashSarahInscription,
      hashJulienReinit,
    ]);

    // Et — aucun des trois mots de passe n'apparaît en clair dans la base
    expect(
      await compterOccurrencesClairesEnBase(accesBdd, MOTS_DE_PASSE_CLAIRS),
    ).toBe(RESULTAT_ATTENDU.motsDePasseEnClair);

    // Résultat attendu — 4 valeurs, 4/4 $argon2id$, 4/4 distinctes, 0 clair
    expect(valeursLues).toHaveLength(RESULTAT_ATTENDU.valeursLues);
    expect(
      valeursLues.filter((v) => v.startsWith(PREFIXE_ARGON2ID)),
    ).toHaveLength(RESULTAT_ATTENDU.valeursArgon2id);
    expect(new Set(valeursLues).size).toBe(RESULTAT_ATTENDU.valeursDifferentes);
  });
});
