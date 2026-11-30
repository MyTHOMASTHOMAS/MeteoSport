import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Ecran, Marque } from '../components/layout/Ecran.tsx'
import { Bouton, Champ, ChampMotDePasse, Message, NoteDemo } from '../components/ui/index.tsx'
import { MESSAGE_CONNEXION, PARAMS, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { COMPTES } from '../mocks/compte.ts'

const AVIS = {
  'session-expiree': 'Votre session a expiré, reconnectez-vous.',
  'mot-de-passe-modifie': 'Mot de passe modifié, connectez-vous.',
  'compte-supprime': 'Votre compte et vos données ont été supprimés.',
} as const

const DELAI_SIMULE = 500

/** ECR-CPT-02 : même écran pour les utilisateurs et l'administrateur. */
export function Connexion() {
  const { connecter, avisConnexion } = useApp()
  const [, naviguer] = useLocation()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [refus, setRefus] = useState(false)
  const [enCours, setEnCours] = useState(false)

  function envoyer() {
    setRefus(false)
    setEnCours(true)
    setTimeout(() => {
      setEnCours(false)
      if (connecter(email, motDePasse)) return naviguer(ROUTES.aujourdhui)
      setMotDePasse('')
      setRefus(true)
    }, DELAI_SIMULE)
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        envoyer()
      }}
    >
      <Ecran
        titre="Se connecter"
        retour={ROUTES.accueil}
        pied={
          <>
            <Bouton type="submit" enCours={enCours}>{enCours ? 'Connexion en cours…' : 'Se connecter'}</Bouton>
            <Link href={ROUTES.inscription} className="lien centre">Pas encore de compte ? Créer un compte</Link>
          </>
        }
      >
        <Marque />
        {avisConnexion && !refus && (
          <Message type={avisConnexion === 'session-expiree' ? 'info' : 'succes'} titre={AVIS[avisConnexion]} annonce />
        )}
        <Champ libelle="Adresse électronique" type="email" autoComplete="username" value={email} onChange={setEmail} />
        <ChampMotDePasse libelle="Mot de passe" autoComplete="current-password" value={motDePasse} onChange={setMotDePasse} />
        <Link href={ROUTES.motDePasseOublie} className="lien">Mot de passe oublié</Link>
        {/* Un seul message, quel que soit le motif : ni l'existence du compte ni son blocage ne sont révélés. */}
        {refus && <Message type="info" titre="Connexion impossible" annonce>{MESSAGE_CONNEXION}</Message>}
        <NoteDemo>
          {COMPTES.map((c) => (
            <span key={c.email}>{c.admin ? 'Administrateur' : 'Sportif'} : {c.email} / {c.motDePasse}</span>
          ))}
          <span>
            Après {PARAMS.echecsAvantBlocage} échecs, même le bon mot de passe est refusé, avec le même message.
            Le nombre d'échecs s'affiche dans la barre de démo.
          </span>
        </NoteDemo>
      </Ecran>
    </form>
  )
}
