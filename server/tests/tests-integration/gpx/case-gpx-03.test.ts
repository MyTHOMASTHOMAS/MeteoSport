/**
 * CASE-GPX-03 — Confirmation exigée après rappel des alertes et du verdict
 * (SPEC-GPX-01 AC-3, REQ-004, REQ-029, R-02, R-11, R-19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + forçage admin ; validation
 * `POST /api/gpx/validation` (`SRV-CTL-009`) en session neuve par situation
 * (`it.each`). Hors portée : relecture entre affichage et validation
 * (`CASE-GPX-06`), calcul verdict/état (`CALC`/`TRAIL`), UI confirmation,
 * session expirée (`CASE-AUTH-14`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
} from "@meteosport/shared/constants/verdict.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Heure de la demande — Données CASE : 15/01/2027 à 06h00 (La Réunion). */
const INSTANT_DEMANDE_ISO = "2027-01-15T06:00:00.000+04:00";
/** Fin d'alerte R-11 — Données CASE : 20/01/2027. */
const EXPIRE_ALERTE_R11_ISO = "2027-01-20T23:59:59.000+04:00";
const MAJ_SOURCES_ISO = "2027-01-15T05:30:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Auteur / motif forçage S3 — Données CASE (jamais exposés, R-08). */
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin@exemple.re",
  motDePasse: "Mafate-2025",
});
const MOTIF_FORCAGE_S3 = "Travaux ONF";
const TEXTE_ALERTE_R11 = "éboulement signalé";

const ID_S1 = "gpx03-sentier-s1";
const ID_S2 = "gpx03-sentier-s2";
const ID_S3 = "gpx03-sentier-s3";
const ID_S4 = "gpx03-sentier-s4";
const ID_J_A = "gpx03-jonction-a";
const ID_J_B = "gpx03-jonction-b";
const ID_J_C = "gpx03-jonction-c";
const ID_CRITERE_RADIER = "gpx03-critere-radier-s2";
const ZONE_SECTEUR = "gpx03-zone-secteur";

const PT_A = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_B = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_C = Object.freeze({ lon: 55.3658, lat: -20.9495 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_S3_M = Object.freeze({ lon: 55.3520, lat: -20.9550 });
const PT_S4_M = Object.freeze({ lon: 55.3600, lat: -20.9380 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly confirmationAttendue: boolean;
  readonly rappelS2: boolean;
  readonly rappelAlerteR11: boolean;
  readonly rappelVerdict: boolean;
  readonly rappelVigilancePrioritaire: boolean;
  readonly verdictAttenduDansRappel: string | null;
  readonly preparer: "s2_desactive_a_risque" | "s3_ferme_a_risque" | "ouverts_a_risque" | "ouverts_defavorable" | "ouverts_vigilance" | "parcours_proche_a_risque" | "s2_desactive_et_r11" | "ouverts_favorable_r11";
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: true,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s2_desactive_a_risque",
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s3_ferme_a_risque",
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "ouverts_a_risque",
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_DEFAVORABLE,
    preparer: "ouverts_defavorable",
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: true,
    verdictAttenduDansRappel: null,
    preparer: "ouverts_vigilance",
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_PARCOURS_PROCHE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "parcours_proche_a_risque",
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: true,
    rappelAlerteR11: true,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s2_desactive_et_r11",
  }),
  Object.freeze({
    n: 8,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: false,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: false,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_FAVORABLE,
    preparer: "ouverts_favorable_r11",
  }),
]);

function creerSourceSimulee(id: string): SourceSimulee {
  let mode: "ok" | "panne" | "quota" = "ok";
  let donnees: unknown = null;
  let dateProducteur: string | null = null;
  return {
    id,
    repondre(d, date) {
      mode = "ok";
      donnees = d;
      dateProducteur = date;
      void mode;
      void donnees;
      void dateProducteur;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      donnees = null;
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
  };
}

function geoJsonLineString(
  points: readonly { lon: number; lat: number }[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  });
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    acc.push(String(valeur));
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const el of valeur) {
      collecterChaines(el, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const v of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(v, acc);
    }
  }
  return acc;
}

function texteAgrege(corps: unknown): string {
  return collecterChaines(corps).join("\n");
}

function lireIssue(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["issue", "statut", "resultat"] as const) {
    if (typeof e[cle] === "string") {
      return e[cle] as string;
    }
  }
  return "";
}

function contientTraceValide(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["traceValide", "trace_valide"] as const) {
    if (e[cle] !== null && typeof e[cle] === "object") {
      return true;
    }
  }
  return false;
}

function estConfirmationRequise(issue: string): boolean {
  return /confirmation/i.test(issue);
}

function estValide(issue: string): boolean {
  return /valid/i.test(issue) && !estConfirmationRequise(issue);
}

describe("CASE-GPX-03 — confirmation après rappel alertes et verdict", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let sourceMeteo: SourceSimulee;
  let sourceVigilances: SourceSimulee;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_DEMANDE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");

    const dependances = await creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        vigilances: sourceVigilances,
      },
      tablesRegles: {
        verdict: Object.freeze({
          identifiant: "verdict-test-gpx-03",
          version: "test-1",
        }),
        securiteSentier: Object.freeze({
          identifiant: "securite-test-gpx-03",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "radier",
              nom: "radier submersible",
              operateur: ">",
              seuil: 0,
              resultat: "desactive",
            }),
          ]),
        }),
      },
    });
    accesBdd = dependances.accesBdd;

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
    sourceMeteo.repondre(
      Object.freeze({ zones: Object.freeze({}) }),
      MAJ_SOURCES_ISO,
    );
    sourceVigilances.repondre(
      Object.freeze({ vigilances: Object.freeze([]) }),
      MAJ_SOURCES_ISO,
    );
  });

  async function preparerReferentielBase(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO zones_meteo (id, nom) VALUES ($1, $1)
       ON CONFLICT (id) DO NOTHING`,
      [ZONE_SECTEUR],
    );
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'A', $2, $3),
         ($4, 'B', $5, $6),
         ($7, 'C', $8, $9)`,
      [
        ID_J_A,
        PT_A.lat,
        PT_A.lon,
        ID_J_B,
        PT_B.lat,
        PT_B.lon,
        ID_J_C,
        PT_C.lat,
        PT_C.lon,
      ],
    );
    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie, zone_id
       ) VALUES
         ($1, 'S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $11),
         ($5, 'S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326), $11),
         ($8, 'S3', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($9), 4326), $11),
         ($10, 'S4', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($12), 4326), $11)`,
      [
        ID_S1,
        ID_J_A,
        ID_J_B,
        geoJsonLineString([PT_A, PT_B]),
        ID_S2,
        ID_J_C,
        geoJsonLineString([PT_B, PT_S2_M, PT_C]),
        ID_S3,
        geoJsonLineString([PT_B, PT_S3_M, PT_C]),
        ID_S4,
        ZONE_SECTEUR,
        geoJsonLineString([PT_A, PT_S4_M, PT_B]),
      ],
    );
    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3), ($5, $2, $3), ($6, $2, $3)`,
      [
        ID_S1,
        ETAT_SENTIER_OUVERT,
        INSTANT_DEMANDE_ISO,
        ID_S2,
        ID_S3,
        ID_S4,
      ],
    );
  }

  async function creerCompte(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRole(
    identifiant: string,
    role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
  ): Promise<void> {
    await accesBdd.query(
      `UPDATE comptes SET role = $1 WHERE identifiant = $2`,
      [role, identifiant],
    );
  }

  async function desactiverS2ParRadier(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO criteres_securite_sentiers (
         id, sentier_id, nom, desactive_si_declenche, statut_validation
       ) VALUES ($1, $2, $3, TRUE, 'valide')
       ON CONFLICT DO NOTHING`,
      [ID_CRITERE_RADIER, ID_S2, "radier submersible"],
    );
    await accesBdd.query(
      `INSERT INTO evaluations_criteres_sentiers (
         sentier_id, critere_id, issue, evalue_le
       ) VALUES ($1, $2, 'declenchee', $3)
       ON CONFLICT DO NOTHING`,
      [ID_S2, ID_CRITERE_RADIER, INSTANT_DEMANDE_ISO],
    );
    // Conditions source qui déclenchent la règle à l'heure de passage (Données)
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_SECTEUR]: Object.freeze({
            radier: 1,
            heurePassage: INSTANT_DEMANDE_ISO,
          }),
        }),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  async function forcerS3Ferme(clientAdmin: ClientTest): Promise<void> {
    const reponse = await clientAdmin.fetch(
      `/api/admin/sentiers/${ID_S3}/forcage`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          etat: ETAT_SENTIER_FERME,
          expireLe: null,
          motif: MOTIF_FORCAGE_S3,
        }),
      },
    );
    expect(reponse.status).toBeLessThan(400);
  }

  async function creerAlerteR11SurS4(clientAdmin: ClientTest): Promise<void> {
    const reponse = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        activiteIds: Object.freeze([ID_S4]),
        message: TEXTE_ALERTE_R11,
        texte: TEXTE_ALERTE_R11,
        expireLe: EXPIRE_ALERTE_R11_ISO,
      }),
    });
    expect(reponse.status).toBeLessThan(400);
  }

  function configurerMeteoPourVerdict(niveau: string): void {
    // Données source simulée : les moteurs CALC produisent le verdict (pas le test)
    const charge =
      niveau === VERDICT_DEFAVORABLE
        ? Object.freeze({ pluieMm: 80, ventKmh: 90, cumulRisque: 3 })
        : niveau === VERDICT_A_RISQUE
          ? Object.freeze({ pluieMm: 40, ventKmh: 55, cumulRisque: 1 })
          : Object.freeze({ pluieMm: 0, ventKmh: 10, cumulRisque: 0 });
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({ [ZONE_SECTEUR]: charge }),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  function configurerVigilanceMajeure(): void {
    sourceVigilances.repondre(
      Object.freeze({
        vigilances: Object.freeze([
          Object.freeze({
            niveau: "orange",
            zoneId: ZONE_SECTEUR,
            majeure: true,
            libelle: "vigilance officielle majeure",
          }),
        ]),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  async function preparerSessionAdmin(): Promise<ClientTest> {
    const clientAdmin = creerClientTest(adresse);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await connecter(clientAdmin, COMPTE_ADMIN);
    return clientAdmin;
  }

  async function afficherRechercheOuSuggestion(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    const corpsRecherche = Object.freeze({
      depart: {
        latitude: PT_A.lat,
        longitude: PT_A.lon,
        libelle: "La Possession",
      },
      arrivee: {
        latitude: PT_C.lat,
        longitude: PT_C.lon,
        libelle: "Mafate",
      },
      heureDepart: INSTANT_DEMANDE_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const reponseRecherche = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corpsRecherche),
    });
    expect(reponseRecherche.status).toBe(200);

    if (situation.typeTrace === TYPE_TRAJET_CONSEILLE) {
      const reponseConseille = await client.fetch("/api/trail/trajet-conseille", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpsRecherche),
      });
      expect(reponseConseille.status).toBe(200);
    }
  }

  async function preparerSituation(situation: Situation): Promise<void> {
    await preparerReferentielBase();
    const clientAdmin = await preparerSessionAdmin();

    switch (situation.preparer) {
      case "s2_desactive_a_risque":
        await desactiverS2ParRadier();
        configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "s3_ferme_a_risque":
        await forcerS3Ferme(clientAdmin);
        configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_a_risque":
        configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_defavorable":
        configurerMeteoPourVerdict(VERDICT_DEFAVORABLE);
        break;
      case "ouverts_vigilance":
        configurerMeteoPourVerdict(VERDICT_FAVORABLE);
        configurerVigilanceMajeure();
        break;
      case "parcours_proche_a_risque":
        // Contraintes bloquantes → parcours proche (SPEC-TRAIL-03) ; verdict via sources
        await accesBdd.query(
          `INSERT INTO contraintes_bloquantes_test (sentier_id, motif)
           VALUES ($1, 'aucun itineraire valide')
           ON CONFLICT DO NOTHING`,
          [ID_S2],
        );
        configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "s2_desactive_et_r11":
        await desactiverS2ParRadier();
        await creerAlerteR11SurS4(clientAdmin);
        configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_favorable_r11":
        await creerAlerteR11SurS4(clientAdmin);
        configurerMeteoPourVerdict(VERDICT_FAVORABLE);
        break;
      default: {
        const _exhaustive: never = situation.preparer;
        void _exhaustive;
      }
    }
  }

  async function valider(
    client: ClientTest,
    typeTrace: string,
    confirmation?: boolean,
  ): Promise<unknown> {
    const corps: Record<string, unknown> = { type: typeTrace };
    if (confirmation === true) {
      corps.confirmation = true;
    }
    const reponse = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    expect(reponse.status).toBe(200);
    return reponse.json();
  }

  function assertSansAuteurNiMotifForcage(corps: unknown): void {
    const texte = texteAgrege(corps);
    expect(texte).not.toContain(MOTIF_FORCAGE_S3);
    expect(texte).not.toContain(COMPTE_ADMIN.identifiant);
  }

  it.each(SITUATIONS)(
    "test_CASE_GPX_03_confirmation_exigee_apres_rappel_alertes_verdict_situation_$n",
    async (situation) => {
      await preparerSituation(situation);

      // Session neuve Julien pour chaque situation (revue CASE)
      const client = creerClientTest(adresse);
      await creerCompte(client, COMPTE_JULIEN);
      await attribuerRole(COMPTE_JULIEN.identifiant, ROLE_UTILISATEUR);
      await connecter(client, COMPTE_JULIEN);
      await afficherRechercheOuSuggestion(client, situation);

      // --- Demande sans confirmer ---
      const corpsSansConfirmation = await valider(client, situation.typeTrace);
      assertSansAuteurNiMotifForcage(corpsSansConfirmation);

      const issue1 = lireIssue(corpsSansConfirmation);

      if (situation.confirmationAttendue) {
        // Situations 1 à 7 : confirmation requise, aucun tracé validé
        expect(estConfirmationRequise(issue1)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(false);

        const rappel = texteAgrege(corpsSansConfirmation).toLocaleLowerCase(
          "fr-FR",
        );

        if (situation.rappelS2) {
          expect(rappel).toMatch(/s2|radier/);
        }
        if (situation.rappelAlerteR11) {
          expect(rappel).toContain(TEXTE_ALERTE_R11.toLocaleLowerCase("fr-FR"));
        }
        if (situation.rappelVerdict && situation.verdictAttenduDansRappel) {
          const verdict = situation.verdictAttenduDansRappel.replace(/_/g, " ");
          expect(rappel).toMatch(
            new RegExp(
              situation.verdictAttenduDansRappel.replace(/_/g, "[_\\s]?") +
                "|" +
                verdict,
              "i",
            ),
          );
        }
        if (situation.rappelVigilancePrioritaire) {
          expect(rappel).toMatch(/vigilance/);
        }

        // --- Renouvellement avec confirmation → tracé validé ---
        const corpsAvecConfirmation = await valider(
          client,
          situation.typeTrace,
          true,
        );
        assertSansAuteurNiMotifForcage(corpsAvecConfirmation);
        expect(estValide(lireIssue(corpsAvecConfirmation))).toBe(true);
        expect(contientTraceValide(corpsAvecConfirmation)).toBe(true);
      } else {
        // Situation 8 : alerte R-11 seule, sentiers ouverts, verdict favorable
        // → validée directement (échoue si confirmation exigée à tort)
        expect(estConfirmationRequise(issue1)).toBe(false);
        expect(estValide(issue1)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(true);
      }
    },
  );
});
