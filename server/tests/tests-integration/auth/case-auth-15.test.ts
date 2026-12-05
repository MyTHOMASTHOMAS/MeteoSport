/**
 * CASE-AUTH-15 — Après réinitialisation, seul le nouveau mot de passe est accepté
 * (SPEC-AUTH-03 AC-1, REQ-015).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * transport courriel en mémoire (point 13) — le lien est lu dans le courriel,
 * jamais dans la base ni dans la réponse HTTP de la demande.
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

/**
 * Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4), fixe.
 * Âge du lien à l'utilisation = 0 minute (< 30 min de validité).
 */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const ANCIEN_MOT_DE_PASSE = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const DUREE_VALIDITE_LIEN_MINUTES = 30;
const ECHECS_AVANT_ESSAI = 0;

const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: ANCIEN_MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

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
  lire: (cle: string) => unknown;
  obtenir?: (cle: string) => unknown;
};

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

function lireIdentifiantSession(corps: unknown): string | null | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (estConnecte(corps) === false) {
    return null;
  }
  const brut = session.identifiant ?? session.identifiantNeutre;
  return typeof brut === "string" ? brut : brut === null ? null : undefined;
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

/**
 * Extrait le jeton / lien de réinitialisation du courriel uniquement
 * (pas de la base ni de la réponse HTTP — revue CASE-AUTH-15).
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
            : typeof brut === "object" && brut !== null && "valeur" in brut
              ? Number(brut.valeur)
              : Number.NaN;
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

describe("CASE-AUTH-15 — réinitialisation seul nouveau mot de passe accepté", () => {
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
      dependances as unknown as { serviceParametres?: ServiceParametresTest }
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

  it("test_CASE_AUTH_15_reinitialisation_seul_nouveau_mot_de_passe_accepte", async () => {
    // Données — durée de validité du lien lue dans les paramètres (30 min)
    const dureeLienMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      Object.freeze([
        "AUTH.duree_lien_reinitialisation_min",
        "duree_validite_lien_reinitialisation_minutes",
        "auth.duree_lien_reinitialisation_minutes",
        "reinitialisation.duree_validite_minutes",
        "password_reset.link_ttl_minutes",
      ]),
    );
    expect(dureeLienMinutes).toBe(DUREE_VALIDITE_LIEN_MINUTES);

    // Étant donné — compte non bloqué julien@exemple.re / Sentier-2026 (0 échec)
    void ECHECS_AVANT_ESSAI;
    const clientCreation = creerClientTest(adresse);
    const inscription = await postJson(
      clientCreation,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Quand — réinitialisation demandée pour julien@exemple.re
    const clientDemande = creerClientTest(adresse);
    const demande = await postJson(clientDemande, CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande.statut).toBe(200);

    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();

    // Alors — un seul courriel contenant un lien, adressé à julien@exemple.re
    expect(transportCourriel.messages).toHaveLength(1);
    expect(destinataireMessage(transportCourriel.messages[0]!)).toBe(
      IDENTIFIANT,
    );

    // Lien récupéré dans le courriel (pas dans la base ni la réponse de demande)
    const jeton = extraireJetonReinitialisation(transportCourriel.messages[0]!);
    expect(typeof jeton).toBe("string");
    expect(jeton.length).toBeGreaterThan(0);

    // Âge du lien via Horloge injectée (fixe) = 0 minute → 0 < durée lue, lien valable
    const instantCreationMs = new Date(INSTANT_REUNION_ISO).getTime();
    const ageLienMinutes =
      (horloge.maintenant().getTime() - instantCreationMs) / 60_000;
    expect(ageLienMinutes).toBe(0);
    expect(ageLienMinutes).toBeLessThan(dureeLienMinutes);

    // Quand — l'utilisateur choisit Lagon-2027 avec ce lien
    const clientConfirmation = creerClientTest(adresse);
    const confirmation = await postJson(
      clientConfirmation,
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: NOUVEAU_MOT_DE_PASSE,
        nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
      },
    );

    // Alors — la réinitialisation est acceptée
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    // Et — en base : le jeton est détruit, l'empreinte est Argon2id
    // et ne contient pas le nouveau mot de passe en clair
    const idCompte = (
      await accesBdd.query<{ id: string }>(
        `SELECT id FROM compte WHERE lower(email) = lower($1)`,
        [IDENTIFIANT],
      )
    ).rows[0]?.id;
    expect(idCompte).toBeDefined();
    const jetonsRestants = await accesBdd.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM jeton_reinitialisation WHERE compte_id = $1`,
      [idCompte],
    );
    expect(jetonsRestants.rows[0]?.n).toBe(0);
    const empreinte = (
      await accesBdd.query<{ mot_de_passe_empreinte: string }>(
        `SELECT mot_de_passe_empreinte FROM compte WHERE id = $1`,
        [idCompte],
      )
    ).rows[0]?.mot_de_passe_empreinte;
    expect(empreinte).toMatch(/^\$argon2id\$/);
    expect(empreinte).not.toContain(NOUVEAU_MOT_DE_PASSE);

    // Et — connexion avec Sentier-2026 refusée (client sans session)
    const clientAncienMdp = creerClientTest(adresse);
    const connexionAncien = await postJson(clientAncienMdp, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: ANCIEN_MOT_DE_PASSE,
    });
    expect(connexionAncien.statut).toBe(403);
    const sessionAncien = await getJson(clientAncienMdp, CHEMIN_SESSION);
    expect(estConnecte(sessionAncien.corps)).toBe(false);

    // Et — connexion avec Lagon-2027 acceptée (autre client sans session)
    // (1 échec éventuel < 5 : le compte n'est pas bloqué)
    const clientNouveauMdp = creerClientTest(adresse);
    const connexionNouveau = await postJson(
      clientNouveauMdp,
      CHEMIN_CONNEXION,
      {
        identifiant: IDENTIFIANT,
        motDePasse: NOUVEAU_MOT_DE_PASSE,
      },
    );
    expect(connexionNouveau.statut).toBeGreaterThanOrEqual(200);
    expect(connexionNouveau.statut).toBeLessThan(300);
    const sessionNouveau = await getJson(clientNouveauMdp, CHEMIN_SESSION);
    expect(estConnecte(sessionNouveau.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionNouveau.corps)).toBe(IDENTIFIANT);
  });
});
