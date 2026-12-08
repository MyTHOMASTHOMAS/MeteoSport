/**
 * @pendingAudit Modèles de saisie d'une alerte et invitation réglementaire du
 * littoral (`ECR-ADM-04`, `SPEC-ADMIN-04`, `R-11`). Un modèle ne crée aucun
 * traitement particulier : il compose le texte de l'alerte.
 *
 * @packageDocumentation
 */

/** Invitation imposée aux modèles du littoral. */
export const INVITATION_REGLEMENTATION = 'Vérifiez la réglementation locale sur place.';

/** Modèles proposés ; `libre` n'impose rien. */
export const MODELES_ALERTE = Object.freeze([
  { value: 'libre', label: 'Libre', titre: '' },
  { value: 'reserve_marine', label: 'Réserve marine', titre: 'Réserve naturelle marine' },
  { value: 'risque_requin', label: 'Risque requin', titre: 'Risque requin' },
]);

function titreModele(modele: string): string {
  return MODELES_ALERTE.find((m) => m.value === modele)?.titre ?? '';
}

/**
 * Pré-remplit le texte au changement de modèle, sans effacer une saisie propre.
 *
 * @param texte - Texte actuel.
 * @param modele - Modèle choisi.
 * @returns Texte à afficher.
 */
export function preremplirTexte(texte: string, modele: string): string {
  const isRemplacable = texte === '' || MODELES_ALERTE.some((m) => m.titre === texte);
  return isRemplacable ? titreModele(modele) : texte;
}

/**
 * Compose le contenu enregistré : l'invitation suit tout modèle du littoral.
 *
 * @param texte - Texte saisi.
 * @param modele - Modèle choisi.
 * @returns Contenu de l'alerte.
 */
export function composerContenu(texte: string, modele: string): string {
  const saisi = texte.trim();
  if (titreModele(modele) === '') {
    return saisi;
  }
  const phrase = /[.!?…]$/.test(saisi) || saisi === '' ? saisi : `${saisi}.`;
  return `${phrase} ${INVITATION_REGLEMENTATION}`.trim();
}

/**
 * Retrouve le modèle et le texte saisi d'une alerte enregistrée.
 *
 * @param contenu - Contenu de l'alerte.
 * @returns Modèle et texte sans l'invitation.
 */
export function decomposerContenu(contenu: string): {
  readonly modele: string;
  readonly texte: string;
} {
  if (!contenu.endsWith(INVITATION_REGLEMENTATION)) {
    return { modele: 'libre', texte: contenu };
  }
  const texte = contenu.slice(0, -INVITATION_REGLEMENTATION.length).trim();
  const trouve = MODELES_ALERTE.find((m) => m.titre !== '' && texte.startsWith(m.titre));
  return trouve ? { modele: trouve.value, texte } : { modele: 'libre', texte: contenu };
}
