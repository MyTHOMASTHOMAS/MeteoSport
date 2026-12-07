/**
 * Utilitaires d'exécution de l'import référentiel : lecture fichier, contrôle
 * de conservation des pluies (`P-21`), filtrage par échelle de cotation et
 * construction du compte rendu.
 *
 * @pendingAudit Sous-module extrait de `referential-import.service.ts` (SRV-SVC-016)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-services.md`.
 *
 * @packageDocumentation
 */
import { CLE_CONSERVATION_PLUIES_H } from "../../domain/meteo/index.js";
import type {
  CritereImportBrut,
  DetailRefusImport,
  ResultatControleImport,
  SentierImportBrut,
} from "../../domain/referential/index.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";
import type {
  RetraitReferentiel,
  TypeElementReferentiel,
} from "../../types/referential-repository.types.js";

/** Durée de conservation des pluies par défaut en heures (3 jours = 72 h, `P-21`). */
const CONSERVATION_PLUIES_HEURES_DEFAUT = 72;

/** Compte rendu complet d'un import référentiel (`ADR-007` point 3). */
export interface CompteRenduImport {
  /** Vrai si aucun élément ou critère n'a été refusé. */
  readonly ok: boolean;
  /** Alias de `ok`. */
  readonly accepte: boolean;
  /** Alias de `ok`. */
  readonly valide: boolean;
  /** Nombre d'éléments ajoutés. */
  readonly ajoutes: number;
  /** Nombre d'éléments mis à jour. */
  readonly misAJour: number;
  /** Nombre total de refus (éléments, critères, alias). */
  readonly refuses: number;
  /** Motif global éventuel en cas de refus complet. */
  readonly motif?: string;
  /** Identifiants présents en base mais absents du fichier (non supprimés). */
  readonly absentsDuFichier: readonly string[];
  /** Détails des refus d'éléments et critères. */
  readonly detailsRefus: readonly DetailRefusImport[];
  /** Alias de `detailsRefus`. */
  readonly refusesDetails: readonly DetailRefusImport[];
  /** Détails des alias refusés sans bloquer l'élément. */
  readonly aliasRefuses: readonly DetailRefusImport[];
}

/**
 * Construit un compte rendu de refus global sans écriture en base.
 *
 * @param id - Identifiant du lot ou chemin.
 * @param motif - Motif lisible du refus.
 * @returns Compte rendu refusé.
 */
export function compteRenduRefusGlobal(
  id: string,
  motif: string,
): CompteRenduImport {
  const details = Object.freeze([Object.freeze({ id, motif })]);
  return Object.freeze({
    ok: false,
    accepte: false,
    valide: false,
    ajoutes: 0,
    misAJour: 0,
    refuses: 1,
    motif,
    absentsDuFichier: Object.freeze([]),
    detailsRefus: details,
    refusesDetails: details,
    aliasRefuses: Object.freeze([]),
  });
}

/**
 * Lit un fichier JSON via `lecteurDonnees`, en détectant fichier vide ou illisible.
 *
 * @param source - Chemin du fichier ou objet déjà en mémoire.
 * @param lecteur - Lecteur de fichiers injecté.
 * @returns Donnée brute ou compte rendu d'échec.
 */
export async function lireLotDepuisSource(
  source: unknown,
  lecteur: LecteurDonneesDemarrage | undefined,
): Promise<
  { readonly brut: unknown } | { readonly erreur: CompteRenduImport }
> {
  if (typeof source !== "string") {
    return { brut: source };
  }
  if (lecteur === undefined) {
    return {
      erreur: compteRenduRefusGlobal(
        source,
        "Lecteur de fichiers indisponible.",
      ),
    };
  }
  try {
    const texte = await lecteur.lireFichierTexte(source);
    if (texte.trim() === "") {
      return {
        erreur: compteRenduRefusGlobal(source, "Fichier d'import vide."),
      };
    }
    return { brut: JSON.parse(texte) as unknown };
  } catch (err) {
    // Le motif nomme le refus en entier (`CASE-REF-18`), détail technique en suffixe.
    const detail = err instanceof Error ? ` : ${err.message}` : "";
    return {
      erreur: compteRenduRefusGlobal(
        source,
        `Fichier d'import illisible${detail}`,
      ),
    };
  }
}

/**
 * Lit la durée de conservation des pluies (en heures) depuis les paramètres ou la BDD.
 *
 * @param dureeConfig - Valeur explicite injectée.
 * @param accesBdd - Accès BDD éventuel.
 * @returns Durée en heures.
 */
export async function resoudreConservationHeures(
  dureeConfig: number | undefined,
  accesBdd: AccesBdd | undefined,
): Promise<number> {
  if (dureeConfig !== undefined) {
    return dureeConfig;
  }
  if (accesBdd === undefined) {
    return CONSERVATION_PLUIES_HEURES_DEFAUT;
  }
  try {
    const r = await accesBdd.query<{ valeur: unknown }>(
      `SELECT valeur FROM parametre WHERE cle = $1`,
      [CLE_CONSERVATION_PLUIES_H],
    );
    const val = Number(r.rows[0]?.valeur);
    return Number.isFinite(val) && val > 0
      ? val
      : CONSERVATION_PLUIES_HEURES_DEFAUT;
  } catch {
    return CONSERVATION_PLUIES_HEURES_DEFAUT;
  }
}

/**
 * Vérifie la période d'un critère vis-à-vis du plafond de conservation.
 *
 * @param critere - Critère brut.
 * @param sentierId - Identifiant de repli.
 * @param conservationHeures - Plafond en heures.
 * @returns Refus ou `null`.
 */
function verifierCritereConservation(
  critere: Readonly<CritereImportBrut>,
  sentierId: string | undefined,
  conservationHeures: number,
): DetailRefusImport | null {
  const periode = Number(critere["periodeHeures"]);
  if (!Number.isFinite(periode) || periode <= conservationHeures) {
    return null;
  }
  const idCrit =
    typeof critere.id === "string"
      ? critere.id
      : typeof critere["identifiant"] === "string"
        ? critere["identifiant"]
        : (sentierId ?? "critere");
  return Object.freeze({
    id: idCrit,
    motif: `Période du critère (${String(periode)} h) supérieure à la conservation des pluies (${String(conservationHeures)} h).`,
    type: "critere",
  });
}

/**
 * Vérifie qu'aucun critère pluie ne dépasse la durée de conservation (`P-21`).
 *
 * @param sentiers - Sentiers du fichier.
 * @param conservationHeures - Plafond de conservation en heures.
 * @returns Liste des refus de conservation.
 */
export function filtrerCriteresConservation(
  sentiers: readonly SentierImportBrut[],
  conservationHeures: number,
): readonly DetailRefusImport[] {
  const refus: DetailRefusImport[] = [];
  for (const s of sentiers) {
    const liste: readonly CritereImportBrut[] =
      s.criteresSecurite ?? s.criteres ?? [];
    for (const c of liste) {
      const detail = verifierCritereConservation(c, s.id, conservationHeures);
      if (detail !== null) {
        refus.push(detail);
      }
    }
  }
  return Object.freeze(refus);
}

/**
 * Extrait les retraits valides du fichier brut.
 *
 * @param bruts - Liste brute des retraits.
 * @returns Liste figée des retraits typés.
 */
export function extraireRetraits(
  bruts: readonly unknown[],
): readonly RetraitReferentiel[] {
  const result: RetraitReferentiel[] = [];
  for (const item of bruts) {
    if (item === null || typeof item !== "object") {
      continue;
    }
    const rec = item as Readonly<Record<string, unknown>>;
    if (typeof rec["type"] === "string" && typeof rec["id"] === "string") {
      result.push(
        Object.freeze({
          type: rec["type"] as TypeElementReferentiel,
          id: rec["id"],
        }),
      );
    }
  }
  return Object.freeze(result);
}

/**
 * Filtre les sentiers admis selon l'échelle de cotation officielle injectée.
 *
 * @param controle - Résultat de `controlerImport`.
 * @param echelle - Échelle officielle (ignorée si absente ou vide).
 * @returns Résultat complété des refus de cotation inconnue.
 */
export function filtrerSentiersParEchelle(
  controle: ResultatControleImport,
  echelle: readonly string[] | undefined,
): ResultatControleImport {
  if (echelle === undefined || echelle.length === 0) {
    return controle;
  }
  const refusCotation: DetailRefusImport[] = [];
  const sentiersFiltres = controle.sentiersAdmis.filter((s) => {
    if (
      s.cotationOfficielle !== undefined &&
      !echelle.includes(s.cotationOfficielle)
    ) {
      refusCotation.push(
        Object.freeze({
          id: s.id,
          motif: `cotation officielle inconnue : ${s.cotationOfficielle}`,
          type: "sentier",
        }),
      );
      return false;
    }
    return true;
  });
  if (refusCotation.length === 0) {
    return controle;
  }
  const tousRefus = Object.freeze([...controle.detailsRefus, ...refusCotation]);
  const admis = Object.freeze(sentiersFiltres);
  return Object.freeze({
    ...controle,
    ok: false,
    valide: false,
    sentiersAdmis: admis,
    admis,
    detailsRefus: tousRefus,
    refuses: tousRefus,
  });
}

/**
 * Collecte tous les identifiants déclarés dans les rubriques du fichier.
 *
 * @param groupes - Listes d'éléments par rubrique.
 * @returns Ensemble des identifiants présents dans le fichier.
 */
export function collecterIdsFichier(
  groupes: readonly (readonly { readonly id?: string }[])[],
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const liste of groupes) {
    for (const item of liste) {
      if (typeof item.id === "string") {
        ids.add(item.id);
      }
    }
  }
  return ids;
}
