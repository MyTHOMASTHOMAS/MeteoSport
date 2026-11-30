import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Classement } from '../components/Classement.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import {
  Bouton, BoutonTexte, Champ, ChampMotDePasse, Choix, Erreur, Message, Modale,
} from '../components/ui/index.tsx'
import { PARAMS, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { controlerMotDePasse, courrielValide, focaliserErreur } from '../lib/saisie.ts'
import { maintenant } from '../lib/temps.ts'
import type { Sport } from '../types/index.ts'
import { ContenuDocument, type Onglet } from './Documents.tsx'

type Erreurs = Partial<Record<'email' | 'motDePasse' | 'age' | 'cgu' | 'consentement' | 'classement', string | null>>

/** ECR-CPT-01 : rien n'est créé avant la dernière étape ; la saisie reste en mémoire. */
export function Inscription() {
  const { existe, creerCompte } = useApp()
  const [, naviguer] = useLocation()
  const [etape, setEtape] = useState(1)
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [age, setAge] = useState(false)
  const [cgu, setCgu] = useState(false)
  const [consentement, setConsentement] = useState<boolean | null>(null)
  const [classement, setClassement] = useState<[Sport, Sport]>(['trail', 'peche'])
  const [ordreConfirme, setOrdreConfirme] = useState(false)
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [document, setDocument] = useState<Onglet | null>(null)

  const controles: Erreurs[] = [
    {
      email: !courrielValide(email)
        ? 'Saisissez une adresse valide, par exemple nom@exemple.re.'
        : existe(email) ? "Cet identifiant n'est pas disponible." : null,
      motDePasse: controlerMotDePasse(motDePasse),
    },
    {
      age: age ? null : "L'application est réservée aux personnes de 15 ans ou plus.",
      cgu: cgu ? null : "L'acceptation des CGU est obligatoire.",
    },
    { consentement: consentement === null ? 'Choisissez une réponse. Vous pouvez refuser.' : null },
    { classement: ordreConfirme ? null : 'Classez les deux sports, puis confirmez leur ordre.' },
  ]
  const complete = !Object.values(controles[etape - 1]).some(Boolean)

  function continuer() {
    if (!complete) {
      setErreurs(controles[etape - 1])
      return focaliserErreur()
    }
    setErreurs({})
    if (etape < 4) return setEtape(etape + 1)
    creerCompte({
      email,
      motDePasse,
      admin: false,
      consentement: { accorde: consentement === true, date: maintenant() },
      forme: { age: null, poids: null, taille: null, vma: null },
      classement,
    })
    naviguer(ROUTES.bienvenue)
  }

  function revenir() {
    setErreurs({})
    if (etape === 1) naviguer(ROUTES.accueil)
    else setEtape(etape - 1)
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        continuer()
      }}
    >
      <Ecran
        titre="Créer un compte"
        retour={revenir}
        droite={<span className="discret">Étape {etape} sur 4</span>}
        pied={
          <>
            {/* Grisé tant que l'étape est incomplète, mais un appui explique ce qui manque. */}
            <Bouton type="submit" aria-disabled={!complete}>{etape === 4 ? 'Créer mon compte' : 'Continuer'}</Bouton>
            {etape === 1 && <Link href={ROUTES.connexion} className="lien centre">Déjà inscrit ? Se connecter</Link>}
          </>
        }
      >
        <div className="etapes" aria-hidden>
          {[1, 2, 3, 4].map((n) => <span key={n} className={n <= etape ? 'faite' : ''} />)}
        </div>

        {etape === 1 && (
          <>
            <Champ
              libelle="Adresse électronique"
              type="email"
              autoComplete="username"
              value={email}
              erreur={erreurs.email}
              aide="Elle sert d'identifiant et ne pourra pas être modifiée."
              onChange={setEmail}
            />
            <ChampMotDePasse
              libelle="Mot de passe"
              autoComplete="new-password"
              value={motDePasse}
              erreur={erreurs.motDePasse}
              aide={`${PARAMS.longueurMotDePasse} caractères minimum`}
              onChange={setMotDePasse}
            />
          </>
        )}

        {etape === 2 && (
          <>
            <p className="titre-section">Âge et conditions</p>
            <Choix type="checkbox" coche={age} onChange={setAge}>J'atteste avoir 15 ans ou plus</Choix>
            {erreurs.age && <Erreur>{erreurs.age}</Erreur>}
            <Choix type="checkbox" coche={cgu} onChange={setCgu}>J'accepte les conditions d'utilisation</Choix>
            {erreurs.cgu && <Erreur>{erreurs.cgu}</Erreur>}
            <BoutonTexte onClick={() => setDocument('cgu')}>Lire les CGU</BoutonTexte>
            <Message type="avertissement" titre="Aide à la décision indicative">
              Ne remplace pas les bulletins officiels.
            </Message>
          </>
        )}

        {etape === 3 && (
          <>
            <p className="titre-section">Données de forme physique</p>
            <p>
              Votre âge, votre poids, votre taille et votre VMA servent à personnaliser le temps de
              parcours, l'eau et la nourriture. Ils sont facultatifs.
            </p>
            <BoutonTexte onClick={() => setDocument('confidentialite')}>Lire la politique de confidentialité</BoutonTexte>
            <div className="pile serre" role="radiogroup" aria-label="Enregistrement des données de forme">
              <Choix type="radio" nom="consentement" coche={consentement === true} onChange={() => setConsentement(true)}>
                J'accepte que ces données soient enregistrées
              </Choix>
              <Choix type="radio" nom="consentement" coche={consentement === false} onChange={() => setConsentement(false)}>
                Je refuse : les valeurs par défaut seront utilisées
              </Choix>
            </div>
            {erreurs.consentement && <Erreur>{erreurs.consentement}</Erreur>}
            <p className="aide">Vous pourrez changer d'avis dans votre compte.</p>
          </>
        )}

        {etape === 4 && (
          <>
            <p className="titre-section">Vos sports favoris</p>
            <p>Classez vos deux sports. Ce classement départage le trail et la pêche quand leurs scores sont équivalents.</p>
            <Classement
              valeur={classement}
              onChange={(ordre) => {
                setClassement(ordre)
                setOrdreConfirme(false)
              }}
            />
            <Choix type="checkbox" coche={ordreConfirme} onChange={setOrdreConfirme}>Je confirme cet ordre</Choix>
            {erreurs.classement && <Erreur>{erreurs.classement}</Erreur>}
          </>
        )}
      </Ecran>

      {document && (
        <Modale titre="Documents" onFermer={() => setDocument(null)}>
          <ContenuDocument initial={document} />
          <Bouton onClick={() => setDocument(null)}>Revenir à l'inscription</Bouton>
        </Modale>
      )}
    </form>
  )
}
