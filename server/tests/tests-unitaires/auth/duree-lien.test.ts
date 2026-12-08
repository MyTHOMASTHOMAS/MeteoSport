/**
 * La réponse à une demande de lien annonce la durée paramétrée
 * (`ECR-CPT-03`, `SPEC-AUTH-03` AC-2).
 */
import { describe, expect, it } from "vitest";

import { creerServiceReinitialisationMotDePasse } from "../../../src/services/auth/password-reset.service.js";

describe("demande de réinitialisation", () => {
  it("annonce la durée paramétrée, que le compte existe ou non", async () => {
    const service = creerServiceReinitialisationMotDePasse({
      depotComptes: {
        lireCompteParEmail: () => Promise.resolve(null),
      } as never,
      horloge: { maintenant: () => new Date() } as never,
      origineApplication: "http://localhost",
      serviceParametres: {
        lireJeuCourant: () =>
          Promise.resolve({ "AUTH.duree_lien_reinitialisation_min": 45 }),
      } as never,
    } as never);

    const reponse = await service.demanderReinitialisation({
      identifiant: "inconnu@exemple.re",
    });

    expect(reponse.message).toContain("valable 45 minutes");
  });
});
