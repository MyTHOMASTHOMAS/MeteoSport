/**
 * CASE-REF-36 — Priorité du forçage administrateur R-08, conservation de la
 * source en base et retour à l'échéance / retrait — SPEC-REF-06 AC-6
 * (cas limites 4, 8 et 9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge.maintenant()` pilotable / TZ=UTC ; dépôt forçages SRV-LIB-015 ;
 * dépôt référentiel SRV-LIB-011 ; service forçage SRV-SVC-018 ;
 * `forcing.engine` SRV-DOM-023 + `trail-status.engine` SRV-DOM-046.
 * Hors portée : endpoints HTTP admin (`CASE-ADMIN-02`) ;
 * conflit multi-sources (`CASE-REF-37`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← SRV-LIB-011 (`signature-server-libs.md`)
 * - `creerTrailForcingRepository` ← SRV-LIB-015 (`signature-server-libs.md`)
 * - `creerServiceForcageSentier` ← SRV-SVC-018
 *   (`signature-server-services.md`)
 * - `forcageEnVigueur` ← `server/src/domain/admin/index.js`
 *   (SRV-DOM-025 → SRV-DOM-023 forcing.engine)
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046)
 * - `Horloge` ← SRV-TYP-001 ; `DepotReferentiel` ← SRV-TYP-005
 * - `ETAT_SENTIER_*` ← SHD-CST-004 (`signature-shared.md`)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import { creerReferentialRepository,
  type DepotReferentielLecture } from "../../../src/libs/db/referential.repository.js";
import { creerTrailForcingRepository } from "../../../src/libs/db/trail-forcing.repository.js";
import { forcageEnVigueur } from "../../../src/domain/admin/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";
import { creerServiceForcageSentier } from "../../../src/services/admin/trail-forcing.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Vue d'inspection permissive de `DepotReferentiel` : variantes de noms de champs tolérées par le CASE. */
type DepotReferentielInspecte = DepotReferentielLecture & {
  readonly lireForcageActif?: (id: string) => Promise<unknown>;
  readonly lireInformationsEtatSentier?: (id: string) => Promise<unknown>;
  readonly listerEtatsSourcesSentier?: (id: string) => Promise<unknown>;
};

/** Instants Horloge — Données CASE (TZ=UTC). */
const INSTANT_ACTIF = "2026-06-15T10:00:00.000+04:00";
const INSTANT_EXPIRE = "2026-06-15T19:00:00.000+04:00";

/** Source externe fraîche — Données CASE. */
const DATE_SOURCE_OUVERT = "2026-06-15T06:00:00.000+04:00";

/** Forçage R-08 — Données CASE. */
const DATE_FORCAGE = "2026-06-15T08:00:00.000+04:00";
const EXPIRE_FORCAGE = "2026-06-15T18:00:00.000+04:00";
const AGE_MAX_HEURES = 24;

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
  const variant = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(
    16,
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_S1 = uuidTest("S1");
const ID_AUTEUR = uuidTest("admin-ref36");
const EMAIL_AUTEUR = "admin.ref36@exemple.re";
const ID_FORCAGE = uuidTest("ref36-forcage-s1");
const CODE_SOURCE_ETAT = "src-onf";
const MOTIF_FORCAGE = "Fermeture manuelle secteur Sud";

const LIBELLE_ABSENCE =
  "aucune information d'état — disponible par défaut";
const LIBELLE_INCONNU = "inconnu — source indisponible";

const ID_J_DEP = uuidTest("ref36-jonction-s1-dep");
const ID_J_ARR = uuidTest("ref36-jonction-s1-arr");
const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
] as const);


type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
};

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly dateInfoEtat?: string | Date | null;
  readonly dateEtat?: string | Date | null;
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly estForcage?: boolean;
  readonly estForcageAdmin?: boolean;
  readonly etat?: string | null;
};

type DepotForcage = {
  lireForcageActif?: (sentierId: string) => Promise<unknown>;
  listerForcages?: (sentierId: string) => Promise<unknown>;
};

type ServiceForcage = {
  poserForcage?: (entree: unknown) => Promise<unknown> | unknown;
  retirerForcage?: (entree: unknown) => Promise<unknown> | unknown;
};

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function normaliserIso(valeur: string | Date | null | undefined): string | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) {
    return String(valeur);
  }
  return date.toISOString();
}

function lireLibelle(resultat: ResultatEtatEtendu): string {
  const libelle =
    resultat.etatAffiche ??
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat ??
    resultat.etat;
  return typeof libelle === "string" ? libelle : "";
}

function lireDateAffichee(resultat: ResultatEtatEtendu): string | null {
  return normaliserIso(resultat.dateInfoEtat ?? resultat.dateEtat ?? null);
}

function estMarqueForcage(resultat: ResultatEtatEtendu): boolean {
  if (resultat.estForcageAdmin === true || resultat.estForcage === true) {
    return true;
  }
  return false;
}

async function chargerS1AvecSourceOuverte(accesBdd: AccesBdd): Promise<void> {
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
    [CODE_SOURCE_ETAT],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', 'Sentier S1', $2::timestamptz)`,
    [ID_S1, DATE_SOURCE_OUVERT],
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
  await accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES ($1, $2, $3, $4::timestamptz)`,
    [ID_S1, CODE_SOURCE_ETAT, ETAT_SENTIER_OUVERT, DATE_SOURCE_OUVERT],
  );
}

async function poserForcageFerme(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO role (code_role, libelle_role)
     VALUES ('administrateur', 'Administrateur')
     ON CONFLICT (code_role) DO NOTHING`,
  );
  await accesBdd.query(
    `INSERT INTO compte (
       id, email, mot_de_passe_empreinte, attestation_15_ans,
       inscrit_le, cgu_version, cgu_acceptees_le, echecs_connexion, bloque_jusqu_a
     ) VALUES (
       $1, $2, 'hash-factice-admin-ref36', TRUE,
       $3::timestamptz, 'v1', $3::timestamptz, 0, NULL
     )
     ON CONFLICT (id) DO NOTHING`,
    [ID_AUTEUR, EMAIL_AUTEUR, DATE_FORCAGE],
  );
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    ["administrateur", EMAIL_AUTEUR],
  );
  await accesBdd.query(
    `INSERT INTO forcage_etat (
       id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
     ) VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, NULL, $6, $7)`,
    [
      ID_FORCAGE,
      ID_S1,
      ETAT_SENTIER_FERME,
      DATE_FORCAGE,
      EXPIRE_FORCAGE,
      MOTIF_FORCAGE,
      ID_AUTEUR,
    ],
  );
}

async function lireEtatSourceEnBase(
  accesBdd: AccesBdd,
): Promise<{ etat: string; maj_le: string | Date } | null> {
  const resultat = await accesBdd.query(
    `SELECT etat, maj_le
       FROM etat_sentier_recu
      WHERE sentier_id = $1
      ORDER BY maj_le DESC
      LIMIT 1`,
    [ID_S1],
  );
  const ligne = resultat.rows[0];
  if (ligne === undefined) {
    return null;
  }
  return {
    etat: String(ligne.etat),
    maj_le: ligne.maj_le as string | Date,
  };
}

async function lireInfosEtat(
  depot: DepotReferentielInspecte,
): Promise<readonly unknown[]> {
  const infos =
    (await depot.lireInformationsEtatSentier?.(ID_S1)) ??
    (await depot.listerEtatsSourcesSentier?.(ID_S1)) ??
    [];
  return Array.isArray(infos) ? Object.freeze([...infos]) : Object.freeze([]);
}

async function lireForcagePourEvaluation(
  depotForcage: DepotForcage,
  depotReferentiel: DepotReferentielInspecte,
): Promise<unknown> {
  return (
    (await depotForcage.lireForcageActif?.(ID_S1)) ??
    (await depotReferentiel.lireForcageActif?.(ID_S1)) ??
    null
  );
}

function resoudreEtat(entree: {
  readonly informationsEtat: readonly unknown[];
  readonly forcage: unknown;
  readonly instant: Date;
}): ResultatEtatEtendu {
  const forcageActif = forcageEnVigueur(
    (Object.freeze({
      forcage: entree.forcage,
      instant: entree.instant,
    })) as unknown as Parameters<typeof forcageEnVigueur>[0],
  );

  return evaluerEtatSentier(
    Object.freeze({
      sentierId: ID_S1,
      sentier: Object.freeze({ id: ID_S1 }),
      informationsEtat: Object.freeze([...entree.informationsEtat]),
      forcage: forcageActif ?? entree.forcage,
      forcageEnVigueur: forcageActif,
      criteresDeclenches: Object.freeze([] as const),
      ageMaxHeures: AGE_MAX_HEURES,
      instant: entree.instant,
    }),
  ) as ResultatEtatEtendu;
}

describe("CASE-REF-36 — priorité forçage R-08 et retour à l'échéance", () => {
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;
  let depotReferentiel: ReturnType<typeof creerReferentialRepository>;
  let depotForcage: DepotForcage;
  let serviceForcage: ServiceForcage;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_ACTIF);
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    depotReferentiel = creerReferentialRepository({ accesBdd });
    depotForcage = creerTrailForcingRepository({
      accesBdd,
    }) as DepotForcage;
    serviceForcage = creerServiceForcageSentier({
      // Contrat du service : le dépôt des forçages s'injecte sous `depotAdministration`.
      depotAdministration: depotForcage as unknown as Parameters<
        typeof creerServiceForcageSentier
      >[0]["depotAdministration"],
      depotReferentiel,
      horloge,
    }) as ServiceForcage;
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    horloge.fixer(INSTANT_ACTIF);
    await reinitialiserBaseTest(accesBdd);
    await chargerS1AvecSourceOuverte(accesBdd);
    await poserForcageFerme(accesBdd);
  });

  it("test_CASE_REF_36_priorite_forcage_r08_conservation_source_et_retour_echeance", async () => {
    // ——— Phase 1 : forçage actif à 10:00 (cas limites 4 et 8) ———
    horloge.fixer(INSTANT_ACTIF);
    const infosActif = await lireInfosEtat(depotReferentiel);
    const forcageLu = await lireForcagePourEvaluation(
      depotForcage,
      depotReferentiel,
    );

    const etatActif = resoudreEtat({
      informationsEtat: infosActif,
      forcage: forcageLu,
      instant: horloge.maintenant(),
    });

    expect(etatActif.estDesactive).toBe(true);
    expect(estMarqueForcage(etatActif)).toBe(true);
    expect(lireLibelle(etatActif)).toBe(ETAT_SENTIER_FERME);
    expect(lireDateAffichee(etatActif)).toBe(normaliserIso(DATE_FORCAGE));

    // Conservation de la donnée externe « ouvert » en base (cas limite 4).
    const sourceEnBase = await lireEtatSourceEnBase(accesBdd);
    expect(sourceEnBase).not.toBeNull();
    expect(sourceEnBase!.etat).toBe(ETAT_SENTIER_OUVERT);
    expect(normaliserIso(sourceEnBase!.maj_le)).toBe(
      normaliserIso(DATE_SOURCE_OUVERT),
    );

    // ——— Phase 2 : échéance 19:00 > 18:00, source encore fraîche ———
    horloge.fixer(INSTANT_EXPIRE);
    const infosExpire = await lireInfosEtat(depotReferentiel);
    const forcageExpire = await lireForcagePourEvaluation(
      depotForcage,
      depotReferentiel,
    );

    const etatExpire = resoudreEtat({
      informationsEtat: infosExpire,
      forcage: forcageExpire,
      instant: horloge.maintenant(),
    });

    expect(estMarqueForcage(etatExpire)).toBe(false);
    expect(etatExpire.estDesactive).toBe(false);
    expect(lireLibelle(etatExpire)).toBe(ETAT_SENTIER_OUVERT);
    expect(lireDateAffichee(etatExpire)).toBe(
      normaliserIso(DATE_SOURCE_OUVERT),
    );

    // ——— Phase 3 : sans source fraîche après retrait (cas limite 9 / CDC §1) ———
    if (typeof serviceForcage.retirerForcage === "function") {
      await serviceForcage.retirerForcage(
        Object.freeze({
          sentierId: ID_S1,
          instant: horloge.maintenant(),
        }),
      );
    } else {
      await accesBdd.query(
        `UPDATE forcage_etat
            SET retire_le = $2::timestamptz
          WHERE sentier_id = $1
            AND retire_le IS NULL`,
        [ID_S1, INSTANT_EXPIRE],
      );
    }
    await accesBdd.query(
      `DELETE FROM etat_sentier_recu WHERE sentier_id = $1`,
      [ID_S1],
    );

    const infosSansSource = await lireInfosEtat(depotReferentiel);
    const forcageRetire = await lireForcagePourEvaluation(
      depotForcage,
      depotReferentiel,
    );
    const etatSansSource = resoudreEtat({
      informationsEtat: infosSansSource,
      forcage: forcageRetire,
      instant: horloge.maintenant(),
    });

    expect(estMarqueForcage(etatSansSource)).toBe(false);
    const libelleSansSource = lireLibelle(etatSansSource);
    expect(
      libelleSansSource === LIBELLE_ABSENCE ||
        libelleSansSource === LIBELLE_INCONNU,
    ).toBe(true);
    // Aucun état confirmé inventé (R-07) : pas « fermé » ni « ouvert » forcé.
    expect(libelleSansSource).not.toBe(ETAT_SENTIER_FERME);
  });
});
