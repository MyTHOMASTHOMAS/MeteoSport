import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { SPORTS } from '../constants/index.ts'
import type { Sport } from '../types/index.ts'
import { BoutonIcone } from './ui/index.tsx'

/** Glisser-déposer ou flèches. Avec deux sports, tout déplacement inverse l'ordre. */
export function Classement({ valeur, onChange }: { valeur: [Sport, Sport]; onChange: (valeur: [Sport, Sport]) => void }) {
  const inverser = () => onChange([valeur[1], valeur[0]])
  return (
    <ol className="classement">
      {valeur.map((sport, i) => (
        <li
          key={sport}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', sport)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const depose = e.dataTransfer.getData('text/plain')
            if (valeur.some((s) => s === depose) && depose !== sport) inverser()
          }}
        >
          <GripVertical size={20} aria-hidden />
          <span className="rang">{i + 1}</span>
          <strong>{SPORTS[sport]}</strong>
          <BoutonIcone icone={ArrowUp} libelle={`Monter ${SPORTS[sport]}`} disabled={i === 0} onClick={inverser} />
          <BoutonIcone icone={ArrowDown} libelle={`Descendre ${SPORTS[sport]}`} disabled={i === 1} onClick={inverser} />
        </li>
      ))}
    </ol>
  )
}
