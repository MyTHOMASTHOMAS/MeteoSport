/**
 * [SRV-DOM-035] Liste d'équipement : base fixe + articles déclenchés par
 * la grille météo, un article unique avec tous ses motifs (`SPEC-CALC-04`,
 * `REQ-012`, `R-03`, `R-07`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { ContexteCalcul } from "./calculation-context.types.js";
import type {
  ArticleEquipement,
  MotifEquipement,
  ResultatEquipement,
} from "./calculation-engines.types.js";
import {
  comparerSeuil,
  creerMotif,
  isPrevisionPassageUtilisable,
  lireValeurDonnee,
  type GrilleEquipement,
  type PassageEquipement,
} from "./equipment-motif.helper.js";

/**
 * Lit la grille d'équipement injectée.
 *
 * @param contexte - Contexte.
 * @returns Grille (éventuellement vide).
 */
function lireGrille(contexte: Readonly<ContexteCalcul>): GrilleEquipement {
  const tables = contexte.tablesRegles;
  const brut = tables?.equipement;
  if (brut && typeof brut === "object") {
    return brut;
  }
  return {};
}

/**
 * Lit les passages météo du trajet.
 *
 * @param contexte - Contexte.
 * @returns Passages ordonnés.
 */
function lirePassages(
  contexte: Readonly<ContexteCalcul>,
): readonly PassageEquipement[] {
  const trajet = contexte.trajet as
    Readonly<{ passages?: readonly PassageEquipement[] }> | undefined;
  return trajet?.passages ?? [];
}

/**
 * Applique les règles météo de la grille sur un passage valide.
 *
 * @param passage - Passage évaluable.
 * @param lignes - Lignes de la grille équipement.
 * @param motifsParArticle - Accumulateur des motifs par article.
 */
function appliquerGrillePassage(
  passage: Readonly<PassageEquipement>,
  lignes: readonly Readonly<{
    readonly article?: string;
    readonly donnee?: string;
    readonly operateur?: string;
    readonly seuil?: number;
    readonly motif?: string;
  }>[],
  motifsParArticle: Map<string, MotifEquipement[]>,
): void {
  for (const ligne of lignes) {
    const { article, donnee, operateur, seuil } = ligne;
    if (
      article === undefined ||
      donnee === undefined ||
      operateur === undefined ||
      typeof seuil !== "number"
    ) {
      continue;
    }
    const valeur = lireValeurDonnee(donnee, passage);
    if (valeur === null || !comparerSeuil(valeur, operateur, seuil)) {
      continue;
    }
    const existants = motifsParArticle.get(article) ?? [];
    existants.push(creerMotif(ligne, passage, valeur));
    motifsParArticle.set(article, existants);
  }
}

/**
 * Indique si un passage manque d'heure de passage ou d'altitudes.
 *
 * @param passage - Passage brut.
 * @returns `true` si non évaluable.
 */
function isPassageNonEvaluable(passage: Readonly<PassageEquipement>): boolean {
  const altitudesAbsentes =
    passage.altitudes === null ||
    (Array.isArray(passage.altitudes) && passage.altitudes.length === 0);
  return (
    passage.heurePassage === null ||
    passage.heurePassage === undefined ||
    altitudesAbsentes
  );
}

function nomZonePassage(passage: Readonly<Record<string, unknown>>): string {
  const candidat = passage.nomZone ?? passage.zone ?? passage.nomSentier;
  return typeof candidat === "string" && candidat.length > 0
    ? candidat
    : "hors zone";
}

/**
 * Calcule la liste d'équipement d'un itinéraire.
 *
 * @param contexte - Passages, table `equipement`.
 * @returns Articles (base + météo) dédupliqués avec motifs.
 * @throws Ne lève pas : les manques sont signalés.
 */
export function calculerEquipement(
  contexte: Readonly<ContexteCalcul>,
): ResultatEquipement {
  const grille = lireGrille(contexte);
  const passages = lirePassages(contexte);
  const motifsParArticle = new Map<string, MotifEquipement[]>();
  const avertissements: string[] = [];
  const zonesSansPrevision: string[] = [];
  const portionsNonEvaluables: string[] = [];
  const passagesEvalues: {
    readonly zone?: string;
    readonly heurePassage?: string | null;
  }[] = [];

  for (const passage of passages) {
    const zone = String(passage.zone ?? "");
    const nomZone = nomZonePassage(passage);
    if (isPassageNonEvaluable(passage)) {
      const msg =
        `Portion non évaluable pour l'équipement météo : ${nomZone} ` +
        `(heure de passage non estimable / altitude manquante)`;
      avertissements.push(msg);
      portionsNonEvaluables.push(msg);
      continue;
    }
    if (!isPrevisionPassageUtilisable(passage)) {
      const msg =
        `Prévision absente ou périmée sur ${nomZone} : ` +
        `aucune condition d'équipement n'est supposée.`;
      avertissements.push(msg);
      zonesSansPrevision.push(nomZone);
      continue;
    }
    passagesEvalues.push({
      zone,
      heurePassage: passage.heurePassage,
    });
    appliquerGrillePassage(passage, grille.lignes ?? [], motifsParArticle);
  }

  const articles: ArticleEquipement[] = [];
  for (const nom of grille.listeBase ?? []) {
    articles.push({
      nom,
      libelle: nom,
      article: nom,
      estBase: true,
      motifs: [],
    });
  }
  for (const [nom, motifs] of motifsParArticle) {
    articles.push({
      nom,
      libelle: nom,
      article: nom,
      estBase: false,
      motifs,
    });
  }

  const messagePrevision =
    zonesSansPrevision.length > 0 ? avertissements[0] : undefined;

  return {
    equipements: articles,
    articles,
    liste: articles,
    avertissements,
    signalements: avertissements,
    messages: avertissements,
    message: messagePrevision,
    messagePrevision,
    zonesSansPrevision,
    portionsNonEvaluables,
    zonesNonEvaluables: zonesSansPrevision,
    passagesEvalues,
    trace: {
      equipements: articles,
      avertissements,
      zonesSansPrevision,
      passagesEvalues,
      manques: [...zonesSansPrevision, ...portionsNonEvaluables],
      messages: avertissements,
    },
  };
}
