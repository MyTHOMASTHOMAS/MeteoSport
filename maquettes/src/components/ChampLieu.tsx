import { LocateFixed, Map as IconeCarte } from 'lucide-react'
import { useId, useState } from 'react'
import { LIEUX, POSITION_SIMULEE } from '../mocks/lieux.ts'
import { Carte } from './carte/Carte.tsx'
import { BoutonIcone, Champ, Modale } from './ui/index.tsx'

interface ChampLieuProps {
  libelle: string
  valeur: string
  erreur?: string | null
  onChange: (valeur: string) => void
}

/** Trois saisies possibles : nom, position actuelle (simulée) ou point sur la carte. */
export function ChampLieu({ libelle, valeur, erreur, onChange }: ChampLieuProps) {
  const liste = useId()
  const [carteOuverte, setCarteOuverte] = useState(false)
  return (
    <>
      <Champ
        libelle={libelle}
        value={valeur}
        erreur={erreur}
        list={liste}
        autoComplete="off"
        placeholder="Commune ou lieu"
        onChange={onChange}
        apres={
          <>
            <BoutonIcone icone={LocateFixed} libelle={`${libelle} : utiliser ma position`} onClick={() => onChange(POSITION_SIMULEE)} />
            <BoutonIcone icone={IconeCarte} libelle={`${libelle} : choisir sur la carte`} onClick={() => setCarteOuverte(true)} />
          </>
        }
      />
      <datalist id={liste}>{LIEUX.map((l) => <option key={l.nom} value={l.nom} />)}</datalist>
      {carteOuverte && (
        <Modale titre={`${libelle} : touchez un lieu`} onFermer={() => setCarteOuverte(false)}>
          <Carte
            className="choix-lieu"
            reperes={LIEUX.map((l) => ({
              position: l.position,
              texte: l.nom,
              titre: l.nom,
              classe: 'sentier',
              onClick: () => {
                onChange(l.nom)
                setCarteOuverte(false)
              },
            }))}
          />
        </Modale>
      )}
    </>
  )
}
