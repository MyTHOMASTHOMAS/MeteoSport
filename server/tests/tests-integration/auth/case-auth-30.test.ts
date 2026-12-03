/**
 * CASE-AUTH-30 — Retrait du consentement : compte et preuves conservés
 * (SPEC-AUTH-05 AC-4 ; date d'accord d'AC-1 ; REQ-019, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * horloge injectée (accord 15/01/2027, retrait 20/01/2027, Réunion) ;
 * `DELETE /api/moi/consentement` (SRV-CTL-002 / SRV-SVC-012) ; historique
 * consentement (SRV-LIB-010). Effacement des données de forme hors portée
 * (`CASE-AUTH-29`).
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

/**
 * Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4)
 * → 15/01/2027 à 06h00 UTC.
 */
const INSTANT_ACCORD_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_ACCORD_UTC = "2027-01-15T06:00:00.000Z";
const DATE_ACCORD = "2027-01-15";

/** Retrait : 20/01/2027 à 10h00 Réunion → 06h00 UTC. */
const INSTANT_RETRAIT_ISO = "2027-01-20T10:00:00.000+04:00";
const INSTANT_RETRAIT_UTC = "2027-01-20T06:00:00.000Z";
const DATE_RETRAIT = "2027-01-20";

/** Données CASE-AUTH-30. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  vma: 17.3,
} as const);
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);

const CLASSEMENT = Object.freeze(["peche", "trail"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseJson = { statut: number; corps: unknown };

type EvenementConsentement = {
  type: "accord" | "retrait" | "inconnu";
  dateJour: string;
};

async function parseJson(reponse: Response): Promise<ReponseJson> {
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseJson> {
  return parseJson(
    await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseJson> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function deleteJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "DELETE" }));
}

function formaterDateJour(valeur: unknown): string {
  if (valeur instanceof Date) {
    return valeur.toISOString().slice(0, 10);
  }
  if (typeof valeur === "string") {
    const parse = new Date(valeur);
    if (!Number.isNaN(parse.getTime())) {
      return parse.toISOString().slice(0, 10);
    }
    return valeur.slice(0, 10);
  }
  return String(valeur);
}

function normaliserBooleen(valeur: unknown): boolean | undefined {
  if (typeof valeur === "boolean") {
    return valeur;
  }
  if (valeur === "t" || valeur === "true" || valeur === 1 || valeur === "1") {
    return true;
  }
  if (valeur === "f" || valeur === "false" || valeur === 0 || valeur === "0") {
    return false;
  }
  return undefined;
}

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

async function compteExiste(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return (typeof total === "number" ? total : Number(total)) === 1;
}

async function lireAttestationAge(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean | undefined> {
  const resultat = await accesBdd.query(
    `SELECT attestation_15_ans
     FROM compte
     WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  return normaliserBooleen(resultat.rows[0]?.attestation_15_ans);
}

async function lireClassementEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string[] | undefined> {
  const resultat = await accesBdd.query(
    `SELECT code_sport, rang
     FROM classement_sport
     WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))
     ORDER BY rang ASC`,
    [identifiant],
  );
  if (resultat.rows.length === 0) {
    return undefined;
  }
  return resultat.rows.map((ligne) => {
    const code = String(ligne.code_sport);
    return code === "pêche" ? "peche" : code;
  });
}

/**
 * Historique daté du consentement (`consentement`), sans écrire de date en base
 * depuis le test.
 */
async function lireEvenementsConsentement(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EvenementConsentement[]> {
  const resultat = await accesBdd.query(
    `SELECT recueilli_le, retire_le
     FROM consentement
     WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))
     ORDER BY recueilli_le ASC`,
    [identifiant],
  );

  const evenements: EvenementConsentement[] = [];
  for (const ligne of resultat.rows) {
    if (ligne.recueilli_le !== null && ligne.recueilli_le !== undefined) {
      evenements.push({
        type: "accord",
        dateJour: formaterDateJour(ligne.recueilli_le),
      });
    }
    if (ligne.retire_le !== null && ligne.retire_le !== undefined) {
      evenements.push({
        type: "retrait",
        dateJour: formaterDateJour(ligne.retire_le),
      });
    }
  }
  return evenements;
}

function datesAccord(evenements: readonly EvenementConsentement[]): string[] {
  return evenements
    .filter((e) => e.type === "accord")
    .map((e) => e.dateJour);
}

function datesRetrait(evenements: readonly EvenementConsentement[]): string[] {
  return evenements
    .filter((e) => e.type === "retrait")
    .map((e) => e.dateJour);
}

describe("CASE-AUTH-30 — retrait conserve compte et preuves", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;

  function avancerHorloge(versIso: string): void {
    instantCourant = new Date(versIso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_ACCORD_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_ACCORD_UTC);

    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;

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
    avancerHorloge(INSTANT_ACCORD_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_30_retrait_conserve_compte_et_preuves", async () => {
    // Étant donné — Julien et Sarah inscrits le 15/01/2027 à 10h00 (horloge)
    const clientJulienInscription = creerClientTest(adresse);
    const inscriptionJulien = await postJson(
      clientJulienInscription,
      CHEMIN_INSCRIPTION,
      {
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const clientSarahInscription = creerClientTest(adresse);
    const inscriptionSarah = await postJson(
      clientSarahInscription,
      CHEMIN_INSCRIPTION,
      {
        identifiant: SARAH.identifiant,
        motDePasse: SARAH.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // VMA pour Julien seulement (Sarah : aucune donnée de forme)
    const majVma = await putJson(clientJulienInscription, CHEMIN_PROFIL, {
      vma: JULIEN.vma,
    });
    expect(majVma.statut).toBeGreaterThanOrEqual(200);
    expect(majVma.statut).toBeLessThan(300);

    expect(await compterComptes(accesBdd)).toBe(2);

    // Alors — date d'accord = 15/01/2027 pour chaque compte (AC-1, avant retrait)
    for (const identifiant of [JULIEN.identifiant, SARAH.identifiant]) {
      const evenements = await lireEvenementsConsentement(accesBdd, identifiant);
      expect(datesAccord(evenements)).toEqual([DATE_ACCORD]);
      expect(datesRetrait(evenements)).toEqual([]);
    }

    // Préconditions conservées : attestation + classement
    for (const identifiant of [JULIEN.identifiant, SARAH.identifiant]) {
      expect(await lireAttestationAge(accesBdd, identifiant)).toBe(true);
      expect(await lireClassementEnBase(accesBdd, identifiant)).toEqual([
        ...CLASSEMENT,
      ]);
    }

    // Nouvelles sessions avant les retraits (expiration hors effet)
    const clientJulien = creerClientTest(adresse);
    const connexionJulien = await postJson(clientJulien, CHEMIN_CONNEXION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
    });
    expect(connexionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(connexionJulien.statut).toBeLessThan(300);

    const clientSarah = creerClientTest(adresse);
    const connexionSarah = await postJson(clientSarah, CHEMIN_CONNEXION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
    });
    expect(connexionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(connexionSarah.statut).toBeLessThan(300);

    // Quand — retrait le 20/01/2027 à 10h00 (horloge avancée, pas d'écriture manuelle)
    avancerHorloge(INSTANT_RETRAIT_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_RETRAIT_UTC);

    const retraitJulien = await deleteJson(clientJulien, CHEMIN_CONSENTEMENT);
    expect(retraitJulien.statut).toBeGreaterThanOrEqual(200);
    expect(retraitJulien.statut).toBeLessThan(300);

    const retraitSarah = await deleteJson(clientSarah, CHEMIN_CONSENTEMENT);
    expect(retraitSarah.statut).toBeGreaterThanOrEqual(200);
    expect(retraitSarah.statut).toBeLessThan(300);

    // Alors — comptes toujours présents (2)
    expect(await compterComptes(accesBdd)).toBe(2);
    expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(true);
    expect(await compteExiste(accesBdd, SARAH.identifiant)).toBe(true);

    // Et — attestations et classements inchangés (2 sur 2)
    for (const identifiant of [JULIEN.identifiant, SARAH.identifiant]) {
      expect(await lireAttestationAge(accesBdd, identifiant)).toBe(true);
      expect(await lireClassementEnBase(accesBdd, identifiant)).toEqual([
        ...CLASSEMENT,
      ]);
    }

    // Et — accord du 15/01 et retrait du 20/01 pour chaque compte (4 dates)
    let datesEnregistrees = 0;
    for (const identifiant of [JULIEN.identifiant, SARAH.identifiant]) {
      const evenements = await lireEvenementsConsentement(accesBdd, identifiant);
      expect(
        datesAccord(evenements),
        `${identifiant} : date d'accord conservée après retrait`,
      ).toEqual([DATE_ACCORD]);
      expect(
        datesRetrait(evenements),
        `${identifiant} : date de retrait enregistrée (y compris sans donnée de forme)`,
      ).toEqual([DATE_RETRAIT]);
      datesEnregistrees +=
        datesAccord(evenements).length + datesRetrait(evenements).length;
    }
    expect(datesEnregistrees).toBe(4);

    // Et — connexion depuis un nouvel appareil acceptée (2 sur 2)
    const nouvelAppareilJulien = creerClientTest(adresse);
    const reconnexionJulien = await postJson(
      nouvelAppareilJulien,
      CHEMIN_CONNEXION,
      {
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
      },
    );
    expect(reconnexionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(reconnexionJulien.statut).toBeLessThan(300);

    const nouvelAppareilSarah = creerClientTest(adresse);
    const reconnexionSarah = await postJson(
      nouvelAppareilSarah,
      CHEMIN_CONNEXION,
      {
        identifiant: SARAH.identifiant,
        motDePasse: SARAH.motDePasse,
      },
    );
    expect(reconnexionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(reconnexionSarah.statut).toBeLessThan(300);
  });
});
