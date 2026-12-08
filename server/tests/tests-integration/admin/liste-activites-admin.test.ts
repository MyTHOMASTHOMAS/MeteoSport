/**
 * Liste des sentiers et des spots pour l'administration et historique des
 * forçages (`ECR-ADM-02`, `ECR-ADM-03`, `ECR-ADM-04`, audit D7).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

const INSTANT = "2026-12-01T08:00:00.000+04:00";
const ID_S1 = "aaaaaaaa-0001-4000-8000-000000000001";

describe("administration : sentiers, spots et historique des forçages", () => {
  let fermer: () => Promise<void>;
  let accesBdd: AccesBdd;
  let admin: ReturnType<typeof creerClientTest>;
  let ordinaire: ReturnType<typeof creerClientTest>;

  async function inscrireEtConnecter(
    client: ReturnType<typeof creerClientTest>,
    identifiant: string,
  ): Promise<void> {
    const motDePasse = "Sentier-2026";
    await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant,
        motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    const connexion = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifiant, motDePasse }),
    });
    expect(connexion.status).toBe(200);
  }

  function forcage(corps: unknown): Promise<Response> {
    return admin.fetch(`/api/admin/sentiers/${ID_S1}/forcage`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
  }

  beforeAll(async () => {
    const dependances = creerDependancesTest({
      horloge: { maintenant: () => new Date(INSTANT) },
    });
    accesBdd = dependances.accesBdd;
    const serveur = createServer(creerApplication(dependances));
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
    fermer = () =>
      new Promise<void>((resolve) => serveur.close(() => resolve()));

    await reinitialiserBaseTest(accesBdd);
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'Sentier S1', $2::timestamptz)`,
      [ID_S1, INSTANT],
    );
    await accesBdd.query(
      `INSERT INTO sentier (id, type_activite, cotation, trace,
         longueur, denivele_positif, denivele_negatif)
       VALUES ($1, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint(55.33, -20.93, 500),
                                ST_MakePoint(55.34, -20.94, 700)), 4326),
         750.0, 200.0, 0.0)`,
      [ID_S1],
    );

    admin = creerClientTest(adresse);
    ordinaire = creerClientTest(adresse);
    await inscrireEtConnecter(admin, "admin.liste@exemple.re");
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE email = 'admin.liste@exemple.re'
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR],
    );
    await inscrireEtConnecter(ordinaire, "ordinaire.liste@exemple.re");
  });

  afterAll(async () => {
    await fermer();
  });

  it("réserve la liste à l'administrateur", async () => {
    expect((await ordinaire.fetch("/api/admin/activites")).status).toBe(403);
  });

  it("liste les sentiers avec leur forçage en vigueur et garde l'historique", async () => {
    await forcage({ etat: "ferme", expireLe: null, motif: "Radier abîmé" });
    await forcage({ etat: "ouvert", expireLe: null, motif: "Radier réparé" });

    const liste = (await (
      await admin.fetch("/api/admin/activites")
    ).json()) as { sentiers: Record<string, unknown>[]; spots: unknown[] };
    expect(liste.spots).toEqual([]);
    expect(liste.sentiers).toHaveLength(1);
    expect(liste.sentiers[0]).toMatchObject({
      id: ID_S1,
      nom: "Sentier S1",
      cotation: "moyen",
      panelPilote: false,
      etatRecu: null,
      forcage: { etat: "ouvert", motif: "Radier réparé" },
    });

    const reponse = await admin.fetch(`/api/admin/sentiers/${ID_S1}/forcage`);
    const historique = (await reponse.json()) as {
      forcages: { motif: string; retireLe: string | null }[];
    };
    expect(historique.forcages.map((f) => f.motif).sort()).toEqual([
      "Radier abîmé",
      "Radier réparé",
    ]);
    expect(
      historique.forcages.filter((f) => f.retireLe === null),
    ).toHaveLength(1);
    expect(JSON.stringify(historique)).not.toContain("@");
  });
});
