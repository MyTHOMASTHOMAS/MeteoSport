import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bouton, Champ, ChampMotDePasse, LienBouton, Message, NoteDemo } from '../components/ui/index.tsx'
import { PARAMS, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { controlerMotDePasse, courrielValide, focaliserErreur } from '../lib/saisie.ts'

/** ECR-CPT-03 A : la réponse est la même, que le compte existe ou non. */
export function MotDePasseOublie() {
  const { existe, maj } = useApp()
  const [email, setEmail] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoye, setEnvoye] = useState(false)

  if (envoye) {
    return (
      <Ecran titre="Mot de passe oublié" pied={<LienBouton href={ROUTES.connexion}>Retour à la connexion</LienBouton>}>
        <Message type="info" titre="Demande enregistrée" annonce>
          Si un compte correspond à cette adresse, un lien vient d'être envoyé. Il est valable{' '}
          {PARAMS.dureeLienMin} minutes et ne fonctionne qu'une fois.
        </Message>
        <NoteDemo>
          <span>Ce lien remplace celui du courriel. Pour une adresse inconnue, il mène à l'écran « lien invalide ».</span>
          <Link href={ROUTES.nouveauMotDePasse} className="lien">Ouvrir le lien reçu</Link>
        </NoteDemo>
      </Ecran>
    )
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!courrielValide(email)) {
          setErreur('Saisissez une adresse valide, par exemple nom@exemple.re.')
          return focaliserErreur()
        }
        maj({ lien: existe(email) ? email.trim().toLowerCase() : null })
        setEnvoye(true)
      }}
    >
      <Ecran titre="Mot de passe oublié" retour={ROUTES.connexion} pied={<Bouton type="submit">Envoyer le lien</Bouton>}>
        <p>Saisissez votre adresse. Si un compte existe, un lien vous sera envoyé.</p>
        <Champ
          libelle="Adresse électronique"
          type="email"
          autoComplete="username"
          value={email}
          erreur={erreur}
          onChange={setEmail}
        />
      </Ecran>
    </form>
  )
}

/** ECR-CPT-03 B : le lien ne sert qu'une fois ; un mot de passe refusé ne le consomme pas. */
export function NouveauMotDePasse() {
  const { lien, definirMotDePasse } = useApp()
  const [, naviguer] = useLocation()
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  if (!lien) {
    return (
      <Ecran titre="Lien invalide" pied={<LienBouton href={ROUTES.motDePasseOublie}>Faire une nouvelle demande</LienBouton>}>
        <Message type="avertissement" titre="Ce lien n'est plus valable">
          Il a expiré, a déjà été utilisé ou a été remplacé par une demande plus récente.
        </Message>
      </Ecran>
    )
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const refus = controlerMotDePasse(motDePasse)
        setErreur(refus)
        if (refus) return focaliserErreur()
        definirMotDePasse(motDePasse)
        naviguer(ROUTES.connexion)
      }}
    >
      <Ecran titre="Nouveau mot de passe" pied={<Bouton type="submit">Enregistrer</Bouton>}>
        <ChampMotDePasse
          libelle="Nouveau mot de passe"
          autoComplete="new-password"
          value={motDePasse}
          erreur={erreur}
          aide={`${PARAMS.longueurMotDePasse} caractères minimum`}
          onChange={setMotDePasse}
        />
      </Ecran>
    </form>
  )
}
