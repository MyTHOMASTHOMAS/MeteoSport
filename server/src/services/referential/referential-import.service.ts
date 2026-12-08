/**
 * [SRV-SVC-016] Service d'import des référentiels (`SPEC-REF-04`, `SPEC-REF-05`,
 * `ADR-007`) : lecture des fichiers, validation Zod et contrôles de cohérence
 * (`domain/referential`), écriture transactionnelle (`DepotReferentiel`),
 * compte rendu détaillé affiché et écrit.
 *
 * @packageDocumentation
 */
import { schemaFichierImportReferentiels } from "../../config/index.js";
import {
  controlerImport,
  type AliasEnBase,
  type ParcoursPiloteImportBrut,
  type PointEauImportBrut,
  type SpotImportBrut,
} from "../../domain/referential/index.js";
import { creerReferentialImportRepository } from "../../libs/db/referential-import.repository.js";
import { creerReferentialRepository } from "../../libs/db/referential.repository.js";
import type { Horloge } from "../../types/clock.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";

import {
  construireLotPersistance,
  type JonctionImportBrute,
} from "./referential-import-mapping.service.js";
import { versSentierImportBrut } from "./referential-import-parse.service.js";
import {
  collecterIdsFichier,
  compteRenduRefusGlobal,
  extraireRetraits,
  filtrerCriteresConservation,
  filtrerSentiersParEchelle,
  lireLotDepuisSource,
  resoudreConservationHeures,
  type CompteRenduImport,
} from "./referential-import-run.service.js";

export type { CompteRenduImport };

/** Dépendances injectées du service d'import des référentiels. */
export interface DependancesServiceImportReferentiels {
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Dépôt d'écriture transactionnelle (optionnel si `accesBdd` est fourni). */
  readonly depotImport?: Pick<DepotReferentiel, "ecrireImport">;
  /** Dépôt de lecture des référentiels existants (optionnel si `accesBdd` est fourni). */
  readonly depotReferentiel?: Pick<
    DepotReferentiel,
    | "listerSentiers"
    | "listerSpots"
    | "listerPointsEau"
    | "listerParcoursPilotes"
  >;
  /** Accès BDD optionnel pour résolution des dépôts ou lecture de conservation. */
  readonly accesBdd?: AccesBdd;
  /** Lecteur de fichiers et écrivain de rapports (port SRV-TYP-013). */
  readonly lecteurDonnees?: LecteurDonneesDemarrage;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Échelle de cotation officielle active. */
  readonly echelleCotationOfficielle?: readonly string[];
  /** Identifiants des zones météo actives. */
  readonly zonesMeteo?: readonly string[];
  /** Distance maximale point d'eau ↔ tracé (m). */
  readonly distanceMaxPointEauMetres?: number;
  /** Tolérance jonction ↔ tracé (m). */
  readonly toleranceJonctionMetres?: number;
  /** Durée maximale de conservation des pluies (h) pour valider les critères (`P-21`). */
  readonly dureeConservationPluiesHeures?: number;
  /** Chemin de sortie du rapport écrit (optionnel). */
  readonly cheminRapport?: string;
}

/** API publique du service d'import des référentiels. */
export interface ServiceImportReferentiels {
  /**
   * Importe un fichier JSON de référentiels (ou un lot brut) en transaction.
   *
   * @param source - Chemin du fichier ou objet brut.
   * @returns Le compte rendu d'import.
   */
  readonly importer: (source: unknown) => Promise<CompteRenduImport>;
}

async function chargerElementsExistants(
  depotReferentiel:
    | Pick<
        ReturnType<typeof creerReferentialRepository>,
        | "listerSentiers"
        | "listerSpots"
        | "listerPointsEau"
        | "listerParcoursPilotes"
      >
    | undefined,
) {
  if (depotReferentiel === undefined) {
    return [[], [], [], []] as const;
  }
  return Promise.all([
    depotReferentiel.listerSentiers(),
    depotReferentiel.listerSpots(),
    depotReferentiel.listerPointsEau(),
    depotReferentiel.listerParcoursPilotes(),
  ]);
}

async function lireEtValiderLot(
  source: unknown,
  lecteur: DependancesServiceImportReferentiels["lecteurDonnees"],
): Promise<
  | { readonly erreur: CompteRenduImport }
  | {
      readonly data: ReturnType<typeof schemaFichierImportReferentiels.parse>;
    }
> {
  const lecture = await lireLotDepuisSource(source, lecteur);
  if ("erreur" in lecture) {
    return { erreur: lecture.erreur } as const;
  }
  const parsed = schemaFichierImportReferentiels.safeParse(lecture.brut);
  if (!parsed.success) {
    return {
      erreur: compteRenduRefusGlobal(
        typeof source === "string" ? source : "import",
        parsed.error.issues[0]?.message ??
          "Structure du fichier d'import invalide.",
      ),
    } as const;
  }
  return { data: parsed.data } as const;
}

/**
 * Fabrique le service d'import des référentiels (`SRV-SVC-016`).
 *
 * @param dependances - Dépôts, horloge, lecteur de fichiers et paramètres.
 * @returns Instance du service d'import.
 */
export function creerServiceImportReferentiels(
  dependances: DependancesServiceImportReferentiels,
): ServiceImportReferentiels {
  const depotImport =
    dependances.depotImport ??
    (dependances.accesBdd !== undefined
      ? creerReferentialImportRepository({ accesBdd: dependances.accesBdd })
      : undefined);
  const depotReferentiel =
    dependances.depotReferentiel ??
    (dependances.accesBdd !== undefined
      ? creerReferentialRepository({ accesBdd: dependances.accesBdd })
      : undefined);

  return {
    importer: async (source: unknown): Promise<CompteRenduImport> => {
      const lotValide = await lireEtValiderLot(
        source,
        dependances.lecteurDonnees,
      );
      if ("erreur" in lotValide) {
        return lotValide.erreur;
      }
      const parsedData = lotValide.data;

      const maintenant = dependances.horloge.maintenant();
      const conservationH = await resoudreConservationHeures(
        dependances.dureeConservationPluiesHeures,
        dependances.accesBdd,
      );
      const sentiersBruts = parsedData.sentiers.map(versSentierImportBrut);
      const refusConservation = filtrerCriteresConservation(
        sentiersBruts,
        conservationH,
      );
      if (typeof source !== "string" && refusConservation.length > 0) {
        return compteRenduRefusGlobal(
          refusConservation[0]?.id ?? "critere",
          refusConservation[0]?.motif ??
            "Critère incompatible avec la conservation des pluies.",
        );
      }

      const [sentiersBase, spotsBase, pointsEauBase, parcoursBase] =
        await chargerElementsExistants(depotReferentiel);

      const idsExistants = [
        ...sentiersBase.map((s) => s.id),
        ...spotsBase.map((s) => s.id),
        ...pointsEauBase.map((p) => p.id),
        ...parcoursBase.map((p) => p.id),
      ];
      const aliasEnBase: AliasEnBase[] = [
        ...sentiersBase.flatMap((s) =>
          s.alias.map((a) => ({ alias: a.alias, elementId: s.id })),
        ),
        ...spotsBase.flatMap((s) =>
          s.alias.map((a) => ({ alias: a.alias, elementId: s.id })),
        ),
      ];

      const jonctionsBrutes =
        parsedData.jonctions as readonly JonctionImportBrute[];
      const spotsBruts = parsedData.spots as readonly SpotImportBrut[];
      const pointsEauBruts =
        parsedData.pointsEau as readonly PointEauImportBrut[];
      const parcoursBruts =
        parsedData.parcoursPilotes as readonly ParcoursPiloteImportBrut[];

      const controle = filtrerSentiersParEchelle(
        controlerImport({
          sentiers: sentiersBruts,
          spots: spotsBruts,
          pointsEau: pointsEauBruts,
          jonctions: jonctionsBrutes,
          parcoursPilotes: parcoursBruts,
          zonesActives: dependances.zonesMeteo,
          distanceMaxPointEauMetres: dependances.distanceMaxPointEauMetres,
          toleranceJonctionMetres: dependances.toleranceJonctionMetres,
          aliasEnBase,
          idsExistants,
          tracesExistantes: new Map(
            sentiersBase.map((s) => [s.id, s.trace.coordinates] as const),
          ),
        }),
        dependances.echelleCotationOfficielle,
      );

      const lot = construireLotPersistance({
        controle,
        jonctions: jonctionsBrutes,
        retraits: extraireRetraits(parsedData.retraits),
        maintenant,
      });

      const bilan =
        depotImport !== undefined && typeof source === "string"
          ? await depotImport.ecrireImport(lot)
          : { ajouts: [], misesAJour: [], retraits: [] };

      const idsJonctions = new Set(lot.jonctions.map((j) => j.id));
      const nbAjoutes = bilan.ajouts.filter(
        (id) => !idsJonctions.has(id),
      ).length;
      const nbMisAJour = bilan.misesAJour.filter(
        (id) => !idsJonctions.has(id),
      ).length;

      const idsDansFichier = collecterIdsFichier([
        sentiersBruts,
        spotsBruts,
        pointsEauBruts,
        parcoursBruts,
      ]);
      const absentsDuFichier = Object.freeze(
        idsExistants.filter((id) => !idsDansFichier.has(id)),
      );
      const tousRefus = Object.freeze([
        ...controle.detailsRefus,
        ...refusConservation,
      ]);
      const ok = tousRefus.length === 0 && controle.aliasRefuses.length === 0;
      const compteRendu: CompteRenduImport = Object.freeze({
        ok,
        accepte: ok,
        valide: ok,
        ajoutes: nbAjoutes,
        misAJour: nbMisAJour,
        refuses: tousRefus.length + controle.aliasRefuses.length,
        absentsDuFichier,
        detailsRefus: tousRefus,
        refusesDetails: tousRefus,
        aliasRefuses: controle.aliasRefuses,
      });

      if (
        dependances.lecteurDonnees !== undefined &&
        dependances.cheminRapport !== undefined
      ) {
        await dependances.lecteurDonnees.ecrireRapport(
          dependances.cheminRapport,
          compteRendu as unknown as Readonly<Record<string, unknown>>,
        );
      }
      dependances.journaliseur?.info(
        {
          ajoutes: compteRendu.ajoutes,
          misAJour: compteRendu.misAJour,
          refuses: compteRendu.refuses,
        },
        "Import référentiel terminé.",
      );
      return compteRendu;
    },
  };
}

/** Alias singulier pour compatibilité avec les appelants historiques. */
export const creerServiceImportReferentiel = creerServiceImportReferentiels;
