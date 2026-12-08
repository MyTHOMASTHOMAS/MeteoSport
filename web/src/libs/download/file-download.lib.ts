/**
 * [WEB-LIB-005] Connecteur de téléchargement de fichiers navigateur (`Blob`)
 * (`SPEC-ARCH-03` AC-4, `SPEC-GPX-02`, `SPEC-AUTH-09`, `ADR-006`, `ADR-010`).
 * Seul module du frontend autorisé à manipuler l'objet global `Blob`.
 *
 * @packageDocumentation
 */

/**
 * Déclenche le téléchargement d'un `Blob` reçu ou construit sous le nom fourni.
 *
 * @param contenu - Contenu binaire ou texte du fichier.
 * @param nomFichier - Nom de fichier proposé au navigateur.
 * @returns Aucune valeur.
 */
export function telechargerFichierBlob(
  contenu: Blob,
  nomFichier: string,
): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }

  const urlObjet = URL.createObjectURL(contenu);
  const lien = document.createElement("a");
  lien.href = urlObjet;
  lien.download = nomFichier;
  lien.rel = "noopener";
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  URL.revokeObjectURL(urlObjet);
}

/**
 * Sérialise une donnée validée en `Blob` JSON UTF-8 prêt pour le téléchargement.
 *
 * @param donnees - Données JSON validées à exporter.
 * @returns Instance `Blob` de type `application/json`.
 */
export function creerBlobJson(donnees: unknown): Blob {
  const contenuTexte = JSON.stringify(donnees, null, 2);
  return new Blob([contenuTexte], { type: "application/json;charset=utf-8" });
}
