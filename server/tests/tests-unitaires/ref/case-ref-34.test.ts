/**
 * CASE-REF-34 — Absence historique (R-02) vs source indisponible / fermeture
 * périmée (R-07, REQ-103, REQ-104) — SPEC-REF-06 AC-4 (cas limites 2 et 3).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 6, 7 ; ADR-005, ADR-008) :
 * `trail-status.engine` via `domain/trail/index.ts` + fraîcheur datée
 * (`Object.freeze`, zéro I/O, Horloge en entrée, TZ=UTC).
 * Hors portée : forçage R-08 (`CASE-REF-36`) ;
 * trajet conseillé (`CASE-TRAIL-29`..`32`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `evaluerEtatSentier` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-046 trail-status.engine,
 *   signature-server-domain.md)
 * - `evaluerFraicheur` ← `server/src/domain/meteo/index.js`
 *   (SRV-DOM-016 → SRV-DOM-011 freshness.engine,
 *   signature-server-domain.md)
 * - `ETAT_SENTIER_FERME` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { evaluerFraicheur } from "../../../src/domain/meteo/index.js";
import {
  evaluerEtatSentier,
  type ResultatEtatSentier,
} from "../../../src/domain/trail/index.js";

/** Âge maximal d'état sentier — Données CASE. */
const AGE_MAX_HEURES = 24;

/** Date du dernier état « fermé » — Données / Résultat attendu. */
const DATE_ETAT_FERME = "2026-06-15T06:00:00+04:00";

/** Instants Horloge — Données CASE (TZ=UTC). */
const INSTANT_FRAIS = "2026-06-15T10:00:00+04:00"; // âge 4 h ≤ 24 h
const INSTANT_PERIME = "2026-06-16T10:00:00+04:00"; // âge 28 h > 24 h

/** Libellés exacts — Résultat attendu CASE. */
const LIBELLE_ABSENCE =
  "aucune information d'état — disponible par défaut";
/** Libellé affiché (CASE : « fermé »), distinct du code `ETAT_SENTIER_FERME`. */
const LIBELLE_FERME = "fermé";
const LIBELLE_INCONNU = "inconnu — source indisponible";

const ID_T_AUCUNE = "T_AUCUNE";
const ID_T_FERME_FRAIS = "T_FERME_FRAIS";
const ID_T_FERME_PERIME = "T_FERME_PERIME";

type ResultatEtatEtendu = ResultatEtatSentier & {
  readonly dateInfoEtat?: string | Date | null;
  readonly dateEtat?: string | Date | null;
  readonly etatAffiche?: string;
  readonly libelleEtat?: string;
  readonly libelle?: string;
  readonly indicateurEtat?: string;
  readonly messageEtat?: string;
  readonly invitationVerifier?: string | boolean | null;
  readonly invitationAVerifier?: string | boolean | null;
};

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

function lireLibelleEtat(resultat: ResultatEtatEtendu): string {
  const libelle =
    resultat.etatAffiche ??
    resultat.libelleEtat ??
    resultat.libelle ??
    resultat.indicateurEtat ??
    resultat.messageEtat;
  return typeof libelle === "string" ? libelle : "";
}

function lireDateInfoEtat(resultat: ResultatEtatEtendu): string | null {
  return normaliserIso(resultat.dateInfoEtat ?? resultat.dateEtat ?? null);
}

function aInvitationVerifier(resultat: ResultatEtatEtendu): boolean {
  const libelle = lireLibelleEtat(resultat).toLowerCase();
  if (
    libelle.includes("vérifier") ||
    libelle.includes("verifier") ||
    libelle.includes("invitation")
  ) {
    return true;
  }
  const invitation: unknown =
    resultat.invitationVerifier ?? resultat.invitationAVerifier;
  if (typeof invitation === "string") {
    return invitation.length > 0;
  }
  return invitation === true;
}

function evaluerSituation(entree: {
  readonly sentierId: string;
  readonly informationsEtat: readonly unknown[];
  readonly instant: Date;
}): ResultatEtatEtendu {
  const fraicheur =
    entree.informationsEtat.length === 0
      ? null
      : evaluerFraicheur(
          Object.freeze({
            dateMiseAJourSource: DATE_ETAT_FERME,
            ageMaxHeures: AGE_MAX_HEURES,
            maintenant: entree.instant,
            sourceDisponible: true,
          }),
        );

  return evaluerEtatSentier(
    Object.freeze({
      sentierId: entree.sentierId,
      sentier: Object.freeze({ id: entree.sentierId }),
      informationsEtat: Object.freeze([...entree.informationsEtat]),
      forcage: null,
      criteresDeclenches: Object.freeze([] as const),
      ageMaxHeures: AGE_MAX_HEURES,
      fraicheur,
      instant: entree.instant,
    }),
  ) as ResultatEtatEtendu;
}

describe("CASE-REF-34 — absence historique vs fermeture périmée / inconnu", () => {
  it("test_CASE_REF_34_absence_historique_disponible_defaut_et_fermeture_perimee_inconnu", () => {
    const infoFerme = Object.freeze({
      etat: ETAT_SENTIER_FERME,
      date: DATE_ETAT_FERME,
      dateInfoEtat: DATE_ETAT_FERME,
    });

    // ——— T_AUCUNE : aucune info jamais reçue (cas limite 2) ———
    const tAucune = evaluerSituation({
      sentierId: ID_T_AUCUNE,
      informationsEtat: Object.freeze([]),
      instant: new Date(INSTANT_FRAIS),
    });

    expect(tAucune.estDesactive).toBe(false);
    expect(lireDateInfoEtat(tAucune)).toBeNull();
    expect(lireLibelleEtat(tAucune)).toBe(LIBELLE_ABSENCE);

    // ——— T_FERME_FRAIS : fermé il y a 4 h ≤ 24 h ———
    const tFermeFrais = evaluerSituation({
      sentierId: ID_T_FERME_FRAIS,
      informationsEtat: Object.freeze([infoFerme]),
      instant: new Date(INSTANT_FRAIS),
    });

    expect(tFermeFrais.estDesactive).toBe(true);
    expect(lireLibelleEtat(tFermeFrais)).toBe(LIBELLE_FERME);
    expect(lireDateInfoEtat(tFermeFrais)).toBe(normaliserIso(DATE_ETAT_FERME));

    // ——— T_FERME_PERIME : même fermeture à 28 h > 24 h (cas limite 3) ———
    const tFermePerime = evaluerSituation({
      sentierId: ID_T_FERME_PERIME,
      informationsEtat: Object.freeze([infoFerme]),
      instant: new Date(INSTANT_PERIME),
    });

    expect(tFermePerime.estDesactive).toBe(false);
    expect(lireLibelleEtat(tFermePerime)).toBe(LIBELLE_INCONNU);
    expect(lireDateInfoEtat(tFermePerime)).toBe(normaliserIso(DATE_ETAT_FERME));
    expect(aInvitationVerifier(tFermePerime)).toBe(true);

    // Distinction stricte absence historique ≠ source indisponible/périmée.
    expect(lireLibelleEtat(tAucune)).not.toBe(LIBELLE_INCONNU);
    expect(lireLibelleEtat(tFermePerime)).not.toBe(LIBELLE_ABSENCE);
    expect(lireLibelleEtat(tFermePerime)).not.toBe(LIBELLE_FERME);
  });
});
