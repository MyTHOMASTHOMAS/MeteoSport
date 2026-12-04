/**
 * CASE-METEO-34 — Une prévision pour chaque heure parcourue
 * (SPEC-METEO-04 AC-5, cas limite 6 ; P-9 ; REQ-007, R-03 ;
 * ADR-005, ADR-007, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 6, 7) : moteur pur
 * `passage-weather.engine` via `domain/meteo/index.ts`
 * (`Object.freeze`, instant en entrée, TZ=UTC).
 * Coupure par créneau ; fin exclue (P-9) ; zone+heure ; heure manquante.
 *
 * Frontière : heures début/fin → CALC-04 ; vitesse variable → SPEC-CALC-01 ;
 * coupure zones → METEO-39 ; une heure → METEO-16 ; hors période → METEO-18 ;
 * aller-retour → METEO-17 ; règle sécurité → TRAIL-45 ; écran → METEO-41.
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

const FUSEAU_PROCESSUS = "UTC";
const INSTANT_ISO = "2027-01-15T08:00:00.000+04:00";
const AGE_MAX_HEURES = 6;
const MAJ_ISO = "2027-01-15T07:00:00.000+04:00";
const JOUR = "2027-01-15";
const JOUR_SUIVANT = "2027-01-16";

const ZONE_MAFATE = "Cirque de Mafate";
const ZONE_POSSESSION = "La Possession";

const LONGUEUR_KM = 8.5;
const VITESSE_KMH = 3;
const TOLERANCE_KM = 0.001;

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
};

type AttentePartie = {
  readonly debutIso: string;
  readonly finIso: string;
  readonly zoneId: string;
  readonly previsionDebutIso: string;
  readonly pluieMm: number;
  readonly temperatureC: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
  readonly longueurKm?: number;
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

function creneau(jour: string, heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${jour}T${hh}:00:00.000+04:00`;
}

function instant(jour: string, hhMm: string): string {
  return `${jour}T${hhMm}:00.000+04:00`;
}

/**
 * Mesures distinctes par heure — Données.
 * Mafate 11h et 12h : toutes les mesures identiques (parties 3 et 4 séparées).
 */
function mesuresMafate(heure: number, jour: string): Omit<PrevisionHoraire, "debutIso"> {
  if (jour === JOUR_SUIVANT && heure === 0) {
    return {
      temperatureC: 16,
      pluieMm: 6,
      ventMoyenKmh: 26,
      rafalesKmh: 36,
    };
  }
  const pluies: Record<number, number> = {
    9: 1,
    10: 12,
    11: 2,
    12: 2,
    23: 5,
  };
  const pluieMm = pluies[heure] ?? 99;
  if (heure === 11 || heure === 12) {
    return {
      temperatureC: 20,
      pluieMm,
      ventMoyenKmh: 15,
      rafalesKmh: 25,
    };
  }
  return {
    temperatureC: 20 + heure,
    pluieMm,
    ventMoyenKmh: 10 + heure,
    rafalesKmh: 20 + heure,
  };
}

function mesuresPossession(heure: number): Omit<PrevisionHoraire, "debutIso"> {
  const pluies: Record<number, number> = {
    9: 7,
    10: 8,
    11: 9,
    12: 10,
    23: 11,
  };
  return {
    temperatureC: 27 + heure,
    pluieMm: pluies[heure] ?? 88,
    ventMoyenKmh: 30 + heure,
    rafalesKmh: 40 + heure,
  };
}

function previsionsMafate(options?: {
  sans10h?: boolean;
}): readonly PrevisionHoraire[] {
  const heures = [9, 10, 11, 12, 23];
  const liste: PrevisionHoraire[] = [];
  for (const h of heures) {
    if (options?.sans10h && h === 10) continue;
    liste.push(
      gelerProfond({
        debutIso: creneau(JOUR, h),
        ...mesuresMafate(h, JOUR),
      }),
    );
  }
  liste.push(
    gelerProfond({
      debutIso: creneau(JOUR_SUIVANT, 0),
      ...mesuresMafate(0, JOUR_SUIVANT),
    }),
  );
  return Object.freeze(liste);
}

function previsionsPossession(): readonly PrevisionHoraire[] {
  return Object.freeze(
    [9, 10, 11, 12, 23].map((h) =>
      gelerProfond({
        debutIso: creneau(JOUR, h),
        ...mesuresPossession(h),
      }),
    ),
  );
}

function paquetZone(
  zoneId: string,
  previsionsHoraires: readonly PrevisionHoraire[],
): unknown {
  return gelerProfond({
    zoneId,
    nom: zoneId,
    dateMiseAJour: MAJ_ISO,
    ageMaxHeures: AGE_MAX_HEURES,
    previsionsHoraires,
  });
}

function previsionsParZoneCompletes(options?: {
  sans10hMafate?: boolean;
}): unknown {
  return gelerProfond({
    [ZONE_MAFATE]: paquetZone(
      ZONE_MAFATE,
      previsionsMafate({ sans10h: options?.sans10hMafate }),
    ),
    [ZONE_POSSESSION]: paquetZone(ZONE_POSSESSION, previsionsPossession()),
  });
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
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

/** Résultat multi-parties (tableau ou `.parties` / `.segments`). */
function extraireParties(resultat: unknown): unknown[] {
  if (Array.isArray(resultat)) return resultat;
  const o = commeObjet(resultat);
  if (!o) return [];
  const parties =
    o.parties ?? o.segments ?? o.troncons ?? o.creneaux ?? o.passages;
  if (Array.isArray(parties)) return parties;
  // Une seule partie renvoyée comme objet unique.
  return [resultat];
}

function debutPartie(partie: unknown): string | null {
  const o = commeObjet(partie);
  return chaine(
    champMesure(o, [
      "debutIso",
      "heurePassageDebut",
      "du",
      "debut",
      "heureDebut",
    ]),
  );
}

function finPartie(partie: unknown): string | null {
  const o = commeObjet(partie);
  return chaine(
    champMesure(o, [
      "finIso",
      "heurePassageFin",
      "au",
      "fin",
      "heureFin",
    ]),
  );
}

function nomZone(partie: unknown): string | null {
  const o = commeObjet(partie);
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

function heurePrevision(partie: unknown): string | null {
  const o = commeObjet(partie);
  if (!o) return null;
  const brut = champMesure(o, [
    "heurePrevision",
    "debutPrevision",
    "previsionUtilisee",
    "creneau",
    "heure",
  ]);
  if (typeof brut === "string") return brut;
  const nested = commeObjet(brut);
  if (nested) {
    return chaine(
      champMesure(nested, ["debutIso", "heure", "creneau", "debut"]),
    );
  }
  // Parfois debutIso de la prévision est distinct du début de partie.
  const prev = commeObjet(champMesure(o, ["prevision", "meteo"]));
  if (prev) {
    return chaine(
      champMesure(prev, ["debutIso", "heure", "creneau", "debut"]),
    );
  }
  return null;
}

function longueurKm(partie: unknown): number | null {
  const o = commeObjet(partie);
  return nombre(
    champMesure(o, [
      "longueurKm",
      "longueur",
      "distanceKm",
      "distance",
    ]),
  );
}

function mesures(partie: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
} {
  const o = commeObjet(partie);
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

function estIndisponible(partie: unknown): boolean {
  const o = commeObjet(partie);
  if (!o) return true;
  if (o.indisponible === true) return true;
  const statut = enTexte(
    o.statut ?? o.motif ?? o.code ?? o.raison ?? "",
  ).toLowerCase();
  if (statut.includes("indisponible") || statut.includes("manquante")) {
    return true;
  }
  return mesures(partie).pluieMm === null;
}

function calculer(
  entree: {
    readonly zoneId: string;
    readonly debutIso: string;
    readonly finIso: string;
    readonly longueurKm?: number;
    readonly vitesseKmh?: number;
  },
  previsionsParZone: unknown,
): unknown {
  return calculerMeteoAuPassage(
    (gelerProfond({
      zoneId: entree.zoneId,
      previsionsParZone,
      heurePassageDebut: entree.debutIso,
      heurePassageFin: entree.finIso,
      longueurKm: entree.longueurKm,
      vitesseKmh: entree.vitesseKmh,
      instant: INSTANT_ISO,
      ageMaxHeures: AGE_MAX_HEURES,
      fuseau: FUSEAU_REUNION,
    })) as unknown as Parameters<typeof calculerMeteoAuPassage>[0],
  );
}

/**
 * Plusieurs segments zone déjà fournis (changement de zone hors METEO-39).
 */
function calculerSegments(
  segments: readonly {
    readonly zoneId: string;
    readonly debutIso: string;
    readonly finIso: string;
  }[],
  previsionsParZone: unknown,
): unknown[] {
  const toutes: unknown[] = [];
  for (const seg of segments) {
    const resultat = calculer(seg, previsionsParZone);
    toutes.push(...extraireParties(resultat));
  }
  return toutes;
}

function assertPartie(
  partie: unknown,
  attente: AttentePartie,
  etiquette: string,
): void {
  const debut = debutPartie(partie);
  const fin = finPartie(partie);
  expect(debut, `${etiquette} début`).not.toBeNull();
  expect(fin, `${etiquette} fin`).not.toBeNull();
  expect(instantEquivalent(debut!, attente.debutIso), `${etiquette} du`).toBe(
    true,
  );
  expect(instantEquivalent(fin!, attente.finIso), `${etiquette} au`).toBe(true);
  expect(Date.parse(fin!) > Date.parse(debut!), `${etiquette} durée > 0`).toBe(
    true,
  );

  expect(nomZone(partie), `${etiquette} zone`).toBe(attente.zoneId);

  const heure = heurePrevision(partie);
  expect(heure, `${etiquette} heure prévision`).not.toBeNull();
  expect(
    instantEquivalent(heure!, attente.previsionDebutIso),
    `${etiquette} créneau`,
  ).toBe(true);

  const m = mesures(partie);
  expect(m.pluieMm, `${etiquette} pluie`).toBe(attente.pluieMm);
  expect(m.temperatureC, `${etiquette} temp`).toBe(attente.temperatureC);
  expect(m.ventMoyenKmh, `${etiquette} vent`).toBe(attente.ventMoyenKmh);
  expect(m.rafalesKmh, `${etiquette} rafales`).toBe(attente.rafalesKmh);

  // Pas une moyenne des heures voisines.
  expect(m.pluieMm).not.toBe((1 + 12) / 2);

  if (attente.longueurKm !== undefined) {
    const long = longueurKm(partie);
    expect(long, `${etiquette} longueur`).not.toBeNull();
    expect(Math.abs(long! - attente.longueurKm)).toBeLessThanOrEqual(
      TOLERANCE_KM,
    );
  }
}

function assertChainage(parties: unknown[]): void {
  for (let i = 0; i < parties.length - 1; i += 1) {
    const fin = finPartie(parties[i]);
    const debutSuivant = debutPartie(parties[i + 1]);
    expect(fin).not.toBeNull();
    expect(debutSuivant).not.toBeNull();
    expect(
      instantEquivalent(fin!, debutSuivant!),
      `fin partie ${i + 1} = début ${i + 2}`,
    ).toBe(true);
  }
}

const M9 = mesuresMafate(9, JOUR);
const M10 = mesuresMafate(10, JOUR);
const M11 = mesuresMafate(11, JOUR);
const M12 = mesuresMafate(12, JOUR);
const M23 = mesuresMafate(23, JOUR);
const M00 = mesuresMafate(0, JOUR_SUIVANT);
const P10 = mesuresPossession(10);
const P11 = mesuresPossession(11);

describe("CASE-METEO-34 — une prévision par heure parcourue", () => {
  it("test_CASE_METEO_34_une_prevision_par_heure_parcourue", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBe("Indian/Reunion");

    const previsions = previsionsParZoneCompletes();

    // --- Traversée de plusieurs heures (8,5 km, 09h20 → 12h10) ---
    const traversee = calculer(
      {
        zoneId: ZONE_MAFATE,
        debutIso: instant(JOUR, "09:20"),
        finIso: instant(JOUR, "12:10"),
        longueurKm: LONGUEUR_KM,
        vitesseKmh: VITESSE_KMH,
      },
      previsions,
    );
    const partiesTraversee = extraireParties(traversee);
    expect(partiesTraversee, "4 parties").toHaveLength(4);
    assertChainage(partiesTraversee);

    const attentesTraversee: readonly AttentePartie[] = Object.freeze([
      Object.freeze({
        debutIso: instant(JOUR, "09:20"),
        finIso: instant(JOUR, "10:00"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 9),
        pluieMm: 1,
        temperatureC: M9.temperatureC,
        ventMoyenKmh: M9.ventMoyenKmh,
        rafalesKmh: M9.rafalesKmh,
        longueurKm: 2,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "10:00"),
        finIso: instant(JOUR, "11:00"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 10),
        pluieMm: 12,
        temperatureC: M10.temperatureC,
        ventMoyenKmh: M10.ventMoyenKmh,
        rafalesKmh: M10.rafalesKmh,
        longueurKm: 3,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "11:00"),
        finIso: instant(JOUR, "12:00"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 11),
        pluieMm: 2,
        temperatureC: M11.temperatureC,
        ventMoyenKmh: M11.ventMoyenKmh,
        rafalesKmh: M11.rafalesKmh,
        longueurKm: 3,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "12:00"),
        finIso: instant(JOUR, "12:10"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 12),
        pluieMm: 2,
        temperatureC: M12.temperatureC,
        ventMoyenKmh: M12.ventMoyenKmh,
        rafalesKmh: M12.rafalesKmh,
        longueurKm: 0.5,
      }),
    ]);

    for (let i = 0; i < attentesTraversee.length; i += 1) {
      assertPartie(
        partiesTraversee[i],
        attentesTraversee[i]!,
        `traversée partie ${i + 1}`,
      );
    }

    // Parties 3 et 4 séparées malgré mesures identiques.
    expect(partiesTraversee[2]).not.toBe(partiesTraversee[3]);
    expect(mesures(partiesTraversee[2]).pluieMm).toBe(
      mesures(partiesTraversee[3]).pluieMm,
    );
    expect(
      instantEquivalent(
        debutPartie(partiesTraversee[2])!,
        debutPartie(partiesTraversee[3])!,
      ),
    ).toBe(false);

    const sommeLongueurs = partiesTraversee.reduce((acc: number, p) => {
      const l = longueurKm(p);
      return acc + (l ?? 0);
    }, 0);
    expect(Math.abs(sommeLongueurs - LONGUEUR_KM)).toBeLessThanOrEqual(
      TOLERANCE_KM,
    );

    // Pas seulement l'heure de début ou du milieu.
    expect(mesures(partiesTraversee[0]).pluieMm).toBe(1);
    expect(mesures(partiesTraversee[1]).pluieMm).toBe(12);
    expect(partiesTraversee).toHaveLength(4);

    // --- Début et fin du passage (P-9 : fin exclue) ---
    const casFin: readonly {
      n: number;
      debut: string;
      fin: string;
      heures: readonly string[];
    }[] = Object.freeze([
      Object.freeze({
        n: 1,
        debut: instant(JOUR, "09:20"),
        fin: instant(JOUR, "10:00"),
        heures: Object.freeze([creneau(JOUR, 9)]),
      }),
      Object.freeze({
        n: 2,
        debut: instant(JOUR, "09:20"),
        fin: instant(JOUR, "10:01"),
        heures: Object.freeze([creneau(JOUR, 9), creneau(JOUR, 10)]),
      }),
      Object.freeze({
        n: 3,
        debut: instant(JOUR, "10:00"),
        fin: instant(JOUR, "11:00"),
        heures: Object.freeze([creneau(JOUR, 10)]),
      }),
      Object.freeze({
        n: 4,
        debut: instant(JOUR, "23:30"),
        fin: instant(JOUR_SUIVANT, "00:30"),
        heures: Object.freeze([
          creneau(JOUR, 23),
          creneau(JOUR_SUIVANT, 0),
        ]),
      }),
    ]);

    for (const cas of casFin) {
      const parties = extraireParties(
        calculer(
          {
            zoneId: ZONE_MAFATE,
            debutIso: cas.debut,
            finIso: cas.fin,
          },
          previsions,
        ),
      );
      expect(parties, `cas fin n°${cas.n} nb parties`).toHaveLength(
        cas.heures.length,
      );
      const heuresObtenues = parties.map((p) => heurePrevision(p)!);
      for (let i = 0; i < cas.heures.length; i += 1) {
        expect(
          instantEquivalent(heuresObtenues[i]!, cas.heures[i]!),
          `cas fin n°${cas.n} heure ${i + 1}`,
        ).toBe(true);
      }

      if (cas.n === 1) {
        // 10h00 exclue.
        expect(
          heuresObtenues.some((h) =>
            instantEquivalent(h, creneau(JOUR, 10)),
          ),
        ).toBe(false);
      }
      if (cas.n === 2) {
        expect(
          heuresObtenues.some((h) =>
            instantEquivalent(h, creneau(JOUR, 10)),
          ),
        ).toBe(true);
      }
      if (cas.n === 4) {
        expect(mesures(parties[0]).pluieMm).toBe(M23.pluieMm);
        expect(mesures(parties[1]).pluieMm).toBe(M00.pluieMm);
      }
    }

    // --- Changement de zone et d'heure (zones fournies) ---
    const partiesZones = calculerSegments(
      Object.freeze([
        Object.freeze({
          zoneId: ZONE_MAFATE,
          debutIso: instant(JOUR, "09:20"),
          finIso: instant(JOUR, "10:30"),
        }),
        Object.freeze({
          zoneId: ZONE_POSSESSION,
          debutIso: instant(JOUR, "10:30"),
          finIso: instant(JOUR, "11:10"),
        }),
      ]),
      previsions,
    );
    expect(partiesZones, "4 parties zone+heure").toHaveLength(4);
    assertChainage(partiesZones);

    const attentesZones: readonly AttentePartie[] = Object.freeze([
      Object.freeze({
        debutIso: instant(JOUR, "09:20"),
        finIso: instant(JOUR, "10:00"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 9),
        pluieMm: 1,
        temperatureC: M9.temperatureC,
        ventMoyenKmh: M9.ventMoyenKmh,
        rafalesKmh: M9.rafalesKmh,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "10:00"),
        finIso: instant(JOUR, "10:30"),
        zoneId: ZONE_MAFATE,
        previsionDebutIso: creneau(JOUR, 10),
        pluieMm: 12,
        temperatureC: M10.temperatureC,
        ventMoyenKmh: M10.ventMoyenKmh,
        rafalesKmh: M10.rafalesKmh,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "10:30"),
        finIso: instant(JOUR, "11:00"),
        zoneId: ZONE_POSSESSION,
        previsionDebutIso: creneau(JOUR, 10),
        pluieMm: 8,
        temperatureC: P10.temperatureC,
        ventMoyenKmh: P10.ventMoyenKmh,
        rafalesKmh: P10.rafalesKmh,
      }),
      Object.freeze({
        debutIso: instant(JOUR, "11:00"),
        finIso: instant(JOUR, "11:10"),
        zoneId: ZONE_POSSESSION,
        previsionDebutIso: creneau(JOUR, 11),
        pluieMm: 9,
        temperatureC: P11.temperatureC,
        ventMoyenKmh: P11.ventMoyenKmh,
        rafalesKmh: P11.rafalesKmh,
      }),
    ]);

    for (let i = 0; i < attentesZones.length; i += 1) {
      assertPartie(
        partiesZones[i],
        attentesZones[i]!,
        `zone+heure partie ${i + 1}`,
      );
    }

    // Pas une seule zone pour tout le passage.
    expect(nomZone(partiesZones[0])).toBe(ZONE_MAFATE);
    expect(nomZone(partiesZones[2])).toBe(ZONE_POSSESSION);
    expect(nomZone(partiesZones[3])).toBe(ZONE_POSSESSION);

    // --- Heure manquante (nouvelle copie sans 10h00 Mafate) ---
    const sans10h = previsionsParZoneCompletes({ sans10hMafate: true });
    const partiesSans10 = extraireParties(
      calculer(
        {
          zoneId: ZONE_MAFATE,
          debutIso: instant(JOUR, "09:20"),
          finIso: instant(JOUR, "12:10"),
          longueurKm: LONGUEUR_KM,
          vitesseKmh: VITESSE_KMH,
        },
        sans10h,
      ),
    );
    expect(partiesSans10).toHaveLength(4);

    // Partie 10h–11h indisponible ; les 3 autres inchangées.
    assertPartie(partiesSans10[0], attentesTraversee[0]!, "sans10 partie 1");
    expect(estIndisponible(partiesSans10[1]), "partie 10h indisponible").toBe(
      true,
    );
    expect(mesures(partiesSans10[1]).pluieMm).toBeNull();
    expect(mesures(partiesSans10[1]).pluieMm).not.toBe(1);
    expect(mesures(partiesSans10[1]).pluieMm).not.toBe(2);
    // Pas de moyenne 1 et 2 mm.
    expect(mesures(partiesSans10[1]).pluieMm).not.toBe(1.5);

    assertPartie(partiesSans10[2], attentesTraversee[2]!, "sans10 partie 3");
    assertPartie(partiesSans10[3], attentesTraversee[3]!, "sans10 partie 4");

    const avecMeteo = partiesSans10.filter((p) => !estIndisponible(p));
    expect(avecMeteo, "3 parties sur 4 avec météo").toHaveLength(3);
  });
});
