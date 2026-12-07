/**
 * CASE-AUTH-67 — Nouvelle inscription avec l'identifiant d'un compte supprimé
 * (SPEC-AUTH-10 cas limite 3, REQ-019, ADR-004, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + clients A/B ;
 * horloge injectée ; suppression SRV-SVC-014 ; inscription SRV-SVC-005 ;
 * réinit SRV-SVC-008 ; lien/session de l'ancien compte invalides.
 * Hors portée : AUTH-45/04/01–08/48/77.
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

const MINUTE_MS = 60_000;

/** Horloges CASE (La Réunion). */
const INSTANT_CREATION_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_CREATION_UTC = "2027-01-15T06:00:00.000Z";
const INSTANT_CONNEXION_AB_ISO = "2027-01-20T09:55:00.000+04:00";
const INSTANT_ECHECS_ISO = "2027-01-20T09:57:00.000+04:00";
const INSTANT_LIEN_ISO = "2027-01-20T09:58:00.000+04:00";
const INSTANT_SUPPRESSION_ISO = "2027-01-20T10:00:00.000+04:00";
const INSTANT_REINSCRIPTION_ISO = "2027-01-20T10:10:00.000+04:00";
const INSTANT_REINSCRIPTION_UTC = "2027-01-20T06:10:00.000Z";
const INSTANT_ESSAIS_ISO = "2027-01-20T10:11:00.000+04:00";

/** Valeurs attendues des paramètres (relus, jamais écrits — ADR-011 §20). */
const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;
const DUREE_LIEN_ATTENDUE = 30;

/** Données CASE-AUTH-67. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_ANCIEN = "Sentier-2026";
const MDP_NOUVEAU = "Lagon-2027";
const MDP_ERRONE = "Mauvais-2026";
const MDP_VIA_ANCIEN_LIEN = "Volcan-2028";

const ANCIEN_PROFIL = Object.freeze({
  age: 43,
  poids: 71.9,
  taille: 178.4,
  vma: 17.3,
} as const);

const CLASSEMENT_ANCIEN = Object.freeze(["peche", "trail"] as const);
const CLASSEMENT_NOUVEAU = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";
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
] as const);

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  comptesAvecIdentifiant: 1,
  donneesFormeEtConsentement: 0,
  ageLienMinutes: 13,
  /** Accès accordés avec les anciens éléments : 0 sur 3 essais. */
  accesAnciensElements: 0,
  essaisAnciensElements: 3,
  connexionNouveauMdp: "acceptee",
} as const);

type ClientTest = ReturnType<typeof creerClientTest>;

type MessageCourriel = {
  destinataire?: string;
  to?: string | { address?: string };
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

function nombre(valeur: unknown): number | null {
  if (valeur === null || valeur === undefined) {
    return null;
  }
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : null;
  }
  return null;
}

function normaliserClassement(valeur: unknown): string[] | undefined {
  if (valeur === null || valeur === undefined) {
    return undefined;
  }
  let brut: unknown = valeur;
  if (typeof valeur === "string") {
    try {
      brut = JSON.parse(valeur) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(brut)) {
    return undefined;
  }
  return brut.map((element) => {
    if (typeof element === "string") {
      return element === "pêche" ? "peche" : element;
    }
    return String(element);
  });
}

function formaterDateJour(valeur: unknown): string {
  if (valeur instanceof Date) {
    return valeur.toISOString().slice(0, 10);
  }
  if (typeof valeur === "string" && valeur.length >= 10) {
    const ms = Date.parse(valeur);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString().slice(0, 10);
    }
    return valeur.slice(0, 10);
  }
  return "";
}

function instantMs(valeur: unknown): number | undefined {
  if (valeur instanceof Date) {
    const ms = valeur.getTime();
    return Number.isNaN(ms) ? undefined : ms;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const ms = Date.parse(valeur);
    return Number.isNaN(ms) ? undefined : ms;
  }
  return undefined;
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
      const n = extraireNombre(await lecteur.call(serviceParametres, cle));
      if (Number.isFinite(n)) {
        return n;
      }
    }
  }
  for (const cle of cles) {
    const resultat = await accesBdd.query(
      `SELECT valeur FROM parametre WHERE cle = $1 LIMIT 1`,
      [cle],
    );
    const n = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(n)) {
      return n;
    }
  }
  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown; texteBrut: string }> {
  const reponse = await client.fetch(chemin, { method: "GET" });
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

function reponseContientAnciennesDonnees(
  texteBrut: string,
  corps: unknown,
): boolean {
  const corpus = `${texteBrut}\n${JSON.stringify(corps ?? "")}`;
  for (const temoin of [
    String(ANCIEN_PROFIL.poids),
    String(ANCIEN_PROFIL.taille),
    String(ANCIEN_PROFIL.vma),
    String(ANCIEN_PROFIL.age),
  ]) {
    if (corpus.includes(temoin) || corpus.includes(temoin.replace(".", ","))) {
      return true;
    }
  }
  return false;
}

async function compterComptesIdentifiant(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  return Number(resultat.rows[0]?.total ?? 0);
}

async function lireNouveauCompteEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<{
  dateInscription: string;
  dateAcceptationCgu: string;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
  classement: string[] | undefined;
  datesConsentement: number;
}> {
  const resultat = await accesBdd.query(
    `SELECT
       c.inscrit_le,
       c.cgu_acceptees_le,
       p.age,
       p.poids,
       p.taille,
       p.vma,
       COALESCE(
         (
           SELECT json_agg(cs.code_sport ORDER BY cs.rang ASC)
           FROM classement_sport cs
           WHERE cs.compte_id = c.id
         ),
         '[]'::json
       ) AS classement_sports
     FROM compte c
     LEFT JOIN profil_forme p ON p.compte_id = c.id
     WHERE lower(c.email) = lower($1)
     LIMIT 1`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  if (!ligne) {
    throw new Error(`nouveau compte introuvable : ${identifiant}`);
  }

  const hist = await accesBdd.query(
    `SELECT COALESCE(
       SUM(
         (CASE WHEN h.recueilli_le IS NOT NULL THEN 1 ELSE 0 END) +
         (CASE WHEN h.retire_le IS NOT NULL THEN 1 ELSE 0 END)
       ),
       0
     )::int AS total
     FROM consentement h
     JOIN compte c ON c.id = h.compte_id
     WHERE lower(c.email) = lower($1)`,
    [identifiant],
  );
  const datesConsentement = Number(hist.rows[0]?.total ?? 0);

  return {
    dateInscription: formaterDateJour(ligne.inscrit_le),
    dateAcceptationCgu: formaterDateJour(ligne.cgu_acceptees_le),
    age: nombre(ligne.age),
    poids: nombre(ligne.poids),
    taille: nombre(ligne.taille),
    vma: nombre(ligne.vma),
    classement: normaliserClassement(ligne.classement_sports),
    datesConsentement,
  };
}

/**
 * Cherche les décimales de l'ancien profil dans toutes les tables.
 */
async function compterAnciennesDecimales(accesBdd: AccesBdd): Promise<number> {
  const temoins = [
    ANCIEN_PROFIL.poids,
    ANCIEN_PROFIL.taille,
    ANCIEN_PROFIL.vma,
  ] as const;
  const colonnes = await accesBdd.query(
    `SELECT table_name, column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       -- Tables d'une extension (PostGIS : spatial_ref_sys…) : catalogue
       -- technique installé avec la base, sans donnée de l'application.
       AND table_name NOT IN (
         SELECT c.relname
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_depend d ON d.objid = c.oid AND d.deptype = 'e'
         WHERE n.nspname = 'public'
       )
       AND data_type IN (
         'text', 'character varying', 'character', 'json', 'jsonb',
         'numeric', 'double precision', 'real', 'decimal'
       )
     ORDER BY table_name, column_name`,
  );

  let occurrences = 0;
  for (const colonne of colonnes.rows) {
    const table = String(colonne.table_name);
    const champ = String(colonne.column_name);
    const type = String(colonne.data_type);
    for (const temoin of temoins) {
      try {
        const resultat =
          type === "numeric" ||
          type === "double precision" ||
          type === "real" ||
          type === "decimal"
            ? await accesBdd.query(
                `SELECT COUNT(*)::int AS total
                 FROM "${table}"
                 WHERE CAST("${champ}" AS double precision) = $1`,
                [temoin],
              )
            : await accesBdd.query(
                `SELECT COUNT(*)::int AS total
                 FROM "${table}"
                 WHERE CAST("${champ}" AS text) LIKE $1
                    OR CAST("${champ}" AS text) LIKE $2`,
                [`%${temoin}%`, `%${String(temoin).replace(".", ",")}%`],
              );
        occurrences += Number(resultat.rows[0]?.total ?? 0);
      } catch {
        // colonne non interrogeable
      }
    }
  }
  return occurrences;
}

describe("CASE-AUTH-67 — réinscription sans donnée de l'ancien compte", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let transportCourriel: TransportCourrielTest;
  let serviceParametres: ServiceParametresTest | undefined;

  function avancerHorloge(versIso: string): void {
    instantCourant = new Date(versIso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_CREATION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_CREATION_UTC);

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
    avancerHorloge(INSTANT_CREATION_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_67_reinscription_sans_donnee_de_l_ancien_compte", async () => {
    // Étant donné — seuil / durées lus dans les paramètres (ADR-011 §20)
    const seuil = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    const dureeBlocage = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_BLOCAGE,
    );
    const dureeLien = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_LIEN,
    );
    expect(seuil).toBe(SEUIL_ECHECS_ATTENDU);
    expect(dureeBlocage).toBe(DUREE_BLOCAGE_ATTENDUE);
    expect(dureeLien).toBe(DUREE_LIEN_ATTENDUE);

    // 4 échecs = seuil − 1 (compteur non reporté au nouveau compte)
    const echecsAvantSuppression = seuil - 1;
    expect(echecsAvantSuppression).toBe(4);

    // Et — ancien compte créé le 15/01/2027 avec consentement
    avancerHorloge(INSTANT_CREATION_ISO);
    const clientA = creerClientTest(adresse);
    const inscriptionAncienne = await postJson(clientA, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_ANCIEN,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT_ANCIEN,
    });
    expect(inscriptionAncienne.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionAncienne.statut).toBeLessThan(300);

    const profilAncien = await putJson(clientA, CHEMIN_PROFIL, {
      ...ANCIEN_PROFIL,
    });
    expect(profilAncien.statut).toBeGreaterThanOrEqual(200);
    expect(profilAncien.statut).toBeLessThan(300);

    // Et Julien connecté sur A et B le 20/01 à 9h55
    avancerHorloge(INSTANT_CONNEXION_AB_ISO);
    const clientB = creerClientTest(adresse);
    const connexionB = await postJson(clientB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_ANCIEN,
    });
    expect(connexionB.statut).toBeGreaterThanOrEqual(200);
    expect(connexionB.statut).toBeLessThan(300);
    expect(estConnecte((await getJson(clientA, CHEMIN_SESSION)).corps)).toBe(
      true,
    );
    expect(estConnecte((await getJson(clientB, CHEMIN_SESSION)).corps)).toBe(
      true,
    );

    // Et 4 connexions échouées à 9h57 (seuil lu − 1)
    avancerHorloge(INSTANT_ECHECS_ISO);
    const clientEchecs = creerClientTest(adresse);
    for (let i = 0; i < echecsAvantSuppression; i += 1) {
      const echec = await postJson(clientEchecs, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_ERRONE,
      });
      expect(
        echec.statut < 200 || echec.statut >= 300 || !estConnecte(echec.corps),
      ).toBe(true);
    }

    // Et lien de réinitialisation demandé à 9h58, non utilisé
    avancerHorloge(INSTANT_LIEN_ISO);
    const demandeLien = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT,
      {
        identifiant: IDENTIFIANT,
      },
    );
    expect(demandeLien.statut).toBeGreaterThanOrEqual(200);
    expect(demandeLien.statut).toBeLessThan(300);
    if (transportCourriel.attendreEnvoi) {
      await transportCourriel.attendreEnvoi();
    } else if (transportCourriel.synchroniser) {
      await transportCourriel.synchroniser();
    }
    expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);
    const jetonAncien = extraireJetonReinitialisation(
      transportCourriel.messages[transportCourriel.messages.length - 1]!,
    );
    expect(jetonAncien.length).toBeGreaterThan(0);

    // Quand — suppression depuis A à 10h00
    avancerHorloge(INSTANT_SUPPRESSION_ISO);
    expect(estConnecte((await getJson(clientA, CHEMIN_SESSION)).corps)).toBe(
      true,
    );
    const suppression = await postJson(clientA, CHEMIN_SUPPRESSION, {
      motDePasse: MDP_ANCIEN,
    });
    expect(suppression.statut).toBeGreaterThanOrEqual(200);
    expect(suppression.statut).toBeLessThan(300);

    // Et nouvelle inscription à 10h10 : même identifiant, Lagon-2027,
    // consentement refusé, classement trail → pêche
    avancerHorloge(INSTANT_REINSCRIPTION_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_REINSCRIPTION_UTC);
    const clientNouveau = creerClientTest(adresse);
    const reinscription = await postJson(clientNouveau, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_NOUVEAU,
      attestationAge: true,
      acceptationCgu: true,
      consentement: false,
      classementSports: CLASSEMENT_NOUVEAU,
    });

    // Alors — inscription acceptée
    expect(reinscription.statut).toBeGreaterThanOrEqual(200);
    expect(reinscription.statut).toBeLessThan(300);
    expect(await compterComptesIdentifiant(accesBdd, IDENTIFIANT)).toBe(
      RESULTAT_ATTENDU.comptesAvecIdentifiant,
    );

    const nouveau = await lireNouveauCompteEnBase(accesBdd, IDENTIFIANT);
    // Dates d'inscription et CGU = 20/01/2027
    expect(nouveau.dateInscription).toBe("2027-01-20");
    expect(nouveau.dateAcceptationCgu).toBe("2027-01-20");
    expect(instantMs(INSTANT_REINSCRIPTION_UTC)).toBe(
      Date.parse(INSTANT_REINSCRIPTION_UTC),
    );

    // Pas de donnée de forme ni date de consentement
    const formeOuConsentement = [
      nouveau.age,
      nouveau.poids,
      nouveau.taille,
      nouveau.vma,
    ].filter((v) => v !== null && v !== undefined).length;
    expect(formeOuConsentement + nouveau.datesConsentement).toBe(
      RESULTAT_ATTENDU.donneesFormeEtConsentement,
    );
    expect(nouveau.age).toBeNull();
    expect(nouveau.poids).toBeNull();
    expect(nouveau.taille).toBeNull();
    expect(nouveau.vma).toBeNull();
    expect(nouveau.datesConsentement).toBe(0);

    // Classement 1. trail, 2. pêche
    expect(nouveau.classement).toEqual([...CLASSEMENT_NOUVEAU]);

    // Anciennes décimales absentes de la base
    expect(await compterAnciennesDecimales(accesBdd)).toBe(0);

    // ——— Essais à 10h11 ———
    avancerHorloge(INSTANT_ESSAIS_ISO);
    const ageLienMinutes =
      (new Date(INSTANT_ESSAIS_ISO).getTime() -
        new Date(INSTANT_LIEN_ISO).getTime()) /
      MINUTE_MS;
    expect(ageLienMinutes).toBe(RESULTAT_ATTENDU.ageLienMinutes);
    expect(ageLienMinutes).toBeLessThan(dureeLien);

    let accesAnciensRefuses = 0;

    // Quand B demande le profil avec l'ancienne session
    const profilB = await getJson(clientB, CHEMIN_PROFIL);
    const sessionBApres = await getJson(clientB, CHEMIN_SESSION);
    const accesBRefuse =
      profilB.statut < 200 ||
      profilB.statut >= 300 ||
      !estConnecte(sessionBApres.corps);
    expect(accesBRefuse).toBe(true);
    expect(
      reponseContientAnciennesDonnees(profilB.texteBrut, profilB.corps),
    ).toBe(false);
    accesAnciensRefuses += 1;

    // Quand l'ancien lien est utilisé pour Volcan-2028
    const reinitAncien = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton: jetonAncien,
        motDePasse: MDP_VIA_ANCIEN_LIEN,
        nouveauMotDePasse: MDP_VIA_ANCIEN_LIEN,
      },
    );
    expect(reinitAncien.statut < 200 || reinitAncien.statut >= 300).toBe(true);
    accesAnciensRefuses += 1;

    // Quand connexion avec l'ancien mot de passe Sentier-2026
    const connexionAncienMdp = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      { identifiant: IDENTIFIANT, motDePasse: MDP_ANCIEN },
    );
    expect(
      connexionAncienMdp.statut < 200 ||
        connexionAncienMdp.statut >= 300 ||
        !estConnecte(connexionAncienMdp.corps),
    ).toBe(true);
    accesAnciensRefuses += 1;
    // Ancienne session, ancien lien et ancien mot de passe : 0 accès sur 3
    expect(accesAnciensRefuses).toBe(RESULTAT_ATTENDU.essaisAnciensElements);
    expect(RESULTAT_ATTENDU.essaisAnciensElements - accesAnciensRefuses).toBe(
      RESULTAT_ATTENDU.accesAnciensElements,
    );

    // Quand connexion avec Lagon-2027
    const connexionNouveau = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      { identifiant: IDENTIFIANT, motDePasse: MDP_NOUVEAU },
    );
    expect(connexionNouveau.statut).toBeGreaterThanOrEqual(200);
    expect(connexionNouveau.statut).toBeLessThan(300);
    expect(estConnecte(connexionNouveau.corps)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionNouveauMdp).toBe("acceptee");
  });
});
