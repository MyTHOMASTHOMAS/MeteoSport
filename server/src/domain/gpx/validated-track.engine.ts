/**
 * @fileExemption Moteur pur GPX (SRV-DOM-026) regroupant validation de tracé,
 * empreinte canonique et relecture au téléchargement dans un même module.
 *
 * [SRV-DOM-026] Règles de validation et d'annulation du tracé GPX :
 * confirmation exigée (sentier fermé/désactivé, état inconnu sur trajet
 * choisi, verdict non favorable ou vigilance majeure R-19), empreinte canonique
 * des critères sans hachage, et relecture au téléchargement
 * (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_INCONNU,
  ISSUE_VALIDATION_CONFIRMATION_REQUISE,
  ISSUE_VALIDATION_REFUSE,
  ISSUE_VALIDATION_VALIDE,
  TYPE_TRAJET_CONSEILLE,
  type EtatSentier,
  type TypeTrajet,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

/** Sentier évalué pour validation ou relecture GPX. */
export interface SentierValidationGpx {
  readonly id: string;
  readonly nom: string;
  readonly etat: EtatSentier;
}

/** Alerte en cours associée au tracé (`R-11` / `REQ-026`). */
export interface AlerteValidationGpx {
  readonly id: string;
  readonly titre: string;
  readonly description?: string;
}

/** Alerte prioritaire de vigilance officielle majeure (`R-19`). */
export interface AlertePrioritaireValidationGpx {
  readonly niveau: string;
  readonly message: string;
}

/** Rappel présenté à l'utilisateur avant confirmation explicite. */
export interface RappelValidationGpx {
  readonly verdict: NiveauVerdict;
  readonly sentiersDesactives: readonly SentierValidationGpx[];
  readonly sentiersEtatInconnu: readonly SentierValidationGpx[];
  readonly alertes: readonly AlerteValidationGpx[];
  readonly alertePrioritaire: AlertePrioritaireValidationGpx | null;
  readonly message: string;
}

/** Entrée de l'évaluation de validation d'un tracé (`SPEC-GPX-01`). */
export interface ContexteValidationTrace {
  readonly typeTrajet: TypeTrajet;
  readonly sentiers: readonly SentierValidationGpx[];
  readonly verdict: NiveauVerdict;
  readonly alertes: readonly AlerteValidationGpx[];
  readonly alertePrioritaire: AlertePrioritaireValidationGpx | null;
  readonly confirmation: boolean;
  readonly presentDansDerniereRecherche: boolean;
}

/** Issue de la validation d'un tracé côté domaine. */
export type ResultatValidationTrace =
  | {
      readonly issue: typeof ISSUE_VALIDATION_VALIDE;
      readonly avertissements: readonly string[];
    }
  | {
      readonly issue: typeof ISSUE_VALIDATION_CONFIRMATION_REQUISE;
      readonly rappel: RappelValidationGpx;
    }
  | {
      readonly issue: typeof ISSUE_VALIDATION_REFUSE;
      readonly message: string;
      readonly doitRecalculerTrajetConseille: boolean;
    };

/** Instantané conservé en session lors de la validation initiale. */
export interface InstantaneEtatValidation {
  readonly verdict: NiveauVerdict;
  readonly vigilanceMajeure: boolean;
  readonly etatsSentiers?: Readonly<Record<string, EtatSentier>>;
}

/** Entrée de l'évaluation de relecture au téléchargement (`SPEC-GPX-02` AC-8). */
export interface ContexteRelectureTelechargement {
  readonly typeTrajet: TypeTrajet;
  readonly sentiers: readonly SentierValidationGpx[];
  readonly verdict: NiveauVerdict;
  readonly alertes: readonly AlerteValidationGpx[];
  readonly alertePrioritaire: AlertePrioritaireValidationGpx | null;
  readonly instantaneValidation?: InstantaneEtatValidation;
  readonly confirmation: boolean;
}

/** Décision de relecture au moment du téléchargement GPX. */
export type ResultatRelectureTelechargement =
  | { readonly statut: "autorise" }
  | {
      readonly statut: "confirmation_requise";
      readonly rappel: RappelValidationGpx;
    }
  | {
      readonly statut: "annule";
      readonly doitRecalculerTrajetConseille: boolean;
      readonly message: string;
    };

function normaliserCanonique(valeur: unknown): unknown {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (valeur instanceof Date) return valeur.toISOString();
  if (Array.isArray(valeur))
    return valeur.map((item) => normaliserCanonique(item));
  const entree = valeur as Readonly<Record<string, unknown>>;
  const resultat: Record<string, unknown> = {};
  for (const cle of Object.keys(entree).sort()) {
    const val = entree[cle];
    if (val !== undefined) resultat[cle] = normaliserCanonique(val);
  }
  return resultat;
}

/**
 * Calcule l'empreinte canonique triée des critères de recherche, sans hachage
 * (`SRV-DOM-026`, `SPEC-GPX-01` AC-4).
 *
 * @param criteres - Objet des critères de recherche.
 * @returns Représentation canonique JSON à clés triées.
 */
export function calculerEmpreinteCriteres(
  criteres: Readonly<Record<string, unknown>>,
): string {
  return JSON.stringify(normaliserCanonique(criteres));
}

/**
 * Indique si les critères courants diffèrent de l'empreinte validée.
 *
 * @param empreinteReference - Empreinte mémorisée lors de la validation.
 * @param nouveauxCriteres - Critères courants à comparer.
 * @returns `true` si les critères ont changé.
 */
export function criteresModifies(
  empreinteReference: string,
  nouveauxCriteres: Readonly<Record<string, unknown>>,
): boolean {
  return calculerEmpreinteCriteres(nouveauxCriteres) !== empreinteReference;
}

function extraireFermesOuDesactives(
  sentiers: readonly SentierValidationGpx[],
): readonly SentierValidationGpx[] {
  return sentiers.filter(
    (s) => s.etat === ETAT_SENTIER_FERME || s.etat === ETAT_SENTIER_DESACTIVE,
  );
}

function extraireEtatInconnu(
  sentiers: readonly SentierValidationGpx[],
): readonly SentierValidationGpx[] {
  return sentiers.filter((s) => s.etat === ETAT_SENTIER_INCONNU);
}

function construireRappel(
  verdict: NiveauVerdict,
  sentiersDesactives: readonly SentierValidationGpx[],
  sentiersEtatInconnu: readonly SentierValidationGpx[],
  contexte: Readonly<{
    readonly alertes: readonly AlerteValidationGpx[];
    readonly alertePrioritaire: AlertePrioritaireValidationGpx | null;
  }>,
): RappelValidationGpx {
  const motifs: string[] = [];
  if (sentiersDesactives.length > 0)
    motifs.push("sentier(s) fermé(s) ou désactivé(s)");
  if (sentiersEtatInconnu.length > 0) motifs.push("sentier(s) à état inconnu");
  if (verdict !== VERDICT_FAVORABLE) motifs.push(`verdict ${verdict}`);
  if (contexte.alertePrioritaire !== null)
    motifs.push(`vigilance majeure (${contexte.alertePrioritaire.niveau})`);
  return {
    verdict,
    sentiersDesactives,
    sentiersEtatInconnu,
    alertes: contexte.alertes,
    alertePrioritaire: contexte.alertePrioritaire,
    message: `Confirmation requise avant validation : ${motifs.join(", ")}.`,
  };
}

/**
 * Évalue la recevabilité d'une demande de validation de tracé (`SPEC-GPX-01`).
 *
 * @complexityExemption Contrôle séquentiel des préconditions métier de validation GPX
 * @param contexte - Contexte relu au moment de la validation.
 * @returns Issue `valide`, `confirmation_requise` ou `refuse`.
 */
export function evaluerValidationTrace(
  contexte: Readonly<ContexteValidationTrace>,
): ResultatValidationTrace {
  if (
    !contexte.presentDansDerniereRecherche ||
    contexte.sentiers.length === 0
  ) {
    return {
      issue: ISSUE_VALIDATION_REFUSE,
      message:
        "Aucun tracé proposé par la dernière recherche ne peut être validé.",
      doitRecalculerTrajetConseille: false,
    };
  }
  const sentiersDesactives = extraireFermesOuDesactives(contexte.sentiers);
  const sentiersEtatInconnu = extraireEtatInconnu(contexte.sentiers);
  if (
    contexte.typeTrajet === TYPE_TRAJET_CONSEILLE &&
    (sentiersDesactives.length > 0 || sentiersEtatInconnu.length > 0)
  ) {
    return {
      issue: ISSUE_VALIDATION_REFUSE,
      message:
        "Le trajet conseillé emprunte un sentier désactivé, fermé ou à état inconnu et doit être recalculé.",
      doitRecalculerTrajetConseille: true,
    };
  }
  const confirmationRequise =
    sentiersDesactives.length > 0 ||
    sentiersEtatInconnu.length > 0 ||
    contexte.verdict !== VERDICT_FAVORABLE ||
    contexte.alertePrioritaire !== null;

  if (confirmationRequise && !contexte.confirmation) {
    return {
      issue: ISSUE_VALIDATION_CONFIRMATION_REQUISE,
      rappel: construireRappel(
        contexte.verdict,
        sentiersDesactives,
        sentiersEtatInconnu,
        contexte,
      ),
    };
  }
  const avertissements =
    sentiersEtatInconnu.length > 0
      ? [
          "Attention : au moins un sentier du tracé choisi présente un état inconnu.",
        ]
      : [];
  return { issue: ISSUE_VALIDATION_VALIDE, avertissements };
}

function estDegradeDepuisValidation(
  contexte: Readonly<ContexteRelectureTelechargement>,
): boolean {
  const precedent = contexte.instantaneValidation;
  if (!precedent) {
    return (
      contexte.verdict !== VERDICT_FAVORABLE ||
      contexte.alertePrioritaire !== null
    );
  }
  return (
    (precedent.verdict === VERDICT_FAVORABLE &&
      contexte.verdict !== VERDICT_FAVORABLE) ||
    (!precedent.vigilanceMajeure && contexte.alertePrioritaire !== null)
  );
}

/**
 * Évalue si un tracé validé peut être exporté au téléchargement (`SPEC-GPX-02` AC-8).
 *
 * @param contexte - État relu au moment du téléchargement.
 * @returns `autorise`, `confirmation_requise` ou `annule`.
 */
export function evaluerRelectureTelechargement(
  contexte: Readonly<ContexteRelectureTelechargement>,
): ResultatRelectureTelechargement {
  const sentiersDesactives = extraireFermesOuDesactives(contexte.sentiers);
  const etatsPrecedents = contexte.instantaneValidation?.etatsSentiers;
  const nouvellementDesactives = sentiersDesactives.filter((s) => {
    const etatInitial = etatsPrecedents?.[s.id];
    return (
      etatInitial !== ETAT_SENTIER_FERME &&
      etatInitial !== ETAT_SENTIER_DESACTIVE
    );
  });
  if (nouvellementDesactives.length > 0) {
    return {
      statut: "annule",
      doitRecalculerTrajetConseille:
        contexte.typeTrajet === TYPE_TRAJET_CONSEILLE,
      message:
        "Un sentier du tracé est devenu fermé ou désactivé ; la validation est annulée.",
    };
  }
  const sentiersEtatInconnu = extraireEtatInconnu(contexte.sentiers);
  if (
    contexte.typeTrajet === TYPE_TRAJET_CONSEILLE &&
    sentiersEtatInconnu.length > 0
  ) {
    return {
      statut: "annule",
      doitRecalculerTrajetConseille: true,
      message:
        "Un sentier du trajet conseillé est passé à état inconnu ; la validation est annulée et le trajet doit être recalculé.",
    };
  }
  const besoinConfirmation =
    sentiersEtatInconnu.length > 0 || estDegradeDepuisValidation(contexte);
  if (besoinConfirmation && !contexte.confirmation) {
    return {
      statut: "confirmation_requise",
      rappel: construireRappel(
        contexte.verdict,
        sentiersDesactives,
        sentiersEtatInconnu,
        contexte,
      ),
    };
  }
  return { statut: "autorise" };
}
