/**
 * CASE-AUTH-44 — Export après le retrait du consentement
 * (SPEC-AUTH-09 AC-4, REQ-019, R-13, ADR-004).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + `creerClientTest` ;
 * horloge injectée à chaque événement (24/11 → 05/12/2026, 10h00 Réunion) ;
 * accords/retraits `PUT`/`DELETE /api/moi/consentement` (SRV-CTL-002 /
 * SRV-SVC-012) ; saisies profil (SRV-SVC-011) ; export `GET /api/moi/export`
 * (SRV-CTL-003 / SRV-SVC-013 / SHD-SCH-004).
 * Hors portée : effacement base/défauts (29), preuves base (30), multi-accords
 * serveur (32), jamais accordé / 11 infos (41), ZO-26.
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

/** Tous les événements à 10h00 Réunion → 06h00 UTC (Données CASE). */
const INSTANT_INSCRIPTION_ISO = "2026-11-24T10:00:00.000+04:00";
const INSTANT_INSCRIPTION_UTC = "2026-11-24T06:00:00.000Z";

const INSTANT_RETRAIT_SARAH_1_ISO = "2026-11-27T10:00:00.000+04:00";
const INSTANT_RETRAIT_SARAH_1_UTC = "2026-11-27T06:00:00.000Z";

const INSTANT_RETRAIT_JULIEN_ISO = "2026-11-30T10:00:00.000+04:00";
const INSTANT_RETRAIT_JULIEN_UTC = "2026-11-30T06:00:00.000Z";

const INSTANT_ACCORD_SARAH_2_ISO = "2026-11-30T10:00:00.000+04:00";
const INSTANT_ACCORD_SARAH_2_UTC = "2026-11-30T06:00:00.000Z";

const INSTANT_RETRAIT_SARAH_2_ISO = "2026-12-03T10:00:00.000+04:00";
const INSTANT_RETRAIT_SARAH_2_UTC = "2026-12-03T06:00:00.000Z";

const INSTANT_EXPORT_ISO = "2026-12-05T10:00:00.000+04:00";
const INSTANT_EXPORT_UTC = "2026-12-05T06:00:00.000Z";

/** Données CASE-AUTH-44. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  vma: 17.3,
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  vmaInitiale: 12.8,
  poidsApresAccord: 64.6,
} as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);
type ChampForme = (typeof CHAMPS_FORME)[number];

/** Anciennes valeurs effacées à chercher dans tout l'export. */
const ANCIENNES_VALEURS = Object.freeze([17.3, 12.8, 64.6] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";
const CHEMIN_EXPORT = "/api/moi/export";

const RESULTAT_ATTENDU = Object.freeze({
  consentementsRetires: 2,
  datesJulien: 2,
  datesSarah: 4,
  heureUtc: "06:00:00.000Z",
  valeursForme: 0,
  anciennesTrouvees: 0,
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseJson = { statut: number; corps: unknown };

type ReponseExport = {
  statut: number;
  texteBrut: string;
  corps: unknown;
};

type EvenementExport = {
  type: "accord" | "retrait" | "inconnu";
  instantIso: string;
};

function cleNormalisee(cle: string): string {
  return cle
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr-FR");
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

function nombre(valeur: unknown): number | null | undefined {
  if (valeur === null) {
    return null;
  }
  if (valeur === undefined) {
    return undefined;
  }
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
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

function chercherParCles(
  noeud: unknown,
  predicats: readonly ((cle: string) => boolean)[],
): { trouve: boolean; valeur: unknown } {
  if (noeud === null || typeof noeud !== "object") {
    return { trouve: false, valeur: undefined };
  }
  if (Array.isArray(noeud)) {
    for (const element of noeud) {
      const sous = chercherParCles(element, predicats);
      if (sous.trouve) {
        return sous;
      }
    }
    return { trouve: false, valeur: undefined };
  }
  for (const [cle, valeur] of Object.entries(
    noeud as Record<string, unknown>,
  )) {
    const cleN = cleNormalisee(cle);
    if (predicats.some((p) => p(cleN))) {
      return { trouve: true, valeur };
    }
  }
  for (const valeur of Object.values(noeud as Record<string, unknown>)) {
    const sous = chercherParCles(valeur, predicats);
    if (sous.trouve) {
      return sous;
    }
  }
  return { trouve: false, valeur: undefined };
}

function normaliserLibelleConsentement(texte: string): string {
  const n = cleNormalisee(texte).replace(/[\s_-]+/g, "");
  if (
    n.includes("retir") ||
    n === "retrait" ||
    n === "withdrawn" ||
    n === "revoked"
  ) {
    return "retire";
  }
  if (
    n.includes("nonaccorde") ||
    n.includes("refuse") ||
    n.includes("jamais") ||
    n === "false" ||
    n === "non" ||
    n === "denied"
  ) {
    return "non_accorde";
  }
  if (
    n.includes("accorde") ||
    n === "true" ||
    n === "oui" ||
    n === "granted" ||
    n === "active"
  ) {
    return "accorde";
  }
  return n;
}

function lireEtatConsentement(corps: unknown): string | undefined {
  const brut = chercherParCles(corps, [
    (c) =>
      (c.includes("etat") && c.includes("consent")) ||
      c === "consentement" ||
      c === "etatconsentement" ||
      c === "statutconsentement" ||
      c === "consentementaccorde",
  ]).valeur;
  if (brut === undefined || brut === null) {
    return undefined;
  }
  if (typeof brut === "boolean") {
    return brut ? "accorde" : "non_accorde";
  }
  if (typeof brut === "object") {
    const enreg = brut as Record<string, unknown>;
    const etat =
      enreg.etat ?? enreg.statut ?? enreg.valeur ?? enreg.courant ?? enreg.state;
    if (typeof etat === "boolean") {
      return etat ? "accorde" : "non_accorde";
    }
    if (typeof etat === "string") {
      return normaliserLibelleConsentement(etat);
    }
  }
  if (typeof brut === "string") {
    return normaliserLibelleConsentement(brut);
  }
  return String(brut);
}

function typeEvenement(typeBrut: unknown): EvenementExport["type"] {
  if (typeof typeBrut === "boolean") {
    return typeBrut ? "accord" : "retrait";
  }
  if (typeof typeBrut !== "string") {
    return "inconnu";
  }
  const type = cleNormalisee(typeBrut);
  if (
    type.includes("retrait") ||
    type.includes("retir") ||
    type === "withdraw" ||
    type === "revoke"
  ) {
    return "retrait";
  }
  if (
    type.includes("accord") ||
    type.includes("octroi") ||
    type === "grant" ||
    type === "true"
  ) {
    return "accord";
  }
  return "inconnu";
}

/**
 * Historique ordonné des accords/retraits dans l'export (ordre d'apparition).
 */
function lireHistoriqueOrdonne(corps: unknown): EvenementExport[] {
  const evenements: EvenementExport[] = [];

  function pousser(typeBrut: unknown, dateBrut: unknown): void {
    const ms = instantMs(dateBrut);
    if (ms === undefined) {
      return;
    }
    evenements.push({
      type: typeEvenement(typeBrut),
      instantIso: new Date(ms).toISOString(),
    });
  }

  const historique = chercherParCles(corps, [
    (c) => c.includes("historique") && c.includes("consent"),
    (c) => c === "historique" || c === "historiqueconsentement",
  ]).valeur;

  function parcourir(noeud: unknown): void {
    if (noeud === null || noeud === undefined) {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const element of noeud) {
        if (element !== null && typeof element === "object") {
          const e = element as Record<string, unknown>;
          pousser(
            e.type ?? e.evenement ?? e.action ?? e.kind ?? e.accorde,
            e.date ?? e.instant ?? e.le ?? e.at ?? e.timestamp,
          );
        }
      }
      return;
    }
    if (typeof noeud === "object") {
      const e = noeud as Record<string, unknown>;
      if (Array.isArray(e.evenements) || Array.isArray(e.events)) {
        parcourir(e.evenements ?? e.events);
        return;
      }
      if (Array.isArray(e.accords) || Array.isArray(e.octrois)) {
        for (const d of (e.accords ?? e.octrois) as unknown[]) {
          pousser("accord", d);
        }
      }
      if (Array.isArray(e.retraits)) {
        for (const d of e.retraits as unknown[]) {
          pousser("retrait", d);
        }
      }
      if (e.dateAccord !== undefined || e.dateOctroi !== undefined) {
        pousser("accord", e.dateAccord ?? e.dateOctroi);
      }
      if (e.dateRetrait !== undefined) {
        pousser("retrait", e.dateRetrait);
      }
      if (e.historique !== undefined) {
        parcourir(e.historique);
      }
    }
  }

  parcourir(historique);

  if (evenements.length === 0) {
    // Export plat : collecter toutes les dates d'accord/retrait
    function collecterPlat(noeud: unknown, cleParente: string): void {
      if (noeud === null || noeud === undefined) {
        return;
      }
      if (Array.isArray(noeud)) {
        for (const element of noeud) {
          collecterPlat(element, cleParente);
        }
        return;
      }
      if (typeof noeud === "object") {
        for (const [cle, valeur] of Object.entries(
          noeud as Record<string, unknown>,
        )) {
          collecterPlat(valeur, cle);
        }
        return;
      }
      const cle = cleNormalisee(cleParente);
      if (
        (cle.includes("accord") || cle.includes("octroi")) &&
        (cle.includes("date") || instantMs(noeud) !== undefined)
      ) {
        pousser("accord", noeud);
      }
      if (cle.includes("retrait") && (cle.includes("date") || instantMs(noeud) !== undefined)) {
        pousser("retrait", noeud);
      }
    }
    collecterPlat(corps, "");
  }

  return evenements.filter((e) => e.type !== "inconnu");
}

function lireFormeExport(corps: unknown): Record<ChampForme, unknown> {
  const predicats: Record<ChampForme, readonly ((c: string) => boolean)[]> = {
    age: [(c) => c === "age" || c === "âge"],
    poids: [(c) => c === "poids"],
    taille: [(c) => c === "taille"],
    vma: [(c) => c === "vma"],
  };
  const forme = {} as Record<ChampForme, unknown>;
  for (const champ of CHAMPS_FORME) {
    const { trouve, valeur } = chercherParCles(corps, predicats[champ]);
    forme[champ] = trouve ? valeur : undefined;
  }
  return forme;
}

function texteContientDecimale(texte: string, decimale: number): boolean {
  const motifs = [String(decimale), String(decimale).replace(".", ",")];
  return motifs.some((m) => texte.includes(m));
}

function assertHeureUtc0600(instantIso: string): void {
  expect(instantIso.endsWith(RESULTAT_ATTENDU.heureUtc)).toBe(true);
}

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

async function parseExport(reponse: Response): Promise<ReponseExport> {
  const buffer = Buffer.from(await reponse.arrayBuffer());
  const texteBrut = buffer.toString("utf8");
  let corps: unknown = null;
  if (texteBrut.length > 0) {
    try {
      corps = JSON.parse(texteBrut) as unknown;
    } catch {
      corps = texteBrut;
    }
  }
  return { statut: reponse.status, texteBrut, corps };
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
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

async function assurerSession(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  let session = await getJson(client, CHEMIN_SESSION);
  if (!estConnecte(session.corps)) {
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    session = await getJson(client, CHEMIN_SESSION);
  }
  expect(estConnecte(session.corps)).toBe(true);
}

async function lireVmaEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number | null> {
  const resultat = await accesBdd.query(
    `SELECT p.vma
     FROM profil_forme p
     JOIN compte c ON c.id = p.compte_id
     WHERE lower(c.email) = lower($1)`,
    [identifiant],
  );
  const v = nombre(resultat.rows[0]?.vma);
  return v === undefined ? null : v;
}

async function lirePoidsEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number | null> {
  const resultat = await accesBdd.query(
    `SELECT p.poids
     FROM profil_forme p
     JOIN compte c ON c.id = p.compte_id
     WHERE lower(c.email) = lower($1)`,
    [identifiant],
  );
  const v = nombre(resultat.rows[0]?.poids);
  return v === undefined ? null : v;
}

async function telechargerExport(client: ClientTest): Promise<ReponseExport> {
  const reponse = await client.fetch(CHEMIN_EXPORT, { method: "GET" });
  const exportApi = await parseExport(reponse);
  expect(exportApi.statut).toBeGreaterThanOrEqual(200);
  expect(exportApi.statut).toBeLessThan(300);
  expect(
    exportApi.corps !== null && typeof exportApi.corps === "object",
  ).toBe(true);
  return exportApi;
}

function assertAucuneValeurForme(corps: unknown, libelle: string): number {
  const forme = lireFormeExport(corps);
  let avecValeur = 0;
  for (const champ of CHAMPS_FORME) {
    const v = forme[champ];
    const n = nombre(v);
    const aUneValeur =
      v !== null &&
      v !== undefined &&
      v !== "" &&
      n !== null &&
      n !== undefined;
    if (aUneValeur) {
      avecValeur += 1;
    }
    expect(
      aUneValeur,
      `${libelle} — « ${champ} » ne doit avoir aucune valeur`,
    ).toBe(false);
  }
  return avecValeur;
}

describe("CASE-AUTH-44 — export après retrait du consentement", () => {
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
    instantCourant = new Date(INSTANT_INSCRIPTION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_INSCRIPTION_UTC);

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
    avancerHorloge(INSTANT_INSCRIPTION_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_44_export_apres_retrait_du_consentement", async () => {
    // ——— 24/11/2026 — Julien et Sarah inscrits avec consentement ———
    avancerHorloge(INSTANT_INSCRIPTION_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_INSCRIPTION_UTC);

    const clientJulien = creerClientTest(adresse);
    const inscriptionJulien = await postJson(clientJulien, CHEMIN_INSCRIPTION, {
      identifiant: JULIEN.identifiant,
      motDePasse: JULIEN.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    await assurerSession(clientJulien, JULIEN);
    const profilJulien = await putJson(clientJulien, CHEMIN_PROFIL, {
      vma: JULIEN.vma,
    });
    expect(profilJulien.statut).toBeGreaterThanOrEqual(200);
    expect(profilJulien.statut).toBeLessThan(300);
    expect(await lireVmaEnBase(accesBdd, JULIEN.identifiant)).toBe(JULIEN.vma);

    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(clientSarah, CHEMIN_INSCRIPTION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    await assurerSession(clientSarah, SARAH);
    const profilSarah = await putJson(clientSarah, CHEMIN_PROFIL, {
      vma: SARAH.vmaInitiale,
    });
    expect(profilSarah.statut).toBeGreaterThanOrEqual(200);
    expect(profilSarah.statut).toBeLessThan(300);
    expect(await lireVmaEnBase(accesBdd, SARAH.identifiant)).toBe(
      SARAH.vmaInitiale,
    );

    // ——— 27/11/2026 — premier retrait Sarah ———
    avancerHorloge(INSTANT_RETRAIT_SARAH_1_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_RETRAIT_SARAH_1_UTC);
    await assurerSession(clientSarah, SARAH);
    const retraitSarah1 = await deleteJson(clientSarah, CHEMIN_CONSENTEMENT);
    expect(retraitSarah1.statut).toBeGreaterThanOrEqual(200);
    expect(retraitSarah1.statut).toBeLessThan(300);

    // ——— 30/11/2026 — retrait Julien + nouvel accord Sarah ———
    avancerHorloge(INSTANT_RETRAIT_JULIEN_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_RETRAIT_JULIEN_UTC);
    await assurerSession(clientJulien, JULIEN);
    const retraitJulien = await deleteJson(clientJulien, CHEMIN_CONSENTEMENT);
    expect(retraitJulien.statut).toBeGreaterThanOrEqual(200);
    expect(retraitJulien.statut).toBeLessThan(300);

    expect(horloge.maintenant().toISOString()).toBe(INSTANT_ACCORD_SARAH_2_UTC);
    await assurerSession(clientSarah, SARAH);
    const accordSarah2 = await putJson(clientSarah, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });
    expect(accordSarah2.statut).toBeGreaterThanOrEqual(200);
    expect(accordSarah2.statut).toBeLessThan(300);

    // Sarah saisit 64,6 kg après son nouvel accord (revue : enregistré avant effacement)
    const poidsSarah = await putJson(clientSarah, CHEMIN_PROFIL, {
      poids: SARAH.poidsApresAccord,
    });
    expect(poidsSarah.statut).toBeGreaterThanOrEqual(200);
    expect(poidsSarah.statut).toBeLessThan(300);
    expect(await lirePoidsEnBase(accesBdd, SARAH.identifiant)).toBe(
      SARAH.poidsApresAccord,
    );

    // ——— 03/12/2026 — second retrait Sarah ———
    avancerHorloge(INSTANT_RETRAIT_SARAH_2_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_RETRAIT_SARAH_2_UTC);
    await assurerSession(clientSarah, SARAH);
    const retraitSarah2 = await deleteJson(clientSarah, CHEMIN_CONSENTEMENT);
    expect(retraitSarah2.statut).toBeGreaterThanOrEqual(200);
    expect(retraitSarah2.statut).toBeLessThan(300);

    // ——— 05/12/2026 — exports ———
    avancerHorloge(INSTANT_EXPORT_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_EXPORT_UTC);

    await assurerSession(clientJulien, JULIEN);
    const exportJulien = await telechargerExport(clientJulien);
    await assurerSession(clientSarah, SARAH);
    const exportSarah = await telechargerExport(clientSarah);

    // Alors — chaque consentement indiqué comme retiré (pas « non accordé »)
    let retires = 0;
    for (const [libelle, corps] of [
      ["Julien", exportJulien.corps],
      ["Sarah", exportSarah.corps],
    ] as const) {
      const etat = lireEtatConsentement(corps);
      expect(etat, `${libelle} — état retiré`).toBe("retire");
      expect(etat).not.toBe("non_accorde");
      expect(etat).not.toBe("accorde");
      retires += 1;
    }
    expect(retires).toBe(RESULTAT_ATTENDU.consentementsRetires);

    // Et — historique Julien : accord puis retrait (2 dates, 06h00 UTC)
    const histJulien = lireHistoriqueOrdonne(exportJulien.corps);
    expect(histJulien.length).toBe(RESULTAT_ATTENDU.datesJulien);
    expect(histJulien.map((e) => e.type)).toEqual(["accord", "retrait"]);
    expect(instantMs(histJulien[0]!.instantIso)).toBe(
      instantMs(INSTANT_INSCRIPTION_UTC),
    );
    expect(instantMs(histJulien[1]!.instantIso)).toBe(
      instantMs(INSTANT_RETRAIT_JULIEN_UTC),
    );
    for (const e of histJulien) {
      assertHeureUtc0600(e.instantIso);
    }

    // Et — historique Sarah : 2 accords + 2 retraits dans l'ordre (4 dates)
    const histSarah = lireHistoriqueOrdonne(exportSarah.corps);
    expect(histSarah.length).toBe(RESULTAT_ATTENDU.datesSarah);
    expect(histSarah.map((e) => e.type)).toEqual([
      "accord",
      "retrait",
      "accord",
      "retrait",
    ]);
    expect(instantMs(histSarah[0]!.instantIso)).toBe(
      instantMs(INSTANT_INSCRIPTION_UTC),
    );
    expect(instantMs(histSarah[1]!.instantIso)).toBe(
      instantMs(INSTANT_RETRAIT_SARAH_1_UTC),
    );
    expect(instantMs(histSarah[2]!.instantIso)).toBe(
      instantMs(INSTANT_ACCORD_SARAH_2_UTC),
    );
    expect(instantMs(histSarah[3]!.instantIso)).toBe(
      instantMs(INSTANT_RETRAIT_SARAH_2_UTC),
    );
    for (const e of histSarah) {
      assertHeureUtc0600(e.instantIso);
    }

    // Et — aucune valeur de forme (0 sur 8)
    const formeJulien = assertAucuneValeurForme(
      exportJulien.corps,
      "Julien",
    );
    const formeSarah = assertAucuneValeurForme(exportSarah.corps, "Sarah");
    expect(formeJulien + formeSarah).toBe(RESULTAT_ATTENDU.valeursForme);

    // Et — anciennes valeurs 17,3 / 12,8 / 64,6 absentes de tout le contenu
    const corpus = `${exportJulien.texteBrut}\n${exportSarah.texteBrut}`;
    let anciennesTrouvees = 0;
    for (const decimale of ANCIENNES_VALEURS) {
      if (texteContientDecimale(corpus, decimale)) {
        anciennesTrouvees += 1;
      }
    }
    expect(anciennesTrouvees).toBe(RESULTAT_ATTENDU.anciennesTrouvees);
  });
});
