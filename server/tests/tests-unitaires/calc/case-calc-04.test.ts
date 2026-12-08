/**
 * CASE-CALC-04 — Cumul des heures de passage (aller/retour), plage
 * entrée–sortie, coucher du soleil et arrondi d'affichage
 * (SPEC-CALC-01 AC-4, R-03, ADR-005, ADR-008, ADR-011 pt 7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : formule effort / D+ → CASE-CALC-01 / 02 ;
 * découpage horaire METEO → CASE-METEO-*.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerHeuresPassage` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-033 travel-time.engine, signature-server-domain.md ;
 *   candidat confirmé CASE-ARCH-08)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirTempsAffichage` ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import { arrondirTempsAffichage } from "@meteosport/shared/utils/display-rounding.utils.js";

import {
  calculerHeuresPassage,
  type ContexteCalcul,
  type PassageTroncon,
  type ResultatHeuresPassage,
} from "../../../src/domain/calc/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données CASE — départs (ISO avec offset La Réunion UTC+4). */
const DEPART_NOMINAL = "2026-12-01T06:00:00+04:00";
const DEPART_TARDIF = "2026-12-01T17:00:00+04:00";
const DEPART_NOCTURNE = "2026-12-01T21:00:00+04:00";

/** Données CASE — coucher du soleil injecté. */
const COUCHER_SOLEIL = "2026-12-01T18:35:00+04:00";

/** Données CASE — durées (min). */
const DUREES = Object.freeze({
  t1Aller: 90,
  t2Aller: 120,
  t2Retour: 75,
  t1Retour: 60,
  totalAllerRetour: 345,
});

/** Résultat attendu — plages en heure locale Réunion (affichage). */
const PLAGES_ATTENDUES = Object.freeze({
  t1Aller: Object.freeze({ entree: "06:00", sortie: "07:30" }),
  t2Aller: Object.freeze({ entree: "07:30", sortie: "09:30" }),
  t2Retour: Object.freeze({ entree: "09:30", sortie: "10:45" }),
  t1Retour: Object.freeze({ entree: "10:45", sortie: "11:45" }),
  arriveeAller: "09:30",
  retourAuDepart: "11:45",
});

/** Cas limite 6 — arrivées. */
const ARRIVEE_APRES_COUCHER = "2026-12-01T22:45:00+04:00";
const ARRIVEE_APRES_MINUIT = "2026-12-02T02:45:00+04:00";

/**
 * Exemple Résultat attendu : 73 min bruts conservés pour le cumul,
 * affichés 75 min (1 h 15) par pas de 5.
 */
const EXEMPLE_ARRONDI = Object.freeze({
  brutMin: 73,
  afficheMin: 75,
});

const TRONCONS_ALLER = Object.freeze([
  Object.freeze({
    identifiant: "T1",
    sens: "aller" as const,
    tempsEstimeMinutes: DUREES.t1Aller,
    denivelePositifM: 200,
    deniveleNegatifM: 50,
    altitudes: Object.freeze([800, 1000]),
  }),
  Object.freeze({
    identifiant: "T2",
    sens: "aller" as const,
    tempsEstimeMinutes: DUREES.t2Aller,
    denivelePositifM: 300,
    deniveleNegatifM: 100,
    altitudes: Object.freeze([1000, 1200]),
  }),
]);

/** Retour : dénivelé inversé, durées Données (T2 inv. 75, T1 inv. 60). */
const TRONCONS_RETOUR = Object.freeze([
  Object.freeze({
    identifiant: "T2",
    sens: "retour" as const,
    tempsEstimeMinutes: DUREES.t2Retour,
    denivelePositifM: 100,
    deniveleNegatifM: 300,
    altitudes: Object.freeze([1200, 1000]),
  }),
  Object.freeze({
    identifiant: "T1",
    sens: "retour" as const,
    tempsEstimeMinutes: DUREES.t1Retour,
    denivelePositifM: 50,
    deniveleNegatifM: 200,
    altitudes: Object.freeze([1000, 800]),
  }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function contexteHeures(heureDepartIso: string): ContexteCalcul {
  return gelerProfond({
    heureDepart: heureDepartIso,
    coucherSoleil: COUCHER_SOLEIL,
    trajet: {
      type: "choisi",
      allerRetour: true,
      troncons: [...TRONCONS_ALLER, ...TRONCONS_RETOUR],
    },
    parametres: {
      pasArrondiAffichageMinutes: 5,
    },
  });
}

function hhmmLocalReunion(isoOuDate: string | Date): string {
  const d = typeof isoOuDate === "string" ? new Date(isoOuDate) : isoOuDate;
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Indian/Reunion",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const heure = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "";
  return `${heure}:${minute}`;
}

function passage(
  resultat: ResultatHeuresPassage,
  identifiant: string,
  sens: "aller" | "retour",
): PassageTroncon {
  const trouve = resultat.passages.find(
    (p) => p.identifiant === identifiant && p.sens === sens,
  );
  expect(trouve, `passage ${identifiant}/${sens} absent`).toBeDefined();
  return trouve!;
}

describe("CASE-CALC-04 — heures de passage aller/retour et coucher du soleil", () => {
  it("test_CASE_CALC_04_heures_passage_cumul_aller_retour_et_coucher_soleil", () => {
    // Vitest force TZ=UTC (ADR-011 pt 7) — indépendance fuseau machine.
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // --- Départ nominal 06:00+04:00 ---
    const nominal = calculerHeuresPassage(contexteHeures(DEPART_NOMINAL));

    const t1Aller = passage(nominal, "T1", "aller");
    const t2Aller = passage(nominal, "T2", "aller");
    const t2Retour = passage(nominal, "T2", "retour");
    const t1Retour = passage(nominal, "T1", "retour");

    expect(hhmmLocalReunion(t1Aller.entree)).toBe(
      PLAGES_ATTENDUES.t1Aller.entree,
    );
    expect(hhmmLocalReunion(t1Aller.sortie)).toBe(
      PLAGES_ATTENDUES.t1Aller.sortie,
    );
    expect(hhmmLocalReunion(t2Aller.entree)).toBe(
      PLAGES_ATTENDUES.t2Aller.entree,
    );
    expect(hhmmLocalReunion(t2Aller.sortie)).toBe(
      PLAGES_ATTENDUES.t2Aller.sortie,
    );
    expect(hhmmLocalReunion(t2Aller.sortie)).toBe(
      PLAGES_ATTENDUES.arriveeAller,
    );

    // Retour commence à l'arrivée aller ; durées retour Données (dénivelé inverse).
    expect(hhmmLocalReunion(t2Retour.entree)).toBe(
      PLAGES_ATTENDUES.t2Retour.entree,
    );
    expect(hhmmLocalReunion(t2Retour.sortie)).toBe(
      PLAGES_ATTENDUES.t2Retour.sortie,
    );
    expect(hhmmLocalReunion(t1Retour.entree)).toBe(
      PLAGES_ATTENDUES.t1Retour.entree,
    );
    expect(hhmmLocalReunion(t1Retour.sortie)).toBe(
      PLAGES_ATTENDUES.t1Retour.sortie,
    );
    expect(hhmmLocalReunion(t1Retour.sortie)).toBe(
      PLAGES_ATTENDUES.retourAuDepart,
    );

    // Aucune pause intégrée : durée totale exacte 345 min.
    expect(nominal.dureeTotaleMinutes).toBe(DUREES.totalAllerRetour);
    expect(
      DUREES.t1Aller + DUREES.t2Aller + DUREES.t2Retour + DUREES.t1Retour,
    ).toBe(DUREES.totalAllerRetour);

    // Arrondi aux 5 min à l'affichage uniquement (calcul interne exact).
    expect(arrondirTempsAffichage(EXEMPLE_ARRONDI.brutMin)).toBe(
      EXEMPLE_ARRONDI.afficheMin,
    );

    // --- Cas limite 6 : départ 17:00 → arrivée 22:45, après coucher, pas minuit ---
    const tardif = calculerHeuresPassage(contexteHeures(DEPART_TARDIF));
    expect(hhmmLocalReunion(tardif.heureArrivee!)).toBe(
      hhmmLocalReunion(ARRIVEE_APRES_COUCHER),
    );
    expect(tardif.apresCoucherSoleil).toBe(true);
    expect(tardif.apresMinuit).toBe(false);

    // --- Cas limite 6 : départ 21:00 → arrivée 02:45+1j, après coucher et minuit ---
    const nocturne = calculerHeuresPassage(contexteHeures(DEPART_NOCTURNE));
    expect(nocturne.heureArrivee).toBe(ARRIVEE_APRES_MINUIT);
    expect(hhmmLocalReunion(nocturne.heureArrivee!)).toBe("02:45");
    expect(nocturne.apresCoucherSoleil).toBe(true);
    expect(nocturne.apresMinuit).toBe(true);
  });
});
