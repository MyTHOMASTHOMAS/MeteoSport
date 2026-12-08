/**
 * Sécurité — injection SQL sur la confirmation de réinitialisation
 * (`POST /api/auth/reinitialisation/confirmation`, SPEC-AUTH-03, ADR-004).
 *
 * Pas de CASE associé : test de sécurité de bout en bout du composant d'accès
 * aux données décrit dans le dossier de projet (section 4.4.5). Toutes les
 * requêtes du dépôt des comptes sont paramétrées ; ce test vérifie qu'un jeton
 * forgé pour détourner une requête SQL est refusé et ne modifie rien.
 *
 * Un vrai jeton existe en base pendant les essais : une requête construite par
 * concaténation (`WHERE empreinte = '…' OR '1'='1'`) trouverait donc une ligne.
 *
 * Le jeton traverse trois protections : le schéma partagé (lettres, chiffres,
 * `_` et `-` seulement), l'empreinte SHA-256 calculée avant la lecture, puis la
 * requête paramétrée du dépôt. Le test vérifie le résultat de bout en bout,
 * quelle que soit la protection qui arrête l'essai.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import {
  creerClientTest,
  type ClientTest,
} from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { TransportCourrielMemoire } from "../../helpers/transport-courriel-memoire.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

const IDENTIFIANT = "julien@exemple.re";
const ANCIEN_MOT_DE_PASSE = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

/** Jetons forgés : condition toujours vraie, commentaire, requête empilée, union. */
const JETONS_FORGES = Object.freeze([
  "' OR '1'='1",
  "' OR '1'='1' --",
  "x'; UPDATE compte SET mot_de_passe_empreinte = 'pirate'; --",
  "' UNION SELECT id, compte_id, empreinte, expire_le FROM jeton_reinitialisation --",
] as const);

interface ReponseHttp {
  readonly statut: number;
  readonly corps: unknown;
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  let lu: unknown = texte;
  try {
    lu = texte.length > 0 ? (JSON.parse(texte) as unknown) : null;
  } catch {
    // corps non JSON : conservé en texte
  }
  return { statut: reponse.status, corps: lu };
}

function estAcceptee(statut: number): boolean {
  return statut >= 200 && statut < 300;
}

function extraireJeton(texte: string): string {
  const trouve = /[?&](?:jeton|token)=([A-Za-z0-9._~-]+)/iu.exec(texte);
  if (!trouve?.[1]) {
    throw new Error("jeton de réinitialisation introuvable dans le courriel");
  }
  return trouve[1];
}

describe("Sécurité — injection SQL sur la confirmation de réinitialisation", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let transportCourriel: TransportCourrielMemoire;

  beforeAll(async () => {
    const horloge: Horloge = { maintenant: () => new Date(INSTANT_FIXE) };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    transportCourriel = dependances.transportCourriel;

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

  async function lireEtat(): Promise<{
    readonly empreinte: string | undefined;
    readonly nombreComptes: number;
    readonly nombreJetons: number;
  }> {
    const compte = await accesBdd.query<{ mot_de_passe_empreinte: string }>(
      `SELECT mot_de_passe_empreinte FROM compte WHERE lower(email) = lower($1)`,
      [IDENTIFIANT],
    );
    const comptes = await accesBdd.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM compte`,
    );
    const jetons = await accesBdd.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM jeton_reinitialisation`,
    );
    return {
      empreinte: compte.rows[0]?.mot_de_passe_empreinte,
      nombreComptes: comptes.rows[0]?.n ?? -1,
      nombreJetons: jetons.rows[0]?.n ?? -1,
    };
  }

  async function connexionAcceptee(motDePasse: string): Promise<boolean> {
    const reponse = await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    return estAcceptee(reponse.statut);
  }

  it("test_securite_injection_sql_jeton_forge_refuse_sans_effet", async () => {
    // Étant donné — Julien inscrit avec Sentier-2026
    const inscription = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      {
        identifiant: IDENTIFIANT,
        motDePasse: ANCIEN_MOT_DE_PASSE,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(estAcceptee(inscription.statut)).toBe(true);

    // Et — une réinitialisation demandée : un vrai jeton existe en base
    const demande = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande.statut).toBe(200);
    await transportCourriel.attendreEnvoi();
    expect(transportCourriel.messages).toHaveLength(1);
    const vraiJeton = extraireJeton(
      `${transportCourriel.messages[0]!.texte}\n${transportCourriel.messages[0]!.html ?? ""}`,
    );

    const etatAvant = await lireEtat();
    expect(etatAvant.empreinte).toMatch(/^\$argon2id\$/u);
    expect(etatAvant.nombreJetons).toBe(1);

    // Quand — chaque jeton forgé est envoyé à la confirmation
    for (const jetonForge of JETONS_FORGES) {
      const reponse = await postJson(
        creerClientTest(adresse),
        CHEMIN_REINIT_CONFIRMATION,
        {
          jeton: jetonForge,
          motDePasse: NOUVEAU_MOT_DE_PASSE,
          nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
        },
      );

      // Alors — la demande est refusée comme un lien invalide (400, pas 500)
      expect(reponse.statut, `jeton forgé : ${jetonForge}`).toBe(400);

      // Et — rien n'a changé en base : même mot de passe, mêmes comptes,
      // le vrai jeton est toujours là
      expect(await lireEtat(), `après : ${jetonForge}`).toEqual(etatAvant);
    }

    // Et — l'ancien mot de passe ouvre toujours une session, pas le nouveau
    expect(await connexionAcceptee(ANCIEN_MOT_DE_PASSE)).toBe(true);
    expect(await connexionAcceptee(NOUVEAU_MOT_DE_PASSE)).toBe(false);

    // Témoin — le vrai jeton, resté valable, fonctionne : la route n'était pas
    // simplement hors service pendant les essais
    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton: vraiJeton,
        motDePasse: NOUVEAU_MOT_DE_PASSE,
        nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
      },
    );
    expect(estAcceptee(confirmation.statut)).toBe(true);
    expect(await connexionAcceptee(NOUVEAU_MOT_DE_PASSE)).toBe(true);
  });
});
