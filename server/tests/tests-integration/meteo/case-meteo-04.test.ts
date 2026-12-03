/**
 * CASE-METEO-04 — Suites de l'absence de source gratuite selon la donnée
 * (SPEC-METEO-01 AC-4, cas limites 1 et 6, REQ-024, REQ-021, REQ-103,
 * R-07, R-08 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 8-11, 14) :
 * `creerApplication` + `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC) ;
 * une base vide de données externes et un redémarrage par situation.
 *
 * Frontière : catalogue payant/couverture → METEO-02/01 ; classement /
 * clarté → PECHE-02 ; page spot marines → PECHE-03 ; droits forçage →
 * ADMIN-02 ; panne source → METEO-27/46 ; messages nommés → METEO-30/43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← `server/src/app.js` (SRV-ROOT, `signature-server-src.md`)
 * - `Horloge` ← SRV-TYP-001 ; `SourceExterne` / SourceSimulee ← SRV-TYP-008
 *   (`signature-server-fondations.md`)
 * - Collecte / registre ← SRV-SVC-020..023 ; lecture météo SRV-CTL-006
 * - Recommandation pêche ← SRV-CTL-007 / SRV-SVC-031 ; score SRV-DOM-052
 * - Page sentier ← SRV-CTL-005 ; forçage ← SRV-CTL-010 / SRV-SVC-018
 * - Page spot ← SRV-CTL-007 / SRV-SVC-032
 * - `ETAT_SENTIER_FERME` ← SHD-CST-004 (`signature-shared.md`)
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge — Données CASE (La Réunion UTC+4, processus TZ=UTC). */
const INSTANT_ISO = "2027-01-15T08:00:00.000+04:00";
/** Données simulées mises à jour — Données CASE. */
const MAJ_ISO = "2027-01-15T07:00:00.000+04:00";
/** Âge maximal de test — Données CASE. */
const AGE_MAX_HEURES = 6;

const ZONE_COTE_OUEST = "Côte Ouest";
const ID_ZONE = "cote-ouest";
const ID_SPOT = "spot-temoin";
const NOM_SPOT = "Spot témoin";
const ID_S1 = "S1";

/** Créneau de pêche — Données CASE. */
const CRENEAU_PECHE = Object.freeze({
  debut: "2027-01-15T09:00:00.000+04:00",
  fin: "2027-01-15T11:00:00.000+04:00",
});

const MOTIF_SANS_SOURCE = "sans source gratuite";
const MOTIF_FORCAGE = "Saisie manuelle sans source automatique";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo04@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.meteo04@exemple.re",
  motDePasse: "Mafate-2027",
});

/** Critères de pêche comptés (hors clarté / distance) — Résultat attendu. */
const CRITERES_PECHE = Object.freeze([
  "vent",
  "houle",
  "maree",
  "solunaire",
  "pluie",
] as const);

type CriterePeche = (typeof CRITERES_PECHE)[number];

type Situation = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  readonly donneeSansSource:
    | "houle"
    | "maree"
    | "etat_sentiers"
    | "previsions"
    | "vigilances";
  readonly raison: string;
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    donneeSansSource: "houle" as const,
    raison: "la seule source trouvée est payante",
  }),
  Object.freeze({
    n: 2 as const,
    donneeSansSource: "maree" as const,
    raison: "la seule source gratuite ne couvre pas l'île",
  }),
  Object.freeze({
    n: 3 as const,
    donneeSansSource: "etat_sentiers" as const,
    raison: "aucune source automatique trouvée",
  }),
  Object.freeze({
    n: 4 as const,
    donneeSansSource: "previsions" as const,
    raison: "aucune source trouvée",
  }),
  Object.freeze({
    n: 5 as const,
    donneeSansSource: "vigilances" as const,
    raison: "aucune source trouvée",
  }),
]);

/** Critères retirés — Gherkin / Résultat attendu. */
const CRITERES_RETIRES: Readonly<
  Record<1 | 2 | 4, readonly CriterePeche[]>
> = Object.freeze({
  1: Object.freeze(["houle"] as const),
  2: Object.freeze(["maree"] as const),
  4: Object.freeze(["vent", "pluie"] as const),
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: string;
  appels: number;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
  /** Source simulée mais non retenue (situations 1 et 2). */
  refusee?: boolean;
};

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type ClientTest = ReturnType<typeof creerClientTest>;

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  sources: SourceSimulee[];
  fermer: () => Promise<void>;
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

function creerSourceSimulee(
  id: string,
  typeDonnee: string,
  options: { refusee?: boolean } = {},
): SourceSimulee {
  const source = {
    id,
    typeDonnee,
    appels: 0,
    refusee: options.refusee === true,
    repondre(_d: unknown, _date: string) {
      /* consommé via collecte / registre */
    },
    etreEnPanne(_d: string | null = null) {
      /* panne */
    },
    atteindreQuota() {
      /* quota */
    },
    async collecter() {
      source.appels += 1;
      return Object.freeze({
        dateMiseAJour: MAJ_ISO,
        dateReception: MAJ_ISO,
        donnees: Object.freeze({ ok: true }),
      });
    },
  };
  return source as SourceSimulee;
}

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

/**
 * Assemble les sources retenues + éventuelles refusées (1 et 2),
 * selon la situation. Toutes les autres données ont une source à jour.
 */
function assemblerSources(situation: Situation): SourceSimulee[] {
  const sources: SourceSimulee[] = [];

  const ajouterSiRetenue = (
    type: Situation["donneeSansSource"] | "houle" | "maree",
    id: string,
  ): void => {
    if (situation.donneeSansSource !== type) {
      sources.push(creerSourceSimulee(id, type));
    }
  };

  // Prévisions (vent + pluie pour la pêche — ADR-005) absentes en situation 4.
  if (situation.donneeSansSource !== "previsions") {
    sources.push(creerSourceSimulee("src-previsions", "previsions"));
  }

  // Houle / marée : sources séparées ; refusées simulées en 1 et 2.
  if (situation.donneeSansSource === "houle") {
    sources.push(
      creerSourceSimulee("src-houle-payante", "houle", { refusee: true }),
    );
  } else {
    ajouterSiRetenue("houle", "src-houle");
  }

  if (situation.donneeSansSource === "maree") {
    sources.push(
      creerSourceSimulee("src-maree-hors-ile", "maree", { refusee: true }),
    );
  } else {
    ajouterSiRetenue("maree", "src-maree");
  }

  // État des sentiers : aucune source en situation 3.
  if (situation.donneeSansSource !== "etat_sentiers") {
    sources.push(creerSourceSimulee("src-etat-sentiers", "etat_sentiers"));
  }

  // Vigilances absentes en situation 5.
  if (situation.donneeSansSource !== "vigilances") {
    sources.push(creerSourceSimulee("src-vigilances", "vigilances"));
  }

  return sources;
}

function cataloguePourSituation(
  situation: Situation,
): Record<string, { sourceGratuite: boolean; couvreLaReunion?: boolean }> {
  const catalogue: Record<
    string,
    { sourceGratuite: boolean; couvreLaReunion?: boolean }
  > = {};
  for (const source of assemblerSources(situation)) {
    if (source.refusee && situation.n === 1) {
      catalogue[source.id] = { sourceGratuite: false, couvreLaReunion: true };
    } else if (source.refusee && situation.n === 2) {
      catalogue[source.id] = { sourceGratuite: true, couvreLaReunion: false };
    } else {
      catalogue[source.id] = { sourceGratuite: true, couvreLaReunion: true };
    }
  }
  return catalogue;
}

async function demarrerApplication(
  situation: Situation,
): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT_ISO);
  const sources = assemblerSources(situation);

  const dependances = creerDependancesTest({
    horloge,
    parametresMetier: gelerProfond({
      "age_max.previsions": AGE_MAX_HEURES,
      "age_max.marines": AGE_MAX_HEURES,
      "age_max.vigilances": AGE_MAX_HEURES,
      "age_max.etat_sentiers": AGE_MAX_HEURES,
    }),
    catalogueSources: cataloguePourSituation(situation),
    registreSources: sources,
    // Base vide de données externes à chaque démarrage (revue CASE).
    cacheExterneVide: true,
  }) as {
    accesBdd: AccesBdd;
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentielMinimal(dependances.accesBdd);

  // Configurer les sources retenues à jour (07h00) ; les refusées restent
  // simulées mais non appelées (revue : compter leurs appels = 0).
  for (const source of sources) {
    if (!source.refusee) {
      source.repondre({ ok: true }, MAJ_ISO);
    }
  }

  const application = creerApplication(dependances);
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;
  const adresse = `http://127.0.0.1:${port}`;

  // Collecte terminée après démarrage (Gherkin).
  const collecte = dependances as {
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  };
  if (typeof collecte.declencherCollecte === "function") {
    await collecte.declencherCollecte();
  } else if (typeof collecte.serviceCollecte?.executer === "function") {
    await collecte.serviceCollecte.executer();
  }

  return {
    adresse,
    accesBdd: dependances.accesBdd,
    sources,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      }),
  };
}

async function preparerReferentielMinimal(accesBdd: AccesBdd): Promise<void> {
  // Zone, spot et sentier S1 sans règle de sécurité ni état (Données CASE).
  await accesBdd.query(
    `INSERT INTO zones_meteo (id, nom) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_ZONE, ZONE_COTE_OUEST],
  );
  await accesBdd.query(
    `INSERT INTO spots (id, nom, zone_id) VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom, zone_id = EXCLUDED.zone_id`,
    [ID_SPOT, NOM_SPOT, ID_ZONE],
  );
  await accesBdd.query(
    `INSERT INTO sentiers (id, nom) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_S1, ID_S1],
  );
}

async function creerCompte(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const reponse = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["peche", "trail"],
    }),
  });
  expect(reponse.status).toBeLessThan(500);
}

async function connecter(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const reponse = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    }),
  });
  expect(reponse.status).toBe(200);
}

async function attribuerRoleAdmin(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  await accesBdd.query(
    `UPDATE comptes SET role = 'administrateur' WHERE identifiant = $1`,
    [identifiant],
  );
}

async function lireJson(
  client: ClientTest,
  chemin: string,
  init?: RequestInit,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, init);
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const e of valeur) {
      collecterChaines(e, acc);
    }
  } else if (typeof valeur === "object") {
    for (const v of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(v, acc);
    }
  }
  return acc;
}

function extraireCritères(
  corps: unknown,
): ReadonlyArray<{
  nom: string;
  retire?: boolean;
  motif?: string;
  valeur?: unknown;
  date?: unknown;
  utilise?: boolean;
}> {
  const enregistre = corps as Record<string, unknown>;
  const candidats =
    (enregistre.criteres as unknown[]) ??
    (enregistre.critères as unknown[]) ??
    (enregistre.spots as unknown[]) ??
    [];
  const resultat: {
    nom: string;
    retire?: boolean;
    motif?: string;
    valeur?: unknown;
    date?: unknown;
    utilise?: boolean;
  }[] = [];

  const visiter = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== "object") {
      return;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) {
        visiter(e);
      }
      return;
    }
    const o = noeud as Record<string, unknown>;
    const nom = String(
      o.nom ?? o.critere ?? o.critère ?? o.id ?? o.code ?? "",
    ).toLowerCase();
    if (
      CRITERES_PECHE.some((c) => nom.includes(c) || nom.includes("marée"))
    ) {
      resultat.push({
        nom: nom.normalize("NFD").replace(/\p{M}/gu, ""),
        retire: Boolean(
          o.retire === true ||
            o.retireSansSource === true ||
            o.sansSource === true ||
            String(o.motif ?? o.statut ?? "")
              .toLowerCase()
              .includes("sans source"),
        ),
        motif: String(o.motif ?? o.raison ?? o.statut ?? ""),
        valeur: o.valeur ?? o.value,
        date: o.date ?? o.dateMiseAJour ?? o.miseAJour,
        utilise: o.utilise !== false && o.retire !== true,
      });
    }
    for (const v of Object.values(o)) {
      visiter(v);
    }
  };

  visiter(candidats.length > 0 ? candidats : corps);
  return Object.freeze(resultat);
}

function normaliserNomCritere(nom: string): string {
  const n = nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (n.includes("houle")) return "houle";
  if (n.includes("maree") || n.includes("mare")) return "maree";
  if (n.includes("vent")) return "vent";
  if (n.includes("pluie")) return "pluie";
  if (n.includes("solun")) return "solunaire";
  return n;
}

function messageIndisponible(corps: unknown, fragment: string): boolean {
  return collecterChaines(corps).some((s) =>
    s.toLowerCase().includes(fragment.toLowerCase()),
  );
}

function contientConfirmationAbsenceVigilance(corps: unknown): boolean {
  return collecterChaines(corps).some((s) => {
    const t = s.toLowerCase();
    return (
      /pas\s+de\s+vigilance/.test(t) ||
      /aucune\s+vigilance/.test(t) ||
      /sans\s+vigilance/.test(t) ||
      /vigilance\s+absente/.test(t)
    );
  });
}

function extraireEtatSentier(corps: unknown): {
  libelle: string;
  date: string | null;
} {
  const o = corps as Record<string, unknown>;
  const etat = o.etat ?? o.etatSentier ?? o.etatEffectif ?? o;
  if (typeof etat === "string") {
    return { libelle: etat, date: null };
  }
  if (etat !== null && typeof etat === "object") {
    const e = etat as Record<string, unknown>;
    return {
      libelle: String(e.libelle ?? e.etat ?? e.message ?? e.statut ?? ""),
      date:
        e.date !== undefined && e.date !== null
          ? String(e.date)
          : e.dateMiseAJour !== undefined && e.dateMiseAJour !== null
            ? String(e.dateMiseAJour)
            : null,
    };
  }
  return { libelle: "", date: null };
}

describe("CASE-METEO-04 — suites sans source gratuite", () => {
  const contextesOuverts: ContexteApp[] = [];

  afterEach(async () => {
    while (contextesOuverts.length > 0) {
      const ctx = contextesOuverts.pop();
      if (ctx) {
        await ctx.fermer();
      }
    }
  });

  it("test_CASE_METEO_04_suites_sans_source_gratuite", async () => {
    expect(process.env.TZ ?? "UTC").toBe("UTC");

    for (const situation of SITUATIONS) {
      const ctx = await demarrerApplication(situation);
      contextesOuverts.push(ctx);

      const clientUtilisateur = creerClientTest(ctx.adresse);
      const clientAdmin = creerClientTest(ctx.adresse);
      await creerCompte(clientUtilisateur, COMPTE_UTILISATEUR);
      await creerCompte(clientAdmin, COMPTE_ADMIN);
      await attribuerRoleAdmin(ctx.accesBdd, COMPTE_ADMIN.identifiant);
      await connecter(clientUtilisateur, COMPTE_UTILISATEUR);
      await connecter(clientAdmin, COMPTE_ADMIN);

      // ---------- Critères de pêche (situations 1, 2, 4) ----------
      if (situation.n === 1 || situation.n === 2 || situation.n === 4) {
        const reco = await lireJson(clientUtilisateur, "/api/peche/recommandation", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            debut: CRENEAU_PECHE.debut,
            fin: CRENEAU_PECHE.fin,
            spotId: ID_SPOT,
          }),
        });
        expect(reco.statut).toBe(200);

        const criteres = extraireCritères(reco.corps);
        const retiresAttendus = CRITERES_RETIRES[situation.n];
        const retires = criteres.filter((c) => c.retire);
        const nomsRetires = new Set(
          retires.map((c) => normaliserNomCritere(c.nom)),
        );

        for (const attendu of retiresAttendus) {
          expect(
            nomsRetires.has(attendu),
            `situation ${situation.n} : critère « ${attendu} » retiré`,
          ).toBe(true);
        }
        expect(retires.length).toBe(retiresAttendus.length);

        for (const c of retires) {
          expect(
            c.motif.toLowerCase().includes("sans source"),
            `motif « ${MOTIF_SANS_SOURCE} » (pas une panne)`,
          ).toBe(true);
          expect(
            c.valeur === null ||
              c.valeur === undefined ||
              Number.isNaN(c.valeur as number),
            "critère retiré : ni valeur ni 0 inventé",
          ).toBe(true);
          expect(
            c.date === null || c.date === undefined,
            "critère retiré : aucune date",
          ).toBe(true);
        }

        const utilises = criteres.filter(
          (c) =>
            !c.retire &&
            CRITERES_PECHE.includes(
              normaliserNomCritere(c.nom) as CriterePeche,
            ),
        );
        const nomsUtilises = new Set(
          utilises.map((c) => normaliserNomCritere(c.nom)),
        );
        const attendusUtilises = CRITERES_PECHE.filter(
          (c) => !retiresAttendus.includes(c),
        );
        expect(nomsUtilises.size).toBe(attendusUtilises.length);
        for (const u of attendusUtilises) {
          expect(nomsUtilises.has(u)).toBe(true);
        }
      }

      // ---------- État des sentiers (situation 3) ----------
      if (situation.n === 3) {
        const avant = await lireJson(
          clientUtilisateur,
          `/api/sentiers/${ID_S1}`,
        );
        expect(avant.statut).toBe(200);
        const etatAvant = extraireEtatSentier(avant.corps);
        expect(
          /aucune information d['']état|disponible par défaut/i.test(
            etatAvant.libelle,
          ) ||
            collecterChaines(avant.corps).some((s) =>
              /aucune information d['']état|disponible par défaut/i.test(s),
            ),
        ).toBe(true);
        expect(etatAvant.date).toBeNull();

        // Saisie admin via API forçage (pas d'UPDATE direct) — R-08.
        const forcage = await lireJson(
          clientAdmin,
          `/api/admin/sentiers/${ID_S1}/forcage`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              etat: ETAT_SENTIER_FERME,
              expireLe: null,
              motif: MOTIF_FORCAGE,
            }),
          },
        );
        expect(forcage.statut).toBeLessThan(300);

        const apres = await lireJson(
          clientUtilisateur,
          `/api/sentiers/${ID_S1}`,
        );
        expect(apres.statut).toBe(200);
        const etatApres = extraireEtatSentier(apres.corps);
        expect(
          etatApres.libelle.toLowerCase().includes("ferm") ||
            etatApres.libelle === ETAT_SENTIER_FERME,
        ).toBe(true);
        expect(etatApres.date).toBeTruthy();
        expect(new Date(String(etatApres.date)).toISOString()).toBe(
          new Date(INSTANT_ISO).toISOString(),
        );
      }

      // ---------- Prévisions (situation 4) ----------
      if (situation.n === 4) {
        const prev = await lireJson(
          clientUtilisateur,
          `/api/meteo/zones/${ID_ZONE}/previsions`,
        );
        expect(prev.statut).toBe(200);
        expect(
          messageIndisponible(prev.corps, "indisponible") ||
            messageIndisponible(prev.corps, ZONE_COTE_OUEST),
        ).toBe(true);
        expect(
          collecterChaines(prev.corps).some((s) =>
            s.toLowerCase().includes(ZONE_COTE_OUEST.toLowerCase()),
          ),
        ).toBe(true);

        const o = prev.corps as Record<string, unknown>;
        const valeurs =
          o.previsions ?? o.valeurs ?? o.creneaux ?? o.jours ?? null;
        expect(
          valeurs === null ||
            valeurs === undefined ||
            (Array.isArray(valeurs) && valeurs.length === 0),
        ).toBe(true);
        expect(
          o.dateMiseAJour === null ||
            o.dateMiseAJour === undefined ||
            o.miseAJour === null ||
            o.miseAJour === undefined,
        ).toBe(true);
      }

      // ---------- Vigilances (situation 5) ----------
      if (situation.n === 5) {
        const spot = await lireJson(clientUtilisateur, `/api/spots/${ID_SPOT}`);
        expect(spot.statut).toBe(200);
        const chaines = collecterChaines(spot.corps).join(" ").toLowerCase();
        expect(chaines.includes("indisponible")).toBe(true);
        expect(chaines.includes(ZONE_COTE_OUEST.toLowerCase())).toBe(true);
        expect(
          chaines.includes(NOM_SPOT.toLowerCase()) ||
            chaines.includes("spot"),
        ).toBe(true);

        const o = spot.corps as Record<string, unknown>;
        const vig =
          o.vigilances ?? o.vigilance ?? o.niveauVigilance ?? null;
        expect(
          vig === null ||
            vig === undefined ||
            (typeof vig === "object" &&
              (vig as { niveau?: unknown }).niveau === null),
        ).toBe(true);
        expect(contientConfirmationAbsenceVigilance(spot.corps)).toBe(false);
      }

      // ---------- Aucun appel aux sources refusées / non retenues ----------
      for (const source of ctx.sources) {
        const donneeAbsente =
          (situation.donneeSansSource === "houle" &&
            source.typeDonnee === "houle") ||
          (situation.donneeSansSource === "maree" &&
            source.typeDonnee === "maree") ||
          (situation.donneeSansSource === "previsions" &&
            source.typeDonnee === "previsions") ||
          (situation.donneeSansSource === "vigilances" &&
            source.typeDonnee === "vigilances") ||
          (situation.donneeSansSource === "etat_sentiers" &&
            source.typeDonnee === "etat_sentiers");

        if (source.refusee || donneeAbsente) {
          expect(
            source.appels,
            `situation ${situation.n} : 0 appel pour « ${source.id} » (${situation.raison})`,
          ).toBe(0);
        }
      }

      await ctx.fermer();
      contextesOuverts.pop();
    }
  });
});
