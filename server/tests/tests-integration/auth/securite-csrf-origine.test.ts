/**
 * Sécurité — refus des requêtes modifiantes d'origine étrangère (CSRF).
 *
 * Test demandé par l'ADR-011 (point 18) : « toute requête mutante portant un
 * en-tête `Origin` étranger est refusée par le middleware CSRF (`ADR-004`) ».
 * Pas de CASE associé (décision P-9 du sommaire comptes-profil : aucune règle
 * ajoutée aux specs).
 *
 * Niveau intégration API : `creerApplication` + registre unique des routes
 * (SRV-RTE-010) ; middleware `SRV-MDW-004` (origin-check). La session utilisée
 * est celle d'un compte utilisateur ET administrateur : sans l'en-tête étranger,
 * chaque route serait atteignable, donc un 403 ne peut venir que du contrôle
 * de l'origine.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { MESSAGE_INTERDIT } from "../../../src/utils/app-error.utils.js";
import {
  creerClientTest,
  type ClientTest,
} from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const MOT_DE_PASSE_PIRATE = "Pirate-2027";
const VMA_INITIALE = 17.3;
const VMA_PIRATE = 12.5;
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);
const ID_PARAMETRE_ROUTE = "00000000-0000-4000-8000-000000000001";

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Méthodes qui ne modifient rien : non filtrées par le middleware. */
const METHODES_SURES = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Origines étrangères essayées : un autre site, la même machine sur un autre
 * port, et l'origine opaque `null` (page locale, iframe isolée).
 */
const ORIGINES_ETRANGERES = Object.freeze([
  "https://site-malveillant.exemple",
  "http://127.0.0.1:9999",
  "null",
] as const);

/** Corps réalistes des opérations les plus sensibles (sinon `{}`). */
const CORPS_PAR_ROUTE: Readonly<Record<string, unknown>> = Object.freeze({
  [`PUT ${CHEMIN_PROFIL}`]: { vma: VMA_PIRATE },
  [`PUT ${CHEMIN_MOT_DE_PASSE}`]: {
    motDePasseActuel: MOT_DE_PASSE,
    nouveauMotDePasse: MOT_DE_PASSE_PIRATE,
  },
  [`POST ${CHEMIN_SUPPRESSION}`]: { motDePasse: MOT_DE_PASSE },
});

interface ReponseHttp {
  readonly statut: number;
  readonly texteBrut: string;
  readonly corps: unknown;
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
  return { statut: reponse.status, texteBrut, corps };
}

/**
 * Envoie une requête avec la session du client et l'en-tête `Origin` donné
 * (`undefined` : pas d'en-tête `Origin`).
 */
async function envoyer(
  client: ClientTest,
  methode: string,
  chemin: string,
  origine: string | undefined,
  corps?: unknown,
): Promise<ReponseHttp> {
  const enTetes = new Headers();
  if (origine !== undefined) {
    enTetes.set("origin", origine);
  }
  const init: RequestInit = { method: methode, headers: enTetes };
  if (!METHODES_SURES.has(methode)) {
    enTetes.set("content-type", "application/json");
    init.body = JSON.stringify(corps ?? {});
  }
  return lireReponse(await client.fetch(chemin, init));
}

function materialiserChemin(chemin: string): string {
  return chemin.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, ID_PARAMETRE_ROUTE);
}

function routesModifiantes(
  registre: readonly DefinitionRoute[],
): DefinitionRoute[] {
  return registre.filter(
    (route) => !METHODES_SURES.has(route.methode.toUpperCase()),
  );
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
  return session.connecte === true || session.estConnecte === true;
}

function contientVma(texteBrut: string, vma: number): boolean {
  return [String(vma), String(vma).replace(".", ",")].some((marqueur) =>
    texteBrut.includes(marqueur),
  );
}

function estAcceptee(statut: number): boolean {
  return statut >= 200 && statut < 300;
}

describe("Sécurité — requête modifiante d'origine étrangère refusée (CSRF)", () => {
  let adresse: string;
  let origineApplication: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = { maintenant: () => new Date(INSTANT_FIXE) };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    origineApplication = dependances.configValidee.reglages.origineApplication;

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

  async function lireEmpreinteMotDePasse(): Promise<string | undefined> {
    const resultat = await accesBdd.query<{ mot_de_passe_empreinte: string }>(
      `SELECT mot_de_passe_empreinte FROM compte WHERE lower(email) = lower($1)`,
      [IDENTIFIANT],
    );
    return resultat.rows[0]?.mot_de_passe_empreinte;
  }

  it("test_securite_csrf_origine_etrangere_refusee_sur_chaque_route_modifiante", async () => {
    const routes = routesModifiantes(registreRoutes);
    expect(routes.length).toBeGreaterThan(0);
    for (const origine of ORIGINES_ETRANGERES) {
      expect(origine).not.toBe(origineApplication);
    }

    // Étant donné — Julien inscrit et connecté, avec une VMA de 17,3
    const julien = creerClientTest(adresse);
    const inscription = await envoyer(
      julien,
      "POST",
      CHEMIN_INSCRIPTION,
      origineApplication,
      {
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(estAcceptee(inscription.statut)).toBe(true);
    const profil = await envoyer(
      julien,
      "PUT",
      CHEMIN_PROFIL,
      origineApplication,
      { vma: VMA_INITIALE },
    );
    expect(estAcceptee(profil.statut)).toBe(true);

    // Et — Julien est aussi administrateur : sans contrôle de l'origine,
    // toutes les routes lui seraient ouvertes
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR, IDENTIFIANT],
    );
    const empreinteAvant = await lireEmpreinteMotDePasse();
    expect(empreinteAvant).toBeDefined();

    // Quand — chaque route modifiante est appelée avec la session de Julien
    // et une origine étrangère
    let essais = 0;
    for (const route of routes) {
      const methode = route.methode.toUpperCase();
      const chemin = materialiserChemin(route.chemin);
      const corps = CORPS_PAR_ROUTE[`${methode} ${route.chemin}`];
      for (const origine of ORIGINES_ETRANGERES) {
        const reponse = await envoyer(julien, methode, chemin, origine, corps);
        essais += 1;

        // Alors — refus 403 avec le message neutre commun
        expect(reponse.statut, `${methode} ${chemin} depuis ${origine}`).toBe(
          403,
        );
        expect(reponse.corps).toEqual({ message: MESSAGE_INTERDIT });
      }
    }
    expect(essais).toBe(routes.length * ORIGINES_ETRANGERES.length);

    // Et — aucune requête n'a eu d'effet : compte présent, mot de passe et
    // VMA inchangés, session toujours ouverte
    expect(await lireEmpreinteMotDePasse()).toBe(empreinteAvant);

    const session = await envoyer(
      julien,
      "GET",
      CHEMIN_SESSION,
      origineApplication,
    );
    expect(estConnecte(session.corps)).toBe(true);

    const lecture = await envoyer(
      julien,
      "GET",
      CHEMIN_PROFIL,
      origineApplication,
    );
    expect(lecture.statut).toBe(200);
    expect(contientVma(lecture.texteBrut, VMA_INITIALE)).toBe(true);
    expect(contientVma(lecture.texteBrut, VMA_PIRATE)).toBe(false);

    const connexion = await envoyer(
      creerClientTest(adresse),
      "POST",
      CHEMIN_CONNEXION,
      origineApplication,
      { identifiant: IDENTIFIANT, motDePasse: MOT_DE_PASSE },
    );
    expect(estAcceptee(connexion.statut)).toBe(true);
  });

  it("test_securite_csrf_meme_requete_acceptee_depuis_l_application", async () => {
    // Étant donné — Julien inscrit et connecté
    const julien = creerClientTest(adresse);
    const inscription = await envoyer(
      julien,
      "POST",
      CHEMIN_INSCRIPTION,
      origineApplication,
      {
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(estAcceptee(inscription.statut)).toBe(true);

    // Quand — la modification du profil vient de l'application
    const depuisApplication = await envoyer(
      julien,
      "PUT",
      CHEMIN_PROFIL,
      origineApplication,
      { vma: VMA_INITIALE },
    );
    // Alors — elle est acceptée
    expect(estAcceptee(depuisApplication.statut)).toBe(true);

    // Quand — la même modification arrive sans en-tête Origin (client non
    // navigateur, ou navigateur qui ne l'envoie pas)
    const sansOrigine = await envoyer(julien, "PUT", CHEMIN_PROFIL, undefined, {
      vma: VMA_PIRATE,
    });
    // Alors — elle est acceptée : seule une origine présente et différente
    // est refusée (le cookie SameSite=Lax couvre le reste, ADR-004)
    expect(estAcceptee(sansOrigine.statut)).toBe(true);

    // Et — une lecture depuis une origine étrangère n'est pas filtrée par ce
    // contrôle (méthode sûre)
    const lectureEtrangere = await envoyer(
      julien,
      "GET",
      CHEMIN_PROFIL,
      ORIGINES_ETRANGERES[0],
    );
    expect(lectureEtrangere.statut).toBe(200);
    expect(contientVma(lectureEtrangere.texteBrut, VMA_PIRATE)).toBe(true);
  });
});
