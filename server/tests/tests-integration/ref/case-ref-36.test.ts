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
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerTrailForcingRepository } from "../../../src/libs/db/trail-forcing.repository.js";
import { forcageEnVigueur } from "../../../src/domain/admin/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";
import { creerServiceForcageSentier } from "../../../src/services/admin/trail-forcing.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instants Horloge — Données CASE (TZ=UTC). */
const INSTANT_ACTIF = "2026-06-15T10:00:00.000+04:00";
const INSTANT_EXPIRE = "2026-06-15T19:00:00.000+04:00";

/** Source externe fraîche — Données CASE. */
const DATE_SOURCE_OUVERT = "2026-06-15T06:00:00.000+04:00";

/** Forçage R-08 — Données CASE. */
const DATE_FORCAGE = "2026-06-15T08:00:00.000+04:00";
const EXPIRE_FORCAGE = "2026-06-15T18:00:00.000+04:00";
const AGE_MAX_HEURES = 24;

const ID_S1 = "S1";
const ID_AUTEUR = "admin-ref36";
const MOTIF_FORCAGE = "Fermeture manuelle secteur Sud";

const LIBELLE_ABSENCE =
  "aucune information d'état — disponible par défaut";
const LIBELLE_INCONNU = "inconnu — source indisponible";

const ID_J_DEP = "ref36-jonction-s1-dep";
const ID_J_ARR = "ref36-jonction-s1-arr";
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
       $1, 'Sentier S1', $2, $3,
       ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)
     )`,
    [ID_S1, ID_J_DEP, ID_J_ARR, geoJsonLineStringZ(GEO_S1)],
  );
  await accesBdd.query(
    `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
     VALUES ($1, $2, $3::timestamptz)`,
    [ID_S1, ETAT_SENTIER_OUVERT, DATE_SOURCE_OUVERT],
  );
}

async function poserForcageFerme(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO forcages (
       sentier_id, etat, auteur_id, motif, cree_le, expire_le, retire_le
     ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, NULL)`,
    [
      ID_S1,
      ETAT_SENTIER_FERME,
      ID_AUTEUR,
      MOTIF_FORCAGE,
      DATE_FORCAGE,
      EXPIRE_FORCAGE,
    ],
  );
}

async function lireEtatSourceEnBase(
  accesBdd: AccesBdd,
): Promise<{ etat: string; recue_le: string | Date } | null> {
  const resultat = await accesBdd.query(
    `SELECT etat, recue_le
       FROM etats_sources_sentiers
      WHERE sentier_id = $1
      ORDER BY recue_le DESC
      LIMIT 1`,
    [ID_S1],
  );
  const ligne = resultat.rows[0];
  if (ligne === undefined) {
    return null;
  }
  return {
    etat: String(ligne.etat),
    recue_le: ligne.recue_le as string | Date,
  };
}

async function lireInfosEtat(
  depot: DepotReferentiel,
): Promise<readonly unknown[]> {
  const infos =
    (await depot.lireInformationsEtatSentier?.(ID_S1)) ??
    (await depot.listerEtatsSourcesSentier?.(ID_S1)) ??
    [];
  return Array.isArray(infos) ? Object.freeze([...infos]) : Object.freeze([]);
}

async function lireForcagePourEvaluation(
  depotForcage: DepotForcage,
  depotReferentiel: DepotReferentiel,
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
    Object.freeze({
      forcage: entree.forcage,
      instant: entree.instant,
    }),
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
  let depotReferentiel: DepotReferentiel;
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
      depotForcage,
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
    expect(normaliserIso(sourceEnBase!.recue_le)).toBe(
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
        `UPDATE forcages
            SET retire_le = $2::timestamptz
          WHERE sentier_id = $1
            AND retire_le IS NULL`,
        [ID_S1, INSTANT_EXPIRE],
      );
    }
    await accesBdd.query(
      `DELETE FROM etats_sources_sentiers WHERE sentier_id = $1`,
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
