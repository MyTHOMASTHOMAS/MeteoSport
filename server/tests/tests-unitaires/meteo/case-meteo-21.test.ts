/**
 * CASE-METEO-21 — Cumul indisponible si une heure n'est pas valable
 * (SPEC-METEO-05 AC-3, cas limite 1 ; P-12 ; REQ-103, R-07, R-10 ;
 * ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `rain-history.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant / âge max en entrée, TZ=UTC).
 * Heure absente, sans pluie, trop ancienne ; âge max modifié.
 *
 * Frontière : bornes période → METEO-20 ; enregistrement → METEO-19 ;
 * mise en service → METEO-23 ; effet métier → TRAIL-20 / CALC-27 / PECHE-02 ;
 * âge affichage → METEO-26.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerCumulPluies` ← SRV-DOM-016 → SRV-DOM-012
 *   `rain-history.engine.ts` (`signature-server-domain.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { calculerCumulPluies } from "../../../src/domain/meteo/index.js";

const FUSEAU_PROCESSUS = "UTC";
const AGE_MAX_DEFAUT = 6;
const ZONE_Z1 = "Z1";
const DUREE_HEURES = 24;
const PLUIE_BASE_MM = 0.5;

/** Horloge — Données / Gherkin (La Réunion). */
const HORLOGE_LOCALE = "2027-01-15T10:40";

/** Historique de base : 14/01 09h00 → 15/01 10h00 — Gherkin. */
const HISTO_DEBUT = { jour: "2027-01-14", heure: 9 } as const;
const HISTO_FIN = { jour: "2027-01-15", heure: 10 } as const;

type PluieHoraire = {
  readonly debutIso: string;
  readonly pluieMm: number | null;
  readonly dateMiseAJour: string;
  readonly zoneId: string;
};

type Modification =
  | { readonly type: "aucune" }
  | {
      readonly type: "absente";
      readonly jour: string;
      readonly heure: number;
    }
  | {
      readonly type: "sans_valeur";
      readonly jour: string;
      readonly heure: number;
    }
  | {
      readonly type: "pluie";
      readonly jour: string;
      readonly heure: number;
      readonly pluieMm: number;
    }
  | {
      readonly type: "maj";
      readonly jour: string;
      readonly heure: number;
      readonly majJour: string;
      readonly majHhMm: string;
    }
  | {
      readonly type: "maj_plage";
      readonly debutJour: string;
      readonly debutHeure: number;
      readonly finJour: string;
      readonly finHeure: number;
      readonly majJour: string;
      readonly majHhMm: string;
    };

type Attente =
  | { readonly n: number; readonly disponible: true; readonly cumulMm: number }
  | { readonly n: number; readonly disponible: false };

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

function reunionVersUtc(jour: string, hhMm: string): string {
  return new Date(`${jour}T${hhMm}:00.000+04:00`).toISOString();
}

function reunionHeureVersUtc(jour: string, heure: number): string {
  return reunionVersUtc(jour, `${String(heure).padStart(2, "0")}:00`);
}

function cle(jour: string, heure: number): string {
  return `${jour}|${heure}`;
}

function listerCreneaux(): readonly {
  jour: string;
  heure: number;
  debutUtc: string;
}[] {
  const creneaux: { jour: string; heure: number; debutUtc: string }[] = [];
  let jour: string = HISTO_DEBUT.jour;
  let heure: number = HISTO_DEBUT.heure;
  while (true) {
    creneaux.push({
      jour,
      heure,
      debutUtc: reunionHeureVersUtc(jour, heure),
    });
    if (jour === HISTO_FIN.jour && heure === HISTO_FIN.heure) break;
    heure += 1;
    if (heure >= 24) {
      heure = 0;
      const [y, m, d] = jour.split("-").map(Number) as [number, number, number];
      const next = new Date(Date.UTC(y, m - 1, d + 1));
      jour = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
    }
  }
  return Object.freeze(creneaux);
}

/** Historique complet de base — 0,5 mm / heure, MAJ = début. */
function historiqueComplet(): PluieHoraire[] {
  return listerCreneaux().map(({ jour, heure, debutUtc }) =>
    gelerProfond({
      debutIso: debutUtc,
      pluieMm: PLUIE_BASE_MM,
      dateMiseAJour: debutUtc,
      zoneId: ZONE_Z1,
      _cle: cle(jour, heure),
    }),
  ) as PluieHoraire[];
}

function appliquerModification(
  base: readonly PluieHoraire[],
  mod: Modification,
): readonly PluieHoraire[] {
  // Nouvelle copie avant chaque situation — Revue.
  const copie = base.map((e) => ({ ...e })) as Array<
    PluieHoraire & { _cle?: string }
  >;

  if (mod.type === "aucune") {
    return Object.freeze(copie.map((e) => gelerProfond(e)));
  }

  if (mod.type === "absente") {
    const cible = cle(mod.jour, mod.heure);
    return Object.freeze(
      copie
        .filter((e) => (e as { _cle?: string })._cle !== cible)
        .map((e) => gelerProfond(e)),
    );
  }

  if (mod.type === "sans_valeur") {
    const cible = cle(mod.jour, mod.heure);
    return Object.freeze(
      copie.map((e) => {
        if ((e as { _cle?: string })._cle !== cible) return gelerProfond(e);
        const { pluieMm: _ignore, ...reste } = e as PluieHoraire & {
          pluieMm: number | null;
          _cle?: string;
        };
        void _ignore;
        // Heure présente sans valeur de pluie — Gherkin n°5.
        return gelerProfond({
          debutIso: reste.debutIso,
          dateMiseAJour: reste.dateMiseAJour,
          zoneId: reste.zoneId,
          pluieMm: null,
        });
      }),
    );
  }

  if (mod.type === "pluie") {
    const cible = cle(mod.jour, mod.heure);
    return Object.freeze(
      copie.map((e) => {
        if ((e as { _cle?: string })._cle !== cible) return gelerProfond(e);
        return gelerProfond({ ...e, pluieMm: mod.pluieMm });
      }),
    );
  }

  if (mod.type === "maj") {
    const cible = cle(mod.jour, mod.heure);
    const majUtc = reunionVersUtc(mod.majJour, mod.majHhMm);
    return Object.freeze(
      copie.map((e) => {
        if ((e as { _cle?: string })._cle !== cible) return gelerProfond(e);
        return gelerProfond({ ...e, dateMiseAJour: majUtc });
      }),
    );
  }

  // maj_plage : du début inclus à la fin incluse
  const majUtc = reunionVersUtc(mod.majJour, mod.majHhMm);
  const debutMs = Date.parse(reunionHeureVersUtc(mod.debutJour, mod.debutHeure));
  const finMs = Date.parse(reunionHeureVersUtc(mod.finJour, mod.finHeure));
  return Object.freeze(
    copie.map((e) => {
      const t = Date.parse(e.debutIso);
      if (t >= debutMs && t <= finMs) {
        return gelerProfond({ ...e, dateMiseAJour: majUtc });
      }
      return gelerProfond(e);
    }),
  );
}

/** Situations 1–12 — Gherkin « Une seule heure change ». */
const SITUATIONS_UNITAIRES: readonly {
  mod: Modification;
  attente: Attente;
}[] = Object.freeze([
  Object.freeze({
    mod: Object.freeze({ type: "aucune" as const }),
    attente: Object.freeze({ n: 1, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "absente" as const,
      jour: "2027-01-15",
      heure: 3,
    }),
    attente: Object.freeze({ n: 2, disponible: false as const }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "absente" as const,
      jour: "2027-01-14",
      heure: 10,
    }),
    attente: Object.freeze({ n: 3, disponible: false as const }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "absente" as const,
      jour: "2027-01-15",
      heure: 9,
    }),
    attente: Object.freeze({ n: 4, disponible: false as const }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "sans_valeur" as const,
      jour: "2027-01-15",
      heure: 3,
    }),
    attente: Object.freeze({ n: 5, disponible: false as const }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "absente" as const,
      jour: "2027-01-14",
      heure: 9,
    }),
    attente: Object.freeze({ n: 6, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "absente" as const,
      jour: "2027-01-15",
      heure: 10,
    }),
    attente: Object.freeze({ n: 7, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "pluie" as const,
      jour: "2027-01-15",
      heure: 3,
      pluieMm: 0,
    }),
    attente: Object.freeze({ n: 8, disponible: true as const, cumulMm: 11.5 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "maj" as const,
      jour: "2027-01-15",
      heure: 3,
      majJour: "2027-01-14",
      majHhMm: "21:00",
    }),
    attente: Object.freeze({ n: 9, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "maj" as const,
      jour: "2027-01-15",
      heure: 3,
      majJour: "2027-01-14",
      majHhMm: "20:59",
    }),
    attente: Object.freeze({ n: 10, disponible: false as const }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "maj" as const,
      jour: "2027-01-15",
      heure: 3,
      majJour: "2027-01-15",
      majHhMm: "03:20",
    }),
    attente: Object.freeze({ n: 11, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    mod: Object.freeze({
      type: "maj" as const,
      jour: "2027-01-15",
      heure: 3,
      majJour: "2027-01-15",
      majHhMm: "05:00",
    }),
    attente: Object.freeze({ n: 12, disponible: true as const, cumulMm: 12 }),
  }),
]);

/** Situations 13–15 — Gherkin « Arrêt de la collecte ». */
const SITUATIONS_ARRET: readonly {
  mod: Modification;
  attente: Attente;
  heuresTropAnciennes: number;
}[] = Object.freeze([
  Object.freeze({
    heuresTropAnciennes: 7,
    mod: Object.freeze({
      type: "maj_plage" as const,
      debutJour: "2027-01-14",
      debutHeure: 20,
      finJour: "2027-01-15",
      finHeure: 9,
      majJour: "2027-01-14",
      majHhMm: "20:00",
    }),
    attente: Object.freeze({ n: 13, disponible: false as const }),
  }),
  Object.freeze({
    heuresTropAnciennes: 0,
    mod: Object.freeze({
      type: "maj_plage" as const,
      debutJour: "2027-01-15",
      debutHeure: 4,
      finJour: "2027-01-15",
      finHeure: 9,
      majJour: "2027-01-15",
      majHhMm: "04:00",
    }),
    attente: Object.freeze({ n: 14, disponible: true as const, cumulMm: 12 }),
  }),
  Object.freeze({
    heuresTropAnciennes: 0,
    mod: Object.freeze({
      type: "maj_plage" as const,
      debutJour: "2027-01-14",
      debutHeure: 20,
      finJour: "2027-01-15",
      finHeure: 9,
      majJour: "2027-01-15",
      majHhMm: "10:00",
    }),
    attente: Object.freeze({ n: 15, disponible: true as const, cumulMm: 12 }),
  }),
]);

function nettoyerPourMoteur(
  historique: readonly PluieHoraire[],
): readonly PluieHoraire[] {
  return Object.freeze(
    historique.map((e) => {
      const brut = e as PluieHoraire & { _cle?: string };
      const entree: Record<string, unknown> = {
        debutIso: brut.debutIso,
        dateMiseAJour: brut.dateMiseAJour,
        zoneId: brut.zoneId,
      };
      if (brut.pluieMm !== null && brut.pluieMm !== undefined) {
        entree.pluieMm = brut.pluieMm;
      }
      // n°5 : pas de clé pluieMm du tout si null — « sans valeur »
      return gelerProfond(entree) as PluieHoraire;
    }),
  );
}

function contexteCumul(
  historique: readonly PluieHoraire[],
  ageMaxHeures: number,
): unknown {
  const [jour, hm] = HORLOGE_LOCALE.split("T") as [string, string];
  return gelerProfond({
    zoneId: ZONE_Z1,
    instantIso: reunionVersUtc(jour, hm),
    dureeHeures: DUREE_HEURES,
    ageMaxHeures,
    fuseau: FUSEAU_REUNION,
    historiques: Object.freeze({
      [ZONE_Z1]: nettoyerPourMoteur(historique),
    }),
  });
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function champ(
  objet: Record<string, unknown> | null,
  cles: readonly string[],
): unknown {
  if (!objet) return undefined;
  for (const cleNom of cles) {
    if (cleNom in objet) return objet[cleNom];
  }
  return undefined;
}

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  return null;
}

function chaine(valeur: unknown): string | null {
  if (typeof valeur === "string" && valeur.length > 0) return valeur;
  return null;
}

function booleanish(valeur: unknown): boolean | null {
  if (typeof valeur === "boolean") return valeur;
  return null;
}

function extraire(resultat: unknown): {
  disponible: boolean | null;
  cumulMm: number | null;
  aCleCumul: boolean;
} {
  const o = commeObjet(resultat);
  const statut = chaine(champ(o, ["statut", "etat"]));
  const dispo =
    booleanish(champ(o, ["disponible", "evaluable", "complet"])) ??
    (statut === "disponible"
      ? true
      : statut === "indisponible"
        ? false
        : null);

  const clesCumul = [
    "cumulMm",
    "cumul",
    "pluieMm",
    "totalMm",
    "valeur",
  ] as const;
  let aCleCumul = false;
  let cumulMm: number | null = null;
  if (o) {
    for (const c of clesCumul) {
      if (c in o) {
        aCleCumul = true;
        cumulMm = nombre(o[c]);
        break;
      }
    }
  }
  return { disponible: dispo, cumulMm, aCleCumul };
}

function verifierResultat(
  resultat: unknown,
  attente: Attente,
  libelle: string,
): void {
  const extrait = extraire(resultat);

  if (attente.disponible) {
    expect(extrait.disponible, `${libelle} : disponible`).toBe(true);
    expect(extrait.cumulMm, `${libelle} : cumulMm`).toBe(attente.cumulMm);
    return;
  }

  // Indisponible : aucune valeur, pas même un total partiel — Gherkin.
  expect(extrait.disponible, `${libelle} : indisponible`).toBe(false);
  expect(
    extrait.cumulMm,
    `${libelle} : pas de cumul numérique (≠ 0, ≠ partiel)`,
  ).toBeNull();
  if (extrait.aCleCumul) {
    const o = commeObjet(resultat)!;
    const brut = champ(o, ["cumulMm", "cumul", "pluieMm", "totalMm", "valeur"]);
    expect(
      brut === null || brut === undefined,
      `${libelle} : clé cumul absente ou null`,
    ).toBe(true);
  }
}

describe("CASE-METEO-21 — cumul indisponible si heure non valable", () => {
  it("test_CASE_METEO_21_cumul_indisponible_heure_non_valable", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBeTruthy();

    const base = historiqueComplet();
    expect(base.length).toBeGreaterThanOrEqual(26);

    // --- Situations 1 à 12 ---
    for (const { mod, attente } of SITUATIONS_UNITAIRES) {
      const historique = appliquerModification(base, mod);
      const resultat = calculerCumulPluies(
        (contexteCumul(historique, AGE_MAX_DEFAUT)) as unknown as Parameters<typeof calculerCumulPluies>[0],
      );
      verifierResultat(resultat, attente, `n°${attente.n}`);
    }

    // --- Situations 13 à 15 (arrêt de collecte) ---
    for (const { mod, attente, heuresTropAnciennes } of SITUATIONS_ARRET) {
      const historique = appliquerModification(base, mod);
      const resultat = calculerCumulPluies(
        (contexteCumul(historique, AGE_MAX_DEFAUT)) as unknown as Parameters<typeof calculerCumulPluies>[0],
      );
      verifierResultat(
        resultat,
        attente,
        `n°${attente.n} (tropAnciennes=${heuresTropAnciennes})`,
      );
    }

    // --- Âge maximal modifié : n° 10 avec 7 h → 12 mm — Gherkin ---
    const modN10: Modification = Object.freeze({
      type: "maj" as const,
      jour: "2027-01-15",
      heure: 3,
      majJour: "2027-01-14",
      majHhMm: "20:59",
    });
    const histoN10 = appliquerModification(base, modN10);
    const resultat7h = calculerCumulPluies((contexteCumul(histoN10, 7)) as unknown as Parameters<typeof calculerCumulPluies>[0]);
    verifierResultat(
      resultat7h,
      Object.freeze({ n: 10, disponible: true as const, cumulMm: 12 }),
      "n°10 avec âge max 7 h",
    );
  });
});
