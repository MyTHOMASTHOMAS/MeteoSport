/**
 * @fileExemption Composition Root Express assemblant l'ensemble des dépôts,
 * services, middlewares et contrôleurs de l'application (`SRV-ROOT-002`).
 *
 * [SRV-ROOT-002] Assemblage de l'application Express 5 (`SPEC-ARCH-04`,
 * `ADR-004`, `ADR-011` point 2) : instancie dépôts, services, middlewares et
 * contrôleurs par injection, monte le registre unique des routes puis les
 * gestionnaires 404 et d'erreur globale, sans jamais écouter de port ni
 * produire d'effet de bord à l'import.
 *
 * @packageDocumentation
 */
import express, { type Express } from 'express';

import {
  construireOptionsCookieSession,
  NOM_COOKIE_SESSION,
  PARAMETRES_ARGON2ID,
  TAILLE_JETON_OCTETS,
} from './config/index.js';
import { creerControleurAdminAlerte } from './controllers/admin-alert.controller.js';
import { creerControleurAdminParametres } from './controllers/admin-parameter.controller.js';
import { creerControleurAdminSentier } from './controllers/admin-trail.controller.js';
import { creerControleurAuth } from './controllers/auth.controller.js';
import { creerControleurComparateur } from './controllers/comparator.controller.js';
import { creerControleurGpx } from './controllers/gpx.controller.js';
import { creerControleurCompteMoi } from './controllers/me-account.controller.js';
import { creerControleurProfilMoi } from './controllers/me-profile.controller.js';
import { creerControleurPeche } from './controllers/fishing.controller.js';
import { creerControleurReglagesPublics } from './controllers/public-settings.controller.js';
import { creerControleurPageSentier } from './controllers/trail-page.controller.js';
import { creerControleurRechercheTrail } from './controllers/trail-search.controller.js';
import { creerControleurMeteo } from './controllers/weather.controller.js';
import {
  creerHacheurMotDePasse,
  type HacheurMotDePasseComplet,
} from './libs/crypto/argon2-hasher.lib.js';
import { creerAccountRepository } from './libs/db/account.repository.js';
import { creerProfileRepository } from './libs/db/profile.repository.js';
import { creerAlertRepository } from './libs/db/alert.repository.js';
import { creerParameterRepository } from './libs/db/parameter.repository.js';
import { creerReferentialRepository } from './libs/db/referential.repository.js';
import { creerMagasinSessions, type MagasinSessions } from './libs/db/session-store.lib.js';
import { creerTrailForcingRepository } from './libs/db/trail-forcing.repository.js';
import { creerDepotCacheMeteo } from './libs/db/weather-cache.repository.js';
import { creerEcrivainXmlGpx } from './libs/gpx/gpx-xml-writer.lib.js';
import { creerMiddlewareCompteCourant } from './middlewares/current-account.middleware.js';
import { creerMiddlewareErreurs } from './middlewares/error-handler.middleware.js';
import { creerMiddlewareCorpsJson } from './middlewares/json-body.middleware.js';
import { creerMiddlewareIntrouvable } from './middlewares/not-found.middleware.js';
import { creerMiddlewareVerificationOrigine } from './middlewares/origin-check.middleware.js';
import { creerMiddlewareSession } from './middlewares/session.middleware.js';
import {
  creerDefinitionsRoutes,
  monterRegistreRoutes,
  type DependancesRegistreRoutes,
} from './routes/route-registry.routes.js';
import { creerServiceVueActivites } from './services/admin/activity-overview.service.js';
import { creerServiceAlertes } from './services/admin/alert.service.js';
import { creerServiceForcageSentier } from './services/admin/trail-forcing.service.js';
import { creerServiceExportCompte } from './services/auth/account-export.service.js';
import { creerServiceSuppressionCompte } from './services/auth/account-deletion.service.js';
import { creerServiceConnexion } from './services/auth/login.service.js';
import { creerServiceChangementMotDePasse } from './services/auth/password-change.service.js';
import { creerServiceReinitialisationMotDePasse } from './services/auth/password-reset.service.js';
import { creerServiceVerificationMotDePasse } from './services/auth/password-verification.service.js';
import { creerServiceConsentement } from './services/auth/consent.service.js';
import { creerServiceProfil } from './services/auth/profile.service.js';
import { creerServiceInscription } from './services/auth/registration.service.js';
import { creerServiceCompteSession } from './services/auth/session-account.service.js';
import { creerServiceExplication } from './services/calc/explanation.service.js';
import { creerServiceEvaluationItineraire } from './services/calc/itinerary-assessment.service.js';
import {
  creerServiceComparateur,
  type DependancesServiceComparateur,
} from './services/comp/comparator.service.js';
import { creerServiceParametres } from './services/config/parameters.service.js';
import {
  creerServiceReglagesPublics,
  type DependancesReglagesPublics,
} from './services/config/public-settings.service.js';
import { zonesDepuisDecoupage } from './services/config/startup-config-zones.service.js';
import { creerServiceExportGpx } from './services/gpx/gpx-export.service.js';
import { creerServiceValidationTrace } from './services/gpx/track-validation.service.js';
import type { ServiceRegistreSources } from './services/meteo/source-registry.service.js';
import { creerServiceLectureMeteo } from './services/meteo/weather-read.service.js';
import { creerServiceRecommandationPeche } from './services/peche/fishing-recommendation.service.js';
import { creerServicePageSpot } from './services/peche/spot-page.service.js';
import { criteresPecheSansSource } from './services/peche/fishing-source-criteria.service.js';
import type { ServiceGrapheSentiers } from './services/referential/trail-graph.service.js';
import { creerServiceTrajetConseille } from './services/trail/advised-route.service.js';
import { creerServiceSuggestionTrace } from './services/trail/route-suggestion.service.js';
import { creerServicePageSentier } from './services/trail/trail-page.service.js';
import { creerServiceRechercheTrail } from './services/trail/trail-search.service.js';
import type { AppConfig } from './types/app-config.types.js';
import type { Horloge } from './types/clock.types.js';
import type { AccesBdd } from './types/database.types.js';
import type { ClientIaLocale } from './types/explanation-ai.types.js';
import type { EcrivainXmlGpx, ValidateurXsdGpx } from './types/gpx-tools.types.js';
import type { Journaliseur } from './types/logger.types.js';
import type { TransportCourriel } from './types/mailer.types.js';
import type { SourceExterne } from './types/weather-source.types.js';

const DUREE_INACTIVITE_SESSION_JOURS_DEFAUT = 7;

/** Dépendances injectées pour assembler l'application Express 5. */
export interface DependancesApplication {
  /** Horloge applicative unique. */
  readonly horloge: Horloge;
  /** Configuration technique validée et figée. */
  readonly configValidee: AppConfig;
  /** Registre des sources externes ou liste brute de connecteurs. */
  readonly registreSources: ServiceRegistreSources | readonly SourceExterne[];
  /** Transport de courriels SMTP. */
  readonly transportCourriel: TransportCourriel;
  /** Journaliseur structuré. */
  readonly journaliseur: Journaliseur;
  /** Client optionnel d'inférence IA locale (Ollama). */
  readonly clientIA: ClientIaLocale | null;
  /** Validateur XSD GPX 1.1. */
  readonly validateurXsdGpx: ValidateurXsdGpx;
  /** Accès PostgreSQL / PostGIS. */
  readonly accesBdd: AccesBdd;
  /** Magasin de sessions PostgreSQL (construit par défaut si absent). */
  readonly magasinSessions?: MagasinSessions;
  /** Écrivain XML GPX (construit par défaut si absent). */
  readonly ecrivainXmlGpx?: EcrivainXmlGpx;
  /** Hacheur Argon2id + jetons (construit par défaut si absent). */
  readonly hacheurMotDePasse?: HacheurMotDePasseComplet;
  /** Graphe des sentiers pré-construit en mémoire. */
  readonly grapheSentiers?: ServiceGrapheSentiers;
  /**
   * Catalogue des sources (gratuité, couverture), relu à chaque demande de
   * pêche ou de comparaison ; absent par défaut.
   */
  readonly catalogueSources?: Readonly<Record<string, unknown>>;
  /** Réglages d'affichage publics optionnels. */
  readonly reglagesAffichage?: DependancesReglagesPublics;
}

function construireControleurs(
  dependances: DependancesApplication,
  serviceCompteSession: ReturnType<typeof creerServiceCompteSession>,
): DependancesRegistreRoutes {
  const {
    horloge,
    configValidee,
    registreSources,
    transportCourriel,
    journaliseur,
    clientIA,
    validateurXsdGpx,
    accesBdd,
  } = dependances;

  // Lecture explicite du port registreSources pour traçabilité IoC (CASE-ARCH-13)
  if ('lister' in registreSources && typeof registreSources.lister === 'function') {
    registreSources.lister();
  }

  const depotComptes = Object.freeze({
    ...creerAccountRepository({ accesBdd }),
    ...creerProfileRepository({ accesBdd }),
  });
  const depotReferentiel = creerReferentialRepository({ accesBdd });
  const depotMeteo = creerDepotCacheMeteo({ accesBdd });
  const depotForcage = creerTrailForcingRepository({ accesBdd });
  const depotAlertes = creerAlertRepository({ accesBdd });
  const depotParametres = creerParameterRepository({ accesBdd });

  const hacheur =
    dependances.hacheurMotDePasse ??
    creerHacheurMotDePasse({
      parametresArgon2: PARAMETRES_ARGON2ID,
      tailleJetonOctets: TAILLE_JETON_OCTETS,
    });
  const ecrivainXmlGpx = dependances.ecrivainXmlGpx ?? creerEcrivainXmlGpx();

  const serviceParametres = creerServiceParametres({
    depotParametres,
    horloge,
    journaliseur,
  });
  const verificationMotDePasse = creerServiceVerificationMotDePasse({
    depotComptes,
    hacheur,
    horloge,
    serviceParametres,
    journaliseur,
  });
  const serviceInscription = creerServiceInscription({
    depotComptes,
    hacheur,
    horloge,
    journaliseur,
  });
  const serviceConnexion = creerServiceConnexion({
    verificationMotDePasse,
    journaliseur,
  });
  const serviceReinitialisation = creerServiceReinitialisationMotDePasse({
    depotComptes,
    hacheur,
    transportCourriel,
    horloge,
    origineApplication: configValidee.reglages.origineApplication,
    serviceParametres,
    journaliseur,
  });
  const serviceProfil = creerServiceProfil({
    depotComptes,
    horloge,
    serviceParametres,
    journaliseur,
  });
  const serviceConsentement = creerServiceConsentement({
    depotComptes,
    horloge,
    journaliseur,
  });
  const serviceExportCompte = creerServiceExportCompte({
    depotComptes,
    journaliseur,
  });
  const serviceSuppressionCompte = creerServiceSuppressionCompte({
    depotComptes,
    verificationMotDePasse,
    journaliseur,
  });
  const serviceChangementMotDePasse = creerServiceChangementMotDePasse({
    depotComptes,
    verificationMotDePasse,
    hacheur,
    journaliseur,
  });
  const serviceForcageSentier = creerServiceForcageSentier({
    depotAdministration: depotForcage,
    depotReferentiel,
    horloge,
    journaliseur,
  });
  const serviceAlertes = creerServiceAlertes({
    depotAdministration: depotAlertes,
    depotReferentiel,
    horloge,
    journaliseur,
  });
  const serviceLectureMeteo = creerServiceLectureMeteo({
    horloge,
    depotMeteo,
    parametres: serviceParametres,
    nomsZones: new Map(
      configValidee.decoupageMeteo.features.map((f) => [
        String(f.properties.identifiant),
        String(f.properties.nom ?? f.properties.identifiant),
      ]),
    ),
  });
  const serviceExplication = creerServiceExplication({
    clientIa: clientIA,
    journaliseur,
    iaActive: configValidee.reglages.ia.isActive,
    delaiAttenteMs: configValidee.reglages.ia.delaiAttenteMs,
    ollamaBaseUrl: configValidee.reglages.ia.urlBase,
    ollamaModel: configValidee.reglages.ia.modele,
  });
  const serviceEvaluation = creerServiceEvaluationItineraire({
    horloge,
    depotMeteo,
    depotAdministration: depotForcage,
    serviceParametres,
    serviceExplication,
    configValidee: configValidee as unknown as Readonly<Record<string, unknown>>,
  });

  const zonesMeteo = zonesDepuisDecoupage({
    ...configValidee.decoupageMeteo,
    features: [...configValidee.decoupageMeteo.features],
  });
  const obtenirGrapheEnMemoire = dependances.grapheSentiers
    ? () => dependances.grapheSentiers?.obtenirGraphe() ?? null
    : undefined;

  const serviceRechercheTrail = creerServiceRechercheTrail({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    zonesMeteo,
    serviceEvaluation,
    serviceAlertes,
    serviceParametres,
    obtenirGrapheEnMemoire,
  });
  const serviceSuggestionTrace = creerServiceSuggestionTrace({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    zonesMeteo,
    serviceEvaluation,
    serviceAlertes,
    serviceParametres,
    obtenirGrapheEnMemoire,
  });
  const serviceTrajetConseille = creerServiceTrajetConseille({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    zonesMeteo,
    serviceEvaluation,
    serviceAlertes,
    serviceParametres,
    obtenirGrapheEnMemoire,
  });
  const servicePageSentier = creerServicePageSentier({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    serviceAlertes,
  });
  // Critères de pêche sans source gratuite retenue (SPEC-METEO-01 AC-4).
  const criteresSansSource = criteresPecheSansSource(registreSources);
  const serviceRecommandationPeche = creerServiceRecommandationPeche({
    horloge,
    depotReferentiel,
    depotMeteo,
    serviceAlertes,
    zonesMeteo,
    criteresSansSource,
    get catalogueSources() {
      return dependances.catalogueSources;
    },
  });
  const servicePageSpot = creerServicePageSpot({
    horloge,
    depotReferentiel,
    depotMeteo,
    serviceAlertes,
    zonesMeteo,
    parametres: serviceParametres,
    get catalogueSources() {
      return dependances.catalogueSources;
    },
  });
  const serviceComparateur = creerServiceComparateur({
    horloge,
    depotReferentiel,
    depotMeteo,
    depotAdministration: depotForcage,
    serviceAlertes,
    depotComptes,
    zonesMeteo,
    parametres: serviceParametres,
    criteresSansSource,
    get catalogueSources() {
      return dependances.catalogueSources;
    },
    // Formule du score et barème de pêche lus dans les tables de règles,
    // validées au démarrage par leurs schémas (`rule-tables.service.ts`).
    tableComparateur: configValidee.tablesRegles
      .comparateur as unknown as DependancesServiceComparateur['tableComparateur'],
    baremePeche: configValidee.tablesRegles.baremePeche,
  });
  const serviceValidationTrace = creerServiceValidationTrace({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    serviceAlertes,
    serviceEvaluation,
    serviceTrajetConseille,
  });
  const serviceExportGpx = creerServiceExportGpx({
    horloge,
    depotReferentiel,
    depotAdministration: depotForcage,
    depotMeteo,
    serviceAlertes,
    serviceEvaluation,
    serviceTrajetConseille,
    serviceParametres,
    ecrivainXmlGpx,
    validateurXsdGpx,
    journaliseur,
  });
  const serviceReglagesPublics = creerServiceReglagesPublics(dependances.reglagesAffichage);

  return {
    controleurAuth: creerControleurAuth({
      serviceCompteSession,
      serviceInscription,
      serviceConnexion,
      serviceReinitialisation,
      nomCookieSession: NOM_COOKIE_SESSION,
    }),
    controleurProfilMoi: creerControleurProfilMoi({
      serviceProfil,
      serviceConsentement,
    }),
    controleurCompteMoi: creerControleurCompteMoi({
      serviceExportCompte,
      serviceSuppressionCompte,
      serviceChangementMotDePasse,
      nomCookieSession: NOM_COOKIE_SESSION,
    }),
    controleurRechercheTrail: creerControleurRechercheTrail({
      serviceRechercheTrail,
      serviceSuggestionTrace,
      serviceTrajetConseille,
      serviceProfil,
    }),
    controleurPageSentier: creerControleurPageSentier({ servicePageSentier }),
    controleurMeteo: creerControleurMeteo({
      serviceLectureMeteo,
      decoupageMeteo: configValidee.decoupageMeteo,
    }),
    controleurPeche: creerControleurPeche({
      serviceRecommandationPeche,
      servicePageSpot,
    }),
    controleurComparateur: creerControleurComparateur({ serviceComparateur }),
    controleurGpx: creerControleurGpx({
      serviceValidationTrace,
      serviceExportGpx,
    }),
    controleurAdminSentier: creerControleurAdminSentier({
      serviceForcageSentier,
      serviceVueActivites: creerServiceVueActivites({
        horloge,
        depotReferentiel,
        depotAdministration: depotForcage,
        depotMeteo,
      }),
    }),
    controleurAdminAlerte: creerControleurAdminAlerte({ serviceAlertes }),
    controleurAdminParametres: creerControleurAdminParametres({
      serviceParametres,
    }),
    controleurReglagesPublics: creerControleurReglagesPublics({
      serviceReglagesPublics,
    }),
  };
}

/** Ports que la Composition Root doit toujours injecter (`CASE-ARCH-13`). */
const PORTS_OBLIGATOIRES = Object.freeze([
  'horloge',
  'configValidee',
  'registreSources',
  'transportCourriel',
  'journaliseur',
  'clientIA',
  'validateurXsdGpx',
  'accesBdd',
] as const satisfies readonly (keyof DependancesApplication)[]);

/**
 * Refuse une injection incomplète au démarrage plutôt qu'au premier appel.
 * `clientIA` peut valoir `null` (IA désactivée) mais doit être fourni.
 *
 * @param dependances - Dépendances reçues.
 * @throws {TypeError} Si un port obligatoire est absent.
 */
function verifierPortsObligatoires(dependances: Readonly<DependancesApplication>): void {
  for (const nom of PORTS_OBLIGATOIRES) {
    if (dependances[nom] === undefined) {
      throw new TypeError(`Port obligatoire non injecté : ${nom}`);
    }
  }
}

/**
 * Instancie et configure l'application Express 5 complète sans écouter de port.
 *
 * @param dependances - Ports techniques et configuration validée injectés.
 * @returns L'application Express prête à être montée sur un serveur HTTP.
 */
export function creerApplication(dependances: DependancesApplication): Express {
  verifierPortsObligatoires(dependances);
  const { configValidee, journaliseur, accesBdd } = dependances;

  const app = express();
  app.set('trust proxy', 1);

  const magasinSessions =
    dependances.magasinSessions ??
    creerMagasinSessions({
      urlConnexion: configValidee.reglages.urlBaseDeDonnees,
      intervallePurgeSec: false,
    });

  const optionsCookie = construireOptionsCookieSession(
    configValidee.reglages.isCookieSecurise,
    DUREE_INACTIVITE_SESSION_JOURS_DEFAUT,
  );

  const depotComptes = Object.freeze({
    ...creerAccountRepository({ accesBdd }),
    ...creerProfileRepository({ accesBdd }),
  });
  const serviceCompteSession = creerServiceCompteSession({ depotComptes });

  app.use(
    creerMiddlewareVerificationOrigine({
      origineApplication: configValidee.reglages.origineApplication,
    }),
  );
  app.use(creerMiddlewareCorpsJson());
  app.use(
    creerMiddlewareSession({
      secret: configValidee.reglages.secretSession,
      magasin: magasinSessions,
      isCookieSecurise: optionsCookie.secure,
      dureeInactiviteMs: optionsCookie.maxAge,
      nomCookie: NOM_COOKIE_SESSION,
    }),
  );
  app.use(
    creerMiddlewareCompteCourant({
      serviceCompteSession,
      journaliseur,
    }),
  );

  const controleurs = construireControleurs(dependances, serviceCompteSession);
  const routeurApi = express.Router();
  const definitions = creerDefinitionsRoutes(controleurs);
  monterRegistreRoutes(routeurApi, definitions);
  app.use(routeurApi);

  app.use('/api', creerMiddlewareIntrouvable());
  app.use(creerMiddlewareErreurs({ journaliseur }));

  return app;
}
