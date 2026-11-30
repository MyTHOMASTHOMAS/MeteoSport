import L from 'leaflet'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { EtatSentier, Point } from '../../types/index.ts'
import { BoutonIcone } from '../ui/index.tsx'

/** Fonds gratuits, sans clé : le suivant prend le relais si le premier ne répond pas (ADR-006). */
const FONDS = [
  {
    url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    attribution: '© IGN',
  },
  { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© contributeurs OpenStreetMap' },
]

const STYLES: Record<EtatSentier | 'conseille', L.PolylineOptions> = {
  ouvert: { color: '#2e8b57', weight: 5 },
  inconnu: { color: '#b8860b', weight: 5 },
  ferme: { color: '#a53b2d', weight: 5, dashArray: '10 7' },
  // Hachures : traits courts sur une ligne épaisse.
  desactive: { color: '#a53b2d', weight: 11, dashArray: '3 5', lineCap: 'butt' },
  conseille: { color: '#246d90', weight: 4, dashArray: '8 8' },
}

export interface Trace {
  points: Point[]
  style: EtatSentier | 'conseille'
}

export interface Repere {
  position: Point
  texte: string
  /** Nom lu par les lecteurs d'écran. */
  titre: string
  classe?: string
  /** Décalage horizontal en pixels, pour ne pas masquer les repères voisins. */
  decalage?: number
  onClick?: () => void
}

interface CarteProps {
  traces?: Trace[]
  reperes: Repere[]
  className?: string
  /** Carte fixe : le glissement du doigt fait défiler la page. */
  fixe?: boolean
}

export function Carte({ traces = [], reperes, className = '', fixe = false }: CarteProps) {
  const conteneur = useRef<HTMLDivElement>(null)
  const [carte, setCarte] = useState<L.Map | null>(null)
  const [sansFond, setSansFond] = useState(false)
  const cadree = useRef(false)

  useEffect(() => {
    if (!conteneur.current) return
    const interactions = fixe
      ? { dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false }
      : {}
    const instance = L.map(conteneur.current, { zoomControl: false, ...interactions })
    instance.attributionControl.setPrefix(false)
    instance.setView([-21.12, 55.53], 10)

    const poserFond = (rang: number) => {
      const fond = FONDS[rang]
      if (!fond) {
        setSansFond(true)
        return
      }
      let recues = 0
      const couche = L.tileLayer(fond.url, { attribution: fond.attribution, maxZoom: 18 })
      couche.on('tileload', () => { recues++ })
      // « load » : toutes les tuiles ont répondu. Des tuiles manquent en pleine mer, c'est normal :
      // le fond n'est jugé indisponible que si aucune n'a été reçue.
      couche.on('load', () => {
        if (recues === 0) {
          couche.remove()
          poserFond(rang + 1)
        }
      })
      couche.addTo(instance)
    }
    poserFond(0)

    const observateur = new ResizeObserver(() => instance.invalidateSize())
    observateur.observe(conteneur.current)
    setCarte(instance)
    return () => {
      observateur.disconnect()
      instance.remove()
      cadree.current = false
      setCarte(null)
    }
  }, [fixe])

  const cadrer = (cible: L.Map) => {
    const points = [...traces.flatMap((t) => t.points), ...reperes.map((r) => r.position)]
    if (points.length > 0) cible.fitBounds(L.latLngBounds(points), {
      paddingTopLeft: [36, 36],
      // À droite, la place des boutons de zoom.
      paddingBottomRight: [fixe ? 36 : 84, 36],
      maxZoom: 14,
      animate: false,
    })
  }

  useEffect(() => {
    if (!carte) return
    const groupe = L.layerGroup().addTo(carte)
    for (const t of traces) L.polyline(t.points, { ...STYLES[t.style], interactive: false }).addTo(groupe)
    for (const r of reperes) {
      const pastille = document.createElement('span')
      pastille.className = r.classe ?? ''
      pastille.textContent = r.texte
      const icone = L.divIcon({ html: pastille, className: 'repere', iconSize: [44, 44], iconAnchor: [22 - (r.decalage ?? 0), 22] })
      const marqueur = L.marker(r.position, {
        icon: icone, title: r.titre, alt: r.titre,
        interactive: Boolean(r.onClick), keyboard: Boolean(r.onClick),
      }).addTo(groupe)
      if (r.onClick) marqueur.on('click', r.onClick)
    }
    if (!cadree.current) {
      cadrer(carte)
      cadree.current = true
    }
    return () => {
      groupe.remove()
    }
  })

  return (
    <div className={`carte ${fixe ? 'fixe' : ''} ${className}`}>
      <div ref={conteneur} className="zone-leaflet" />
      {sansFond && <p className="carte-avis" role="status">Fond de carte indisponible. Les tracés et les repères restent affichés.</p>}
      {!fixe && carte && (
        <div className="commandes-carte droite">
          <BoutonIcone icone={Plus} libelle="Zoomer" onClick={() => carte.zoomIn()} />
          <BoutonIcone icone={Minus} libelle="Dézoomer" onClick={() => carte.zoomOut()} />
          <BoutonIcone icone={LocateFixed} libelle="Recentrer" onClick={() => cadrer(carte)} />
        </div>
      )}
    </div>
  )
}
