import { PARAMS } from '../constants/index.ts'

/** Nombre saisi avec une virgule ou un point ; null si vide ou invalide. */
export function lireNombre(texte: string): number | null {
  const propre = texte.trim().replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(propre) ? Number(propre) : null
}

export const courrielValide = (texte: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texte.trim())

export const controlerMotDePasse = (texte: string): string | null =>
  texte.length >= PARAMS.longueurMotDePasse ? null : `Saisissez au moins ${PARAMS.longueurMotDePasse} caractères.`

/** Place le focus sur le premier champ en erreur, une fois l'écran mis à jour. */
export const focaliserErreur = () => {
  setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

/** Propose un fichier au téléchargement, sans passer par un serveur. */
export function telecharger(nom: string, contenu: string, type: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }))
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nom
  lien.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
