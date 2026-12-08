/**
 * [SRV-ROOT-003] Point d'entrée unique de production (`SPEC-ARCH-04`,
 * `SPEC-ARCH-05`, `SPEC-ARCH-11`, `ADR-001`, `ADR-003`, `ADR-007`) :
 * valide la configuration technique, les tables de règles et le jeu de
 * paramètres métier (refus bloquant si invalide), construit le graphe des
 * sentiers en mémoire, démarre Express avec collecte planifiée et gère
 * l'arrêt propre sur `SIGINT` / `SIGTERM`.
 *
 * @packageDocumentation
 */
import {
  creerDependancesProduction,
  creerLecteurDonneesDemarrage,
  demarrerServeur,
} from "./dependencies.js";
import { creerParameterRepository } from "./libs/db/parameter.repository.js";
import { creerReferentialRepository } from "./libs/db/referential.repository.js";
import { creerJournaliseurStructure } from "./libs/logging/structured-logger.lib.js";
import { creerServiceParametres } from "./services/config/parameters.service.js";
import { chargerTablesRegles } from "./services/config/rule-tables.service.js";
import { chargerConfigurationDemarrage } from "./services/config/startup-config.service.js";
import { zonesDepuisDecoupage } from "./services/config/startup-config-zones.service.js";
import { creerServiceGrapheSentiers } from "./services/referential/trail-graph.service.js";

const HOTE_ECOUTE_PRODUCTION = "0.0.0.0";

async function demarrerApplicationProduction(): Promise<void> {
  const lecteurDonnees = creerLecteurDonneesDemarrage();
  const journalDemarrage = creerJournaliseurStructure({ niveau: "info" });

  const { config: configTechnique } = await chargerConfigurationDemarrage({
    lecteurDonnees,
    journaliseur: journalDemarrage,
  });

  const tablesRegles = await chargerTablesRegles({
    lecteurDonnees,
    dossierTables: configTechnique.reglages.chemins.tablesRegles,
  });

  const configValidee = Object.freeze({
    ...configTechnique,
    tablesRegles,
  });

  const dependances = creerDependancesProduction(configValidee);

  try {
    await chargerConfigurationDemarrage({
      lecteurDonnees,
      accesBdd: dependances.accesBdd,
      journaliseur: dependances.journaliseur,
    });

    const depotParametres = creerParameterRepository({
      accesBdd: dependances.accesBdd,
    });
    const serviceParametres = creerServiceParametres({
      depotParametres,
      horloge: dependances.horloge,
      journaliseur: dependances.journaliseur,
    });
    await serviceParametres.controlerCompletudeAuDemarrage();

    const depotReferentiel = creerReferentialRepository({
      accesBdd: dependances.accesBdd,
    });
    const grapheSentiers = creerServiceGrapheSentiers({
      depotReferentiel,
      horloge: dependances.horloge,
      journaliseur: dependances.journaliseur,
      zonesMeteo: zonesDepuisDecoupage({
        ...configValidee.decoupageMeteo,
        features: [...configValidee.decoupageMeteo.features],
      }),
    });
    await grapheSentiers.construire();

    const serveur = await demarrerServeur({
      dependances: {
        ...dependances,
        grapheSentiers,
      },
      port: configValidee.reglages.port,
      hote: HOTE_ECOUTE_PRODUCTION,
      shouldExecuterCollecteAuDemarrage: true,
    });

    dependances.journaliseur.info(
      { adresse: serveur.adresse },
      "Serveur MeteoSport démarré.",
    );

    await serveur.attenteArret;
  } catch (erreur: unknown) {
    await dependances.accesBdd.fermer().catch(() => undefined);
    throw erreur;
  }
}

demarrerApplicationProduction().catch((erreur: unknown) => {
  const journalErreur = creerJournaliseurStructure({ niveau: "error" });
  const message =
    erreur instanceof Error ? erreur.message : "Erreur fatale au démarrage.";
  journalErreur.error({ message }, "Échec du démarrage de MeteoSport.");
  process.exit(1);
});
