/**
 * CASE-AUTH-26 — Message neutre à chaque refus, jusqu'au blocage
 * (SPEC-AUTH-04 AC-7, REQ-114, ADR-004 hachage factice, ADR-011 point 20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : seuil/durée lus ; horloge fixe ; 15 refus
 * comparés (code + corps + en-têtes stables) ; espion hacheur pour l'inconnu
 * (sans mesure de durée). Hors CASE-AUTH-10 (une tentative par cause).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { HacheurMotDePasse } from "../../../src/types/password-hasher.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Horloge injectée fixe — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;

/** Données CASE-AUTH-26. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Mafate-2025";
const IDENTIFIANT_INCONNU = "inconnu@exemple.re";
const MDP_ERRONE = "Mauvais-2026";
const MDP_INSCRIPTION_FINALE = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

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

/** En-têtes qui varient à chaque réponse (exclus de la comparaison). */
const ENTETES_VARIABLES = Object.freeze(
  new Set([
    "date",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
  ]),
);

/** Résultat attendu. */
const RESULTAT_ATTENDU = Object.freeze({
  refusJulien: 7,
  totalRefus: 15,
  reponsesDifferentes: 1,
  hachagesInconnu: 7,
  comptesInconnuAvant: 0,
});

type ClientTest = ReturnType<typeof creerClientTest>;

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
  const message = (corps as Record<string, unknown>).message;
  return typeof message === "string" ? message : "";
}

function normaliserEntetes(reponse: Response): Map<string, string> {
  const entetes = new Map<string, string>();
  reponse.headers.forEach((valeur, cle) => {
    const cleNorm = cle.toLowerCase();
    if (ENTETES_VARIABLES.has(cleNorm)) {
      return;
    }
    entetes.set(cleNorm, valeur);
  });
  return entetes;
}

function entetesIdentiques(
  a: Map<string, string>,
  b: Map<string, string>,
): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [cle, valeur] of a) {
    if (b.get(cle) !== valeur) {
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

async function compterComptes(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total ?? 0);
}

/**
 * Enveloppe le hacheur (SRV-TYP-010 / SRV-LIB-022) pour compter tout calcul
 * de hachage / vérification (parade anti-énumération par le temps, ADR-011 §20).
 */
function espionnerHacheur(hacheur: HacheurMotDePasse): {
  hacheur: HacheurMotDePasse;
  compteurAppels: { valeur: number };
} {
  const compteurAppels = { valeur: 0 };
  const enregistre = hacheur as unknown as Record<string, unknown>;
  const proxy: Record<string, unknown> = { ...enregistre };

  for (const nom of Object.keys(enregistre)) {
    const original = enregistre[nom];
    if (typeof original === "function") {
      proxy[nom] = vi.fn((...args: unknown[]) => {
        compteurAppels.valeur += 1;
        return Promise.resolve(
          (original as (...a: unknown[]) => unknown).apply(hacheur, args),
        );
      });
    }
  }

  return { hacheur: proxy as unknown as HacheurMotDePasse, compteurAppels };
}

describe("CASE-AUTH-26 — message neutre à chaque refus jusqu'au blocage", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;
  let compteurHachages: { valeur: number };

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependancesBrutes = creerDependancesTest({
      horloge,
    }) as unknown as Record<string, unknown>;
    accesBdd = dependancesBrutes.accesBdd as AccesBdd;
    serviceParametres = dependancesBrutes.serviceParametres as
      ServiceParametresTest | undefined;

    const hacheurOriginal = (dependancesBrutes.hacheurMotDePasse ??
      dependancesBrutes.passwordHasher ??
      dependancesBrutes.hacheur) as HacheurMotDePasse;
    const espion = espionnerHacheur(hacheurOriginal);
    compteurHachages = espion.compteurAppels;
    dependancesBrutes.hacheurMotDePasse = espion.hacheur;
    dependancesBrutes.passwordHasher = espion.hacheur;
    dependancesBrutes.hacheur = espion.hacheur;

    const application = creerApplication(
      dependancesBrutes as unknown as Parameters<typeof creerApplication>[0],
    );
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
    compteurHachages.valeur = 0;
  });

  it("test_CASE_AUTH_26_message_neutre_a_chaque_refus", async () => {
    // Étant donné — seuil et durée lus dans les paramètres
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
    expect(seuilEchecs).toBe(SEUIL_ECHECS_ATTENDU);
    expect(dureeBlocageMinutes).toBe(DUREE_BLOCAGE_ATTENDUE);

    const essaisInconnu = seuilEchecs + 2;
    expect(essaisInconnu).toBe(7);

    // Et — compte non bloqué Julien
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    // Et — compte Sarah, puis supprimé avec la fonction de l'application
    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(
      clientSarah,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Session ouverte pour la suppression (inscription peut déjà connecter)
    const sessionSarah = await getJson(clientSarah, CHEMIN_SESSION);
    if (!estConnecte(sessionSarah.corps)) {
      const connexionSarah = await postJson(clientSarah, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_SARAH,
        motDePasse: MDP_SARAH,
      });
      expect(connexionSarah.statut).toBeGreaterThanOrEqual(200);
      expect(connexionSarah.statut).toBeLessThan(300);
    }

    const suppression = await postJson(clientSarah, CHEMIN_SUPPRESSION, {
      motDePasse: MDP_SARAH,
    });
    expect(suppression.statut).toBeGreaterThanOrEqual(200);
    expect(suppression.statut).toBeLessThan(300);
    expect(await compterComptes(accesBdd, IDENTIFIANT_SARAH)).toBe(0);

    // Et — aucun compte inconnu@exemple.re
    expect(await compterComptes(accesBdd, IDENTIFIANT_INCONNU)).toBe(
      RESULTAT_ATTENDU.comptesInconnuAvant,
    );

    const refus: ReponseHttp[] = [];

    // Quand — 5 connexions de Julien échouent avec Mauvais-2026
    for (let i = 0; i < seuilEchecs; i += 1) {
      refus.push(
        await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
          identifiant: IDENTIFIANT_JULIEN,
          motDePasse: MDP_ERRONE,
        }),
      );
    }

    // Et — Julien essaie Sentier-2026, puis Mauvais-2026, pendant le blocage
    refus.push(
      await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_JULIEN,
        motDePasse: MDP_JULIEN,
      }),
    );
    refus.push(
      await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_JULIEN,
        motDePasse: MDP_ERRONE,
      }),
    );
    expect(refus.length).toBe(RESULTAT_ATTENDU.refusJulien);

    // Et — 7 connexions avec inconnu@exemple.re (espion hachage)
    const hachagesAvantInconnu = compteurHachages.valeur;
    for (let i = 0; i < essaisInconnu; i += 1) {
      const avant = compteurHachages.valeur;
      refus.push(
        await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
          identifiant: IDENTIFIANT_INCONNU,
          motDePasse: MDP_ERRONE,
        }),
      );
      // Un hachage calculé à chaque essai (factice si identifiant inconnu)
      expect(compteurHachages.valeur).toBeGreaterThan(avant);
    }
    expect(
      compteurHachages.valeur - hachagesAvantInconnu,
    ).toBeGreaterThanOrEqual(RESULTAT_ATTENDU.hachagesInconnu);

    // Et — connexion avec les anciens identifiants de Sarah
    refus.push(
      await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_SARAH,
        motDePasse: MDP_SARAH,
      }),
    );

    // Alors — 15 connexions refusées avec le même message neutre
    expect(refus).toHaveLength(RESULTAT_ATTENDU.totalRefus);

    const reference = refus[0]!;
    expect(reference.statut).toBeGreaterThanOrEqual(400);
    expect(lireMessage(reference.corps).length).toBeGreaterThan(0);

    const signatures = new Set(
      refus.map(
        (r) =>
          `${r.statut}|${r.texteBrut}|${[...r.entetes.entries()].sort().join(";")}`,
      ),
    );
    expect(signatures.size).toBe(RESULTAT_ATTENDU.reponsesDifferentes);

    for (let i = 1; i < refus.length; i += 1) {
      const autre = refus[i]!;
      expect(autre.statut).toBe(reference.statut);
      expect(autre.texteBrut).toBe(reference.texteBrut);
      expect(autre.corps).toEqual(reference.corps);
      expect(entetesIdentiques(reference.entetes, autre.entetes)).toBe(true);
    }

    // Les essais n'ont créé aucun compte pour l'inconnu
    expect(await compterComptes(accesBdd, IDENTIFIANT_INCONNU)).toBe(
      RESULTAT_ATTENDU.comptesInconnuAvant,
    );

    // Quand — inscription avec inconnu@exemple.re / Lagon-2027
    const inscriptionInconnu = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_INCONNU, MDP_INSCRIPTION_FINALE),
    );
    expect(inscriptionInconnu.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionInconnu.statut).toBeLessThan(300);

    // Alors — connexion acceptée sur un autre appareil (aucun compteur tenu
    // pour l'identifiant inconnu : 7 essais antérieurs n'ont pas bloqué)
    const autreAppareil = creerClientTest(adresse);
    const connexionFinale = await postJson(autreAppareil, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_INCONNU,
      motDePasse: MDP_INSCRIPTION_FINALE,
    });
    expect(connexionFinale.statut).toBeGreaterThanOrEqual(200);
    expect(connexionFinale.statut).toBeLessThan(300);
    const sessionFinale = await getJson(autreAppareil, CHEMIN_SESSION);
    expect(estConnecte(sessionFinale.corps)).toBe(true);
  });
});
