/**
 * @fileExemption Composition Root de production (SRV-ROOT-001) regroupant
 * l'instanciation des connecteurs concrets et le cycle de vie SIGINT/SIGTERM.
 *
 * [SRV-ROOT-001] Fabrique des dépendances de production et cycle de vie du
 * serveur HTTP (`SPEC-ARCH-04`, `ADR-001`, `ADR-011` point 2, `CASE-ARCH-14`) :
 * instancie les connecteurs concrets de `libs/` à partir de la configuration
 * validée, puis démarre Express avec collecte planifiée et arrêt gracieux
 * sur `SIGINT` / `SIGTERM`. Aucun effet de bord à l'import.
 *
 * @packageDocumentation
 */
import { PARAMETRES_ARGON2ID, TAILLE_JETON_OCTETS } from "./config/index.js";
import { creerHorlogeSysteme } from "./libs/clock/system-clock.lib.js";
import {
  creerHacheurMotDePasse,
  type HacheurMotDePasseComplet,
} from "./libs/crypto/argon2-hasher.lib.js";
import { creerAccesBdd } from "./libs/db/pg-pool.lib.js";
import {
  creerMagasinSessions,
  type MagasinSessions,
} from "./libs/db/session-store.lib.js";
import { creerLecteurEnvironnement } from "./libs/env/env-reader.lib.js";
import { creerLecteurFichiersDonnees } from "./libs/fs/data-file-reader.lib.js";
import { creerEcrivainRapports } from "./libs/fs/report-writer.lib.js";
import { creerEcrivainXmlGpx } from "./libs/gpx/gpx-xml-writer.lib.js";
import { creerValidateurXsdGpx } from "./libs/gpx/gpx-xsd-validator.lib.js";
import { creerClientIaLocale } from "./libs/ai/local-ai-client.lib.js";
import { creerJournaliseurStructure } from "./libs/logging/structured-logger.lib.js";
import { creerTransportSmtp } from "./libs/mail/smtp-mailer.lib.js";
import { creerPlanificateurIntervalle } from "./libs/scheduler/interval-scheduler.lib.js";
import { creerHttpJson } from "./libs/sources/http-json.lib.js";
import { creerMeteoFranceVigilanceProvider } from "./libs/sources/meteo-france-vigilance.provider.js";
import { creerOpenMeteoForecastProvider } from "./libs/sources/open-meteo-forecast.provider.js";
import { creerOpenMeteoMarineProvider } from "./libs/sources/open-meteo-marine.provider.js";
import { creerServiceRegistreSources } from "./services/meteo/source-registry.service.js";
import { creerServiceCollecteMeteo } from "./services/meteo/weather-collection.service.js";
import { creerServicePurgeHistoriquePluies } from "./services/meteo/rain-history-purge.service.js";
import type { AppConfig } from "./types/app-config.types.js";
import type { Horloge } from "./types/clock.types.js";
import type { AccesBdd } from "./types/database.types.js";
import type { ClientIaLocale } from "./types/explanation-ai.types.js";
import type { LecteurDonneesDemarrage } from "./types/file-store.types.js";
import type { EcrivainXmlGpx } from "./types/gpx-tools.types.js";
import type { Journaliseur } from "./types/logger.types.js";
import type { TransportCourriel } from "./types/mailer.types.js";
import type { Planificateur } from "./types/scheduler.types.js";
import type { SourceExterne } from "./types/weather-source.types.js";
import { creerApplication, type DependancesApplication } from "./app.js";

const URL_OPEN_METEO_FORECAST = "https://api.open-meteo.com";
const URL_OPEN_METEO_MARINE = "https://marine-api.open-meteo.com";
const URL_METEO_FRANCE_VIGILANCE = "https://public-api.meteofrance.fr";
const DELAI_HTTP_SOURCES_MS = 10_000;
const INTERVALLE_COLLECTE_METEO_MS = 15 * 60 * 1000;
const INTERVALLE_PURGE_PLUIES_MS = 6 * 60 * 60 * 1000;
const TACHE_COLLECTE_METEO = "collecte-meteo";
const TACHE_PURGE_PLUIES = "purge-pluies";

/** Dépendances complètes de production, incluant le cycle de vie serveur. */
export interface DependancesProduction extends DependancesApplication {
  readonly magasinSessions: MagasinSessions;
  readonly ecrivainXmlGpx: EcrivainXmlGpx;
  readonly hacheurMotDePasse: HacheurMotDePasseComplet;
  readonly planificateur: Planificateur;
  readonly transportCourriel: TransportCourriel;
  readonly clientIA: ClientIaLocale | null;
}

/** Options facultatives pour surcharger certains ports à l'initialisation. */
export interface OptionsCreationDependances {
  readonly horloge?: Horloge;
  readonly accesBdd?: AccesBdd;
  readonly journaliseur?: Journaliseur;
}

/** Options de démarrage du serveur HTTP via `demarrerServeur`. */
export interface OptionsDemarrageServeur {
  readonly dependances: DependancesApplication & {
    readonly planificateur?: Planificateur;
    readonly magasinSessions?: MagasinSessions;
  };
  readonly port: number;
  readonly hote: string;
  readonly shouldExecuterCollecteAuDemarrage?: boolean;
}

/** Descripteur du serveur HTTP démarré et de sa promesse d'arrêt gracieux. */
export interface ServeurDemarre {
  readonly adresse: string;
  readonly attenteArret: Promise<void>;
  readonly arreter: () => Promise<void>;
}

/**
 * Crée le lecteur combiné (environnement + fichiers) utilisé au démarrage.
 *
 * @returns Le port `LecteurDonneesDemarrage`.
 */
export function creerLecteurDonneesDemarrage(): LecteurDonneesDemarrage {
  const lecteurEnv = creerLecteurEnvironnement();
  const lecteurFichiers = creerLecteurFichiersDonnees();
  const ecrivainRapports = creerEcrivainRapports();
  return Object.freeze({
    lireEnvironnementBrut: () => lecteurEnv.lireEnvironnementBrut(),
    lireFichierTexte: (chemin: string) =>
      lecteurFichiers.lireFichierTexte(chemin),
    lireFichierJson: (chemin: string) =>
      lecteurFichiers.lireFichierJson(chemin),
    ecrireRapport: (
      chemin: string,
      contenu: Parameters<typeof ecrivainRapports.ecrireRapport>[1],
    ) => ecrivainRapports.ecrireRapport(chemin, contenu),
  });
}

/**
 * Instancie l'ensemble des dépendances de production à partir de la
 * configuration technique validée (`AppConfig`).
 *
 * @param configValidee - Configuration technique validée et figée.
 * @param options - Surcharges optionnelles (horloge, BDD, journaliseur).
 * @returns Les dépendances de production prêtes pour `creerApplication` et `demarrerServeur`.
 */
export function creerDependancesProduction(
  configValidee: AppConfig,
  options: OptionsCreationDependances = {},
): DependancesProduction {
  const horloge = options.horloge ?? creerHorlogeSysteme();
  const journaliseur =
    options.journaliseur ??
    creerJournaliseurStructure({
      niveau: configValidee.reglages.niveauJournal,
    });
  const accesBdd =
    options.accesBdd ??
    creerAccesBdd({
      urlConnexion: configValidee.reglages.urlBaseDeDonnees,
    });

  const httpJson = creerHttpJson({
    horloge,
    delaiMaxMs: DELAI_HTTP_SOURCES_MS,
  });

  const sources: SourceExterne[] = [
    creerOpenMeteoForecastProvider({
      httpJson,
      horloge,
      baseUrl: URL_OPEN_METEO_FORECAST,
    }),
    creerOpenMeteoMarineProvider({
      httpJson,
      horloge,
      baseUrl: URL_OPEN_METEO_MARINE,
    }),
  ];

  const cleMf = configValidee.reglages.cleApiMeteoFrance;
  if (cleMf !== null && cleMf.trim().length > 0) {
    sources.push(
      creerMeteoFranceVigilanceProvider({
        httpJson,
        horloge,
        baseUrl: URL_METEO_FRANCE_VIGILANCE,
        cleApi: cleMf,
      }),
    );
  }

  return Object.freeze({
    horloge,
    configValidee,
    registreSources: creerServiceRegistreSources({ sources }),
    transportCourriel: creerTransportSmtp({
      hote: configValidee.reglages.smtp.hote,
      port: configValidee.reglages.smtp.port,
      expediteur: configValidee.reglages.smtp.expediteur,
    }),
    journaliseur,
    clientIA: configValidee.reglages.ia.isActive
      ? creerClientIaLocale({
          baseUrl: configValidee.reglages.ia.urlBase,
          model: configValidee.reglages.ia.modele,
          delaiAttenteMs: configValidee.reglages.ia.delaiAttenteMs,
        })
      : null,
    validateurXsdGpx: creerValidateurXsdGpx({
      cheminSchema: configValidee.reglages.chemins.schemaXsdGpx,
    }),
    accesBdd,
    magasinSessions: creerMagasinSessions({
      urlConnexion: configValidee.reglages.urlBaseDeDonnees,
      intervallePurgeSec: false,
    }),
    ecrivainXmlGpx: creerEcrivainXmlGpx(),
    hacheurMotDePasse: creerHacheurMotDePasse({
      parametresArgon2: PARAMETRES_ARGON2ID,
      tailleJetonOctets: TAILLE_JETON_OCTETS,
    }),
    planificateur: creerPlanificateurIntervalle(),
  });
}

function programmerTachesPeriodiques(
  dependances: OptionsDemarrageServeur["dependances"],
  planificateur: Planificateur,
  shouldExecuterAuDemarrage: boolean,
): void {
  const serviceCollecte = creerServiceCollecteMeteo({
    horloge: dependances.horloge,
    accesBdd: dependances.accesBdd,
    registreSources: dependances.registreSources,
    configValidee: dependances.configValidee,
    journaliseur: dependances.journaliseur,
  });
  const servicePurge = creerServicePurgeHistoriquePluies({
    horloge: dependances.horloge,
    accesBdd: dependances.accesBdd,
    journaliseur: dependances.journaliseur,
  });

  planificateur.programmer({
    nom: TACHE_COLLECTE_METEO,
    intervalleMs: INTERVALLE_COLLECTE_METEO_MS,
    shouldExecuterAuDemarrage,
    tache: async () => {
      await serviceCollecte.collecterMaintenant();
    },
  });

  planificateur.programmer({
    nom: TACHE_PURGE_PLUIES,
    intervalleMs: INTERVALLE_PURGE_PLUIES_MS,
    shouldExecuterAuDemarrage: false,
    tache: async () => {
      await servicePurge.purger();
    },
  });
}

function formaterAdresseServeur(
  adresseBrute:
    { readonly address: string; readonly port: number } | string | null,
  hote: string,
  port: number,
): string {
  if (adresseBrute !== null && typeof adresseBrute === "object") {
    const adr =
      adresseBrute.address === "::" ? "127.0.0.1" : adresseBrute.address;
    return `http://${adr}:${String(adresseBrute.port)}`;
  }
  return `http://${hote}:${String(port)}`;
}

/**
 * Démarre le serveur HTTP Express, programme les tâches périodiques et
 * enregistre la gestion d'arrêt gracieux sur `SIGINT` et `SIGTERM`.
 *
 * @param options - Dépendances, port et hôte d'écoute.
 * @returns L'adresse d'écoute et la promesse résolue après arrêt complet.
 */
export async function demarrerServeur(
  options: OptionsDemarrageServeur,
): Promise<ServeurDemarre> {
  const { dependances, port, hote } = options;
  const application = creerApplication(dependances);
  const planificateur =
    dependances.planificateur ?? creerPlanificateurIntervalle();

  const serveurHttp = await new Promise<ReturnType<typeof application.listen>>(
    (resolve, reject) => {
      const srv = application.listen(port, hote, () => resolve(srv));
      srv.once("error", reject);
    },
  );

  programmerTachesPeriodiques(
    dependances,
    planificateur,
    options.shouldExecuterCollecteAuDemarrage ?? false,
  );

  let promesseArret: Promise<void> | undefined;
  let resoudreAttente!: () => void;
  const attenteArret = new Promise<void>((resolve) => {
    resoudreAttente = resolve;
  });

  const arreter = (): Promise<void> => {
    if (promesseArret !== undefined) {
      return promesseArret;
    }
    promesseArret = (async () => {
      process.off("SIGINT", surSignal);
      process.off("SIGTERM", surSignal);

      await new Promise<void>((resolve) => {
        serveurHttp.close(() => resolve());
      });

      planificateur.arreter(TACHE_COLLECTE_METEO);
      planificateur.arreter(TACHE_PURGE_PLUIES);
      planificateur.arreterTout();

      const magasin = dependances.magasinSessions;
      if (magasin !== undefined && typeof magasin.close === "function") {
        await new Promise<void>((resolve) => {
          magasin.close(() => resolve());
        });
      }

      await dependances.accesBdd.fermer();
      resoudreAttente();
    })();
    return promesseArret;
  };

  const surSignal = (): void => {
    void arreter();
  };

  process.on("SIGINT", surSignal);
  process.on("SIGTERM", surSignal);

  const adresse = formaterAdresseServeur(serveurHttp.address(), hote, port);

  return Object.freeze({
    adresse,
    attenteArret,
    arreter,
  });
}
