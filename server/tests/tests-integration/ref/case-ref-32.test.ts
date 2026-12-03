/**
 * CASE-REF-32 — Information externe sans correspondance : jamais affichée
 * et consignée en journal (REQ-032) — SPEC-REF-06 AC-2 (cas limite 2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 9, 14) : `db-test` PostGIS
 * + `Horloge` / TZ=UTC ; dépôt SRV-LIB-011 ; service graphe SRV-SVC-017 ;
 * journaliseur mémoire (SRV-TYP-002 / SRV-LIB-003) ; `SourceSimulee`.
 * Hors portée : résolution par alias (`CASE-REF-33`) ;
 * spot absent (`CASE-REF-08`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `creerServiceGrapheSentiers` ← `server/src/services/referential/trail-graph.service.js`
 *   (SRV-SVC-017, signature-server-services.md — CASE-REF-31..37)
 * - `DepotReferentiel` ← SRV-TYP-005 ; `Horloge` ← SRV-TYP-001 ;
 *   `Journaliseur` ← SRV-TYP-002 (signature-server-fondations.md)
 * - `ETAT_SENTIER_FERME` ← SHD-CST-004 (signature-shared.md)
 * - `SourceExterne` / SourceSimulee ← SRV-TYP-008
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { Journaliseur } from "../../../src/types/logger.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerServiceGrapheSentiers } from "../../../src/services/referential/trail-graph.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge CASE — TZ=UTC. */
const INSTANT_HORLOGE = "2026-06-15T08:00:00.000+04:00";

/** Référentiel db-test — Données CASE (uniquement S1). */
const ID_S1 = "S1";
const NOM_S1 = "Sentier S1";

/** Identifiant externe non résolu — Données CASE. */
const EXTERNAL_REF_INCONNU = "SENTIER_EXTERNE_INCONNU";
const SOURCE_ID = "src-onf";

/** Information externe reçue — Données CASE. */
const INFO_EXTERNE = Object.freeze({
  sourceId: SOURCE_ID,
  externalRef: EXTERNAL_REF_INCONNU,
  etat: ETAT_SENTIER_FERME,
  date: "2026-06-15T07:00+04:00",
});

/** Résultat attendu CASE. */
const NB_WARN_ATTENDU = 1;
const NB_SENTIERS_ATTENDU = 1;
const NB_ETATS_S1_ATTENDU = 0;

const ID_J_DEP = "ref32-jonction-s1-dep";
const ID_J_ARR = "ref32-jonction-s1-arr";
const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  lireDerniereEmission: () => unknown;
};

type ServiceGrapheSentiers = {
  rattacherDonneesExternes?: (entree: unknown) => Promise<unknown> | unknown;
  traiterInformationsEtatExternes?: (
    entree: unknown,
  ) => Promise<unknown> | unknown;
  rattacherInformationsEtat?: (entree: unknown) => Promise<unknown> | unknown;
};

function estEnregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function creerJournaliseurMemoire(journal: EntreeJournal[]): Journaliseur {
  const enregistrer =
    (niveau: string) =>
    (
      champsOuMessage: unknown,
      messageEventuel?: string,
      ...reste: unknown[]
    ): void => {
      let champs: Record<string, unknown> = {};
      let message = "";
      if (typeof champsOuMessage === "string") {
        message = champsOuMessage;
      } else if (estEnregistrement(champsOuMessage)) {
        champs = { ...champsOuMessage };
        message =
          typeof messageEventuel === "string"
            ? messageEventuel
            : typeof champs.msg === "string"
              ? champs.msg
              : typeof champs.message === "string"
                ? champs.message
                : "";
      } else if (typeof messageEventuel === "string") {
        message = messageEventuel;
      }
      const texteBrut = [
        message,
        JSON.stringify(champs),
        ...reste.map((v) => String(v)),
      ].join(" ");
      journal.push({ niveau, message, champs, texteBrut });
    };

  return {
    fatal: enregistrer("fatal"),
    error: enregistrer("error"),
    warn: enregistrer("warn"),
    info: enregistrer("info"),
    debug: enregistrer("debug"),
    trace: enregistrer("trace"),
    child: () => creerJournaliseurMemoire(journal),
  } as Journaliseur;
}

function creerSourceSimulee(id: string): SourceSimulee {
  let derniereEmission: unknown = null;
  return {
    id,
    repondre(donnees, _dateProducteur) {
      derniereEmission = donnees;
    },
    lireDerniereEmission: () => derniereEmission,
  } as SourceSimulee;
}

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

async function chargerUniquementS1(accesBdd: AccesBdd): Promise<void> {
  const [depart, arrivee] = GEO_S1;
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'Départ S1', $2, $3),
       ($4, 'Arrivée S1', $5, $6)`,
    [ID_J_DEP, depart[1], depart[0], ID_J_ARR, arrivee[1], arrivee[0]],
  );
  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, $2, $3, $4,
       ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)
     )`,
    [ID_S1, NOM_S1, ID_J_DEP, ID_J_ARR, geoJsonLineStringZ(GEO_S1)],
  );
  // Explicitement : aucun alias « SENTIER_EXTERNE_INCONNU », aucun état externe.
}

function texteJournalContient(entree: EntreeJournal, fragment: string): boolean {
  if (entree.texteBrut.includes(fragment) || entree.message.includes(fragment)) {
    return true;
  }
  return JSON.stringify(entree.champs).includes(fragment);
}

async function lireInfosEtatS1(depot: DepotReferentiel): Promise<unknown[]> {
  const viaLire =
    (await depot.lireInformationsEtatSentier?.(ID_S1)) ??
    (await depot.listerEtatsSourcesSentier?.(ID_S1)) ??
    [];
  return Array.isArray(viaLire) ? [...viaLire] : [];
}

async function invoquerRattachement(
  service: ServiceGrapheSentiers,
  entree: unknown,
): Promise<unknown> {
  if (typeof service.rattacherDonneesExternes === "function") {
    return service.rattacherDonneesExternes(entree);
  }
  if (typeof service.traiterInformationsEtatExternes === "function") {
    return service.traiterInformationsEtatExternes(entree);
  }
  if (typeof service.rattacherInformationsEtat === "function") {
    return service.rattacherInformationsEtat(entree);
  }
  throw new Error(
    "Service graphe : méthode de rattachement d'état externe introuvable",
  );
}

describe("CASE-REF-32 — info externe sans correspondance ignorée et consignée", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let serviceGraphe: ServiceGrapheSentiers;
  let journal: EntreeJournal[];
  let journaliseur: Journaliseur;
  let sourceOnf: SourceSimulee;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_HORLOGE),
    };
    journal = [];
    journaliseur = creerJournaliseurMemoire(journal);
    sourceOnf = creerSourceSimulee(SOURCE_ID);

    const dependances = await creerDependancesTest({
      horloge,
      journaliseur,
    });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;
    (dependances as { journaliseur?: Journaliseur }).journaliseur =
      journaliseur;

    depotReferentiel = creerReferentialRepository({ accesBdd });
    serviceGraphe = creerServiceGrapheSentiers({
      depotReferentiel,
      horloge,
      journaliseur,
    }) as ServiceGrapheSentiers;
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    journal.length = 0;
    await reinitialiserBaseTest(accesBdd);
    await chargerUniquementS1(accesBdd);
  });

  it("test_CASE_REF_32_information_externe_sans_correspondance_ignoree_et_consignee", async () => {
    // Étant donné — db-test = uniquement S1, sans alias SENTIER_EXTERNE_INCONNU.
    const sentiersAvant = await depotReferentiel.listerSentiers?.();
    const nbAvant = Array.isArray(sentiersAvant)
      ? sentiersAvant.length
      : NB_SENTIERS_ATTENDU;
    expect(nbAvant).toBe(NB_SENTIERS_ATTENDU);
    expect(await depotReferentiel.lireSentier(ID_S1)).not.toBeNull();
    expect(await lireInfosEtatS1(depotReferentiel)).toHaveLength(
      NB_ETATS_S1_ATTENDU,
    );

    // Quand — source externe émet une fermeture pour SENTIER_EXTERNE_INCONNU.
    sourceOnf.repondre(INFO_EXTERNE, INFO_EXTERNE.date);
    await invoquerRattachement(
      serviceGraphe,
      Object.freeze({
        source: sourceOnf,
        sourceId: SOURCE_ID,
        informations: Object.freeze([INFO_EXTERNE]),
        lotInformations: Object.freeze([INFO_EXTERNE]),
        instant: horloge.maintenant(),
      }),
    );

    // Alors — aucune entrée d'état sur S1 ; 0 élément fantôme créé/affiché.
    const infosS1 = await lireInfosEtatS1(depotReferentiel);
    expect(infosS1).toHaveLength(NB_ETATS_S1_ATTENDU);

    const sentiersApres = await depotReferentiel.listerSentiers?.();
    if (Array.isArray(sentiersApres)) {
      expect(sentiersApres.length).toBe(NB_SENTIERS_ATTENDU);
      expect(
        sentiersApres.some(
          (s) =>
            (s as { id?: string }).id === EXTERNAL_REF_INCONNU ||
            (s as { nom?: string }).nom === EXTERNAL_REF_INCONNU,
        ),
      ).toBe(false);
    }

    const fantome =
      (await depotReferentiel.lireSentier?.(EXTERNAL_REF_INCONNU)) ?? null;
    expect(fantome).toBeNull();

    // Et — 1 warn nommant « src-onf » et « SENTIER_EXTERNE_INCONNU ».
    const warns = journal.filter(
      (e) => e.niveau === "warn" || e.niveau === "warning",
    );
    expect(warns.length).toBe(NB_WARN_ATTENDU);
    const warnOrphelin = warns.find(
      (e) =>
        texteJournalContient(e, SOURCE_ID) &&
        texteJournalContient(e, EXTERNAL_REF_INCONNU),
    );
    expect(warnOrphelin).toBeDefined();
  });
});
