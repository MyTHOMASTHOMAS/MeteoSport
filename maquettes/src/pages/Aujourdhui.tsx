import { Fish, Mountain } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { ChampLieu } from '../components/ChampLieu.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bloc, Bouton, LienBouton, Message, Modale, NoteDemo, Selection } from '../components/ui/index.tsx'
import { DUREES, PARAMS, ROUTES, SPORTS } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { comparer, titreIssue, type Comparaison } from '../lib/comparateur.ts'
import { focaliserErreur } from '../lib/saisie.ts'
import { dateHeure, jour, jourSemaine } from '../lib/temps.ts'
import { trouverLieu } from '../mocks/lieux.ts'
import { DATE_PREVISION } from '../mocks/meteo.ts'
import type { Sport } from '../types/index.ts'
import { MessageVigilance } from './TrailItineraire.tsx'

const ORDRE: Sport[] = ['trail', 'peche']
const ICONES = { trail: Mountain, peche: Fish }

/** ECR-TRANS-01 : compare deux activités, sans nommer de sentier ni de spot. */
export function Aujourdhui() {
  const { compte, profil, ctx } = useApp()
  const [depart, setDepart] = useState('La Possession')
  const [duree, setDuree] = useState('3')
  const [erreur, setErreur] = useState<string | null>(null)
  const [demande, setDemande] = useState<{ depart: string; dureeH: number } | null>(null)
  const lieu = trouverLieu(depart)

  if (!compte) return null
  const resultat = demande && comparer(demande.depart, demande.dureeH, compte.classement, profil, ctx)
  if (demande && resultat) {
    return (
      <Resultat
        resultat={resultat}
        demande={demande}
        favori={compte.classement[0]}
        onRetour={() => setDemande(null)}
      />
    )
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!lieu) {
          setErreur('Choisissez un lieu de La Réunion proposé dans la liste.')
          return focaliserErreur()
        }
        setErreur(null)
        setDemande({ depart: lieu.nom, dureeH: Number(duree) })
        window.scrollTo(0, 0)
      }}
    >
      <Ecran
        titre="Aujourd'hui"
        droite={<span className="discret">{jourSemaine(jour(0))}</span>}
        pied={<Bouton type="submit" aria-disabled={!lieu}>Comparer</Bouton>}
      >
        <BandeauInstallation />
        <p className="titre-section">Que voulez-vous faire aujourd'hui ?</p>
        <ChampLieu libelle="Point de départ" valeur={depart} erreur={erreur} onChange={setDepart} />
        <Selection
          libelle="Temps disponible sur place"
          valeur={duree}
          options={DUREES}
          aide="Le trajet s'ajoute à ce temps."
          onChange={setDuree}
        />
        <NoteDemo>
          <span>Avec 3 h sur place : trail devant depuis Saint-Denis, pêche devant depuis Saint-Paul.</span>
          <span>Scores équivalents depuis La Possession, aucune sortie depuis Cilaos.</span>
        </NoteDemo>
      </Ecran>
    </form>
  )
}

function Resultat({ resultat, demande, favori, onRetour }: {
  resultat: Comparaison
  demande: { depart: string; dureeH: number }
  favori: Sport
  onRetour: () => void
}) {
  const { maj } = useApp()
  const [, naviguer] = useLocation()
  const { issue, propice, scores, raisons, zonesManquantes } = resultat
  const versPeche = (variante: 'principal' | 'secondaire', libelle: string) => (
    <Bouton
      key="peche"
      variante={variante}
      onClick={() => {
        // Le point de départ et le temps saisis sont repris.
        maj({ criteresPeche: demande })
        naviguer(ROUTES.pecheSpots)
      }}
    >
      {libelle}
    </Bouton>
  )
  const versTrail = (variante: 'principal' | 'secondaire', libelle: string) => (
    <LienBouton key="trail" href={ROUTES.trail} variante={variante}>{libelle}</LienBouton>
  )

  return (
    <Ecran
      titre="Aujourd'hui"
      retour={onRetour}
      pied={
        propice === 'trail' ? [versTrail('principal', 'Préparer une sortie trail'), versPeche('secondaire', 'Voir les spots quand même')]
          : propice === 'peche' ? [versPeche('principal', 'Trouver un spot'), versTrail('secondaire', 'Voir le trail quand même')]
            : <Bouton variante="secondaire" onClick={onRetour}>Modifier ma recherche</Bouton>
      }
    >
      <p className="discret">{demande.depart} · {demande.dureeH} h sur place</p>
      {issue === 'vigilance' && <MessageVigilance />}
      {issue === 'aucune' && (
        <Message type="danger" titre={titreIssue(resultat)} annonce>
          Le trail et la pêche sont défavorables aujourd'hui. Les scores sont donnés pour information.
        </Message>
      )}
      {issue === 'equivalent' && (
        <Message type="info" titre={titreIssue(resultat)} annonce>
          Moins de {PARAMS.seuilEquivalence} points d'écart : votre sport favori départage. Résultat : {SPORTS[favori]}.
        </Message>
      )}
      {issue === 'devant' && (
        <Message type="succes" titre={titreIssue(resultat)} annonce>C'est l'activité la mieux notée aujourd'hui.</Message>
      )}

      {ORDRE.map((sport) => {
        const Icone = ICONES[sport]
        return (
          <Bloc key={sport}>
            <div className="score">
              <Icone size={24} aria-hidden />
              <strong>{SPORTS[sport]}</strong>
              <span><b>{scores[sport]}</b> / 100</span>
              <div className="jauge" aria-hidden><span className={sport} style={{ width: `${scores[sport]}%` }} /></div>
            </div>
          </Bloc>
        )
      })}

      {zonesManquantes.length > 0 && (
        <Message type="avertissement" titre={`Prévision indisponible : ${zonesManquantes.join(', ')}`}>
          Les scores reposent sur les critères restants. Aucune valeur n'est estimée.
        </Message>
      )}
      <Bloc titre="Pourquoi ?">
        {ORDRE.map((sport) => (
          <div key={sport}>
            <h3>{SPORTS[sport]}</h3>
            {raisons[sport].map((r) => <p key={r}>{r}</p>)}
          </div>
        ))}
        <span className="discret">Données disponibles du {dateHeure(DATE_PREVISION)}</span>
      </Bloc>
    </Ecran>
  )
}

/** ECR-TRANS-06 A. Dans l'application, il dépend de l'évènement `beforeinstallprompt`. */
function BandeauInstallation() {
  const { installationMasquee, maj } = useApp()
  const [invite, setInvite] = useState(false)
  if (installationMasquee) return null
  return (
    <Bloc>
      <strong>Ajoutez l'application à votre écran d'accueil</strong>
      <p>Vous l'ouvrirez plus vite. Une connexion internet reste nécessaire.</p>
      <div className="deux-colonnes">
        <Bouton onClick={() => setInvite(true)}>Installer</Bouton>
        <Bouton variante="secondaire" onClick={() => maj({ installationMasquee: true })}>Plus tard</Bouton>
      </div>
      {invite && (
        <Modale titre="Installer l'application" onFermer={() => setInvite(false)}>
          <NoteDemo>Ici, le navigateur (Chromium) ouvre sa propre invite. La maquette n'est pas installable.</NoteDemo>
          <Bouton onClick={() => maj({ installationMasquee: true })}>Fermer</Bouton>
        </Modale>
      )}
    </Bloc>
  )
}
