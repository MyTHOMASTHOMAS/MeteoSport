/**
 * CASE-AUTH-17 — Lien de réinitialisation expiré ou déjà utilisé : refusé
 * (SPEC-AUTH-03 AC-3, REQ-114 ; décision d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée
 * avancée (point 6, sans attente réelle), durée lue/fixée dans les
 * paramètres, liens récupérés dans les courriels (point 13).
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

/** Durée de validité attendue (valeur proposée CASE / ADR-004). */
const DUREE_VALIDITE_LIEN_MINUTES = 30;
const MINUTE_MS = 60_000;

/** Données CASE. */
const ADRESSE_JULIEN = "julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const ADRESSE_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Mafate-2025";
const MDP_SARAH_REINIT = "Lagon-2027";
const MDP_ESSAIS_REFUSES = "Volcan-2028";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

/** Motif d'invitation à refaire une demande (formulation exacte hors périmètre). */
const MOTIF_REFAIRE_DEMANDE =
  /demande|lien|expir|renouvel|refaire|nouveau\s+lien|réinitialis/i;

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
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
  ecrire?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
  definir?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
};

const CLES_DUREE_LIEN = Object.freeze([
  "duree_validite_lien_reinitialisation_minutes",
  "auth.duree_lien_reinitialisation_minutes",
  "reinitialisation.duree_validite_minutes",
  "password_reset.link_ttl_minutes",
] as const);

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

function lireMessage(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return typeof corps === "string" ? corps : "";
  }
  const enregistre = corps as Record<string, unknown>;
  for (const cle of ["message", "motif", "erreur", "detail", "invitation"] as const) {
    const valeur = enregistre[cle];
    if (typeof valeur === "string" && valeur.length > 0) {
      return valeur;
    }
  }
  return "";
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
): Promise<{ statut: number; corps: unknown; texteBrut: string }> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texteBrut = await reponse.text();
  let parse: unknown = null;
  if (texteBrut.length > 0) {
    try {
      parse = JSON.parse(texteBrut) as unknown;
    } catch {
      parse = texteBrut;
    }
  }
  return { statut: reponse.status, corps: parse, texteBrut };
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

/** Lien / jeton uniquement depuis le courriel (pas la base ni la réponse HTTP). */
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
      `SELECT valeur FROM parametre WHERE cle = $1 LIMIT 1`,
      [cle],
    );
    const nombre = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

async function fixerParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
  valeur: number,
): Promise<void> {
  if (serviceParametres) {
    const ecrivain = serviceParametres.ecrire ?? serviceParametres.definir;
    if (ecrivain) {
      for (const cle of cles) {
        await ecrivain.call(serviceParametres, cle, valeur);
        return;
      }
    }
  }

  for (const cle of cles) {
    const maj = await accesBdd.query(
      `UPDATE parametre SET valeur = $2::jsonb WHERE cle = $1`,
      [cle, JSON.stringify(valeur)],
    );
    if (maj.rowCount && maj.rowCount > 0) {
      return;
    }
  }

  const clePrincipale = cles[0];
  if (!clePrincipale) {
    throw new Error("liste de clés de paramètre vide");
  }

  await accesBdd.query(
    `INSERT INTO parametre (cle, domaine, valeur, libelle)
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
    [
      clePrincipale,
      "AUTH",
      JSON.stringify(valeur),
      "Durée de validité du lien de réinitialisation",
    ],
  );
}

async function attendreCourriels(
  transport: TransportCourrielTest,
  minimum: number,
): Promise<void> {
  await transport.attendreEnvoi?.();
  await transport.synchroniser?.();
  expect(transport.messages.length).toBeGreaterThanOrEqual(minimum);
}

describe("CASE-AUTH-17 — lien expiré ou déjà utilisé refusé", () => {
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
  ): Promise<{ statut: number; corps: unknown; texteBrut: string }> {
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

  it("test_CASE_AUTH_17_lien_expire_ou_deja_utilise_refuse", async () => {
    // Étant donné — durée de validité fixée à 30 minutes par les paramètres du test
    await fixerParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_LIEN,
      DUREE_VALIDITE_LIEN_MINUTES,
    );
    const dureeLienMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_LIEN,
    );
    expect(dureeLienMinutes).toBe(DUREE_VALIDITE_LIEN_MINUTES);

    // Instants calculés à partir de la durée lue (pas en dur hors Données)
    const instantCreation = new Date(INSTANT_CREATION_ISO);
    const instantSarah = new Date(
      instantCreation.getTime() + (dureeLienMinutes - 1) * MINUTE_MS,
    );
    const instantJulien = new Date(
      instantCreation.getTime() + (dureeLienMinutes + 1) * MINUTE_MS,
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

    // Et — un lien demandé pour chaque compte à 10h00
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

    // Quand — Sarah choisit Lagon-2027 avec son lien à 10h29 (âge = durée − 1)
    avancerHorloge(instantSarah);
    const ageSarahMinutes =
      (instantCourant.getTime() - instantCreation.getTime()) / MINUTE_MS;
    expect(ageSarahMinutes).toBe(dureeLienMinutes - 1);

    const reinitSarahOk = await confirmerReinit(jetonSarah, MDP_SARAH_REINIT);
    // Alors — la réinitialisation est acceptée
    expect(reinitSarahOk.statut).toBeGreaterThanOrEqual(200);
    expect(reinitSarahOk.statut).toBeLessThan(300);

    // Quand — elle réutilise ce lien à 10h29 pour Volcan-2028 (déjà utilisé, pas expiré)
    const reinitSarahReuse = await confirmerReinit(jetonSarah, MDP_ESSAIS_REFUSES);
    // Alors — refusée ; mot de passe reste Lagon-2027
    expect(reinitSarahReuse.statut).toBe(400);

    const connexionSarahNouveau = await tenterConnexion(
      ADRESSE_SARAH,
      MDP_SARAH_REINIT,
    );
    expect(connexionSarahNouveau.acceptee).toBe(true);

    const connexionSarahRefuseVolcan = await tenterConnexion(
      ADRESSE_SARAH,
      MDP_ESSAIS_REFUSES,
    );
    expect(connexionSarahRefuseVolcan.acceptee).toBe(false);

    const connexionSarahAncien = await tenterConnexion(ADRESSE_SARAH, MDP_SARAH);
    expect(connexionSarahAncien.acceptee).toBe(false);

    // Quand — Julien choisit Volcan-2028 avec son lien à 10h31 (âge = durée + 1, jamais utilisé)
    avancerHorloge(instantJulien);
    const ageJulienMinutes =
      (instantCourant.getTime() - instantCreation.getTime()) / MINUTE_MS;
    expect(ageJulienMinutes).toBe(dureeLienMinutes + 1);

    const reinitJulienExpire = await confirmerReinit(
      jetonJulien,
      MDP_ESSAIS_REFUSES,
    );
    // Alors — refusée ; message invite à refaire une demande ; MDP inchangé
    expect(reinitJulienExpire.statut).toBe(400);
    const messageJulienRefuse =
      lireMessage(reinitJulienExpire.corps) || reinitJulienExpire.texteBrut;
    expect(messageJulienRefuse.length).toBeGreaterThan(0);
    expect(messageJulienRefuse).toMatch(MOTIF_REFAIRE_DEMANDE);

    const connexionJulienInchange = await tenterConnexion(
      ADRESSE_JULIEN,
      MDP_JULIEN,
    );
    expect(connexionJulienInchange.acceptee).toBe(true);

    const connexionJulienVolcan = await tenterConnexion(
      ADRESSE_JULIEN,
      MDP_ESSAIS_REFUSES,
    );
    expect(connexionJulienVolcan.acceptee).toBe(false);
  });
});
