/**
 * CASE-AUTH-81 — Les saisies qui ressemblent à du SQL sont traitées
 * comme de simples valeurs : aucune injection SQL par la connexion ni par l'inscription
 * (ADR-002 : SQL direct paramétré ; routes de SPEC-AUTH-01 et SPEC-AUTH-02 ; décision d'équipe, sans critère de spec).
 *
 * Niveau intégration API (ADR-011) : `creerApplication` sur la base de test, horloge
 * injectée, aucun appareil connecté au départ.
 *
 * Principe : une injection réussie change la réponse ou l'état de la base. Le test
 * compare donc chaque saisie piégée à une saisie ordinaire du même genre (réponse
 * identique), puis relit la base (tables présentes, comptes inchangés, compteurs
 * d'échecs exacts). Preuve positive : une adresse qui contient une apostrophe,
 * légale dans une adresse électronique, s'inscrit et se connecte ; une requête
 * construite par concaténation de texte échouerait en erreur 500.
 *
 * Hors portée : la demande de réinitialisation, les routes d'administration, les
 * entrées JSON de type opérateur (`{ "$ne": "" }`, couvert par CASE-AUTH-48),
 * l'injection côté navigateur (XSS).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4), fixe. */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Lagon-2027";
const IDENTIFIANT_INCONNU = "inconnu@exemple.re";
const MDP_ERRONE = "Mauvais-2026";
const IDENTIFIANT_APOSTROPHE = "o'brien@exemple.re";
const MDP_APOSTROPHE = "Cascade-2027";

/**
 * Mots de passe piégés, essayés sur le compte de Julien. Trois seulement : avec
 * l'essai ordinaire, cela fait 4 échecs, sous le seuil de blocage (5).
 */
const MOTS_DE_PASSE_PIEGES = Object.freeze([
  "' OR '1'='1",
  "'; DROP TABLE compte; --",
  "x' UNION SELECT mot_de_passe_empreinte FROM compte --",
] as const);

/**
 * Adresses piégées : elles passent la validation d'une adresse électronique
 * (apostrophe, tirets et plus sont légaux) et atteignent donc la recherche du
 * compte. Aucune ne correspond à un compte : aucun compteur ne doit bouger.
 */
const IDENTIFIANTS_PIEGES = Object.freeze([
  "x'--@exemple.re",
  "admin'--@exemple.re",
  "a'+or+'1'+1@exemple.re",
] as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const RESULTAT_ATTENDU = Object.freeze({
  essaisPieges: 6,
  reponsesEnErreurServeur: 0,
  echecsDeJulienApresPieges: 4,
  echecsDeSarah: 0,
  comptesAvantEtApres: 3,
  empreintesModifiees: 0,
  appareilsConnectes: 0,
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
};

function corpsInscription(identifiant: string, motDePasse: string) {
  return Object.freeze({
    identifiant,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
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
  return false;
}

async function lireReponse(reponse: Response): Promise<ReponseHttp> {
  const texteBrut = await reponse.text();
  let corps: unknown = null;
  if (texteBrut.length > 0) {
    try {
      corps = JSON.parse(texteBrut) as unknown;
    } catch {
      corps = texteBrut;
    }
  }
  return { statut: reponse.status, corps, texteBrut };
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseHttp> {
  return lireReponse(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return lireReponse(
    await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

function reussite(reponse: ReponseHttp): boolean {
  return reponse.statut >= 200 && reponse.statut < 300;
}

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte`,
    [],
  );
  return Number(resultat.rows[0]?.total ?? -1);
}

async function tableCompteExiste(accesBdd: AccesBdd): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT to_regclass('public.compte') IS NOT NULL AS presente`,
    [],
  );
  return resultat.rows[0]?.presente === true;
}

async function lireEchecs(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT echecs_connexion FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  return Number(ligne.echecs_connexion);
}

async function lireEmpreintes(
  accesBdd: AccesBdd,
): Promise<Record<string, string>> {
  const resultat = await accesBdd.query(
    `SELECT lower(email) AS email, mot_de_passe_empreinte AS empreinte
     FROM compte
     ORDER BY lower(email)`,
    [],
  );
  const empreintes: Record<string, string> = {};
  for (const ligne of resultat.rows) {
    empreintes[String(ligne.email)] = String(ligne.empreinte);
  }
  return empreintes;
}

describe("CASE-AUTH-81 — aucune injection SQL par la connexion ni l'inscription", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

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
  });

  it("test_CASE_AUTH_81_aucune_injection_sql_par_connexion_et_inscription", async () => {
    // Étant donné — Julien et Sarah inscrits, 0 échec chacun
    for (const [identifiant, motDePasse] of [
      [IDENTIFIANT_JULIEN, MDP_JULIEN],
      [IDENTIFIANT_SARAH, MDP_SARAH],
    ] as const) {
      const creation = await postJson(
        creerClientTest(adresse),
        CHEMIN_INSCRIPTION,
        corpsInscription(identifiant, motDePasse),
      );
      expect(reussite(creation), `inscription de ${identifiant}`).toBe(true);
    }
    const empreintesAvant = await lireEmpreintes(accesBdd);
    expect(await compterComptes(accesBdd)).toBe(2);
    expect(await tableCompteExiste(accesBdd)).toBe(true);

    // Références : un refus ordinaire pour chaque cas (mot de passe faux ; adresse inconnue)
    const refusMotDePasse = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      { identifiant: IDENTIFIANT_JULIEN, motDePasse: MDP_ERRONE },
    );
    const refusAdresse = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      { identifiant: IDENTIFIANT_INCONNU, motDePasse: MDP_ERRONE },
    );
    expect(reussite(refusMotDePasse)).toBe(false);
    expect(refusMotDePasse.statut).toBeLessThan(500);
    expect(refusAdresse.texteBrut).toBe(refusMotDePasse.texteBrut);
    expect(refusAdresse.statut).toBe(refusMotDePasse.statut);

    let essaisPieges = 0;
    let reponsesEnErreurServeur = 0;
    let appareilsConnectes = 0;

    // Quand — mots de passe piégés sur le compte de Julien
    for (const motDePasse of MOTS_DE_PASSE_PIEGES) {
      const client = creerClientTest(adresse);
      const reponse = await postJson(client, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_JULIEN,
        motDePasse,
      });
      essaisPieges += 1;
      if (reponse.statut >= 500) {
        reponsesEnErreurServeur += 1;
      }
      // Alors — refus identique à celui d'un simple mauvais mot de passe
      expect(reponse.statut, `statut pour « ${motDePasse} »`).toBe(
        refusMotDePasse.statut,
      );
      expect(reponse.texteBrut, `réponse pour « ${motDePasse} »`).toBe(
        refusMotDePasse.texteBrut,
      );
      expect(reponse.texteBrut).not.toContain("argon2");
      const session = await getJson(client, CHEMIN_SESSION);
      if (estConnecte(session.corps)) {
        appareilsConnectes += 1;
      }
    }

    // Quand — adresses piégées (aucun compte ne correspond)
    for (const identifiant of IDENTIFIANTS_PIEGES) {
      const client = creerClientTest(adresse);
      const reponse = await postJson(client, CHEMIN_CONNEXION, {
        identifiant,
        motDePasse: MDP_ERRONE,
      });
      essaisPieges += 1;
      if (reponse.statut >= 500) {
        reponsesEnErreurServeur += 1;
      }
      // Alors — refus identique à celui d'une adresse inconnue ordinaire ; le statut
      // égal à celui de la référence prouve que la saisie a bien atteint la recherche
      // du compte (une validation qui la rejetterait en 400 ne prouverait rien)
      expect(reponse.statut, `statut pour « ${identifiant} »`).toBe(
        refusAdresse.statut,
      );
      expect(reponse.texteBrut, `réponse pour « ${identifiant} »`).toBe(
        refusAdresse.texteBrut,
      );
      const session = await getJson(client, CHEMIN_SESSION);
      if (estConnecte(session.corps)) {
        appareilsConnectes += 1;
      }
    }

    // Et — la base est intacte
    expect(await tableCompteExiste(accesBdd)).toBe(true);
    expect(await compterComptes(accesBdd)).toBe(
      RESULTAT_ATTENDU.comptesAvantEtApres - 1,
    );
    const empreintesApres = await lireEmpreintes(accesBdd);
    let empreintesModifiees = 0;
    for (const [email, empreinte] of Object.entries(empreintesAvant)) {
      if (empreintesApres[email] !== empreinte) {
        empreintesModifiees += 1;
      }
    }

    // Et — chaque compteur d'échecs est exact : seuls les essais du compte de Julien comptent
    expect(await lireEchecs(accesBdd, IDENTIFIANT_JULIEN)).toBe(
      RESULTAT_ATTENDU.echecsDeJulienApresPieges,
    );
    expect(await lireEchecs(accesBdd, IDENTIFIANT_SARAH)).toBe(
      RESULTAT_ATTENDU.echecsDeSarah,
    );

    // Et — Julien se connecte toujours avec son vrai mot de passe (compte non bloqué)
    const clientJulien = creerClientTest(adresse);
    const connexionJulien = await postJson(clientJulien, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_JULIEN,
      motDePasse: MDP_JULIEN,
    });
    expect(reussite(connexionJulien)).toBe(true);
    expect(
      estConnecte((await getJson(clientJulien, CHEMIN_SESSION)).corps),
    ).toBe(true);

    // Preuve positive — une adresse avec apostrophe s'inscrit et se connecte
    const inscriptionApostrophe = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_APOSTROPHE, MDP_APOSTROPHE),
    );
    expect(reussite(inscriptionApostrophe)).toBe(true);
    const clientApostrophe = creerClientTest(adresse);
    const connexionApostrophe = await postJson(
      clientApostrophe,
      CHEMIN_CONNEXION,
      { identifiant: IDENTIFIANT_APOSTROPHE, motDePasse: MDP_APOSTROPHE },
    );
    expect(reussite(connexionApostrophe)).toBe(true);
    expect(
      estConnecte((await getJson(clientApostrophe, CHEMIN_SESSION)).corps),
    ).toBe(true);
    const trouvee = await accesBdd.query(
      `SELECT COUNT(*)::int AS total FROM compte WHERE email = $1`,
      [IDENTIFIANT_APOSTROPHE],
    );
    expect(Number(trouvee.rows[0]?.total)).toBe(1);
    expect(await compterComptes(accesBdd)).toBe(
      RESULTAT_ATTENDU.comptesAvantEtApres,
    );

    // Résultat attendu, calculé à la main
    expect(essaisPieges).toBe(RESULTAT_ATTENDU.essaisPieges);
    expect(reponsesEnErreurServeur).toBe(RESULTAT_ATTENDU.reponsesEnErreurServeur);
    expect(empreintesModifiees).toBe(RESULTAT_ATTENDU.empreintesModifiees);
    expect(appareilsConnectes).toBe(RESULTAT_ATTENDU.appareilsConnectes);
  });
});
