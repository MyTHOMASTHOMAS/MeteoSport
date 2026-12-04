/**
 * CASE-METEO-18 — Passage hors de la période couverte signalé
 * (SPEC-METEO-04 AC-3, cas limites 2 et 3 ; REQ-103, R-07 ;
 * ADR-005, ADR-007, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `passage-weather.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * Heure hors période ; après minuit non couvert ; autres passages inchangés.
 *
 * Frontière : créneau/lendemain couverts → METEO-16 ; sans zone → METEO-10/16 ;
 * multi-heures partiel → METEO-34 ; valeur manquante 3j → METEO-13 ;
 * périmé → METEO-26 ; règle/verdict → TRAIL-45 / CALC-27 ;
 * affichage → METEO-41 ; formulation message hors cas.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerMeteoAuPassage` ← SRV-DOM-016 → SRV-DOM-013
 *   `passage-weather.engine.ts` (`signature-server-domain.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { calculerMeteoAuPassage } from "../../../src/domain/meteo/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Horloge injectée — Données CASE (La Réunion UTC+4). */
const INSTANT_ISO = "2027-01-15T08:00:00.000+04:00";
const AGE_MAX_HEURES = 6;
const MAJ_ISO = "2027-01-15T07:00:00.000+04:00";

const ZONE_Z1 = "Z1";
const ZONE_Z2 = "Z2";
const ZONE_Z3 = "Z3";

const TEMP_Z1 = 21;
const TEMP_Z2 = 16;
const TEMP_Z3 = 18;

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
};

type PassageEntree = {
  readonly n: number;
  readonly zoneId: string;
  readonly debutIso: string;
  readonly finIso: string;
};

type AttenteDispo = {
  readonly n: number;
  readonly zoneId: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly previsionDebutIso: string;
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

function debutCreneau(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${jour}T${hh}:00:00.000+04:00`;
}

/**
 * Mesures distinctes par heure (même température de zone) pour détecter
 * une mauvaise heure réutilisée (revue : pas de 22h pour le passage 4).
 */
function mesuresHeure(
  temperatureC: number,
  jourOffset: number,
  heure: number,
): Omit<PrevisionHoraire, "debutIso" | "temperatureC"> {
  const cle = jourOffset * 24 + heure;
  return {
    pluieMm: temperatureC + cle * 0.01,
    ventMoyenKmh: temperatureC + cle,
    rafalesKmh: temperatureC + cle + 10,
  };
}

/**
 * Période couverte heure par heure — Données : heures non couvertes absentes.
 * Z1 : 15/01 00h → 22h ; Z2 : 15/01 00h → 16/01 23h ; Z3 : 15/01 10h → 16/01 23h.
 */
function previsionsPeriode(
  zoneId: string,
  temperatureC: number,
  debut: { jour: string; heure: number },
  fin: { jour: string; heure: number },
): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];
  const jourDebut = Number(debut.jour.slice(-2));
  const jourFin = Number(fin.jour.slice(-2));

  for (let jour = jourDebut; jour <= jourFin; jour += 1) {
    const date = `2027-01-${String(jour).padStart(2, "0")}`;
    const hMin = jour === jourDebut ? debut.heure : 0;
    const hMax = jour === jourFin ? fin.heure : 23;
    const jourOffset = jour - 15;
    for (let h = hMin; h <= hMax; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: debutCreneau(date, h),
          temperatureC,
          ...mesuresHeure(temperatureC, jourOffset, h),
        }),
      );
    }
  }
  return Object.freeze(heures);
}

function paquetZone(
  zoneId: string,
  temperatureC: number,
  debut: { jour: string; heure: number },
  fin: { jour: string; heure: number },
): unknown {
  return gelerProfond({
    zoneId,
    nom: zoneId,
    dateMiseAJour: MAJ_ISO,
    ageMaxHeures: AGE_MAX_HEURES,
    previsionsHoraires: previsionsPeriode(zoneId, temperatureC, debut, fin),
  });
}

/** Trois zones fournies à chaque passage — revue CASE. */
function previsionsParZoneCompletes(): unknown {
  return gelerProfond({
    [ZONE_Z1]: paquetZone(
      ZONE_Z1,
      TEMP_Z1,
      { jour: "2027-01-15", heure: 0 },
      { jour: "2027-01-15", heure: 22 },
    ),
    [ZONE_Z2]: paquetZone(
      ZONE_Z2,
      TEMP_Z2,
      { jour: "2027-01-15", heure: 0 },
      { jour: "2027-01-16", heure: 23 },
    ),
    [ZONE_Z3]: paquetZone(
      ZONE_Z3,
      TEMP_Z3,
      { jour: "2027-01-15", heure: 10 },
      { jour: "2027-01-16", heure: 23 },
    ),
  });
}

/** Passages — Gherkin (dates complètes ; pas besoin de se suivre). */
const PASSAGES: readonly PassageEntree[] = Object.freeze([
  Object.freeze({
    n: 1,
    zoneId: ZONE_Z3,
    debutIso: "2027-01-15T09:10:00.000+04:00",
    finIso: "2027-01-15T09:40:00.000+04:00",
  }),
  Object.freeze({
    n: 2,
    zoneId: ZONE_Z3,
    debutIso: "2027-01-15T10:10:00.000+04:00",
    finIso: "2027-01-15T10:40:00.000+04:00",
  }),
  Object.freeze({
    n: 3,
    zoneId: ZONE_Z1,
    debutIso: "2027-01-15T22:10:00.000+04:00",
    finIso: "2027-01-15T22:59:00.000+04:00",
  }),
  Object.freeze({
    n: 4,
    zoneId: ZONE_Z1,
    debutIso: "2027-01-15T23:00:00.000+04:00",
    finIso: "2027-01-15T23:40:00.000+04:00",
  }),
  Object.freeze({
    n: 5,
    zoneId: ZONE_Z1,
    debutIso: "2027-01-16T00:10:00.000+04:00",
    finIso: "2027-01-16T00:40:00.000+04:00",
  }),
  Object.freeze({
    n: 6,
    zoneId: ZONE_Z2,
    debutIso: "2027-01-16T00:40:00.000+04:00",
    finIso: "2027-01-16T00:59:00.000+04:00",
  }),
]);

const ATTENTES_DISPO: readonly AttenteDispo[] = Object.freeze([
  Object.freeze({
    n: 2,
    zoneId: ZONE_Z3,
    temperatureC: TEMP_Z3,
    pluieMm: mesuresHeure(TEMP_Z3, 0, 10).pluieMm,
    ventMoyenKmh: mesuresHeure(TEMP_Z3, 0, 10).ventMoyenKmh,
    rafalesKmh: mesuresHeure(TEMP_Z3, 0, 10).rafalesKmh,
    previsionDebutIso: debutCreneau("2027-01-15", 10),
  }),
  Object.freeze({
    n: 3,
    zoneId: ZONE_Z1,
    temperatureC: TEMP_Z1,
    pluieMm: mesuresHeure(TEMP_Z1, 0, 22).pluieMm,
    ventMoyenKmh: mesuresHeure(TEMP_Z1, 0, 22).ventMoyenKmh,
    rafalesKmh: mesuresHeure(TEMP_Z1, 0, 22).rafalesKmh,
    previsionDebutIso: debutCreneau("2027-01-15", 22),
  }),
  Object.freeze({
    n: 6,
    zoneId: ZONE_Z2,
    temperatureC: TEMP_Z2,
    pluieMm: mesuresHeure(TEMP_Z2, 1, 0).pluieMm,
    ventMoyenKmh: mesuresHeure(TEMP_Z2, 1, 0).ventMoyenKmh,
    rafalesKmh: mesuresHeure(TEMP_Z2, 1, 0).rafalesKmh,
    previsionDebutIso: debutCreneau("2027-01-16", 0),
  }),
]);

const PASSAGES_INDISPO = Object.freeze([1, 4, 5] as const);

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function texteSerialise(valeur: unknown): string {
  try {
    return JSON.stringify(valeur);
  } catch {
    return String(valeur);
  }
}

function champMesure(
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

function instantEquivalent(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
}

function nomZone(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  if (!o) return null;
  const brut = champMesure(o, [
    "zoneId",
    "nomZone",
    "zoneNom",
    "nom",
    "zone",
  ]);
  if (typeof brut === "string") return brut;
  const nested = commeObjet(brut);
  if (nested) {
    return chaine(
      champMesure(nested, ["nom", "identifiant", "zoneId", "id"]),
    );
  }
  return null;
}

function mesures(resultat: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
} {
  const o = commeObjet(resultat);
  const source =
    commeObjet(
      champMesure(o, ["mesures", "prevision", "meteo", "valeurs"]),
    ) ?? o;
  return {
    temperatureC: nombre(
      champMesure(source, ["temperatureC", "temperature", "tempC"]),
    ),
    pluieMm: nombre(
      champMesure(source, ["pluieMm", "pluie", "precipitationMm"]),
    ),
    ventMoyenKmh: nombre(
      champMesure(source, ["ventMoyenKmh", "ventMoyen", "vent"]),
    ),
    rafalesKmh: nombre(
      champMesure(source, ["rafalesKmh", "rafales", "rafale"]),
    ),
  };
}

function heureNonCouverte(resultat: unknown): string | null {
  const o = commeObjet(resultat);
  if (!o) return null;
  const brut = champMesure(o, [
    "heureNonCouverte",
    "heureDemandee",
    "heurePassage",
    "creneauDemande",
    "debutIso",
    "heure",
  ]);
  if (typeof brut === "string") return brut;
  return null;
}

/**
 * Indisponible pour heure hors période — distinct de zone absente / périmé
 * (revue CASE ; date MAJ dans le message hors périmètre).
 */
function signaleHeureNonCouverte(resultat: unknown): boolean {
  const o = commeObjet(resultat);
  if (!o) return false;
  if (o.indisponible !== true && o.disponible === true) return false;

  const motif = enTexte(
    o.motif ?? o.code ?? o.type ?? o.raison ?? o.statut ?? "",
  ).toLowerCase();
  const texte = texteSerialise(resultat).toLowerCase();

  const motifHeure =
    motif.includes("non_couverte") ||
    motif.includes("non-couverte") ||
    motif.includes("hors_periode") ||
    motif.includes("hors-periode") ||
    motif.includes("hors_periode_couverte") ||
    motif.includes("heure_absente") ||
    motif.includes("periode") ||
    motif.includes("non couverte") ||
    texte.includes("non couverte") ||
    texte.includes("hors de la période") ||
    texte.includes("hors periode") ||
    texte.includes("heure non couverte");

  const pasZoneAbsente =
    !motif.includes("sans_zone") &&
    !motif.includes("sans-zone") &&
    !motif.includes("hors_decoupage") &&
    !texte.includes("hors des zones");

  const pasPerime =
    !motif.includes("perime") &&
    !motif.includes("périmé") &&
    !motif.includes("perimee") &&
    !texte.includes("périm");

  return (
    (o.indisponible === true || motif.includes("indisponible")) &&
    motifHeure &&
    pasZoneAbsente &&
    pasPerime
  );
}

function assertSansValeurs(resultat: unknown, etiquette: string): void {
  const m = mesures(resultat);
  expect(m.temperatureC, `${etiquette} temp absente (≠ 0)`).toBeNull();
  expect(m.pluieMm, `${etiquette} pluie absente (≠ 0)`).toBeNull();
  expect(m.ventMoyenKmh, `${etiquette} vent absent (≠ 0)`).toBeNull();
  expect(m.rafalesKmh, `${etiquette} rafales absentes (≠ 0)`).toBeNull();
}

function assertPassageDispo(
  resultat: unknown,
  attente: AttenteDispo,
): void {
  expect(nomZone(resultat), `passage ${attente.n} zone`).toBe(attente.zoneId);
  const m = mesures(resultat);
  expect(m.temperatureC, `passage ${attente.n} temp`).toBe(
    attente.temperatureC,
  );
  expect(m.pluieMm, `passage ${attente.n} pluie`).toBe(attente.pluieMm);
  expect(m.ventMoyenKmh, `passage ${attente.n} vent`).toBe(
    attente.ventMoyenKmh,
  );
  expect(m.rafalesKmh, `passage ${attente.n} rafales`).toBe(
    attente.rafalesKmh,
  );
}

function assertPassageIndispo(
  resultat: unknown,
  passage: PassageEntree,
): void {
  expect(nomZone(resultat), `passage ${passage.n} zone indiquée`).toBe(
    passage.zoneId,
  );
  expect(
    signaleHeureNonCouverte(resultat),
    `passage ${passage.n} heure non couverte signalée`,
  ).toBe(true);
  assertSansValeurs(resultat, `passage ${passage.n}`);

  const heure = heureNonCouverte(resultat);
  if (heure !== null) {
    // L'heure signalée correspond au créneau du passage (début).
    const debutPassage = Date.parse(passage.debutIso);
    const heureSignalee = Date.parse(heure);
    if (Number.isFinite(heureSignalee)) {
      // Même heure commencée (troncature à l'heure) ou même instant de début.
      const debutCreneauPassage =
        Math.floor(debutPassage / 3600_000) * 3600_000;
      const debutCreneauSignale =
        Math.floor(heureSignalee / 3600_000) * 3600_000;
      expect(debutCreneauSignale).toBe(debutCreneauPassage);
    }
  }
}

describe("CASE-METEO-18 — passage hors de la période couverte", () => {
  it("test_CASE_METEO_18_passage_hors_de_la_periode_couverte", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const previsionsParZone = previsionsParZoneCompletes();

    // Heures non couvertes absentes (pas de valeurs vides) — revue CASE.
    const z1 = commeObjet(
      (previsionsParZone as Record<string, unknown>)[ZONE_Z1],
    )!;
    const horairesZ1 = z1.previsionsHoraires as PrevisionHoraire[];
    expect(
      horairesZ1.some((p) =>
        instantEquivalent(p.debutIso, debutCreneau("2027-01-15", 23)),
      ),
    ).toBe(false);
    expect(
      horairesZ1.some((p) =>
        instantEquivalent(p.debutIso, debutCreneau("2027-01-16", 0)),
      ),
    ).toBe(false);
    const z3 = commeObjet(
      (previsionsParZone as Record<string, unknown>)[ZONE_Z3],
    )!;
    const horairesZ3 = z3.previsionsHoraires as PrevisionHoraire[];
    expect(
      horairesZ3.some((p) =>
        instantEquivalent(p.debutIso, debutCreneau("2027-01-15", 9)),
      ),
    ).toBe(false);

    // Même calcul : les trois zones fournies pour chaque passage.
    const resultats: unknown[] = [];
    for (const passage of PASSAGES) {
      resultats.push(
        calculerMeteoAuPassage(
          (gelerProfond({
            zoneId: passage.zoneId,
            previsionsParZone,
            heurePassageDebut: passage.debutIso,
            heurePassageFin: passage.finIso,
            instant: INSTANT_ISO,
            ageMaxHeures: AGE_MAX_HEURES,
            fuseau: FUSEAU_REUNION,
          })) as unknown as Parameters<typeof calculerMeteoAuPassage>[0],
        ),
      );
    }
    expect(resultats).toHaveLength(6);

    // Passages disponibles : 2, 3, 6.
    for (const attente of ATTENTES_DISPO) {
      assertPassageDispo(resultats[attente.n - 1], attente);
    }

    // Passages indisponibles : 1, 4, 5 — n'empêchent pas les autres.
    for (const n of PASSAGES_INDISPO) {
      assertPassageIndispo(resultats[n - 1], PASSAGES[n - 1]!);
    }
    expect(PASSAGES_INDISPO).toHaveLength(3);

    // Passage 1 : pas la première heure de Z3 (10h / 18 °C).
    expect(mesures(resultats[0]).temperatureC).not.toBe(TEMP_Z3);
    expect(mesures(resultats[0]).temperatureC).toBeNull();

    // Passage 4 : pas la prévision de 22h00 (même temp 21 °C → mesures 22h).
    const m4 = mesures(resultats[3]);
    expect(m4.temperatureC).toBeNull();
    expect(m4.ventMoyenKmh).not.toBe(mesuresHeure(TEMP_Z1, 0, 22).ventMoyenKmh);
    expect(m4.pluieMm).toBeNull();

    // Passage 5 : pas le 15/01 à 00h00 de Z1 (21 °C).
    expect(mesures(resultats[4]).temperatureC).not.toBe(TEMP_Z1);
    expect(mesures(resultats[4]).temperatureC).toBeNull();
    expect(nomZone(resultats[4])).toBe(ZONE_Z1);
    expect(nomZone(resultats[4])).not.toBe(ZONE_Z2);

    // Passage 6 disponible malgré les indisponibles (Z2, pas Z1).
    expect(nomZone(resultats[5])).toBe(ZONE_Z2);
    expect(mesures(resultats[5]).temperatureC).toBe(TEMP_Z2);

    // Âge 1 h : à jour (seule la période est trop courte).
    expect(Date.parse(INSTANT_ISO) - Date.parse(MAJ_ISO)).toBe(1 * 3600_000);
    expect(Date.parse(INSTANT_ISO) - Date.parse(MAJ_ISO)).toBeLessThanOrEqual(
      AGE_MAX_HEURES * 3600_000,
    );
  });
});
