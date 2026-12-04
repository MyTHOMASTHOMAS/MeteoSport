/**
 * [SRV-DOM-045] Ajustement d'un trajet choisi par remplacement d'un sentier
 * par un autre sentier du référentiel (`SPEC-TRAIL-02` AC-5 et AC-6,
 * `ADR-007`). Refus si hors référentiel ou discontinu ; avertissement non
 * bloquant en cas de dépassement du dénivelé ou de la difficulté.
 *
 * @packageDocumentation
 */
import { SENS_PASSAGE_RETOUR } from "@meteosport/shared/constants/trail.constants.js";

import type {
  EntreeAjustementTrajet,
  GrapheSentiers,
  PassageTrajet,
  ResultatAjustementTrajet,
  TraverseeArete,
} from "./trail-graph.types.js";
import {
  assemblerPassagesAller,
  assemblerTrajetDepuisPassages,
  respecteDifficulte,
} from "./trail-path.helper.js";

/**
 * Recherche un chemin continu empruntant uniquement `sentierId` entre
 * `departId` et `arriveeId`.
 *
 * @param graphe - Graphe des sentiers.
 * @param sentierId - Identifiant du sentier remplaçant.
 * @param departId - Nœud de départ du passage.
 * @param arriveeId - Nœud d'arrivée du passage.
 * @returns Liste des traversées, ou `null` si les nœuds ne sont pas reliés par ce sentier.
 */
function trouverCheminSurSentier(
  graphe: Readonly<GrapheSentiers>,
  sentierId: string,
  departId: string,
  arriveeId: string,
): readonly TraverseeArete[] | null {
  if (!graphe.noeuds.has(departId) || !graphe.noeuds.has(arriveeId)) {
    return null;
  }
  const file: {
    readonly noeudId: string;
    readonly traversees: readonly TraverseeArete[];
  }[] = [{ noeudId: departId, traversees: [] }];
  const visites = new Set<string>([departId]);

  while (file.length > 0) {
    const courant = file.shift();
    if (!courant) {
      break;
    }
    if (courant.noeudId === arriveeId && courant.traversees.length > 0) {
      return courant.traversees;
    }
    const sortantes = graphe.adjacence.get(courant.noeudId) ?? [];
    for (const t of sortantes) {
      if (t.arete.sentierId !== sentierId || visites.has(t.versNoeudId)) {
        continue;
      }
      visites.add(t.versNoeudId);
      file.push({
        noeudId: t.versNoeudId,
        traversees: [...courant.traversees, t],
      });
    }
  }
  return null;
}

/**
 * Construit un résultat de refus sans modifier le trajet d'origine.
 *
 * @param trajet - Trajet initial conservé intact.
 * @param motif - Motif du refus.
 * @returns Résultat de refus figé.
 */
function refuserAjustement(
  trajet: EntreeAjustementTrajet["trajet"],
  motif: "hors_referentiel" | "trajet_discontinu",
): ResultatAjustementTrajet {
  return Object.freeze({
    accepte: false,
    refuse: true,
    motif,
    trajet,
    avertissements: Object.freeze([]),
  });
}

/**
 * Collecte les avertissements non bloquants après un ajustement valide
 * (`SPEC-TRAIL-02` AC-6).
 *
 * @param entree - Critères saisis.
 * @param nouveauTrajet - Trajet ajusté.
 * @returns Liste d'avertissements non bloquants.
 */
function collecterAvertissements(
  entree: Readonly<EntreeAjustementTrajet>,
  nouveauTrajet: EntreeAjustementTrajet["trajet"],
): readonly string[] {
  const avertissements: string[] = [];
  if (
    entree.deniveleAccepteM !== null &&
    entree.deniveleAccepteM !== undefined &&
    nouveauTrajet.denivelePositifM > entree.deniveleAccepteM
  ) {
    avertissements.push("denivele_depasse");
  }
  if (
    entree.difficulteMaximale !== null &&
    entree.difficulteMaximale !== undefined
  ) {
    const depasseDiff = nouveauTrajet.passages.some(
      (p) =>
        !respecteDifficulte(
          p.cotation,
          entree.difficulteMaximale,
          entree.echelleCotation,
        ),
    );
    if (depasseDiff) {
      avertissements.push("difficulte_depassee");
    }
  }
  return Object.freeze(avertissements);
}

/**
 * Remplace un sentier du trajet choisi par un autre sentier du référentiel
 * reliant les mêmes extrémités (`SPEC-TRAIL-02`).
 *
 * @param entree - Graphe, trajet courant, sentier remplacé et remplaçant.
 * @returns Résultat accepté avec le nouveau trajet ou refusé avec le trajet intact.
 */
export function ajusterTrajetChoisi(
  entree: Readonly<EntreeAjustementTrajet>,
): ResultatAjustementTrajet {
  const { graphe, trajet, sentierRemplaceId, sentierRemplacantId } = entree;
  if (!graphe.sentiers.has(sentierRemplacantId)) {
    return refuserAjustement(trajet, "hors_referentiel");
  }
  const passagesAller = trajet.passages.filter(
    (p) => p.sens !== SENS_PASSAGE_RETOUR,
  );
  if (!passagesAller.some((p) => p.sentierId === sentierRemplaceId)) {
    return refuserAjustement(trajet, "trajet_discontinu");
  }

  const nouveauxPassagesAller: PassageTrajet[] = [];
  for (const passage of passagesAller) {
    if (passage.sentierId !== sentierRemplaceId) {
      nouveauxPassagesAller.push(passage);
      continue;
    }
    const traversees = trouverCheminSurSentier(
      graphe,
      sentierRemplacantId,
      passage.departId,
      passage.arriveeId,
    );
    if (traversees === null) {
      return refuserAjustement(trajet, "trajet_discontinu");
    }
    const remplaces = assemblerPassagesAller(traversees);
    const remplace = remplaces[0];
    if (remplace === undefined) {
      return refuserAjustement(trajet, "trajet_discontinu");
    }
    nouveauxPassagesAller.push(remplace);
  }

  const nouveauTrajet = assemblerTrajetDepuisPassages({
    departId: trajet.departId,
    arriveeId: trajet.arriveeId,
    passagesAller: Object.freeze(nouveauxPassagesAller),
    allerRetour: trajet.allerRetour,
    type: trajet.type,
  });
  const avertissements = collecterAvertissements(entree, nouveauTrajet);
  return Object.freeze({
    accepte: true,
    refuse: false,
    motif: null,
    trajet: nouveauTrajet,
    avertissements,
  });
}
