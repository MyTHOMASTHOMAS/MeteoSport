import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { PARAMS } from '../constants/index.ts'
import type { Contexte, Profil } from '../lib/trail.ts'
import { ALERTES, COMPTES, FORCAGES } from '../mocks/compte.ts'
import type {
  Alerte, Compte, CriteresPeche, CriteresTrail, Forcage, Reseau, Role, TraceValide,
} from '../types/index.ts'

interface Etat {
  comptes: Compte[]
  /** Adresse du compte connecté. */
  session: string | null
  echecs: Record<string, number>
  /** Lien de réinitialisation en cours ; une nouvelle demande remplace la précédente. */
  lien: string | null
  /** Message affiché une fois sur l'écran de connexion. */
  avisConnexion: 'session-expiree' | 'mot-de-passe-modifie' | 'compte-supprime' | null
  reseau: Reseau
  vigilance: boolean
  forcages: Forcage[]
  alertes: Alerte[]
  criteresTrail: CriteresTrail | null
  criteresPeche: CriteresPeche | null
  traceValide: TraceValide | null
  installationMasquee: boolean
}

/** Tout reste en mémoire : rien n'est écrit sur l'appareil (ADR-006). */
const etatInitial = (): Etat => ({
  comptes: COMPTES,
  session: null,
  echecs: {},
  lien: null,
  avisConnexion: null,
  reseau: 'en-ligne',
  vigilance: false,
  forcages: FORCAGES,
  alertes: ALERTES,
  criteresTrail: null,
  criteresPeche: null,
  traceValide: null,
  installationMasquee: false,
})

/** Remis à zéro à chaque changement de session : aucune donnée d'un autre compte ne subsiste. */
const SESSION_VIDE = { criteresTrail: null, criteresPeche: null, traceValide: null, installationMasquee: false }

const cle = (email: string) => email.trim().toLowerCase()

interface Store extends Etat {
  compte: Compte | null
  role: Role
  profil: Profil
  ctx: Contexte
  maj: (changement: Partial<Etat>) => void
  majCompte: (changement: Partial<Compte>) => void
  /** Change les critères et annule toute validation en cours (SPEC-GPX-01 AC-4). */
  choisirTrajet: (criteres: CriteresTrail) => void
  existe: (email: string) => boolean
  bloque: (email: string) => boolean
  /** Vérifie un mot de passe ; un échec compte pour le blocage. */
  verifier: (email: string, motDePasse: string) => boolean
  connecter: (email: string, motDePasse: string) => boolean
  creerCompte: (compte: Compte) => void
  fermerSession: (avis?: Etat['avisConnexion']) => void
  supprimerCompte: () => void
  definirMotDePasse: (motDePasse: string) => void
  jouerRole: (role: Role) => void
  reinitialiser: () => void
}

const AppContext = createContext<Store | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>(etatInitial)

  const store = useMemo<Store>(() => {
    const maj = (changement: Partial<Etat>) => setEtat((e) => ({ ...e, ...changement }))
    const trouver = (email: string) => etat.comptes.find((c) => c.email === cle(email))
    const compte = etat.session ? (trouver(etat.session) ?? null) : null
    const bloque = (email: string) => (etat.echecs[cle(email)] ?? 0) >= PARAMS.echecsAvantBlocage

    const verifier = (email: string, motDePasse: string) => {
      const id = cle(email)
      if (!bloque(id) && trouver(id)?.motDePasse === motDePasse) {
        setEtat((e) => ({ ...e, echecs: { ...e.echecs, [id]: 0 } }))
        return true
      }
      setEtat((e) => ({ ...e, echecs: { ...e.echecs, [id]: (e.echecs[id] ?? 0) + 1 } }))
      return false
    }

    return {
      ...etat,
      compte,
      role: !compte ? 'visiteur' : compte.admin ? 'admin' : 'sportif',
      profil: { vma: compte?.forme.vma ?? null, poids: compte?.forme.poids ?? null },
      ctx: {
        forcages: etat.forcages,
        alertes: etat.alertes,
        vigilance: etat.vigilance,
        panne: etat.reseau === 'meteo-panne',
      },
      maj,
      majCompte: (changement) =>
        setEtat((e) => ({
          ...e,
          comptes: e.comptes.map((c) => (c.email === e.session ? { ...c, ...changement } : c)),
        })),
      choisirTrajet: (criteresTrail) => maj({ criteresTrail, traceValide: null }),
      existe: (email) => Boolean(trouver(email)),
      bloque,
      verifier,
      connecter: (email, motDePasse) => {
        if (!verifier(email, motDePasse)) return false
        maj({ ...SESSION_VIDE, session: cle(email), avisConnexion: null })
        return true
      },
      creerCompte: (nouveau) =>
        setEtat((e) => ({
          ...e,
          ...SESSION_VIDE,
          comptes: [...e.comptes, { ...nouveau, email: cle(nouveau.email) }],
          session: cle(nouveau.email),
          avisConnexion: null,
        })),
      fermerSession: (avisConnexion = null) => maj({ ...SESSION_VIDE, session: null, avisConnexion }),
      supprimerCompte: () =>
        setEtat((e) => ({
          ...e,
          ...SESSION_VIDE,
          comptes: e.comptes.filter((c) => c.email !== e.session),
          session: null,
          avisConnexion: 'compte-supprime',
        })),
      // Lève aussi le blocage et remet le compteur à zéro (SPEC-AUTH-03 AC-5).
      definirMotDePasse: (motDePasse) =>
        setEtat((e) => ({
          ...e,
          comptes: e.comptes.map((c) => (c.email === e.lien ? { ...c, motDePasse } : c)),
          echecs: e.lien ? { ...e.echecs, [e.lien]: 0 } : e.echecs,
          lien: null,
          avisConnexion: 'mot-de-passe-modifie',
        })),
      jouerRole: (role) =>
        setEtat((e) => {
          const modele = COMPTES.find((c) => c.admin === (role === 'admin'))
          if (role === 'visiteur' || !modele) return { ...e, ...SESSION_VIDE, session: null, avisConnexion: null }
          const present = e.comptes.some((c) => c.email === modele.email)
          return {
            ...e,
            ...SESSION_VIDE,
            comptes: present ? e.comptes : [...e.comptes, modele],
            session: modele.email,
            avisConnexion: null,
          }
        }),
      reinitialiser: () => setEtat(etatInitial()),
    }
  }, [etat])

  return <AppContext value={store}>{children}</AppContext>
}

// oxlint-disable-next-line react/only-export-components -- le hook va avec son fournisseur
export function useApp(): Store {
  const store = useContext(AppContext)
  if (!store) throw new Error('useApp doit être utilisé dans AppProvider')
  return store
}
