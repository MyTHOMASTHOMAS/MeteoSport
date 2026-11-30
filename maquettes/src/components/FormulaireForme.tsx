import { useState } from 'react'
import { PLAGES } from '../constants/index.ts'
import { focaliserErreur, lireNombre } from '../lib/saisie.ts'
import type { DonneeForme, Forme } from '../types/index.ts'
import { Champ } from './ui/index.tsx'

const DONNEES = Object.keys(PLAGES) as DonneeForme[]

function controler(donnee: DonneeForme, texte: string): string | null {
  if (texte.trim() === '') return null
  const { min, max, unite, entier } = PLAGES[donnee]
  const n = lireNombre(texte)
  if (n !== null && n >= min && n <= max && (!entier || Number.isInteger(n))) return null
  return `Saisissez ${entier ? 'un nombre entier' : 'une valeur'} de ${min} à ${max} ${unite}.`
}

/** Les quatre données facultatives (SPEC-AUTH-06) ; le bouton d'envoi cible `id` par son attribut `form`. */
export function FormulaireForme({ id, forme, onEnregistrer }: {
  id: string
  forme: Forme
  onEnregistrer: (forme: Forme) => void
}) {
  const [textes, setTextes] = useState<Record<DonneeForme, string>>(() => {
    const texte = (d: DonneeForme) => forme[d]?.toString().replace('.', ',') ?? ''
    return { age: texte('age'), poids: texte('poids'), taille: texte('taille'), vma: texte('vma') }
  })
  const [erreurs, setErreurs] = useState<Partial<Record<DonneeForme, string | null>>>({})

  return (
    <form
      id={id}
      className="pile"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const trouvees = Object.fromEntries(DONNEES.map((d) => [d, controler(d, textes[d])]))
        setErreurs(trouvees)
        if (Object.values(trouvees).some(Boolean)) return focaliserErreur()
        onEnregistrer({
          age: lireNombre(textes.age),
          poids: lireNombre(textes.poids),
          taille: lireNombre(textes.taille),
          vma: lireNombre(textes.vma),
        })
      }}
    >
      {DONNEES.map((d) => {
        const { libelle, unite, min, max, entier } = PLAGES[d]
        return (
          <Champ
            key={d}
            libelle={libelle}
            unite={unite}
            inputMode={entier ? 'numeric' : 'decimal'}
            autoComplete="off"
            value={textes[d]}
            erreur={erreurs[d]}
            aide={`De ${min} à ${max} ${unite}`}
            onChange={(v) => setTextes({ ...textes, [d]: v })}
          />
        )
      })}
      <p className="aide">
        Vous ne connaissez pas votre VMA ? Laissez le champ vide : une allure par défaut sera utilisée.
      </p>
    </form>
  )
}
