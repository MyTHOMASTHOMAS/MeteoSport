import { useMemo } from 'react'
import { calculerTrajet, conseiller, type Conseil, type Trajet } from '../lib/trail.ts'
import { itineraire } from '../mocks/trail.ts'
import type { CriteresTrail } from '../types/index.ts'
import { useApp } from './AppContext.tsx'

export interface Trajets {
  criteres: CriteresTrail
  choisi: Trajet
  conseil: Conseil
}

/** Trajet choisi et trajet conseillé, recalculés à chaque changement ; null sans recherche. */
export function useTrajets(): Trajets | null {
  const { criteresTrail: criteres, profil, ctx } = useApp()
  return useMemo(() => {
    if (!criteres) return null
    const choisi = calculerTrajet(itineraire(criteres.itineraireId), criteres, profil, ctx)
    return { criteres, choisi, conseil: conseiller(choisi, criteres, profil, ctx) }
  }, [criteres, profil, ctx])
}
