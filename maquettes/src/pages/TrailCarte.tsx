import { X } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { Carte } from '../components/carte/Carte.tsx'
import { reperesConseil, reperesTrajet, tracesTrajet } from '../components/carte/reperesTrajet.ts'
import { BoutonIcone, Choix, Message, Repliable } from '../components/ui/index.tsx'
import { AVERTISSEMENT_EAU, lienTrajet, ROUTES } from '../constants/index.ts'
import { useTrajets } from '../context/useTrajets.ts'
import { dateCourte } from '../lib/temps.ts'
import { DATE_POINTS_EAU, sentier } from '../mocks/trail.ts'
import { FicheSentier, SansRecherche } from './TrailItineraire.tsx'

/** ECR-TRAIL-04 : carte connectée uniquement, sans zone réglementée. */
export function TrailCarte() {
  const trajets = useTrajets()
  const [, naviguer] = useLocation()
  const conseille = new URLSearchParams(useSearch()).get('trajet') === 'conseille'
  const [afficherConseil, setAfficherConseil] = useState(true)
  const [fiche, setFiche] = useState<string | null>(null)
  const [eau, setEau] = useState<string | null>(null)

  if (!trajets) return <SansRecherche />
  const { choisi, conseil } = trajets
  const conseilVisible = conseil.statut === 'trouve' && afficherConseil ? conseil.trajet : null
  const pointsEau = [...choisi.pointsEau, ...(conseilVisible?.pointsEau ?? [])]
  const point = pointsEau.find((p) => p.nom === eau)
  const choisir = { sentier: setFiche, eau: setEau }

  return (
    <div className="plein-ecran">
      <Carte
        traces={[
          ...tracesTrajet(choisi),
          ...(conseilVisible ? conseilVisible.sentiers.map((s) => ({ points: s.trace, style: 'conseille' as const })) : []),
        ]}
        reperes={[
          ...reperesTrajet(choisi, choisir),
          ...(conseilVisible ? reperesConseil(conseilVisible, setEau) : []),
        ]}
      />
      <div className="commandes-carte gauche">
        <BoutonIcone icone={X} libelle="Fermer la carte" onClick={() => naviguer(lienTrajet(ROUTES.trailItineraire, conseille), { state: { retourCarte: true } })} />
      </div>
      <div className="panneau-carte pile serre">
        {point && (
          <Message type="info" titre={point.nom} annonce>
            Position : {point.position[0].toFixed(5)}, {point.position[1].toFixed(5)}
          </Message>
        )}
        {/* L'avertissement R-09 et la date restent visibles quand la légende est repliée. */}
        <Message type="avertissement" titre="Points d'eau, à titre indicatif">
          {pointsEau.length === 0 && "Aucun point d'eau connu. "}
          {AVERTISSEMENT_EAU} Source du {dateCourte(DATE_POINTS_EAU)}.
        </Message>
        <Repliable titre="Légende">
          <div className="legende-carte">
            <span><i className="trait" /> Trajet choisi</span>
            <span><i className="trait conseille" /> Trajet conseillé</span>
            <span>✓ Sentier ouvert</span>
            <span><i className="trait desactive" /> ⊖ Désactivé</span>
            <span>✕ Sentier fermé</span>
            <span>? État inconnu</span>
            <span>💧 Point d'eau</span>
            <span>D départ · A arrivée</span>
          </div>
          {conseil.statut === 'trouve' && (
            <Choix type="checkbox" coche={afficherConseil} onChange={setAfficherConseil}>Afficher le trajet conseillé</Choix>
          )}
        </Repliable>
      </div>
      {fiche && <FicheSentier s={sentier(fiche)} onFermer={() => setFiche(null)} />}
    </div>
  )
}
