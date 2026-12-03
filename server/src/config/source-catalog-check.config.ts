/**
 * Contrôles du catalogue des sources (`SPEC-METEO-01` AC-1/AC-2, `REQ-113`) :
 * fiche unique, complète et non provisoire par source appelée, mention
 * identique, couverture de La Réunion justifiée, limite quotidienne documentée ;
 * gratuité sans limite de durée ni abonnement. Chaque erreur nomme la source.
 *
 * @pendingAudit Extrait de `source-catalog.config.ts` (SRV-CFG-006), plafond de
 * 300 lignes (`SPEC-ARCH-07`) ; à inscrire à `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import {
  compterOccurrences,
  construireResultatControle,
  controlerChampTexte,
  isTexteRenseigne,
  normaliserTexte,
  type DetailErreurControle,
  type ResultatControleDocumentaire,
} from "./documentation-check.config.js";
import type {
  FicheGratuiteCatalogue,
  FicheSourceCatalogue,
  SourceAppelee,
} from "./source-catalog.config.js";

/** Erreur de contrôle nommant la source en cause. */
export interface ErreurControleSource extends DetailErreurControle {
  /** Code de la source en cause. */
  readonly source: string;
}

/** Résultat du contrôle des fiches documentaires. */
export type ResultatControleCatalogueSources =
  ResultatControleDocumentaire<ErreurControleSource>;

/** Résultat du contrôle de gratuité. */
export type ResultatControleGratuiteCatalogue =
  ResultatControleCatalogueSources;

/** Champ contrôlé d'une fiche de gratuité (texte obligatoire). */
type ChampGratuite = Exclude<
  keyof FicheGratuiteCatalogue,
  "id" | "offrePayanteFacultative" | "compteGratuitAvecCle"
>;

/** Champs texte obligatoires d'une fiche documentaire. */
const CHAMPS_TEXTE_FICHE = [
  "producteur",
  "donneesFournies",
  "frequenceMiseAJour",
  "quotas",
  "conditionsUtilisation",
  "mentionAAfficher",
  "justificationFiabilite",
] as const;

/**
 * Construit une erreur nommant une source.
 *
 * @param source - Code de la source.
 * @param erreur - Code de l'erreur.
 * @param motif - Motif lisible.
 * @param champ - Champ concerné.
 * @returns L'erreur.
 */
function erreurSource(
  source: string,
  erreur: string,
  motif: string,
  champ?: string,
): ErreurControleSource {
  const base = { source, id: source, erreur, motif };
  return champ === undefined ? base : { ...base, champ };
}

/**
 * Rattache une erreur générique de champ à sa source.
 *
 * @param detail - Erreur générique, ou `undefined`.
 * @returns L'erreur nommant la source, ou `undefined`.
 */
function versErreurSource(
  detail: DetailErreurControle | undefined,
): ErreurControleSource | undefined {
  return detail === undefined ? undefined : { ...detail, source: detail.id };
}

/**
 * Indique si les quotas citent une limite quotidienne ou aucun quota (`P-15`).
 *
 * @param quotas - Texte des quotas.
 * @returns `true` si une limite quotidienne est documentée.
 */
function isQuotaQuotidienDocumente(quotas: string): boolean {
  return /\d[\d\s.]*\s*appels?\s+par\s+jour|plafond|aucun quota/u.test(
    normaliserTexte(quotas),
  );
}

/**
 * Contrôle la couverture de La Réunion d'une fiche.
 *
 * @param fiche - Fiche contrôlée.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerCouverture(
  fiche: FicheSourceCatalogue,
): ErreurControleSource | undefined {
  const { couverte, verification } = fiche.couvertureLaReunion;
  const champ = "couvertureLaReunion";
  if (couverte === "" && !isTexteRenseigne(verification)) {
    return erreurSource(
      fiche.id,
      "champ_vide",
      `« ${fiche.id} » : la couverture de La Réunion est vide.`,
      champ,
    );
  }
  if (couverte !== true && couverte !== "oui") {
    return erreurSource(
      fiche.id,
      "reunion_non_couverte",
      `« ${fiche.id} » : La Réunion n'est pas couverte (contrainte 4).`,
      champ,
    );
  }
  return isTexteRenseigne(verification)
    ? undefined
    : erreurSource(
        fiche.id,
        "verification_couverture_vide",
        `« ${fiche.id} » : couverture de La Réunion affirmée sans dire comment elle a été vérifiée.`,
        champ,
      );
}

/**
 * Contrôle une fiche documentaire.
 *
 * @param fiche - Fiche contrôlée.
 * @returns Les erreurs relevées.
 */
function controlerFiche(
  fiche: FicheSourceCatalogue,
): readonly (ErreurControleSource | undefined)[] {
  const erreurs = CHAMPS_TEXTE_FICHE.map((champ) =>
    versErreurSource(controlerChampTexte(fiche.id, champ, fiche[champ])),
  );
  if (
    isTexteRenseigne(fiche.quotas) &&
    !isQuotaQuotidienDocumente(fiche.quotas)
  ) {
    erreurs.push(
      erreurSource(
        fiche.id,
        "quota_quotidien_et_plafond_manquants",
        `« ${fiche.id} » : aucun quota quotidien publié ni plafond fixé par l'équipe.`,
        "quotas",
      ),
    );
  }
  erreurs.push(controlerCouverture(fiche));
  return erreurs;
}

/**
 * Contrôle une source appelée : une seule fiche, mention identique.
 *
 * @param source - Source appelée.
 * @param fiches - Fiches du catalogue.
 * @param occurrences - Nombre de fiches par code.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerSourceAppelee(
  source: SourceAppelee,
  fiches: readonly FicheSourceCatalogue[],
  occurrences: ReadonlyMap<string, number>,
): ErreurControleSource | undefined {
  const nombre = occurrences.get(source.id) ?? 0;
  if (nombre === 0) {
    return erreurSource(
      source.id,
      "source_sans_fiche",
      `« ${source.id} » : la source appelée n'a pas de fiche.`,
    );
  }
  if (nombre > 1) {
    return erreurSource(
      source.id,
      "fiches_en_double",
      `« ${source.id} » : la source a ${nombre} fiches (deux fiches ou plus).`,
    );
  }
  const fiche = fiches.find((candidate) => candidate.id === source.id);
  if (fiche === undefined || !isTexteRenseigne(fiche.mentionAAfficher)) {
    return undefined;
  }
  return normaliserTexte(fiche.mentionAAfficher) ===
    normaliserTexte(source.mention)
    ? undefined
    : erreurSource(
        source.id,
        "mention_differente",
        `« ${source.id} » : la mention de la fiche (« ${fiche.mentionAAfficher} ») diffère de la mention affichée (« ${source.mention} »).`,
        "mentionAAfficher",
      );
}

/**
 * Contrôle le catalogue : fiches des sources appelées, couverture, quotas.
 *
 * @param sources - Sources appelées par l'application et mention affichée.
 * @param fiches - Fiches du catalogue.
 * @returns Le résultat, accepté si aucune erreur.
 */
export function controlerCatalogueSources(
  sources: readonly SourceAppelee[],
  fiches: readonly FicheSourceCatalogue[],
): ResultatControleCatalogueSources {
  const occurrences = compterOccurrences(fiches.map((fiche) => fiche.id));
  return construireResultatControle([
    ...sources.map((source) =>
      controlerSourceAppelee(source, fiches, occurrences),
    ),
    ...fiches.flatMap(controlerFiche),
  ]);
}

/**
 * Contrôle un champ de gratuité : renseigné, puis conforme.
 *
 * @param fiche - Fiche de gratuité.
 * @param champ - Champ contrôlé.
 * @param isConforme - Prédicat de conformité sur le texte normalisé.
 * @param motifNonConforme - Motif si la valeur n'est pas conforme.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerChampGratuite(
  fiche: FicheGratuiteCatalogue,
  champ: ChampGratuite,
  isConforme: (texte: string) => boolean,
  motifNonConforme: string,
): ErreurControleSource | undefined {
  const generique = controlerChampTexte(fiche.id, champ, fiche[champ]);
  if (generique !== undefined || isConforme(normaliserTexte(fiche[champ]))) {
    return versErreurSource(generique);
  }
  return erreurSource(
    fiche.id,
    `${champ}_non_conforme`,
    `« ${fiche.id} » : ${motifNonConforme} (« ${fiche[champ]} »).`,
    champ,
  );
}

/**
 * Contrôle la gratuité de chaque source du catalogue (`REQ-102`).
 *
 * @param fiches - Fiches de gratuité.
 * @returns Le résultat, accepté si toutes les sources sont gratuites.
 */
export function controlerGratuiteCatalogueSources(
  fiches: readonly FicheGratuiteCatalogue[],
): ResultatControleGratuiteCatalogue {
  return construireResultatControle(
    fiches.flatMap((fiche) => [
      controlerChampGratuite(
        fiche,
        "cout",
        (texte) =>
          /^(?:0(?:[.,]0+)?\s*(?:€|eur|euros?)?|gratuit)$/u.test(texte),
        "le coût n'est pas nul",
      ),
      controlerChampGratuite(
        fiche,
        "dureeGratuite",
        (texte) => texte.includes("sans limite") || texte.includes("illimit"),
        "la gratuité est limitée dans le temps",
      ),
      controlerChampGratuite(
        fiche,
        "effetDepassementQuota",
        (texte) =>
          !/factur|payant|frais suppl/u.test(texte) &&
          (texte.includes("aucun quota") ||
            (texte.includes("refus") && texte.includes("sans frais"))),
        "les appels au-delà du quota sont facturés ou l'effet n'est pas « appels refusés sans frais »",
      ),
      controlerChampGratuite(
        fiche,
        "abonnementPayantObligatoire",
        (texte) => texte === "non",
        "un abonnement payant est obligatoire pour l'usage prévu",
      ),
    ]),
  );
}
