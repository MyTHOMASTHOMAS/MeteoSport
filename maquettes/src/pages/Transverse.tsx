import { ServerOff, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bloc, Bouton, LienBouton, Message, NoteDemo, Segmente } from '../components/ui/index.tsx'
import { AVERTISSEMENT_EAU, RESEAUX, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { dateHeure } from '../lib/temps.ts'
import { DATE_PREVISION_PERIMEE } from '../mocks/meteo.ts'
import type { Reseau } from '../types/index.ts'

const DELAI_SIMULE = 800

/** ECR-TRANS-05, écrans 1 et 2 : deux causes, deux textes, aucune donnée ni formulaire. */
export function EcranPanne({ cause }: { cause: 'hors-ligne' | 'serveur-502' }) {
  const [enCours, setEnCours] = useState(false)
  const horsLigne = cause === 'hors-ligne'
  const Icone = horsLigne ? WifiOff : ServerOff
  return (
    <div className="ecran">
      <main className="etat-plein" role="alert">
        <Icone size={56} aria-hidden />
        <h1 className="titre-section">{horsLigne ? 'Pas de connexion internet' : 'Service momentanément indisponible'}</h1>
        {horsLigne ? (
          <>
            <p>Les informations ne sont pas disponibles hors connexion. Reconnectez-vous pour continuer.</p>
            <p>Sur le sentier, suivez le fichier .gpx de votre montre ou de votre GPS.</p>
          </>
        ) : (
          <p>Réessayez dans quelques minutes.</p>
        )}
        <Bouton
          enCours={enCours}
          onClick={() => {
            setEnCours(true)
            setTimeout(() => setEnCours(false), DELAI_SIMULE)
          }}
        >
          {enCours ? 'Nouvel essai…' : 'Réessayer'}
        </Bouton>
        <NoteDemo>Pour rétablir la connexion, choisissez « En ligne » dans la barre de démo.</NoteDemo>
      </main>
    </div>
  )
}

export function AccesRefuse() {
  return (
    <Ecran titre="Accès refusé" retour={ROUTES.compte} pied={<LienBouton href={ROUTES.compte}>Revenir à mon compte</LienBouton>}>
      <Message type="danger" titre="Cette page est réservée à l'administrateur">
        Votre compte n'a pas ce rôle. Vous restez connecté.
      </Message>
    </Ecran>
  )
}

export function PageInconnue() {
  return (
    <Ecran titre="Page introuvable" pied={<LienBouton href={ROUTES.accueil}>Revenir à l'accueil</LienBouton>}>
      <Message type="info" titre="Cette page n'existe pas" />
    </Ecran>
  )
}

/** Catalogue ECR-TRANS-05 : déclenche les trois pannes et rappelle les messages sans résultat. */
export function Etats() {
  const { maj, reseau } = useApp()
  const simuler = (cible: Reseau) => maj({ reseau: cible })
  return (
    <Ecran titre="États et erreurs" retour={ROUTES.compte}>
      <NoteDemo>Page de démonstration : elle n'existe pas dans l'application.</NoteDemo>
      <Bloc titre="Trois pannes, trois affichages">
        <p className="discret">Réseau actuel : {RESEAUX[reseau]}</p>
        <Bouton variante="secondaire" onClick={() => simuler('hors-ligne')}>1. Pas de connexion</Bouton>
        <Bouton variante="secondaire" onClick={() => simuler('serveur-502')}>2. Service indisponible</Bouton>
        <Bouton variante="secondaire" onClick={() => simuler(reseau === 'meteo-panne' ? 'en-ligne' : 'meteo-panne')}>
          {reseau === 'meteo-panne' ? 'Rétablir la source météo' : '3. Source météo en panne'}
        </Bouton>
      </Bloc>
      <p className="titre-section">Source externe indisponible</p>
      <Message type="avertissement" titre="Prévision indisponible pour la zone Cirques">
        Sentiers concernés : S2, S6. Dernière mise à jour : {dateHeure(DATE_PREVISION_PERIMEE)}. Aucune valeur n'est estimée.
      </Message>
      <Message type="avertissement" titre="Données marines indisponibles pour Baie de Saint-Paul">
        Aucune valeur n'est estimée.
      </Message>
      <Message type="avertissement" titre="Vigilances indisponibles pour la zone Cirques">
        Sentiers concernés : S2, S6. Consultez les bulletins officiels. Une vigilance peut être en cours.
      </Message>
      <p className="titre-section">Aucun résultat</p>
      <Message type="info" titre="Aucun parcours proche trouvé">Aucun tracé n'est proposé.</Message>
      <Message type="info" titre="Trajet conseillé non disponible pour ce parcours" />
      <Message type="info" titre="Aucun trajet conseillé disponible" />
      <Message type="info" titre="Aucun point d'eau connu sur ce tracé">{AVERTISSEMENT_EAU}</Message>
      <Message type="info" titre="Clarté de l'eau : indisponible" />
      <Message type="info" titre="Critère retiré : aucune source gratuite" />
      <Message type="info" titre="Aucun parcours chargé" />
      <Message type="info" titre="Aucun spot chargé" />
    </Ecran>
  )
}

type Navigateur = 'chromium' | 'iphone' | 'firefox'

const ETAPES: Record<Navigateur, string[]> = {
  chromium: ['Ouvrez le menu du navigateur.', "Choisissez « Installer l'application »."],
  iphone: ['Dans Safari, touchez le bouton Partager.', "Choisissez « Sur l'écran d'accueil »."],
  firefox: ['Ouvrez le menu de Firefox (trois points).', 'Choisissez « Installer ».'],
}

/** ECR-TRANS-06 B */
export function Installer() {
  const [navigateur, setNavigateur] = useState<Navigateur>('iphone')
  return (
    <Ecran titre="Installer l'application" retour={ROUTES.compte}>
      <Segmente
        libelle="Navigateur"
        valeur={navigateur}
        onChange={setNavigateur}
        options={[
          { valeur: 'iphone', libelle: 'iPhone' },
          { valeur: 'firefox', libelle: 'Firefox' },
          { valeur: 'chromium', libelle: 'Chrome' },
        ]}
      />
      <Bloc titre="Ajouter à l'écran d'accueil">
        <ol>{ETAPES[navigateur].map((etape) => <li key={etape}>{etape}</li>)}</ol>
      </Bloc>
      <Message type="info" titre="Connexion requise">
        Même installée, l'application a toujours besoin d'une connexion internet.
      </Message>
    </Ecran>
  )
}
