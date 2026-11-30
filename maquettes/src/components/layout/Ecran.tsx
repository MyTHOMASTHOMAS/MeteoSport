import { ArrowLeft, Fish, Mountain, Sun, User, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { MARQUE, ROUTES } from '../../constants/index.ts'
import { useApp } from '../../context/AppContext.tsx'

const ONGLETS: { href: string; libelle: string; icone: LucideIcon; prefixes: string[] }[] = [
  { href: ROUTES.aujourdhui, libelle: "Aujourd'hui", icone: Sun, prefixes: [ROUTES.aujourdhui] },
  { href: ROUTES.trail, libelle: 'Trail', icone: Mountain, prefixes: [ROUTES.trail] },
  { href: ROUTES.peche, libelle: 'Pêche', icone: Fish, prefixes: [ROUTES.peche] },
  {
    href: ROUTES.compte, libelle: 'Compte', icone: User,
    prefixes: [ROUTES.compte, ROUTES.admin, ROUTES.installer, ROUTES.etats, '/documents'],
  },
]

function BarreOnglets() {
  const [chemin] = useLocation()
  return (
    <nav className="onglets" aria-label="Navigation principale">
      {ONGLETS.map(({ href, libelle, icone: Icone, prefixes }) => (
        <Link key={href} href={href} aria-current={prefixes.some((p) => chemin.startsWith(p)) ? 'page' : undefined}>
          <span className="pastille"><Icone size={24} aria-hidden /></span>
          {libelle}
        </Link>
      ))}
    </nav>
  )
}

export function Marque() {
  return <span className="marque"><span aria-hidden className="rond" />{MARQUE}</span>
}

interface EcranProps {
  titre: string
  /** Adresse de retour, ou action. */
  retour?: string | (() => void)
  /** Texte ou action à droite du titre. */
  droite?: ReactNode
  /** Actions collées en bas de l'écran. */
  pied?: ReactNode
  large?: boolean
  children: ReactNode
}

export function Ecran({ titre, retour, droite, pied, large = false, children }: EcranProps) {
  const { compte } = useApp()
  const [, naviguer] = useLocation()
  return (
    <div className={`ecran${large ? ' large' : ''}`}>
      <header className="entete">
        {retour && (
          <button
            type="button"
            className="bouton-icone"
            aria-label="Retour"
            onClick={() => (typeof retour === 'string' ? naviguer(retour) : retour())}
          >
            <ArrowLeft size={24} aria-hidden />
          </button>
        )}
        <h1>{titre}</h1>
        {droite}
      </header>
      <main className="pile">{children}</main>
      <div className="bas">
        {pied && <div className="actions">{pied}</div>}
        {compte && <BarreOnglets />}
      </div>
    </div>
  )
}
