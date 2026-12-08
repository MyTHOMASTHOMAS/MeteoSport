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
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import {
  creerReferentialRepository,
  type DepotReferentielLecture,
} from "../../../src/libs/db/referential.repository.js";
import { creerServiceGrapheSentiers } from "../../../src/services/referential/trail-graph.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Vue d'inspection permissive de `DepotReferentiel` : variantes de noms de champs tolérées par le CASE. */
type DepotReferentielInspecte = DepotReferentielLecture & {
  readonly lireInformationsEtatSentier?: (id: string) => Promise<unknown>;
  readonly listerEtatsSourcesSentier?: (id: string) => Promise<unknown>;
};

/** Horloge CASE — TZ=UTC. */
const INSTANT_HORLOGE = "2026-06-15T08:00:00.000+04:00";

function uuidTest(cle: string): string {
  let h0 = 0x811c9dc5;
  let h1 = 0x9e3779b1;
  let h2 = 0x85ebca6b;
  let h3 = 0xc2b2ae35;
  for (let i = 0; i < cle.length; i += 1) {
    const c = cle.charCodeAt(i);
    h0 = Math.imul(h0 ^ c, 0x01000193) >>> 0;
    h1 = Math.imul(h1 ^ (c + 131), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 263), 0x01000193) >>> 0;
    h3 = Math.imul(h3 ^ (c + 397), 0x01000193) >>> 0;
  }
  const hex =
    h0.toString(16).padStart(8, "0") +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0");
  const variant = (
    (Number.parseInt(hex.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Référentiel db-test — Données CASE (uniquement S1). */
const ID_S1 = uuidTest("S1");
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

const ID_J_DEP = uuidTest("ref32-jonction-s1-dep");
const ID_J_ARR = uuidTest("ref32-jonction-s1-arr");
const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
] as const);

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
  rattacherDonneesExternes?: (entree: unknown) => unknown;
  traiterInformationsEtatExternes?: (entree: unknown) => unknown;
  rattacherInformationsEtat?: (entree: unknown) => unknown;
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
  };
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
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     ) VALUES (
       $1, 'ONF Réunion', 'État des sentiers', 'Quotidienne',
       NULL, 'Licence ouverte', 'Source officielle'
     )
     ON CONFLICT (code_source) DO NOTHING`,
    [SOURCE_ID],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [ID_S1, NOM_S1, INSTANT_HORLOGE],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       1500, 20, 0
     )`,
    [ID_S1, geoJsonLineStringZ(GEO_S1)],
  );
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [
      ID_J_DEP,
      depart[0],
      depart[1],
      depart[2],
      ID_J_ARR,
      arrivee[0],
      arrivee[1],
      arrivee[2],
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_J_DEP, ID_J_ARR, ID_S1],
  );
  // Explicitement : aucun alias « SENTIER_EXTERNE_INCONNU », aucun état externe.
}

function texteJournalContient(
  entree: EntreeJournal,
  fragment: string,
): boolean {
  if (
    entree.texteBrut.includes(fragment) ||
    entree.message.includes(fragment)
  ) {
    return true;
  }
  return JSON.stringify(entree.champs).includes(fragment);
}

async function lireInfosEtatS1(
  depot: DepotReferentielInspecte,
): Promise<unknown[]> {
  const viaLire =
    (await depot.lireInformationsEtatSentier?.(ID_S1)) ??
    (await depot.listerEtatsSourcesSentier?.(ID_S1)) ??
    [];
  return Array.isArray(viaLire) ? [...(viaLire as readonly unknown[])] : [];
}

function invoquerRattachement(
  service: ServiceGrapheSentiers,
  entree: unknown,
): Promise<unknown> {
  if (typeof service.rattacherDonneesExternes === "function") {
    return Promise.resolve(service.rattacherDonneesExternes(entree));
  }
  if (typeof service.traiterInformationsEtatExternes === "function") {
    return Promise.resolve(service.traiterInformationsEtatExternes(entree));
  }
  if (typeof service.rattacherInformationsEtat === "function") {
    return Promise.resolve(service.rattacherInformationsEtat(entree));
  }
  return Promise.reject(
    new Error(
      "Service graphe : méthode de rattachement d'état externe introuvable",
    ),
  );
}

describe("CASE-REF-32 — info externe sans correspondance ignorée et consignée", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: ReturnType<typeof creerReferentialRepository>;
  let serviceGraphe: ServiceGrapheSentiers;
  let journal: EntreeJournal[];
  let journaliseur: Journaliseur;
  let sourceOnf: SourceSimulee;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(() => {
    horloge = {
      maintenant: () => new Date(INSTANT_HORLOGE),
    };
    journal = [];
    journaliseur = creerJournaliseurMemoire(journal);
    sourceOnf = creerSourceSimulee(SOURCE_ID);

    const dependances = creerDependancesTest({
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
