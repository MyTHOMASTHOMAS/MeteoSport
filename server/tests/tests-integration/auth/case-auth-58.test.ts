/**
 * CASE-AUTH-58 — Lien de réinitialisation annulé par un changement
 * (SPEC-AUTH-11 AC-4, REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée
 * avancée (point 6), liens extraits des courriels (point 13), changement
 * via `PUT /api/moi/mot-de-passe` sans toucher au lien en base.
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

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Création des deux liens — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_CREATION_ISO = "2027-01-15T10:00:00.000+04:00";

const DUREE_VALIDITE_LIEN_MINUTES = 30;
const MINUTE_MS = 60_000;

/** Décalages (Données) : changement Julien +5 min, essais liens +10 min. */
const DECALAGE_CHANGEMENT_MINUTES = 5;
const DECALAGE_ESSAIS_MINUTES = 10;

/** Données CASE-AUTH-58. */
const ADRESSE_JULIEN = "julien@exemple.re";
const ADRESSE_SARAH = "sarah@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const MDP_SARAH = "Mafate-2025";
const MDP_JULIEN_APRES_CHANGEMENT = "Lagon-2027";
const MDP_JULIEN_VIA_LIEN = "Volcan-2028";
const MDP_SARAH_VIA_LIEN = "Cilaos-2029";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/**
 * Routes : SRV-CTL-001 (auth), SRV-CTL-003 (moi) —
 * `signature-server-controllers.md`.
 */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

const CLES_DUREE_LIEN = Object.freeze([
  "duree_validite_lien_reinitialisation_minutes",
  "auth.duree_lien_reinitialisation_minutes",
  "reinitialisation.duree_validite_minutes",
  "password_reset.link_ttl_minutes",
] as const);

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

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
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

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, { method: "GET" });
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

function destinataireMessage(message: MessageCourriel): string {
  if (typeof message.destinataire === "string") {
    return message.destinataire;
  }
  if (typeof message.to === "string") {
    return message.to;
  }
  if (message.to !== null && typeof message.to === "object" && message.to.address) {
    return message.to.address;
  }
  if (Array.isArray(message.destinataires) && message.destinataires[0]) {
    return String(message.destinataires[0]);
  }
  return "";
}

function contenuMessage(message: MessageCourriel): string {
  return [message.texte, message.text, message.html, message.sujet, message.subject]
    .filter((partie) => typeof partie === "string")
    .join("\n");
}

/** Lien / jeton uniquement depuis le courriel (pas la base). */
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

function extraireNombre(brut: unknown): number {
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    return Number(brut);
  }
  if (typeof brut === "object" && brut !== null && "valeur" in brut) {
    return Number((brut as { valeur: unknown }).valeur);
  }
  return Number.NaN;
}

async function lireParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
): Promise<number> {
  if (serviceParametres) {
    for (const cle of cles) {
      const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
      if (!lecteur) {
        break;
      }
      const nombre = extraireNombre(await lecteur.call(serviceParametres, cle));
      if (Number.isFinite(nombre)) {
        return nombre;
      }
    }
  }

  for (const cle of cles) {
    const resultat = await accesBdd.query(
      `SELECT valeur FROM parametres WHERE cle = $1 OR code = $1 OR nom = $1 LIMIT 1`,
      [cle],
    );
    const nombre = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

async function attendreCourriels(
  transport: TransportCourrielTest,
  minimum: number,
): Promise<void> {
  await transport.attendreEnvoi?.();
  await transport.synchroniser?.();
  expect(transport.messages.length).toBeGreaterThanOrEqual(minimum);
}

describe("CASE-AUTH-58 — lien antérieur annulé par changement", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_CREATION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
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
    serviceParametres = (
      dependances as { serviceParametres?: ServiceParametresTest }
    ).serviceParametres;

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
    instantCourant = new Date(INSTANT_CREATION_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  async function confirmerReinit(
    jeton: string,
    nouveauMotDePasse: string,
  ): Promise<{ statut: number }> {
    return postJson(creerClientTest(adresse), CHEMIN_REINIT_CONFIRMATION, {
      jeton,
      motDePasse: nouveauMotDePasse,
      nouveauMotDePasse,
    });
  }

  async function tenterConnexion(
    identifiant: string,
    motDePasse: string,
  ): Promise<{ acceptee: boolean }> {
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return { acceptee: estConnecte(session.corps) };
    }
    return { acceptee: false };
  }

  it("test_CASE_AUTH_58_lien_anterieur_annule_par_changement", async () => {
    // Données — mots de passe demandés avec les liens sont conformes (≥ 8)
    expect(MDP_JULIEN_APRES_CHANGEMENT.length).toBe(10);
    expect(MDP_JULIEN_VIA_LIEN.length).toBe(11);
    expect(MDP_SARAH_VIA_LIEN.length).toBe(11);

    // Étant donné — durée de validité du lien lue dans les paramètres
    // (ADR-011 §20 : jamais écrite par le test)
    const dureeLienMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_LIEN,
    );
    expect(dureeLienMinutes).toBe(DUREE_VALIDITE_LIEN_MINUTES);

    const instantCreation = new Date(INSTANT_CREATION_ISO);
    const instantChangement = new Date(
      instantCreation.getTime() + DECALAGE_CHANGEMENT_MINUTES * MINUTE_MS,
    );
    const instantEssais = new Date(
      instantCreation.getTime() + DECALAGE_ESSAIS_MINUTES * MINUTE_MS,
    );

    // Et — comptes Julien / Sarah
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(ADRESSE_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(ADRESSE_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Et — Julien connecté et non bloqué (session pour le changement profil)
    const appareilJulien = creerClientTest(adresse);
    const connexionJulien = await postJson(appareilJulien, CHEMIN_CONNEXION, {
      identifiant: ADRESSE_JULIEN,
      motDePasse: MDP_JULIEN,
    });
    expect(connexionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(connexionJulien.statut).toBeLessThan(300);
    const sessionJulien = await getJson(appareilJulien, CHEMIN_SESSION);
    expect(estConnecte(sessionJulien.corps)).toBe(true);

    // Et — un lien demandé pour Julien et un autre pour Sarah à 10h00
    avancerHorloge(instantCreation);

    const demandeJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      { identifiant: ADRESSE_JULIEN },
    );
    expect(demandeJulien.statut).toBe(200);

    const demandeSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      { identifiant: ADRESSE_SARAH },
    );
    expect(demandeSarah.statut).toBe(200);

    await attendreCourriels(transportCourriel, 2);

    const messageJulien = transportCourriel.messages.find(
      (m) => destinataireMessage(m) === ADRESSE_JULIEN,
    );
    const messageSarah = transportCourriel.messages.find(
      (m) => destinataireMessage(m) === ADRESSE_SARAH,
    );
    expect(messageJulien).toBeDefined();
    expect(messageSarah).toBeDefined();

    const jetonJulien = extraireJetonReinitialisation(messageJulien!);
    const jetonSarah = extraireJetonReinitialisation(messageSarah!);
    expect(jetonJulien.length).toBeGreaterThan(0);
    expect(jetonSarah.length).toBeGreaterThan(0);
    expect(jetonJulien).not.toBe(jetonSarah);

    // Quand — Julien change Sentier-2026 pour Lagon-2027 depuis son profil à 10h05
    // (fonction profil uniquement — aucun UPDATE du lien en base par le test)
    avancerHorloge(instantChangement);
    expect(
      (instantCourant.getTime() - instantCreation.getTime()) / MINUTE_MS,
    ).toBe(DECALAGE_CHANGEMENT_MINUTES);

    const changement = await putJson(appareilJulien, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MDP_JULIEN,
      nouveauMotDePasse: MDP_JULIEN_APRES_CHANGEMENT,
    });
    // Alors — le changement est accepté
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    // Quand — Julien choisit Volcan-2028 avec son ancien lien à 10h10
    avancerHorloge(instantEssais);
    const ageLiensMinutes =
      (instantCourant.getTime() - instantCreation.getTime()) / MINUTE_MS;
    expect(ageLiensMinutes).toBe(DECALAGE_ESSAIS_MINUTES);
    expect(ageLiensMinutes).toBeLessThan(dureeLienMinutes);

    const reinitJulien = await confirmerReinit(jetonJulien, MDP_JULIEN_VIA_LIEN);
    // Alors — la réinitialisation est refusée (pas de code HTTP inventé)
    expect(
      reinitJulien.statut < 200 || reinitJulien.statut >= 300,
    ).toBe(true);

    // Et — connexion Julien avec Volcan-2028 refusée
    const connexionVolcan = await tenterConnexion(
      ADRESSE_JULIEN,
      MDP_JULIEN_VIA_LIEN,
    );
    expect(connexionVolcan.acceptee).toBe(false);

    // Et — connexion Julien avec Lagon-2027 acceptée
    const connexionLagon = await tenterConnexion(
      ADRESSE_JULIEN,
      MDP_JULIEN_APRES_CHANGEMENT,
    );
    expect(connexionLagon.acceptee).toBe(true);

    // Quand — Sarah choisit Cilaos-2029 avec son lien à 10h10
    // (lien non expiré, non remplacé, non déjà utilisé)
    expect(ageLiensMinutes).toBeLessThan(dureeLienMinutes);
    const reinitSarah = await confirmerReinit(jetonSarah, MDP_SARAH_VIA_LIEN);
    // Alors — la réinitialisation est acceptée
    expect(reinitSarah.statut).toBeGreaterThanOrEqual(200);
    expect(reinitSarah.statut).toBeLessThan(300);

    // Et — connexion Sarah avec Cilaos-2029 acceptée
    const connexionCilaos = await tenterConnexion(
      ADRESSE_SARAH,
      MDP_SARAH_VIA_LIEN,
    );
    expect(connexionCilaos.acceptee).toBe(true);
  });
});
