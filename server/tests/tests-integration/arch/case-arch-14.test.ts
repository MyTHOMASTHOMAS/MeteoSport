/**
 * CASE-ARCH-14 — Composition Root unique (server/src/index.ts), zéro effet de
 * bord à l'import et arrêt gracieux SIGINT/SIGTERM (SPEC-ARCH-04 AC-2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` → `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md` ; pas `routes/app.routes.ts` du libellé CASE)
 * - cycle de vie écoute + arrêt gracieux → `demarrerServeur` exposé par
 *   `server/src/dependencies.ts` (SRV-ROOT-001, importable par les tests ;
 *   `index.ts` SRV-ROOT-003 n'est importable par personne)
 * - ports fermés à l'arrêt : planificateur `SRV-TYP-016` / `SRV-LIB-028`,
 *   magasin sessions `SRV-LIB-008` (`close()`), pool `SRV-TYP-003` /
 *   `SRV-LIB-006` (`fermer`)
 * Helper hors inventaire : `creerDependancesTest` ← `server/tests/helpers/`
 */
import { Server } from "node:http";

import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Signaux interceptés (Données CASE). */
const SIGNAUX_ARRET = Object.freeze(["SIGINT", "SIGTERM"] as const);

/** Résultat attendu calculé à la main (CASE-ARCH-14). */
const RESULTAT_ATTENDU = Object.freeze({
  timersOuEcouteOuConnexionsAImportApp: 0,
  handlesTimersResiduelsApresArret: 0,
});

/**
 * Wraps TCP Node (écoute HTTP `listen` ou sockets du pool PostgreSQL).
 * Hors PipeWrap/TTYWrap (stdio) pour éviter les faux positifs du harness.
 */
const NOMS_WRAPS_TCP = Object.freeze(["TCPWRAP", "TCP"] as const);

type CompteursFermeture = {
  planificateurArreter: number;
  magasinSessionsClose: number;
  poolFermer: number;
};

type RessourcesActives = {
  readonly timers: number;
  readonly serveursEnEcoute: number;
  /** Sockets / wraps réseau (écoute HTTP, connexions pool PostgreSQL, …). */
  readonly connexionsReseau: number;
};

type ServeurDemarre = {
  readonly adresse: string;
  readonly attenteArret: Promise<void>;
};

function compterRessourcesActives(): RessourcesActives {
  const infos =
    typeof process.getActiveResourcesInfo === "function"
      ? process.getActiveResourcesInfo()
      : [];
  const timers = infos.filter(
    (nom) => nom === "Timeout" || nom === "Immediate",
  ).length;
  const connexionsReseau = infos.filter((nom) =>
    (NOMS_WRAPS_TCP as readonly string[]).includes(nom),
  ).length;
  const handles =
    (
      process as NodeJS.Process & {
        _getActiveHandles?: () => unknown[];
      }
    )._getActiveHandles?.() ?? [];
  const serveursEnEcoute = handles.filter((handle) => {
    const candidat = handle as { listening?: boolean };
    return candidat?.listening === true;
  }).length;
  return { timers, serveursEnEcoute, connexionsReseau };
}

function deltaRessources(
  avant: RessourcesActives,
  apres: RessourcesActives,
): {
  timers: number;
  serveursEnEcoute: number;
  connexionsReseau: number;
} {
  return {
    timers: Math.max(0, apres.timers - avant.timers),
    serveursEnEcoute: Math.max(
      0,
      apres.serveursEnEcoute - avant.serveursEnEcoute,
    ),
    connexionsReseau: Math.max(
      0,
      apres.connexionsReseau - avant.connexionsReseau,
    ),
  };
}

/** Agrège timers + écoute HTTP + connexions (Gherkin : ni listen, ni BDD, ni timer). */
function totalEffetsDeBord(delta: {
  timers: number;
  serveursEnEcoute: number;
  connexionsReseau: number;
}): number {
  return delta.timers + delta.serveursEnEcoute + delta.connexionsReseau;
}

/**
 * Promesse résolue dès qu'un serveur HTTP reçoit une requête : le signal
 * d'arrêt part alors sur une requête réellement en cours, et non avant
 * qu'elle n'atteigne le serveur (course sans rapport avec l'arrêt gracieux).
 */
function attendreRequeteRecue(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- rappelé avec le bon this ci-dessous
  const emitOrigine = Server.prototype.emit;
  return new Promise<void>((resolve) => {
    Server.prototype.emit = function emettre(
      this: Server,
      evenement: string | symbol,
      ...args: unknown[]
    ): boolean {
      if (evenement === "request") {
        Server.prototype.emit = emitOrigine;
        resolve();
      }
      return Reflect.apply(emitOrigine, this, [evenement, ...args]) as boolean;
    };
  });
}

/**
 * Compte les appels à `port[methode]`. Un port gelé (fabrique
 * `Object.freeze`) est remplacé dans `dependances` par une copie instrumentée ;
 * un objet modifiable (instance de classe, ex. magasin de sessions) est
 * instrumenté sur place pour garder son prototype.
 */
function instrumenterMethode(
  dependances: Record<string, unknown>,
  cle: string,
  methode: string,
  compter: () => void,
): void {
  const port = dependances[cle] as Record<string, unknown>;
  const origine = port[methode] as (...args: unknown[]) => unknown;
  const enveloppe = (...args: unknown[]): unknown => {
    compter();
    return origine.apply(port, args);
  };
  if (Object.isFrozen(port)) {
    dependances[cle] = Object.freeze({ ...port, [methode]: enveloppe });
  } else {
    port[methode] = enveloppe;
  }
}

function instrumenterFermetures(
  dependances: Record<string, unknown>,
  compteurs: CompteursFermeture,
): void {
  instrumenterMethode(dependances, "planificateur", "arreter", () => {
    compteurs.planificateurArreter += 1;
  });
  instrumenterMethode(dependances, "magasinSessions", "close", () => {
    compteurs.magasinSessionsClose += 1;
  });
  instrumenterMethode(dependances, "accesBdd", "fermer", () => {
    compteurs.poolFermer += 1;
  });
}

describe("CASE-ARCH-14 — Composition Root et arrêt gracieux", () => {
  it("test_CASE_ARCH_14_composition_root_and_graceful_shutdown", async () => {
    const horloge: Horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };

    // --- Alors : import dynamique de app.ts (SRV-ROOT-002) sans effet de bord ---
    // Pas d'import statique en tête de fichier : sinon le module est déjà chargé
    // avant la mesure (faux négatif sur listen / timer / BDD à l'import).
    const ressourcesAvantImport = compterRessourcesActives();
    const moduleApp = await import("../../../src/app.js");
    const { creerApplication } = moduleApp;
    expect(creerApplication).toBeTypeOf("function");

    const ressourcesApresImport = compterRessourcesActives();
    const deltaImport = deltaRessources(
      ressourcesAvantImport,
      ressourcesApresImport,
    );
    // Gherkin : ni listen(), ni connexion BDD, ni timer de collecte
    expect(totalEffetsDeBord(deltaImport)).toBe(
      RESULTAT_ATTENDU.timersOuEcouteOuConnexionsAImportApp,
    );

    // Fabrique seule : toujours sans listen / timer / connexion BDD
    const dependancesImport = creerDependancesTest({ horloge });
    const ressourcesAvantFabrique = compterRessourcesActives();
    const applicationIsolee = creerApplication(dependancesImport);
    expect(applicationIsolee).toBeDefined();
    const ressourcesApresFabrique = compterRessourcesActives();
    const deltaFabrique = deltaRessources(
      ressourcesAvantFabrique,
      ressourcesApresFabrique,
    );
    expect(totalEffetsDeBord(deltaFabrique)).toBe(
      RESULTAT_ATTENDU.timersOuEcouteOuConnexionsAImportApp,
    );

    // Cycle de vie Composition Root (écoute + collecte + handlers SIGINT/SIGTERM)
    // exposé testable via dependencies.ts ; index.ts l'invoque en production.
    const moduleDependencies = await import("../../../src/dependencies.js");
    const { demarrerServeur } = moduleDependencies as unknown as {
      demarrerServeur: (options: {
        dependances: Record<string, unknown>;
        port: number;
        hote: string;
      }) => Promise<ServeurDemarre>;
    };

    // --- Et : démarrage puis arrêt propre sur SIGINT et SIGTERM ---
    for (const signal of SIGNAUX_ARRET) {
      const compteurs: CompteursFermeture = {
        planificateurArreter: 0,
        magasinSessionsClose: 0,
        poolFermer: 0,
      };

      const dependances = creerDependancesTest({
        horloge,
      }) as unknown as Record<string, unknown>;
      instrumenterFermetures(dependances, compteurs);

      const ressourcesAvantDemarrage = compterRessourcesActives();

      const serveur = await demarrerServeur({
        dependances,
        port: 0,
        hote: "127.0.0.1",
      });
      expect(serveur.adresse).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

      const port = Number(new URL(serveur.adresse).port);

      // Requête en cours à achever avant fermeture (Gherkin Et)
      const requeteRecue = attendreRequeteRecue();
      const requeteEnCours = fetch(`http://127.0.0.1:${port}/api/sante`);
      await requeteRecue;

      process.emit(signal);
      await serveur.attenteArret;

      // La requête en vol se termine (serveur achève les requêtes en cours)
      await expect(requeteEnCours).resolves.toBeDefined();

      // Ressources Données CASE : planificateur, connect-pg-simple.close(), pool pg
      expect(compteurs.planificateurArreter).toBeGreaterThan(0);
      expect(compteurs.magasinSessionsClose).toBeGreaterThan(0);
      expect(compteurs.poolFermer).toBeGreaterThan(0);

      // Serveur HTTP n'accepte plus de nouvelles connexions
      await expect(
        fetch(`http://127.0.0.1:${port}/api/sante`),
      ).rejects.toThrow();

      const ressourcesApresArret = compterRessourcesActives();
      const residuels = deltaRessources(
        ressourcesAvantDemarrage,
        ressourcesApresArret,
      );
      // 0 handle / timer / connexion résiduelle (pool + session + HTTP fermés)
      expect(totalEffetsDeBord(residuels)).toBe(
        RESULTAT_ATTENDU.handlesTimersResiduelsApresArret,
      );
    }
  });
});
