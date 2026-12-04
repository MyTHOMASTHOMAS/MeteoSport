/**
 * CASE-METEO-20 — Cumul exact sur les heures terminées
 * (SPEC-METEO-05 AC-2, R-10 ; P-10 ; ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `rain-history.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant / durée / zone en entrée, TZ=UTC).
 * Neuf cumuls ; historiques complets Z1+Z2 ; ordre inverse.
 *
 * Frontière : enregistrement → METEO-19 ; trou / trop ancienne → METEO-21 ;
 * mise en service → METEO-23 ; non-affichage → METEO-22 ;
 * effet règle → TRAIL-20 / CALC-26 / PECHE-02.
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
const AGE_MAX_HEURES = 6;
const ZONE_Z1 = "Z1";
const ZONE_Z2 = "Z2";

/** Début / fin de l'historique fourni — Gherkin (La Réunion). */
const HISTO_DEBUT = { jour: "2027-01-13", heure: 9 } as const;
const HISTO_FIN = { jour: "2027-01-15", heure: 11 } as const;

type PluieHoraire = {
  readonly debutIso: string;
  readonly pluieMm: number;
  readonly dateMiseAJour: string;
  readonly zoneId: string;
};

type AttenteCumul = {
  readonly n: number;
  readonly zoneId: string;
  readonly horloge: string;
  readonly dureeHeures: number;
  readonly debutPeriode: string;
  readonly finPeriode: string;
  readonly cumulMm: number;
};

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

/** Instant La Réunion → ISO UTC (Données : fournies en UTC). */
function reunionVersUtc(jour: string, hhMm: string): string {
  return new Date(`${jour}T${hhMm}:00.000+04:00`).toISOString();
}

function reunionHeureVersUtc(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return reunionVersUtc(jour, `${hh}:00`);
}

/**
 * Pluies non nulles de Z1 — Gherkin (clés = jour|heure locales).
 * Toutes les autres heures de la période = 0 mm.
 */
const PLUIES_Z1_NON_NULLES: Readonly<Record<string, number>> = Object.freeze({
  "2027-01-13|9": 60,
  "2027-01-13|10": 5,
  "2027-01-14|9": 40,
  "2027-01-14|10": 4,
  "2027-01-14|18": 1.5,
  "2027-01-14|23": 0.5,
  "2027-01-15|7": 1,
  "2027-01-15|8": 2,
  "2027-01-15|9": 3,
  "2027-01-15|10": 30,
  "2027-01-15|11": 20,
});

/** Neuf demandes — Gherkin / Résultat attendu. */
const ATTENTES: readonly AttenteCumul[] = Object.freeze([
  Object.freeze({
    n: 1,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:40",
    dureeHeures: 1,
    debutPeriode: "2027-01-15T09:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 3,
  }),
  Object.freeze({
    n: 2,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:40",
    dureeHeures: 3,
    debutPeriode: "2027-01-15T07:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 6,
  }),
  Object.freeze({
    n: 3,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:40",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T10:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 12,
  }),
  Object.freeze({
    n: 4,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:40",
    dureeHeures: 48,
    debutPeriode: "2027-01-13T10:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 57,
  }),
  Object.freeze({
    n: 5,
    zoneId: ZONE_Z2,
    horloge: "2027-01-15T10:40",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T10:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 120,
  }),
  Object.freeze({
    n: 6,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T09:59",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T09:00",
    finPeriode: "2027-01-15T09:00",
    cumulMm: 49,
  }),
  Object.freeze({
    n: 7,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:00",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T10:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 12,
  }),
  Object.freeze({
    n: 8,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T10:59",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T10:00",
    finPeriode: "2027-01-15T10:00",
    cumulMm: 12,
  }),
  Object.freeze({
    n: 9,
    zoneId: ZONE_Z1,
    horloge: "2027-01-15T11:00",
    dureeHeures: 24,
    debutPeriode: "2027-01-14T11:00",
    finPeriode: "2027-01-15T11:00",
    cumulMm: 38,
  }),
]);

/** Parcourt chaque heure de début de HISTO_DEBUT à HISTO_FIN inclus. */
function listerCreneauxHistorique(): readonly {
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
    if (jour === HISTO_FIN.jour && heure === HISTO_FIN.heure) {
      break;
    }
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

function construireHistoriqueZone(
  zoneId: string,
  ordre: "chrono" | "inverse",
): readonly PluieHoraire[] {
  const creneaux = listerCreneauxHistorique();
  const entrees: PluieHoraire[] = creneaux.map(({ jour, heure, debutUtc }) => {
    const cle = `${jour}|${heure}`;
    const pluieMm =
      zoneId === ZONE_Z1 ? (PLUIES_Z1_NON_NULLES[cle] ?? 0) : 5;
    return gelerProfond({
      debutIso: debutUtc,
      pluieMm,
      // Date de mise à jour = heure de début — Données.
      dateMiseAJour: debutUtc,
      zoneId,
    });
  });
  if (ordre === "inverse") {
    entrees.reverse();
  }
  return Object.freeze(entrees);
}

function horlogeVersUtc(horlogeLocale: string): string {
  // "2027-01-15T10:40" → ISO UTC
  const [jour, hm] = horlogeLocale.split("T") as [string, string];
  return reunionVersUtc(jour, hm);
}

function periodeLocaleVersUtc(periodeLocale: string): string {
  const [jour, hm] = periodeLocale.split("T") as [string, string];
  return reunionVersUtc(jour, hm);
}

function contexteCumul(
  attente: AttenteCumul,
  histoZ1: readonly PluieHoraire[],
  histoZ2: readonly PluieHoraire[],
): unknown {
  return gelerProfond({
    zoneId: attente.zoneId,
    instantIso: horlogeVersUtc(attente.horloge),
    dureeHeures: attente.dureeHeures,
    ageMaxHeures: AGE_MAX_HEURES,
    fuseau: FUSEAU_REUNION,
    // Historiques complets des deux zones, sans filtre préalable — Revue.
    historiques: Object.freeze({
      [ZONE_Z1]: histoZ1,
      [ZONE_Z2]: histoZ2,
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
  for (const cle of cles) {
    if (cle in objet) return objet[cle];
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

function instantEquivalent(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
}

function extraireCumul(resultat: unknown): {
  disponible: boolean | null;
  cumulMm: number | null;
  debutPeriode: string | null;
  finPeriode: string | null;
} {
  const o = commeObjet(resultat);
  const periode = commeObjet(
    champ(o, ["periode", "fenetre", "periodeCouverte"]),
  );
  const dispo =
    booleanish(champ(o, ["disponible", "evaluable", "complet"])) ??
    (chaine(champ(o, ["statut", "etat"])) === "disponible"
      ? true
      : chaine(champ(o, ["statut", "etat"])) === "indisponible"
        ? false
        : null);

  return {
    disponible: dispo,
    cumulMm: nombre(
      champ(o, ["cumulMm", "cumul", "pluieMm", "totalMm", "valeur"]),
    ),
    debutPeriode: chaine(
      champ(periode, ["debutIso", "debut", "debutPeriode"]) ??
        champ(o, [
          "debutPeriodeIso",
          "periodeDebutIso",
          "debutPeriode",
          "debutIso",
        ]),
    ),
    finPeriode: chaine(
      champ(periode, ["finIso", "fin", "finPeriode"]) ??
        champ(o, ["finPeriodeIso", "periodeFinIso", "finPeriode", "finIso"]),
    ),
  };
}

function verifierCumul(
  resultat: unknown,
  attente: AttenteCumul,
  libelle: string,
): void {
  const extrait = extraireCumul(resultat);

  expect(extrait.disponible, `${libelle} : disponible`).toBe(true);
  expect(extrait.cumulMm, `${libelle} : cumulMm`).toBe(attente.cumulMm);

  const debutAttendu = periodeLocaleVersUtc(attente.debutPeriode);
  const finAttendue = periodeLocaleVersUtc(attente.finPeriode);

  expect(extrait.debutPeriode, `${libelle} : début période`).not.toBeNull();
  expect(extrait.finPeriode, `${libelle} : fin période`).not.toBeNull();
  expect(
    instantEquivalent(extrait.debutPeriode!, debutAttendu),
    `${libelle} : début = ${attente.debutPeriode} (got ${extrait.debutPeriode})`,
  ).toBe(true);
  expect(
    instantEquivalent(extrait.finPeriode!, finAttendue),
    `${libelle} : fin = ${attente.finPeriode} (got ${extrait.finPeriode})`,
  ).toBe(true);
}

function executerSerie(
  attentes: readonly AttenteCumul[],
  histoZ1: readonly PluieHoraire[],
  histoZ2: readonly PluieHoraire[],
  suffixe: string,
): void {
  for (const attente of attentes) {
    const contexte = contexteCumul(attente, histoZ1, histoZ2);
    const resultat = calculerCumulPluies((contexte) as unknown as Parameters<typeof calculerCumulPluies>[0]);
    verifierCumul(
      resultat,
      attente,
      `n°${attente.n} ${suffixe} zone=${attente.zoneId} @${attente.horloge} ${attente.dureeHeures}h`,
    );
  }
}

describe("CASE-METEO-20 — cumul exact des heures terminées", () => {
  it("test_CASE_METEO_20_cumul_exact_des_heures_terminees", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBeTruthy();

    const histoZ1 = construireHistoriqueZone(ZONE_Z1, "chrono");
    const histoZ2 = construireHistoriqueZone(ZONE_Z2, "chrono");

    // Historique fourni : toutes les heures des deux zones (Données).
    expect(histoZ1.length).toBe(histoZ2.length);
    expect(histoZ1.length).toBeGreaterThan(48);

    // Série nominale — 9 cumuls séparés, chacun disponible.
    executerSerie(ATTENTES, histoZ1, histoZ2, "chrono");

    // Ordre inverse des heures fournies — mêmes résultats (Gherkin Et).
    const histoZ1Inv = construireHistoriqueZone(ZONE_Z1, "inverse");
    const histoZ2Inv = construireHistoriqueZone(ZONE_Z2, "inverse");
    expect(histoZ1Inv[0]!.debutIso).not.toBe(histoZ1[0]!.debutIso);
    executerSerie(ATTENTES, histoZ1Inv, histoZ2Inv, "heures-inversees");

    // Calculs dans l'ordre inverse — pas de réutilisation des premiers résultats.
    const attentesInversees = Object.freeze([...ATTENTES].reverse());
    executerSerie(
      attentesInversees,
      histoZ1,
      histoZ2,
      "calculs-inverses",
    );
  });
});
