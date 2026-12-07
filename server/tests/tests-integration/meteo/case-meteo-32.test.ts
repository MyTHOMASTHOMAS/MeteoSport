/**
 * CASE-METEO-32 — Départ passé : dernière prévision à jour gardée
 * (SPEC-METEO-04 AC-4, cas limite 4 ; REQ-103, REQ-104, R-07 ;
 * ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 10, 14) : services réels +
 * `Horloge` pilotable + `SourceSimulee` + `db-test` (TZ=UTC, sans purge) ;
 * 3 collectes ; évaluation directe de l'itinéraire préparé (pas de route
 * de réouverture) ; vue horaire sans heures passées.
 *
 * Frontière : refus départ modifié → TRAIL-04 ; réouverture UI hors scope ;
 * heures passage → CALC-04 ; choix créneau → METEO-16 ; vue horaire
 * complète → METEO-14 ; âge autres données → METEO-26 ; pluies → METEO-22/23 ;
 * verdict / messages hors cas.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceCollecteMeteo` ← SRV-SVC-021
 *   `weather-collection.service.ts` (`signature-server-services.md`)
 * - `creerServiceEvaluationItineraire` ← SRV-SVC-025
 *   `itinerary-assessment.service.ts`
 * - `creerServiceLectureMeteo` ← SRV-SVC-023
 *   `weather-read.service.ts`
 * - `Horloge` / `SourceExterne` ← SRV-TYP-001, 008
 *   (`signature-server-fondations.md`)
 * - Helpers `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { afterEach, describe, expect, it } from "vitest";

import { creerServiceEvaluationItineraire } from "../../../src/services/calc/itinerary-assessment.service.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import { creerServiceLectureMeteo } from "../../../src/services/meteo/weather-read.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const AGE_MAX_HEURES = 6;

const ID_ZONE = "Z1";
const ID_SOURCE = "src-previsions-meteo32";

/** Heure de départ d'origine — Données / Gherkin (jamais remplacée). */
const HEURE_DEPART = `${JOUR}T08:10:00.000${FUSEAU}`;
const PREPARATION_ISO = `${JOUR}T07:30:00.000${FUSEAU}`;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  readonly id: string;
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
  collecter: (secteur: { zoneId?: string; id?: string }) => Promise<unknown>;
};

type PrevisionHoraire = {
  readonly debutIso: string;
  readonly temperatureC: number;
  readonly pluieMm: number;
  readonly ventMoyenKmh: number;
  readonly rafalesKmh: number;
};

type CollecteSpec = {
  readonly receptionIso: string;
  readonly majIso: string;
  /** Heures présentes → température ; absentes = non fournies. */
  readonly heures: Readonly<Record<number, number | undefined>>;
};

type AttenteTroncon =
  | {
      readonly temperatureC: number;
      readonly dateMiseAJour: string;
      readonly indisponible: false;
    }
  | {
      readonly temperatureC: null;
      readonly dateMiseAJour: string | null;
      readonly indisponible: true;
    };

type AttenteHorloge = {
  readonly horloge: string;
  readonly troncons: Readonly<Record<string, AttenteTroncon>>;
  readonly premiereHeureVue: number;
  readonly nbAvecMeteo: number;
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

function instant(hhMm: string): string {
  return `${JOUR}T${hhMm}:00.000${FUSEAU}`;
}

function creneau(heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${JOUR}T${hh}:00:00.000${FUSEAU}`;
}

function majIso(hhMm: string): string {
  return instant(hhMm);
}

/** Trois collectes — Gherkin (heures absentes = absentes, pas vides). */
const COLLECTES: readonly CollecteSpec[] = Object.freeze([
  Object.freeze({
    receptionIso: instant("07:05"),
    majIso: majIso("07:00"),
    heures: Object.freeze({
      8: 18,
      9: 19,
      10: 20,
      11: undefined,
      12: 22,
      13: 23,
      14: 35,
      15: 35,
      16: 35,
      17: 35,
      18: 35,
      19: 35,
      20: 35,
      21: 35,
      22: 35,
      23: 35,
    }),
  }),
  Object.freeze({
    receptionIso: instant("09:05"),
    majIso: majIso("09:00"),
    heures: Object.freeze({
      8: undefined,
      9: 29,
      10: 30,
      11: undefined,
      12: 32,
      13: 33,
      14: 35,
      15: 35,
      16: 35,
      17: 35,
      18: 35,
      19: 35,
      20: 35,
      21: 35,
      22: 35,
      23: 35,
    }),
  }),
  Object.freeze({
    receptionIso: instant("12:05"),
    majIso: majIso("12:00"),
    heures: Object.freeze({
      8: undefined,
      9: undefined,
      10: undefined,
      11: undefined,
      12: 42,
      13: 43,
      14: 35,
      15: 35,
      16: 35,
      17: 35,
      18: 35,
      19: 35,
      20: 35,
      21: 35,
      22: 35,
      23: 35,
    }),
  }),
]);

/** Passages sur six tronçons — Gherkin (fournis au service). */
const PASSAGES = Object.freeze([
  Object.freeze({
    tronconId: "T1",
    debutIso: instant("08:10"),
    finIso: instant("08:50"),
  }),
  Object.freeze({
    tronconId: "T2",
    debutIso: instant("09:10"),
    finIso: instant("09:50"),
  }),
  Object.freeze({
    tronconId: "T3",
    debutIso: instant("10:10"),
    finIso: instant("10:50"),
  }),
  Object.freeze({
    tronconId: "T4",
    debutIso: instant("11:10"),
    finIso: instant("11:50"),
  }),
  Object.freeze({
    tronconId: "T5",
    debutIso: instant("12:10"),
    finIso: instant("12:50"),
  }),
  Object.freeze({
    tronconId: "T6",
    debutIso: instant("13:10"),
    finIso: instant("13:50"),
  }),
]);

function dispo(temp: number, maj: string): AttenteTroncon {
  return Object.freeze({
    temperatureC: temp,
    dateMiseAJour: maj,
    indisponible: false as const,
  });
}

function indispoAvecDate(maj: string): AttenteTroncon {
  return Object.freeze({
    temperatureC: null,
    dateMiseAJour: maj,
    indisponible: true as const,
  });
}

/** « indisponible, sans » — Données. */
function indispoSansDate(): AttenteTroncon {
  return Object.freeze({
    temperatureC: null,
    dateMiseAJour: null,
    indisponible: true as const,
  });
}

const ATTENTES: readonly AttenteHorloge[] = Object.freeze([
  Object.freeze({
    horloge: "12:30",
    premiereHeureVue: 12,
    nbAvecMeteo: 5,
    troncons: Object.freeze({
      T1: dispo(18, majIso("07:00")),
      T2: dispo(29, majIso("09:00")),
      T3: dispo(30, majIso("09:00")),
      T4: indispoSansDate(),
      T5: dispo(42, majIso("12:00")),
      T6: dispo(43, majIso("12:00")),
    }),
  }),
  Object.freeze({
    horloge: "13:00",
    premiereHeureVue: 13,
    nbAvecMeteo: 5,
    troncons: Object.freeze({
      T1: dispo(18, majIso("07:00")),
      T2: dispo(29, majIso("09:00")),
      T3: dispo(30, majIso("09:00")),
      T4: indispoSansDate(),
      T5: dispo(42, majIso("12:00")),
      T6: dispo(43, majIso("12:00")),
    }),
  }),
  Object.freeze({
    horloge: "13:01",
    premiereHeureVue: 13,
    nbAvecMeteo: 4,
    troncons: Object.freeze({
      T1: indispoAvecDate(majIso("07:00")),
      T2: dispo(29, majIso("09:00")),
      T3: dispo(30, majIso("09:00")),
      T4: indispoSansDate(),
      T5: dispo(42, majIso("12:00")),
      T6: dispo(43, majIso("12:00")),
    }),
  }),
  Object.freeze({
    horloge: "15:01",
    premiereHeureVue: 15,
    nbAvecMeteo: 2,
    troncons: Object.freeze({
      T1: indispoAvecDate(majIso("07:00")),
      T2: indispoAvecDate(majIso("09:00")),
      T3: indispoAvecDate(majIso("09:00")),
      T4: indispoSansDate(),
      T5: dispo(42, majIso("12:00")),
      T6: dispo(43, majIso("12:00")),
    }),
  }),
]);

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (iso: string) => {
      courant = iso;
    },
  };
}

function construireHorairesCollecte(
  spec: CollecteSpec,
): readonly PrevisionHoraire[] {
  const heures: PrevisionHoraire[] = [];
  for (const [hStr, temp] of Object.entries(spec.heures)) {
    if (temp === undefined) continue;
    const h = Number(hStr);
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        temperatureC: temp,
        pluieMm: temp * 0.1,
        ventMoyenKmh: temp + 5,
        rafalesKmh: temp + 15,
      }),
    );
  }
  return Object.freeze(heures);
}

function creerSourceSimulee(): SourceSimulee {
  const source: SourceSimulee = {
    id: ID_SOURCE,
    typeDonnee: "previsions",
    payload: null,
    dateMaj: COLLECTES[0]!.majIso,
    dateReception: COLLECTES[0]!.receptionIso,
    repondre(payload, dateMaj, dateReception) {
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const payload = source.payload as Record<string, unknown> | null;
      const parZone =
        payload && typeof payload === "object" ? payload[zoneId] : undefined;
      if (parZone === undefined || parZone === null) {
        return Promise.reject<never>(
          Object.assign(new Error(`zone inconnue ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: parZone,
          }),
        }),
      );
    },
  };
  return source;
}

/** Itinéraire déjà construit — Données (départ 08h10 d'origine). */
function itinerairePrepare(): unknown {
  return gelerProfond({
    prepareA: PREPARATION_ISO,
    heureDepart: HEURE_DEPART,
    zoneId: ID_ZONE,
    allerRetour: false,
    passages: PASSAGES.map((p) =>
      gelerProfond({
        tronconId: p.tronconId,
        zoneId: ID_ZONE,
        sens: "aller",
        heurePassageDebut: p.debutIso,
        heurePassageFin: p.finIso,
      }),
    ),
  });
}

type ContexteServices = {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  accesBdd: AccesBdd;
  dependances: Record<string, unknown>;
  collecterMaintenant: () => Promise<void>;
  evaluerItineraire: (itineraire: unknown) => Promise<unknown>;
  preparerVueHoraire: (zoneId: string) => Promise<unknown>;
};

async function demarrerServices(): Promise<ContexteServices> {
  const horloge = creerHorlogePilotable(COLLECTES[0]!.receptionIso);
  const source = creerSourceSimulee();

  const dependances = creerDependancesTest({
    horloge,
    // Seules les zones du découpage courant sont collectées.
    decoupageMeteo: decoupageRectangles([
      { identifiant: ID_ZONE, emprise: [55.2, -21.2, 55.5, -21.0] },
    ]),
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as Record<string, unknown> & { accesBdd: AccesBdd };

  await reinitialiserBaseTest(dependances.accesBdd);

  const depsCollecte = {
    horloge: dependances.horloge ?? horloge,
    configValidee: dependances.configValidee,
    registreSources: dependances.registreSources ?? [source],
    accesBdd: dependances.accesBdd,
    journaliseur: dependances.journaliseur,
  };

  const serviceCollecte = creerServiceCollecteMeteo(
    depsCollecte as unknown as Parameters<typeof creerServiceCollecteMeteo>[0],
  );
  const serviceEvaluation = creerServiceEvaluationItineraire({
    ...depsCollecte,
    horloge,
  } as unknown as Parameters<typeof creerServiceEvaluationItineraire>[0]);
  const serviceLecture = creerServiceLectureMeteo({
    ...depsCollecte,
    horloge,
  });

  const collecterMaintenant = async (): Promise<void> => {
    const svc = serviceCollecte as unknown as {
      collecterMaintenant?: () => Promise<void>;
      collecter?: () => Promise<void>;
      collecterZone?: (z: string) => Promise<void>;
      executer?: () => Promise<void>;
    };
    if (typeof svc.collecterMaintenant === "function") {
      await svc.collecterMaintenant();
      return;
    }
    if (typeof svc.collecter === "function") {
      await svc.collecter();
      return;
    }
    if (typeof svc.collecterZone === "function") {
      await svc.collecterZone(ID_ZONE);
      return;
    }
    if (typeof svc.executer === "function") {
      await svc.executer();
      return;
    }
    throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
  };

  const evaluerItineraire = async (itineraire: unknown): Promise<unknown> => {
    const svc = serviceEvaluation as {
      evaluer?: (i: unknown) => Promise<unknown>;
      evaluerItineraire?: (i: unknown) => Promise<unknown>;
      assess?: (i: unknown) => Promise<unknown>;
    };
    if (typeof svc.evaluer === "function") return svc.evaluer(itineraire);
    if (typeof svc.evaluerItineraire === "function") {
      return svc.evaluerItineraire(itineraire);
    }
    if (typeof svc.assess === "function") return svc.assess(itineraire);
    throw new Error("point d'entrée évaluation manquant (SRV-SVC-025)");
  };

  const preparerVueHoraire = async (zoneId: string): Promise<unknown> => {
    const svc = serviceLecture as {
      preparerVueHoraire?: (z: string) => Promise<unknown>;
      lirePrevisionsZone?: (z: string) => Promise<unknown>;
      lirePrevisions?: (z: string) => Promise<unknown>;
    };
    if (typeof svc.preparerVueHoraire === "function") {
      return svc.preparerVueHoraire(zoneId);
    }
    if (typeof svc.lirePrevisionsZone === "function") {
      return svc.lirePrevisionsZone(zoneId);
    }
    if (typeof svc.lirePrevisions === "function") {
      return svc.lirePrevisions(zoneId);
    }
    throw new Error("point d'entrée lecture météo manquant (SRV-SVC-023)");
  };

  return {
    horloge,
    source,
    accesBdd: dependances.accesBdd,
    dependances,
    collecterMaintenant,
    evaluerItineraire,
    preparerVueHoraire,
  };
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

function listePassages(evaluation: unknown): unknown[] {
  const o = commeObjet(evaluation);
  if (!o) return [];
  const resultats = commeObjet(o.resultats) ?? o;
  const passages =
    resultats.passages ??
    resultats.meteoPassages ??
    resultats.troncons ??
    o.passages ??
    o.meteoAuPassage;
  return Array.isArray(passages) ? passages : [];
}

function idTroncon(passage: unknown): string | null {
  const o = commeObjet(passage);
  return chaine(
    champMesure(o, ["tronconId", "troncon", "idTroncon", "segmentId"]),
  );
}

function mesuresPassage(passage: unknown): {
  temperatureC: number | null;
  pluieMm: number | null;
  ventMoyenKmh: number | null;
  rafalesKmh: number | null;
} {
  const o = commeObjet(passage);
  const source =
    commeObjet(champMesure(o, ["mesures", "prevision", "meteo", "valeurs"])) ??
    o;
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

function dateMajPassage(passage: unknown): string | null {
  const o = commeObjet(passage);
  return chaine(
    champMesure(o, ["dateMiseAJour", "miseAJour", "updatedAt", "dateMaj"]),
  );
}

function estObservation(passage: unknown): boolean {
  const o = commeObjet(passage);
  if (!o) return false;
  const nature = enTexte(
    o.nature ?? o.typeDonnee ?? o.genre ?? o.presentation ?? "",
  ).toLowerCase();
  if (nature.includes("observation") || nature.includes("mesure")) {
    return true;
  }
  if (o.estObservation === true || o.observation === true) return true;
  const meteo = commeObjet(champMesure(o, ["meteo", "prevision"]));
  if (meteo) {
    const n = enTexte(meteo.nature ?? meteo.type ?? "").toLowerCase();
    if (n.includes("observation")) return true;
  }
  return false;
}

function estIndisponible(passage: unknown): boolean {
  const o = commeObjet(passage);
  if (!o) return true;
  if (o.indisponible === true) return true;
  const statut = enTexte(
    o.statut ?? o.motif ?? o.code ?? o.raison ?? "",
  ).toLowerCase();
  if (statut.includes("indisponible") || statut.includes("perime")) {
    return true;
  }
  return mesuresPassage(passage).temperatureC === null;
}

function heuresDebutFin(passage: unknown): {
  debut: string | null;
  fin: string | null;
} {
  const o = commeObjet(passage);
  return {
    debut: chaine(
      champMesure(o, [
        "heurePassageDebut",
        "debutIso",
        "du",
        "heureDebut",
        "debut",
      ]),
    ),
    fin: chaine(
      champMesure(o, ["heurePassageFin", "finIso", "au", "heureFin", "fin"]),
    ),
  };
}

function heureDepartItineraire(evaluation: unknown): string | null {
  const o = commeObjet(evaluation);
  if (!o) return null;
  const itin = commeObjet(o.itineraire) ?? o;
  return chaine(
    champMesure(itin, ["heureDepart", "departIso", "heureDepartOrigine"]),
  );
}

function listeJoursVue(vue: unknown): unknown[] {
  const o = commeObjet(vue);
  if (!o) return [];
  const previsions = commeObjet(o.previsions) ?? o;
  const jours =
    previsions.jours ??
    previsions.previsionsParJour ??
    previsions.joursPrevisions ??
    previsions.horizon ??
    o.jours;
  return Array.isArray(jours) ? jours : [];
}

function dateJour(jour: unknown): string {
  const o = commeObjet(jour);
  if (!o) return enTexte(jour ?? "");
  const d = o.date ?? o.jour ?? o.dateLocale ?? o.jourLocal;
  return typeof d === "string" ? d.slice(0, 10) : "";
}

function heuresDuJour(jour: unknown): unknown[] {
  const o = commeObjet(jour);
  if (!o) return [];
  const heures = o.heures ?? o.previsionsHoraires ?? o.vueHoraire ?? o.creneaux;
  return Array.isArray(heures) ? heures : [];
}

function heureLocaleCreneau(creneauVue: unknown): number | null {
  const o = commeObjet(creneauVue);
  if (!o) return null;
  const brut = o.heureLocale ?? o.heure ?? o.creneau ?? o.debutIso ?? o.debut;
  if (typeof brut === "number" && brut >= 0 && brut <= 23) return brut;
  if (typeof brut === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(brut)) {
      if (brut.includes("+04")) {
        const m = brut.match(/T(\d{2}):/);
        return m ? Number(m[1]) : null;
      }
      const utc = Date.parse(brut);
      if (Number.isFinite(utc)) {
        return new Date(utc + 4 * 3600_000).getUTCHours();
      }
    }
    const m = brut.match(/^(\d{1,2})(?::|h)/i);
    if (m) return Number(m[1]);
  }
  return null;
}

function assertTroncon(
  passage: unknown,
  id: string,
  attente: AttenteTroncon,
  horloge: string,
): void {
  expect(idTroncon(passage), `${horloge}/${id} id`).toBe(id);

  if (attente.indisponible) {
    expect(estIndisponible(passage), `${horloge}/${id} indisponible`).toBe(
      true,
    );
    const m = mesuresPassage(passage);
    expect(m.temperatureC, `${horloge}/${id} temp absente (≠ 0)`).toBeNull();
    expect(m.pluieMm, `${horloge}/${id} pluie absente`).toBeNull();
    expect(m.ventMoyenKmh, `${horloge}/${id} vent absent`).toBeNull();
    expect(m.rafalesKmh, `${horloge}/${id} rafales absentes`).toBeNull();

    const maj = dateMajPassage(passage);
    if (attente.dateMiseAJour === null) {
      expect(maj, `${horloge}/${id} sans date MAJ`).toBeNull();
    } else {
      expect(maj, `${horloge}/${id} date MAJ conservée`).not.toBeNull();
      expect(instantEquivalent(maj!, attente.dateMiseAJour)).toBe(true);
    }
  } else {
    expect(estIndisponible(passage), `${horloge}/${id} disponible`).toBe(false);
    const m = mesuresPassage(passage);
    expect(m.temperatureC, `${horloge}/${id} temp`).toBe(attente.temperatureC);
    expect(m.pluieMm, `${horloge}/${id} autres mesures`).not.toBeNull();
    expect(m.ventMoyenKmh).not.toBeNull();
    expect(m.rafalesKmh).not.toBeNull();

    const maj = dateMajPassage(passage);
    expect(maj, `${horloge}/${id} MAJ`).not.toBeNull();
    expect(instantEquivalent(maj!, attente.dateMiseAJour)).toBe(true);

    // Pas la date de la dernière collecte de zone pour toutes les heures.
    if (attente.dateMiseAJour !== majIso("12:00")) {
      expect(instantEquivalent(maj!, majIso("12:00"))).toBe(false);
    }
  }

  expect(estObservation(passage), `${horloge}/${id} jamais observation`).toBe(
    false,
  );
}

describe("CASE-METEO-32 — départ passé, dernière prévision à jour", () => {
  let ctx: ContexteServices | undefined;

  afterEach(() => {
    ctx = undefined;
  });

  it("test_CASE_METEO_32_depart_passe_derniere_prevision_a_jour", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    ctx = await demarrerServices();
    const {
      horloge,
      source,
      collecterMaintenant,
      evaluerItineraire,
      preparerVueHoraire,
    } = ctx;

    // --- Trois collectes réussies via le vrai service (db-test, sans purge) ---
    for (const collecte of COLLECTES) {
      horloge.fixer(collecte.receptionIso);
      source.repondre(
        gelerProfond({
          [ID_ZONE]: construireHorairesCollecte(collecte),
        }),
        collecte.majIso,
        collecte.receptionIso,
      );
      await collecterMaintenant();
    }

    const itineraire = itinerairePrepare();

    for (const attente of ATTENTES) {
      const isoHorloge = instant(attente.horloge);
      horloge.fixer(isoHorloge);

      // Évaluation directe — pas de route de réouverture.
      const evaluation = await evaluerItineraire(itineraire);
      const passages = listePassages(evaluation);
      expect(passages, `6 tronçons @ ${attente.horloge}`).toHaveLength(6);

      // Heure de départ d'origine conservée.
      const depart = heureDepartItineraire(evaluation);
      if (depart !== null) {
        expect(
          instantEquivalent(depart, HEURE_DEPART),
          `départ 08h10 @ ${attente.horloge}`,
        ).toBe(true);
      }

      let avecMeteo = 0;
      for (const passageAttendu of PASSAGES) {
        const id = passageAttendu.tronconId;
        const passage = passages.find((p) => idTroncon(p) === id);
        expect(passage, `${id} présent @ ${attente.horloge}`).toBeDefined();

        const heures = heuresDebutFin(passage);
        if (heures.debut !== null) {
          expect(instantEquivalent(heures.debut, passageAttendu.debutIso)).toBe(
            true,
          );
        }
        if (heures.fin !== null) {
          expect(instantEquivalent(heures.fin, passageAttendu.finIso)).toBe(
            true,
          );
        }

        const attTroncon = attente.troncons[id]!;
        assertTroncon(passage, id, attTroncon, attente.horloge);
        if (!attTroncon.indisponible) avecMeteo += 1;
      }
      expect(avecMeteo, `nb météo @ ${attente.horloge}`).toBe(
        attente.nbAvecMeteo,
      );

      // T4 : jamais inventé depuis 10h (30 °C) ou 12h (42 °C).
      const t4 = passages.find((p) => idTroncon(p) === "T4")!;
      expect(mesuresPassage(t4).temperatureC).not.toBe(30);
      expect(mesuresPassage(t4).temperatureC).not.toBe(20);
      expect(mesuresPassage(t4).temperatureC).not.toBe(42);
      expect(dateMajPassage(t4)).toBeNull();

      // À 13h01 : T1 périmé (6 h 01) mais date 07h00 présente ; pas 18 °C.
      if (attente.horloge === "13:01") {
        const t1 = passages.find((p) => idTroncon(p) === "T1")!;
        expect(mesuresPassage(t1).temperatureC).toBeNull();
        expect(instantEquivalent(dateMajPassage(t1)!, majIso("07:00"))).toBe(
          true,
        );
      }

      // À 13h00 : T1 encore à jour (limite 6 h incluse).
      if (attente.horloge === "13:00") {
        const t1 = passages.find((p) => idTroncon(p) === "T1")!;
        expect(mesuresPassage(t1).temperatureC).toBe(18);
      }

      // --- Vue horaire : pas d'heures passées ---
      const vue = await preparerVueHoraire(ID_ZONE);
      const jours = listeJoursVue(vue);
      const aujourdhui = jours.find((j) => dateJour(j) === JOUR);
      expect(aujourdhui, `vue ${attente.horloge} : jour`).toBeDefined();
      const heuresVue = heuresDuJour(aujourdhui);
      expect(heuresVue.length).toBeGreaterThan(0);

      const heuresLocales = heuresVue.map((c) => heureLocaleCreneau(c));
      expect(heuresLocales[0], `1ʳᵉ heure @ ${attente.horloge}`).toBe(
        attente.premiereHeureVue,
      );
      for (const h of heuresLocales) {
        expect(h).not.toBeNull();
        expect(
          h! >= attente.premiereHeureVue,
          `pas d'heure passée @ ${attente.horloge}`,
        ).toBe(true);
      }
    }

    // Remplacement : 09h/10h viennent de la 2ᵉ collecte (29/30), pas 19/20.
    horloge.fixer(instant("12:30"));
    const evalRemplacement = await evaluerItineraire(itineraire);
    const pRemp = listePassages(evalRemplacement);
    expect(
      mesuresPassage(pRemp.find((p) => idTroncon(p) === "T2")).temperatureC,
    ).toBe(29);
    expect(
      mesuresPassage(pRemp.find((p) => idTroncon(p) === "T2")).temperatureC,
    ).not.toBe(19);
    expect(
      mesuresPassage(pRemp.find((p) => idTroncon(p) === "T3")).temperatureC,
    ).toBe(30);
    expect(
      mesuresPassage(pRemp.find((p) => idTroncon(p) === "T3")).temperatureC,
    ).not.toBe(20);
  });
});
