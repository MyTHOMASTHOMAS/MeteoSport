import { Download } from 'lucide-react'
import { useState } from 'react'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bloc, Bouton, LienBouton, Message, NoteDemo, Repliable } from '../components/ui/index.tsx'
import { lienTrajet, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { genererGpx, MENTION_DEMO, nomFichierGpx } from '../lib/gpx.ts'
import { telecharger } from '../lib/saisie.ts'
import { dateHeure, maintenant } from '../lib/temps.ts'
import { calculerTrajet, nomTrajet, sentiersDegrades } from '../lib/trail.ts'
import { itineraire } from '../mocks/trail.ts'

const DELAI_SIMULE = 700

/** ECR-TRAIL-05 B et C ; la confirmation (A) s'ouvre depuis l'itinéraire. */
export function TrailExport() {
  const { traceValide, criteresTrail, profil, ctx, forcages, maj } = useApp()
  const [enCours, setEnCours] = useState(false)
  const [fichier, setFichier] = useState<string | null>(null)
  const [annulation, setAnnulation] = useState<string[] | null>(null)

  if (annulation) {
    return (
      <Ecran titre="Validation annulée" pied={<LienBouton href={ROUTES.trailItineraire}>Revoir l'itinéraire</LienBouton>}>
        <Message type="avertissement" titre="La validation a été annulée" annonce>
          {annulation.map((texte) => <p key={texte}>{texte}</p>)}
          <p>Aucun fichier n'a été produit.</p>
        </Message>
      </Ecran>
    )
  }

  // Sans tracé validé, le bouton de téléchargement n'existe pas (SPEC-GPX-01 AC-2).
  if (!traceValide || !criteresTrail) {
    return (
      <Ecran
        titre="Export GPX"
        retour={ROUTES.trailItineraire}
        pied={<LienBouton href={ROUTES.trailItineraire}>Revenir à l'itinéraire</LienBouton>}
      >
        <Message type="info" titre="Aucun tracé validé">Validez un tracé pour télécharger son fichier.</Message>
      </Ecran>
    )
  }

  const conseille = traceValide.trajet === 'conseille'
  const trajet = calculerTrajet(
    itineraire(traceValide.itineraireId),
    conseille ? { ...criteresTrail, remplacements: {} } : criteresTrail,
    profil,
    ctx,
  )

  function preparer() {
    if (!traceValide || !criteresTrail) return
    // Relecture de l'état des sentiers juste avant de produire le fichier (SPEC-GPX-02 AC-8).
    const degrades = sentiersDegrades(trajet, traceValide.etats)
    if (degrades.length > 0) {
      setAnnulation(degrades)
      return maj({ traceValide: null })
    }
    const nom = nomFichierGpx(trajet, traceValide.prepareLe)
    const contenu = genererGpx(trajet, criteresTrail.type, traceValide.prepareLe)
    setEnCours(true)
    setTimeout(() => {
      telecharger(nom, contenu, 'application/gpx+xml')
      setEnCours(false)
      setFichier(nom)
    }, DELAI_SIMULE)
  }

  return (
    <Ecran
      titre="Tracé validé"
      retour={lienTrajet(ROUTES.trailItineraire, conseille)}
      pied={
        <Bouton enCours={enCours} onClick={preparer}>
          {!enCours && <Download size={20} aria-hidden />}
          {enCours ? 'Préparation du fichier…' : 'Télécharger le fichier .gpx'}
        </Bouton>
      }
    >
      {fichier && <Message type="succes" titre="Fichier préparé" annonce>{fichier}</Message>}
      <Bloc titre={conseille ? 'Trajet conseillé' : 'Trajet choisi'}>
        <strong>{nomTrajet(trajet)}</strong>
        <span>{criteresTrail.type === 'aller' ? 'Aller simple' : 'Aller-retour'}</span>
        <span className="discret">Préparé le {dateHeure(traceValide.prepareLe)}</span>
      </Bloc>
      <Bloc titre="Dans le fichier">
        <ul>
          <li>{criteresTrail.type === 'aller' ? "Le tracé de l'aller" : "Le tracé de l'aller, puis du retour"}</li>
          <li>{trajet.pointsEau.length > 0 ? "Les points d'eau (indicatifs)" : "Aucun point d'eau connu sur ce tracé"}</li>
          <li>La mention « aide indicative »</li>
        </ul>
        <p>Il ne contient ni vos données personnelles ni de temps estimé.</p>
        <p>Il ne donne ni l'état à jour des sentiers ni la météo : vérifiez-les avant de partir.</p>
      </Bloc>
      <Message type="info" titre="Sans réseau, l'application ne fonctionne pas">
        Sur le sentier, votre montre ou votre GPS suit ce fichier.
      </Message>
      <Repliable titre="Comment l'importer sur ma montre ?">
        <ol>
          <li>Ouvrez l'application de votre montre ou de votre GPS.</li>
          <li>Choisissez l'import d'un parcours, puis ce fichier.</li>
          <li>Envoyez le parcours vers l'appareil et ouvrez-le avant de partir.</li>
        </ol>
      </Repliable>
      <NoteDemo>
        <span>{MENTION_DEMO}</span>
        <button
          type="button"
          className="lien"
          onClick={() => maj({
            forcages: [
              {
                id: `simulation-${forcages.length}`, type: 'forcage', sentierId: trajet.sentiers[0].id, etat: 'ferme',
                jusquau: null, motif: 'Fermeture simulée', auteur: 'admin@exemple.re', date: maintenant(),
              },
              ...forcages,
            ],
          })}
        >
          Simuler la fermeture de {trajet.sentiers[0].id} avant le téléchargement
        </button>
      </NoteDemo>
    </Ecran>
  )
}
