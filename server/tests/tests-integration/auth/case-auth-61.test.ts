/**
 * CASE-AUTH-61 — Changement de mot de passe refusé pendant un blocage
 * (SPEC-AUTH-11 AC-6, REQ-114 ; décision d'équipe ; ADR-004, ADR-011 §20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + clients par appareil ;
 * seuil/durée/lien lus dans les paramètres ; horloge injectée ;
 * `PUT /api/moi/mot-de-passe` (SRV-CTL-003 / SRV-SVC-009 / SRV-SVC-006) ;
 * réinitialisation Nadia (SRV-SVC-008) ; message neutre d'action sensible ≠ connexion.
 * Hors portée : AUTH-56/59/60/53, durée des réponses (P-17), formulation/codes exacts.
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

/** Horloge injectée au départ — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_DEPART_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_DEPART_UTC = "2027-01-15T06:00:00.000Z";
const MINUTE_MS = 60_000;

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;
const DUREE_LIEN_ATTENDUE = 30;

const DECALAGE_PENDANT_BLOCAGE = 1;
const DECALAGE_FIN_BLOCAGE = 15;
const DECALAGE_REINIT_NADIA = 3;
const DECALAGE_CHANGEMENT_NADIA = 4;

/** Données CASE-AUTH-61. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);
const NADIA = Object.freeze({
  identifiant: "nadia@exemple.re",
  motDePasse: "Volcan-2028",
} as const);
const MDP_ERRONE = "Mauvais-2026";
const MDP_NADIA_REINIT = "Cilaos-2029";
const MDP_NOUVEAU = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/**
 * Routes : SRV-CTL-001 (auth), SRV-CTL-003 (moi) —
 * `signature-server-controllers.md`.
 */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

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

const ENTETES_VARIABLES = Object.freeze(
  new Set([
    "date",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
  ]),
);

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  reponsesDifferentesTroisRefus: 1,
  messagesDistincts: 2,
} as const);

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

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
  entetes: Map<string, string>;
};

type EmpreinteCompte = {
  id: string;
  identifiant: string;
  hashMotDePasse: string;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function corpsInscription(identifiant: string, motDePasse: string) {
  return gelerProfond({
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
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

function lireMessage(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return typeof corps === "string" ? corps : "";
  }
  const enregistre = corps as Record<string, unknown>;
  const message = enregistre.message ?? enregistre.erreur ?? enregistre.error;
  return typeof message === "string" ? message : "";
}

/**
 * Masque la valeur des cookies renvoyés : Julien et Sarah ont chacun leur
 * session, dont l'identifiant diffère sans rien dire de l'issue du refus.
 * Le nom et les attributs du cookie restent comparés.
 */
function masquerValeursCookies(valeur: string): string {
  return valeur.replace(/(^|,\s*)([^=;,\s]+)=[^;]*/gu, "$1$2=<masque>");
}

function normaliserEntetes(reponse: Response): Map<string, string> {
  const entetes = new Map<string, string>();
  reponse.headers.forEach((valeur, cle) => {
    const cleNorm = cle.toLowerCase();
    if (ENTETES_VARIABLES.has(cleNorm)) {
      return;
    }
    entetes.set(
      cleNorm,
      cleNorm === "set-cookie" ? masquerValeursCookies(valeur) : valeur,
    );
  });
  return entetes;
}

function reponsesIdentiques(a: ReponseHttp, b: ReponseHttp): boolean {
  if (a.statut !== b.statut) {
    return false;
  }
  if (a.texteBrut !== b.texteBrut) {
    return false;
  }
  if (a.entetes.size !== b.entetes.size) {
    return false;
  }
  for (const [cle, valeur] of a.entetes) {
    if (b.entetes.get(cle) !== valeur) {
      return false;
    }
  }
  return true;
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

async function requeteJsonComplet(
  client: ClientTest,
  method: string,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  const reponse = await client.fetch(chemin, {
    method,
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
  return {
    statut: reponse.status,
    corps: parse,
    texteBrut,
    entetes: normaliserEntetes(reponse),
  };
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const complet = await requeteJsonComplet(client, "POST", chemin, corps);
  return { statut: complet.statut, corps: complet.corps };
}

async function putJsonComplet(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseHttp> {
  return requeteJsonComplet(client, "PUT", chemin, corps);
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

async function lireEmpreinteCompte(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EmpreinteCompte> {
  const resultat = await accesBdd.query(
    `SELECT
       id,
       email,
       mot_de_passe_empreinte
     FROM compte
     WHERE lower(email) = lower($1)
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`compte introuvable : ${identifiant}`);
  }
  const hashMotDePasse =
    typeof ligne.mot_de_passe_empreinte === "string"
      ? ligne.mot_de_passe_empreinte
      : "";
  return gelerProfond({
    id: String(ligne.id),
    identifiant: String(ligne.email),
    hashMotDePasse,
  });
}

describe("CASE-AUTH-61 — changement refusé pendant un blocage", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_DEPART_UTC);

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
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  async function provoquerEchecs(
    identifiant: string,
    nombre: number,
  ): Promise<void> {
    const clientEchecs = creerClientTest(adresse);
    for (let i = 0; i < nombre; i += 1) {
      const echec = await postJson(clientEchecs, CHEMIN_CONNEXION, {
        identifiant,
        motDePasse: MDP_ERRONE,
      });
      expect(
        echec.statut < 200 || echec.statut >= 300 || !estConnecte(echec.corps),
      ).toBe(true);
    }
  }

  async function inscrireEtOuvrirSession(compte: {
    identifiant: string;
    motDePasse: string;
  }): Promise<ClientTest> {
    const client = creerClientTest(adresse);
    const inscription = await postJson(
      client,
      CHEMIN_INSCRIPTION,
      corpsInscription(compte.identifiant, compte.motDePasse),
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);
    const session = await getJson(client, CHEMIN_SESSION);
    if (!estConnecte(session.corps)) {
      const connexion = await postJson(client, CHEMIN_CONNEXION, {
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      });
      expect(connexion.statut).toBeGreaterThanOrEqual(200);
      expect(connexion.statut).toBeLessThan(300);
    }
    expect(estConnecte((await getJson(client, CHEMIN_SESSION)).corps)).toBe(
      true,
    );
    return client;
  }

  async function connexionAcceptee(
    identifiant: string,
    motDePasse: string,
  ): Promise<boolean> {
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return estConnecte(session.corps);
    }
    return false;
  }

  it("test_CASE_AUTH_61_changement_refuse_pendant_blocage", async () => {
    expect(MDP_NOUVEAU.length).toBe(10);
    expect(MDP_NADIA_REINIT.length).toBe(11);

    // Étant donné — seuil, durée de blocage et validité du lien lus
    // dans les paramètres (ADR-011 §20 : jamais écrits par le test)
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

    const instantDepart = new Date(INSTANT_DEPART_ISO);
    const instantPendant = new Date(
      instantDepart.getTime() + DECALAGE_PENDANT_BLOCAGE * MINUTE_MS,
    );
    const instantFinBlocage = new Date(
      instantDepart.getTime() + dureeBlocageMinutes * MINUTE_MS,
    );
    expect(instantFinBlocage.getTime()).toBe(
      instantDepart.getTime() + DECALAGE_FIN_BLOCAGE * MINUTE_MS,
    );

    // Et Julien, Sarah et Nadia connectés, sans échec
    avancerHorloge(instantDepart);
    const clientJulien = await inscrireEtOuvrirSession(JULIEN);
    const clientSarah = await inscrireEtOuvrirSession(SARAH);
    const clientNadia = await inscrireEtOuvrirSession(NADIA);

    const hashJulienAvant = (
      await lireEmpreinteCompte(accesBdd, JULIEN.identifiant)
    ).hashMotDePasse;
    const hashSarahAvant = (
      await lireEmpreinteCompte(accesBdd, SARAH.identifiant)
    ).hashMotDePasse;

    // Et Julien et Nadia bloqués à 10h00 (5 connexions sur un autre appareil)
    await provoquerEchecs(JULIEN.identifiant, seuilEchecs);
    await provoquerEchecs(NADIA.identifiant, seuilEchecs);
    // Sarah non bloquée

    // Message d'une connexion refusée (pour comparaison — ≠ action sensible)
    const refusConnexion = await requeteJsonComplet(
      creerClientTest(adresse),
      "POST",
      CHEMIN_CONNEXION,
      { identifiant: JULIEN.identifiant, motDePasse: MDP_ERRONE },
    );
    const messageConnexion = lireMessage(refusConnexion.corps);
    expect(messageConnexion.length).toBeGreaterThan(0);

    // ——— Pendant le blocage (10h01) ———
    avancerHorloge(instantPendant);

    // Sessions encore ouvertes (ouvertes avant les échecs — revue CASE)
    expect(
      estConnecte((await getJson(clientJulien, CHEMIN_SESSION)).corps),
    ).toBe(true);
    expect(
      estConnecte((await getJson(clientSarah, CHEMIN_SESSION)).corps),
    ).toBe(true);
    expect(
      estConnecte((await getJson(clientNadia, CHEMIN_SESSION)).corps),
    ).toBe(true);

    // Julien : bon mot de passe actuel
    const refusJulienBon = await putJsonComplet(
      clientJulien,
      CHEMIN_MOT_DE_PASSE,
      {
        motDePasseActuel: JULIEN.motDePasse,
        nouveauMotDePasse: MDP_NOUVEAU,
      },
    );
    expect(refusJulienBon.statut < 200 || refusJulienBon.statut >= 300).toBe(
      true,
    );
    expect(
      (await lireEmpreinteCompte(accesBdd, JULIEN.identifiant)).hashMotDePasse,
    ).toBe(hashJulienAvant);

    // Julien : Mauvais-2026
    const refusJulienMauvais = await putJsonComplet(
      clientJulien,
      CHEMIN_MOT_DE_PASSE,
      {
        motDePasseActuel: MDP_ERRONE,
        nouveauMotDePasse: MDP_NOUVEAU,
      },
    );
    expect(
      refusJulienMauvais.statut < 200 || refusJulienMauvais.statut >= 300,
    ).toBe(true);
    expect(
      (await lireEmpreinteCompte(accesBdd, JULIEN.identifiant)).hashMotDePasse,
    ).toBe(hashJulienAvant);

    // Sarah (non bloquée) : Mauvais-2026
    const refusSarah = await putJsonComplet(clientSarah, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MDP_ERRONE,
      nouveauMotDePasse: MDP_NOUVEAU,
    });
    expect(refusSarah.statut < 200 || refusSarah.statut >= 300).toBe(true);
    expect(
      (await lireEmpreinteCompte(accesBdd, SARAH.identifiant)).hashMotDePasse,
    ).toBe(hashSarahAvant);

    // Alors — trois refus identiques (statut, contenu, en-têtes stables)
    expect(reponsesIdentiques(refusJulienBon, refusJulienMauvais)).toBe(true);
    expect(reponsesIdentiques(refusJulienBon, refusSarah)).toBe(true);
    expect(RESULTAT_ATTENDU.reponsesDifferentesTroisRefus).toBe(1);

    const messageActionSensible = lireMessage(refusJulienBon.corps);
    expect(messageActionSensible.length).toBeGreaterThan(0);
    expect(messageActionSensible).toBe(lireMessage(refusJulienMauvais.corps));
    expect(messageActionSensible).toBe(lireMessage(refusSarah.corps));

    // Et — message ≠ connexion refusée
    expect(messageActionSensible).not.toBe(messageConnexion);
    expect(RESULTAT_ATTENDU.messagesDistincts).toBe(2);

    // Et — sessions Julien et Sarah toujours ouvertes
    expect(
      estConnecte((await getJson(clientJulien, CHEMIN_SESSION)).corps),
    ).toBe(true);
    expect(
      estConnecte((await getJson(clientSarah, CHEMIN_SESSION)).corps),
    ).toBe(true);

    // ——— Fin normale du blocage (10h15) ———
    avancerHorloge(instantFinBlocage);
    const changementJulien = await putJsonComplet(
      clientJulien,
      CHEMIN_MOT_DE_PASSE,
      {
        motDePasseActuel: JULIEN.motDePasse,
        nouveauMotDePasse: MDP_NOUVEAU,
      },
    );
    expect(changementJulien.statut).toBeGreaterThanOrEqual(200);
    expect(changementJulien.statut).toBeLessThan(300);
    expect(await connexionAcceptee(JULIEN.identifiant, MDP_NOUVEAU)).toBe(true);

    // ——— Levée par réinitialisation (Nadia) : nouveau départ à 10h00 ———
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;

    const seuilEchecsNadia = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    expect(seuilEchecsNadia).toBe(SEUIL_ECHECS_ATTENDU);

    avancerHorloge(instantDepart);
    const clientNadia2 = await inscrireEtOuvrirSession(NADIA);
    await provoquerEchecs(NADIA.identifiant, seuilEchecsNadia);

    const instantReinit = new Date(
      instantDepart.getTime() + DECALAGE_REINIT_NADIA * MINUTE_MS,
    );
    const instantChangementNadia = new Date(
      instantDepart.getTime() + DECALAGE_CHANGEMENT_NADIA * MINUTE_MS,
    );

    // Quand Nadia choisit Cilaos-2029 par réinitialisation à 10h03
    avancerHorloge(instantReinit);
    const demandeReinit = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      { identifiant: NADIA.identifiant },
    );
    expect(demandeReinit.statut).toBeGreaterThanOrEqual(200);
    expect(demandeReinit.statut).toBeLessThan(300);
    if (transportCourriel.attendreEnvoi) {
      await transportCourriel.attendreEnvoi();
    } else if (transportCourriel.synchroniser) {
      await transportCourriel.synchroniser();
    }
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);
    const jeton = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    const confirmation = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton,
        motDePasse: MDP_NADIA_REINIT,
        nouveauMotDePasse: MDP_NADIA_REINIT,
      },
    );
    expect(confirmation.statut).toBeGreaterThanOrEqual(200);
    expect(confirmation.statut).toBeLessThan(300);

    // Session Nadia : se reconnecter avec le nouveau mot de passe si besoin
    const sessionNadia = await getJson(clientNadia2, CHEMIN_SESSION);
    if (!estConnecte(sessionNadia.corps)) {
      const reconnexion = await postJson(clientNadia2, CHEMIN_CONNEXION, {
        identifiant: NADIA.identifiant,
        motDePasse: MDP_NADIA_REINIT,
      });
      expect(reconnexion.statut).toBeGreaterThanOrEqual(200);
      expect(reconnexion.statut).toBeLessThan(300);
    }

    // Et changement à 10h04 avec Cilaos-2029 comme mot de passe actuel
    avancerHorloge(instantChangementNadia);
    expect(instantChangementNadia.getTime()).toBeLessThan(
      instantFinBlocage.getTime(),
    );
    const changementNadia = await putJsonComplet(
      clientNadia2,
      CHEMIN_MOT_DE_PASSE,
      {
        motDePasseActuel: MDP_NADIA_REINIT,
        nouveauMotDePasse: MDP_NOUVEAU,
      },
    );
    expect(changementNadia.statut).toBeGreaterThanOrEqual(200);
    expect(changementNadia.statut).toBeLessThan(300);
    expect(await connexionAcceptee(NADIA.identifiant, MDP_NOUVEAU)).toBe(true);
  });
});
