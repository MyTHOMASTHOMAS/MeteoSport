/**
 * CASE-AUTH-19 — Une réinitialisation réussie lève le blocage
 * (SPEC-AUTH-03 AC-5, REQ-114 ; décision d'équipe du 25/11/2026).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée
 * (point 6), seuil/durées uniquement lus dans les paramètres (point 20 — jamais
 * écrits en dur), lien extrait du courriel (point 13). La demande seule ne
 * lève pas le blocage.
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
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Début du blocage — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_BLOCAGE_ISO = "2027-01-15T10:00:00.000+04:00";

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;
const DUREE_LIEN_ATTENDUE = 30;
const MINUTE_MS = 60_000;

/** Décalages Données / Gherkin (minutes après 10h00). */
const DECALAGE_DEMANDE_MINUTES = 2;
const DECALAGE_REINIT_MINUTES = 3;
const DECALAGE_CONNEXION_MINUTES = 4;

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_INITIAL = "Sentier-2026";
const MDP_ECHECS = "Mauvais-2026";
const MDP_NOUVEAU = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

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
  lire?: (cle: string) => unknown;
  obtenir?: (cle: string) => unknown;
};

const CLES_SEUIL = Object.freeze([
  "AUTH.seuil_echecs_connexion",
  "seuil_echecs_connexion",
  "auth.seuil_echecs",
  "connexion.seuil_echecs",
  "lockout.max_failures",
] as const);

const CLES_DUREE_BLOCAGE = Object.freeze([
  "AUTH.duree_blocage_min",
  "duree_blocage_minutes",
  "auth.duree_blocage_minutes",
  "connexion.duree_blocage_minutes",
  "lockout.duration_minutes",
] as const);

const CLES_DUREE_LIEN = Object.freeze([
  "AUTH.duree_lien_reinitialisation_min",
  "duree_validite_lien_reinitialisation_minutes",
  "auth.duree_lien_reinitialisation_minutes",
  "reinitialisation.duree_validite_minutes",
  "password_reset.link_ttl_minutes",
] as const);

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MDP_INITIAL,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT,
});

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

function destinataireMessage(message: MessageCourriel): string {
  if (typeof message.destinataire === "string") {
    return message.destinataire;
  }
  if (typeof message.to === "string") {
    return message.to;
  }
  if (
    message.to !== null &&
    typeof message.to === "object" &&
    message.to.address
  ) {
    return message.to.address;
  }
  if (Array.isArray(message.destinataires) && message.destinataires[0]) {
    return String(message.destinataires[0]);
  }
  return "";
}

function contenuMessage(message: MessageCourriel): string {
  return [
    message.texte,
    message.text,
    message.html,
    message.sujet,
    message.subject,
  ]
    .filter((partie) => typeof partie === "string")
    .join("\n");
}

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
    return Number(brut.valeur);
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

describe("CASE-AUTH-19 — réinitialisation réussie lève le blocage", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_BLOCAGE_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel =
      (
        dependances as {
          transportCourriel?: TransportCourrielTest;
          mailer?: TransportCourrielTest;
        }
      ).transportCourriel ??
      (dependances as unknown as { mailer: TransportCourrielTest }).mailer;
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
    instantCourant = new Date(INSTANT_BLOCAGE_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  async function tenterConnexion(
    motDePasse: string,
  ): Promise<{ statut: number; acceptee: boolean }> {
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return { statut: connexion.statut, acceptee: estConnecte(session.corps) };
    }
    return { statut: connexion.statut, acceptee: false };
  }

  it("test_CASE_AUTH_19_reinitialisation_reussie_leve_blocage", async () => {
    // Étant donné — seuil / durées lus dans les paramètres (ADR-011 §20 ; pas écrits en dur)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    const dureeBlocageMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_BLOCAGE,
    );
    const dureeLienMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_LIEN,
    );
    expect(seuilEchecs).toBe(SEUIL_ECHECS_ATTENDU);
    expect(dureeBlocageMinutes).toBe(DUREE_BLOCAGE_ATTENDUE);
    expect(dureeLienMinutes).toBe(DUREE_LIEN_ATTENDUE);

    const instantBlocage = new Date(INSTANT_BLOCAGE_ISO);
    const instantDemande = new Date(
      instantBlocage.getTime() + DECALAGE_DEMANDE_MINUTES * MINUTE_MS,
    );
    const instantReinit = new Date(
      instantBlocage.getTime() + DECALAGE_REINIT_MINUTES * MINUTE_MS,
    );
    const instantConnexion = new Date(
      instantBlocage.getTime() + DECALAGE_CONNEXION_MINUTES * MINUTE_MS,
    );
    const finBlocageNormale = new Date(
      instantBlocage.getTime() + dureeBlocageMinutes * MINUTE_MS,
    );

    // Et — compte julien@exemple.re / Sentier-2026
    const inscription = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Et — compte bloqué par de vrais échecs consécutifs à 10h00
    avancerHorloge(instantBlocage);
    for (let i = 0; i < seuilEchecs; i += 1) {
      const echec = await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_ECHECS,
      });
      expect(echec.statut).not.toBe(200);
    }

    // Quand — lien demandé à 10h02 (avant l'essai de connexion)
    avancerHorloge(instantDemande);
    const demande = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages).toHaveLength(1);
    expect(destinataireMessage(transportCourriel.messages[0]!)).toBe(
      IDENTIFIANT,
    );
    const jeton = extraireJetonReinitialisation(transportCourriel.messages[0]!);
    expect(jeton.length).toBeGreaterThan(0);

    // Et — connexion Sentier-2026 à 10h02 : refusée (demande seule ne lève pas)
    const connexionBloquee = await tenterConnexion(MDP_INITIAL);
    expect(connexionBloquee.acceptee).toBe(false);
    expect(connexionBloquee.statut).toBe(403);

    // Quand — choix de Lagon-2027 avec le lien à 10h03 (âge 1 min < 30)
    avancerHorloge(instantReinit);
    const ageLienMinutes =
      (instantReinit.getTime() - instantDemande.getTime()) / MINUTE_MS;
    expect(ageLienMinutes).toBe(1);
    expect(ageLienMinutes).toBeLessThan(dureeLienMinutes);

    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: MDP_NOUVEAU,
        nouveauMotDePasse: MDP_NOUVEAU,
      },
    );
    // Alors — réinitialisation acceptée
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    // Quand — connexion Lagon-2027 à 10h04 (avant la fin normale du blocage)
    avancerHorloge(instantConnexion);
    expect(instantConnexion.getTime()).toBeLessThan(
      finBlocageNormale.getTime(),
    );
    const avanceMinutes =
      (finBlocageNormale.getTime() - instantConnexion.getTime()) / MINUTE_MS;
    expect(avanceMinutes).toBe(
      dureeBlocageMinutes - DECALAGE_CONNEXION_MINUTES,
    );

    const connexionApres = await tenterConnexion(MDP_NOUVEAU);
    // Alors — connexion acceptée (blocage levé par la réinitialisation)
    expect(connexionApres.acceptee).toBe(true);
    expect(connexionApres.statut).toBeGreaterThanOrEqual(200);
    expect(connexionApres.statut).toBeLessThan(300);

    // Et — en base : compteur d'échecs remis à zéro, blocage levé
    const idCompte = (
      await accesBdd.query<{ id: string }>(
        `SELECT id FROM compte WHERE lower(email) = lower($1)`,
        [IDENTIFIANT],
      )
    ).rows[0]?.id;
    expect(idCompte).toBeDefined();
    const etatBlocage = (
      await accesBdd.query<{
        echecs_connexion: number;
        bloque_jusqu_a: Date | null;
      }>(`SELECT echecs_connexion, bloque_jusqu_a FROM compte WHERE id = $1`, [
        idCompte,
      ])
    ).rows[0];
    expect(etatBlocage?.echecs_connexion).toBe(0);
    expect(etatBlocage?.bloque_jusqu_a).toBeNull();
  });
});
