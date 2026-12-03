/**
 * CASE-AUTH-77 — Majuscules ignorées dans l'identifiant
 * (SPEC-AUTH-01 / P-11 rattaché à AC-4 ; REQ-015, REQ-114).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * transport courriel en mémoire (point 13), seuil/durée lus dans les
 * paramètres (point 20) — le test ne convertit jamais lui-même les adresses.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/**
 * Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4).
 */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE — Julien. */
const IDENTIFIANT_ENREGISTRE = "julien@exemple.re";
const IDENTIFIANT_INSCRIPTION = "Julien@Exemple.RE";
const IDENTIFIANT_DOUBLON = "JULIEN@EXEMPLE.RE";
const IDENTIFIANT_CONNEXION = "jULIEN@exemple.re";
const IDENTIFIANT_REINIT = "JULIEN@exemple.RE";
const IDENTIFIANT_APRES_REINIT = "Julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const MDP_JULIEN_NOUVEAU = "Lagon-2027";

/** Données CASE — Sarah / blocage. */
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const IDENTIFIANT_SARAH_A = "SARAH@exemple.re";
const IDENTIFIANT_SARAH_B = "Sarah@Exemple.re";
const MDP_SARAH = "Mafate-2025";
const MDP_ERRONE = "Mauvais-2026";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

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
  lire: (cle: string) => Promise<unknown> | unknown;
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

function lireIdentifiantSession(corps: unknown): string | null | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  const connecte =
    typeof session.connecte === "boolean"
      ? session.connecte
      : typeof session.estConnecte === "boolean"
        ? session.estConnecte
        : undefined;
  if (connecte === false) {
    return null;
  }
  const brut = session.identifiant ?? session.identifiantNeutre;
  return typeof brut === "string" ? brut : brut === null ? null : undefined;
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

async function lireIdentifiantEnBase(
  accesBdd: AccesBdd,
): Promise<string[]> {
  const resultat = await accesBdd.query(
    `SELECT identifiant FROM comptes ORDER BY identifiant`,
  );
  return resultat.rows.map((ligne) => String(ligne.identifiant));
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

/**
 * Extrait le jeton / lien de réinitialisation du courriel (sans logique métier).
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
      const brut = await lecteur.call(serviceParametres, cle);
      const nombre =
        typeof brut === "number"
          ? brut
          : typeof brut === "string"
            ? Number(brut)
            : typeof brut === "object" &&
                brut !== null &&
                "valeur" in (brut as object)
              ? Number((brut as { valeur: unknown }).valeur)
              : Number.NaN;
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
    const valeur = resultat.rows[0]?.valeur;
    const nombre =
      typeof valeur === "number"
        ? valeur
        : typeof valeur === "string"
          ? Number(valeur)
          : Number.NaN;
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

describe("CASE-AUTH-77 — majuscules ignorées dans l'identifiant", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel = (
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
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
  });

  it("test_CASE_AUTH_77_majuscules_ignorees_dans_identifiant", async () => {
    // Étant donné — seuil / durée lus dans les paramètres (pas en dur pour la boucle)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      Object.freeze([
        "seuil_echecs_connexion",
        "auth.seuil_echecs",
        "connexion.seuil_echecs",
        "lockout.max_failures",
      ]),
    );
    const dureeBlocageMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      Object.freeze([
        "duree_blocage_minutes",
        "auth.duree_blocage_minutes",
        "connexion.duree_blocage_minutes",
        "lockout.duration_minutes",
      ]),
    );
    expect(seuilEchecs).toBe(5);
    expect(dureeBlocageMinutes).toBe(15);
    expect(await lireIdentifiantEnBase(accesBdd)).toEqual([]);

    // ——— Inscription Julien (casse mixte) ———
    const clientJulien = creerClientTest(adresse);
    const inscription = await postJson(
      clientJulien,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_INSCRIPTION, MDP_JULIEN),
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Identifiant enregistré en base (conversion faite par l'application)
    const identifiantsApresInscription = await lireIdentifiantEnBase(accesBdd);
    expect(identifiantsApresInscription).toEqual([IDENTIFIANT_ENREGISTRE]);

    // ——— Seconde inscription (autre écriture) ———
    const clientDoublon = creerClientTest(adresse);
    const doublon = await postJson(
      clientDoublon,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_DOUBLON, MDP_JULIEN_NOUVEAU),
    );
    expect(doublon.statut).toBe(409);
    expect(await lireIdentifiantEnBase(accesBdd)).toEqual([
      IDENTIFIANT_ENREGISTRE,
    ]);

    // ——— Connexion avec autre écriture (client sans session) ———
    const clientConnexion1 = creerClientTest(adresse);
    const connexion1 = await postJson(clientConnexion1, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_CONNEXION,
      motDePasse: MDP_JULIEN,
    });
    expect(connexion1.statut).toBeGreaterThanOrEqual(200);
    expect(connexion1.statut).toBeLessThan(300);
    const session1 = await getJson(clientConnexion1, CHEMIN_SESSION);
    expect(estConnecte(session1.corps)).toBe(true);
    expect(lireIdentifiantSession(session1.corps)).toBe(IDENTIFIANT_ENREGISTRE);

    // ——— Réinitialisation ———
    const clientReinit = creerClientTest(adresse);
    const demandeReinit = await postJson(clientReinit, CHEMIN_REINIT, {
      identifiant: IDENTIFIANT_REINIT,
    });
    expect(demandeReinit.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();

    expect(transportCourriel.messages).toHaveLength(1);
    expect(destinataireMessage(transportCourriel.messages[0]!)).toBe(
      IDENTIFIANT_ENREGISTRE,
    );

    const jeton = extraireJetonReinitialisation(transportCourriel.messages[0]!);
    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: MDP_JULIEN_NOUVEAU,
        nouveauMotDePasse: MDP_JULIEN_NOUVEAU,
      },
    );
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    const clientConnexion2 = creerClientTest(adresse);
    const connexion2 = await postJson(clientConnexion2, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_APRES_REINIT,
      motDePasse: MDP_JULIEN_NOUVEAU,
    });
    expect(connexion2.statut).toBeGreaterThanOrEqual(200);
    expect(connexion2.statut).toBeLessThan(300);
    const session2 = await getJson(clientConnexion2, CHEMIN_SESSION);
    expect(estConnecte(session2.corps)).toBe(true);
    expect(lireIdentifiantSession(session2.corps)).toBe(IDENTIFIANT_ENREGISTRE);

    // ——— Blocage Sarah : échecs répartis sur deux écritures ———
    const clientSarahInscription = creerClientTest(adresse);
    const inscriptionSarah = await postJson(
      clientSarahInscription,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    const echecsPremiereEcriture = 3;
    const echecsSecondeEcriture = seuilEchecs - echecsPremiereEcriture;
    expect(echecsSecondeEcriture).toBe(2);

    for (let i = 0; i < echecsPremiereEcriture; i += 1) {
      const echec = await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_SARAH_A,
        motDePasse: MDP_ERRONE,
      });
      expect(echec.statut).toBe(403);
    }
    for (let i = 0; i < echecsSecondeEcriture; i += 1) {
      const echec = await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_SARAH_B,
        motDePasse: MDP_ERRONE,
      });
      expect(echec.statut).toBe(403);
    }

    // Connexion correcte refusée (blocage, 0 minute écoulée < durée)
    const connexionBloquee = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      {
        identifiant: IDENTIFIANT_SARAH,
        motDePasse: MDP_SARAH,
      },
    );
    expect(connexionBloquee.statut).toBe(403);
    const sessionSarah = await getJson(
      creerClientTest(adresse),
      CHEMIN_SESSION,
    );
    expect(estConnecte(sessionSarah.corps)).toBe(false);

    void dureeBlocageMinutes;
  });
});
