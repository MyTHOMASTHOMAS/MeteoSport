/**
 * CASE-AUTH-18 — Plusieurs demandes : seul le dernier lien est valable
 * (SPEC-AUTH-03 AC-4, REQ-114 ; décision d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée
 * avancée (point 6), durée lue/fixée dans les paramètres, liens extraits
 * des courriels (point 13) — le premier lien est essayé avant le second.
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

/** Création du premier lien — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_PREMIER_LIEN_ISO = "2027-01-15T10:00:00.000+04:00";

const DUREE_VALIDITE_LIEN_MINUTES = 30;
const MINUTE_MS = 60_000;

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_INITIAL = "Sentier-2026";
const MDP_PREMIER_LIEN = "Volcan-2028";
const MDP_SECOND_LIEN = "Lagon-2027";

/** Décalages horaires (Données) : second lien +5 min, essais +10 min. */
const DECALAGE_SECOND_LIEN_MINUTES = 5;
const DECALAGE_ESSAIS_MINUTES = 10;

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
  ecrire?: (cle: string, valeur: unknown) => unknown;
  definir?: (cle: string, valeur: unknown) => unknown;
};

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

/** Lien / jeton uniquement depuis le courriel. */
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

async function fixerParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
  valeur: number,
): Promise<void> {
  const clePrincipale = cles[0];
  if (!clePrincipale) {
    throw new Error("liste de clés de paramètre vide");
  }

  if (serviceParametres) {
    const ecrivain = serviceParametres.ecrire ?? serviceParametres.definir;
    if (ecrivain) {
      await ecrivain.call(serviceParametres, clePrincipale, valeur);
      return;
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

describe("CASE-AUTH-18 — seul le dernier lien émis est valable", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_PREMIER_LIEN_ISO);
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
    instantCourant = new Date(INSTANT_PREMIER_LIEN_ISO);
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
    motDePasse: string,
  ): Promise<{ acceptee: boolean }> {
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return { acceptee: estConnecte(session.corps) };
    }
    return { acceptee: false };
  }

  it("test_CASE_AUTH_18_seul_dernier_lien_emis_valable", async () => {
    // Étant donné — durée de validité fixée à 30 minutes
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

    const instantPremier = new Date(INSTANT_PREMIER_LIEN_ISO);
    const instantSecond = new Date(
      instantPremier.getTime() + DECALAGE_SECOND_LIEN_MINUTES * MINUTE_MS,
    );
    const instantEssais = new Date(
      instantPremier.getTime() + DECALAGE_ESSAIS_MINUTES * MINUTE_MS,
    );

    // Et — compte julien@exemple.re / Sentier-2026
    const inscription = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Et — premier lien demandé à 10h00
    avancerHorloge(instantPremier);
    const demande1 = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande1.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages).toHaveLength(1);
    expect(destinataireMessage(transportCourriel.messages[0]!)).toBe(
      IDENTIFIANT,
    );
    const jetonPremier = extraireJetonReinitialisation(
      transportCourriel.messages[0]!,
    );

    // Et — second lien demandé à 10h05
    avancerHorloge(instantSecond);
    const demande2 = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
      identifiant: IDENTIFIANT,
    });
    expect(demande2.statut).toBe(200);
    await transportCourriel.attendreEnvoi?.();
    await transportCourriel.synchroniser?.();
    expect(transportCourriel.messages).toHaveLength(2);

    const messageSecond = transportCourriel.messages[1]!;
    expect(destinataireMessage(messageSecond)).toBe(IDENTIFIANT);
    const jetonSecond = extraireJetonReinitialisation(messageSecond);

    // Alors — 2 liens différents reçus
    expect(jetonPremier.length).toBeGreaterThan(0);
    expect(jetonSecond.length).toBeGreaterThan(0);
    expect(jetonPremier).not.toBe(jetonSecond);

    // Et — en base : un seul jeton subsiste pour le compte (jeton_compte_uq)
    const idCompte = (
      await accesBdd.query<{ id: string }>(
        `SELECT id FROM compte WHERE lower(email) = lower($1)`,
        [IDENTIFIANT],
      )
    ).rows[0]?.id;
    expect(idCompte).toBeDefined();
    const jetonsApresDemandes = await accesBdd.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM jeton_reinitialisation WHERE compte_id = $1`,
      [idCompte],
    );
    expect(jetonsApresDemandes.rows[0]?.n).toBe(1);

    // Quand — essai des deux liens à 10h10 (aucun expiré : âges 10 et 5 < 30)
    avancerHorloge(instantEssais);
    const agePremier =
      (instantEssais.getTime() - instantPremier.getTime()) / MINUTE_MS;
    const ageSecond =
      (instantEssais.getTime() - instantSecond.getTime()) / MINUTE_MS;
    expect(agePremier).toBe(DECALAGE_ESSAIS_MINUTES);
    expect(ageSecond).toBe(
      DECALAGE_ESSAIS_MINUTES - DECALAGE_SECOND_LIEN_MINUTES,
    );
    expect(agePremier).toBeLessThan(dureeLienMinutes);
    expect(ageSecond).toBeLessThan(dureeLienMinutes);

    // Premier lien (remplacé) + Volcan-2028 → refusé
    const reinitPremier = await confirmerReinit(jetonPremier, MDP_PREMIER_LIEN);
    expect(reinitPremier.statut).toBe(400);

    // Second lien (dernier émis) + Lagon-2027 → accepté
    const reinitSecond = await confirmerReinit(jetonSecond, MDP_SECOND_LIEN);
    expect(reinitSecond.statut).toBeGreaterThanOrEqual(200);
    expect(reinitSecond.statut).toBeLessThan(300);

    // Et — connexion Volcan-2028 refusée ; Lagon-2027 acceptée
    const connexionVolcan = await tenterConnexion(MDP_PREMIER_LIEN);
    expect(connexionVolcan.acceptee).toBe(false);

    const connexionLagon = await tenterConnexion(MDP_SECOND_LIEN);
    expect(connexionLagon.acceptee).toBe(true);
  });
});
