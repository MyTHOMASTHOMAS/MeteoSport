import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { RESEAUX, ROLES, ROUTES } from '../../constants/index.ts'
import { useApp } from '../../context/AppContext.tsx'
import { HEURE_DEMO } from '../../lib/temps.ts'
import type { Reseau, Role } from '../../types/index.ts'

const ARRIVEE: Record<Role, string> = {
  visiteur: ROUTES.accueil,
  sportif: ROUTES.aujourdhui,
  admin: ROUTES.compte,
}

/** Barre du présentateur : elle ne fait pas partie de l'application. */
export function DemoToolbar() {
  const { role, reseau, vigilance, echecs, maj, jouerRole, fermerSession, reinitialiser } = useApp()
  const [ouverte, setOuverte] = useState(false)
  const [, naviguer] = useLocation()
  const echecsMax = Math.max(0, ...Object.values(echecs))

  return (
    <aside className="demo" aria-label="Commandes de démonstration">
      <button type="button" className="demo-resume" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>
        <SlidersHorizontal size={16} aria-hidden />
        <span><strong>Démo, données fictives</strong> · {ROLES[role]} · {RESEAUX[reseau]}{vigilance && ' · Vigilance'}</span>
        <ChevronDown size={16} aria-hidden className={ouverte ? 'retourne' : ''} />
      </button>
      {ouverte && (
        <div className="demo-panneau">
          <label>
            Rôle
            <select
              value={role}
              onChange={(e) => {
                const choisi = e.target.value as Role
                jouerRole(choisi)
                naviguer(ARRIVEE[choisi])
              }}
            >
              {Object.entries(ROLES).map(([valeur, libelle]) => <option key={valeur} value={valeur}>{libelle}</option>)}
            </select>
          </label>
          <label>
            Réseau
            <select value={reseau} onChange={(e) => maj({ reseau: e.target.value as Reseau })}>
              {Object.entries(RESEAUX).map(([valeur, libelle]) => <option key={valeur} value={valeur}>{libelle}</option>)}
            </select>
          </label>
          <label className="demo-case">
            <input type="checkbox" checked={vigilance} onChange={(e) => maj({ vigilance: e.target.checked })} />
            Vigilance officielle majeure
          </label>
          <div className="demo-actions">
            <button
              type="button"
              disabled={role === 'visiteur'}
              onClick={() => {
                fermerSession('session-expiree')
                naviguer(ROUTES.connexion)
              }}
            >
              Faire expirer la session
            </button>
            <button type="button" disabled={echecsMax === 0} onClick={() => maj({ echecs: {} })}>
              Lever le blocage ({echecsMax} échec{echecsMax > 1 ? 's' : ''})
            </button>
            <button type="button" disabled={role === 'visiteur'} onClick={() => naviguer(ROUTES.etats)}>États et erreurs</button>
            <button
              type="button"
              onClick={() => {
                reinitialiser()
                naviguer(ROUTES.accueil)
                setOuverte(false)
              }}
            >
              <RotateCcw size={16} aria-hidden /> Réinitialiser la démo
            </button>
          </div>
          <p>Date du jour réelle, heure figée à {HEURE_DEMO}. Les états, la météo et les tracés sont inventés.</p>
        </div>
      )}
    </aside>
  )
}
