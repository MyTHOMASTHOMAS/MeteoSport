import { Check, CircleMinus, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Carte } from '../components/carte/Carte.tsx'
import { ChampLieu } from '../components/ChampLieu.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Previsions } from '../components/Previsions.tsx'
import { Bloc, Bouton, BoutonIcone, LienBouton, Message, Selection } from '../components/ui/index.tsx'
import { DUREES, lienSpot, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { classerSpots, creneau, criteresDuSpot, meteoIndisponible, type CriterePeche } from '../lib/peche.ts'
import { focaliserErreur } from '../lib/saisie.ts'
import { jour, jourSemaine, nombre } from '../lib/temps.ts'
import { alertesDe, finAlerte } from '../lib/trail.ts'
import { trouverLieu, trouverSpot } from '../mocks/lieux.ts'
import { MessageVigilance } from './TrailItineraire.tsx'

const ICONES = { favorable: Check, defavorable: X, indisponible: CircleMinus }
const LECTURE = { favorable: 'Favorable : ', defavorable: 'Défavorable : ', indisponible: '' }

function Critere({ critere }: { critere: CriterePeche }) {
  const Icone = ICONES[critere.type]
  return (
    <div className={`critere ${critere.type}`}>
      <Icone size={22} aria-hidden />
      <div>
        <p><span className="lecture">{LECTURE[critere.type]}</span>{critere.texte}</p>
        <p className="discret">{critere.date}</p>
      </div>
    </div>
  )
}

/** Alertes R-11 : toujours visibles, elles ne retirent jamais un spot de la liste. */
function AlertesSpot({ id }: { id: string }) {
  const { ctx } = useApp()
  return alertesDe(id, ctx).map((a) => (
    <Message key={a.id} type="avertissement" titre={a.titre}>{a.texte} {finAlerte(a)}.</Message>
  ))
}

/** ECR-PECHE-01 */
export function PecheAccueil() {
  const { criteresPeche, maj } = useApp()
  const [, naviguer] = useLocation()
  const [depart, setDepart] = useState(criteresPeche?.depart ?? '')
  const [duree, setDuree] = useState(String(criteresPeche?.dureeH ?? 1))
  const [erreur, setErreur] = useState<string | null>(null)
  const lieu = trouverLieu(depart)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!lieu) {
          setErreur('Choisissez un lieu de La Réunion proposé dans la liste.')
          return focaliserErreur()
        }
        maj({ criteresPeche: { depart: lieu.nom, dureeH: Number(duree) } })
        naviguer(ROUTES.pecheSpots)
      }}
    >
      <Ecran
        titre="Pêche"
        droite={<span className="discret">Aujourd'hui, {jourSemaine(jour(0))}</span>}
        pied={<Bouton type="submit" aria-disabled={!lieu}>Trouver un spot</Bouton>}
      >
        <p className="titre-section">Où pêcher aujourd'hui ?</p>
        <ChampLieu libelle="Point de départ" valeur={depart} erreur={erreur} onChange={setDepart} />
        <Selection
          libelle="Temps disponible sur place"
          valeur={duree}
          options={DUREES}
          aide={`Créneau ${creneau(Number(duree)).texte}. Le trajet s'ajoute à ce temps.`}
          onChange={setDuree}
        />
        <Message type="info" titre="Un seul type de spot">
          Pêche du bord et chasse sous-marine, sans distinction de technique.
        </Message>
      </Ecran>
    </form>
  )
}

function SansCreneau() {
  return (
    <Ecran titre="Spots recommandés" retour={ROUTES.peche} pied={<LienBouton href={ROUTES.peche}>Saisir un créneau</LienBouton>}>
      <Message type="info" titre="Aucun créneau saisi">Indiquez d'abord votre point de départ et votre temps disponible.</Message>
    </Ecran>
  )
}

/** ECR-PECHE-02 */
export function PecheSpots() {
  const { criteresPeche, ctx } = useApp()
  if (!criteresPeche) return <SansCreneau />
  const { depart, dureeH } = criteresPeche
  const spots = classerSpots(depart, dureeH, ctx)
  return (
    <Ecran titre="Spots recommandés" retour={ROUTES.peche}>
      <p className="discret">{depart} · {dureeH} h sur place, {creneau(dureeH).texte}</p>
      <div className="deux-colonnes">
        <LienBouton href={ROUTES.pecheCarte} variante="secondaire">Carte</LienBouton>
        <LienBouton href={ROUTES.peche} variante="secondaire">Modifier</LienBouton>
      </div>
      <MessageVigilance />
      {spots.length === 0 && <Message type="info" titre="Aucun spot chargé" />}
      {spots.map(({ spot, km, criteres }, i) => {
        const indisponible = meteoIndisponible(spot, ctx)
        return (
          <Bloc key={spot.id}>
            <div className="rangee">
              <span className="rang">{i + 1}</span>
              <h2>{spot.nom}</h2>
            </div>
            <span className="discret">À {nombre(km)} km de {depart}, à vol d'oiseau</span>
            {/* Jamais de « meilleures conditions » sous vigilance ou avec une donnée manquante. */}
            {i === 0 && !ctx.vigilance && !indisponible && <span className="badge ouvert">Meilleures conditions</span>}
            <AlertesSpot id={spot.id} />
            {indisponible && <Message type="avertissement" titre={indisponible}>Aucune valeur n'est estimée.</Message>}
            {criteres.map((c) => <Critere key={c.texte} critere={c} />)}
            <Link href={lienSpot(spot.id)} className="lien">Voir le spot {spot.nom}</Link>
          </Bloc>
        )
      })}
    </Ecran>
  )
}

/** ECR-PECHE-03 : ni jauge de risque requin ni périmètre, seulement des alertes. */
export function PecheSpot({ id }: { id: string }) {
  const { criteresPeche, ctx } = useApp()
  const spot = trouverSpot(id)
  const retour = criteresPeche ? ROUTES.pecheSpots : ROUTES.peche
  if (!spot) {
    return (
      <Ecran titre="Spot introuvable" retour={retour}>
        <Message type="info" titre="Ce spot n'est pas dans le référentiel" />
      </Ecran>
    )
  }
  const classe = criteresPeche && classerSpots(criteresPeche.depart, criteresPeche.dureeH, ctx).find((s) => s.spot.id === id)
  const indisponible = meteoIndisponible(spot, ctx)
  return (
    <Ecran titre={spot.nom} retour={retour}>
      <MessageVigilance />
      <AlertesSpot id={spot.id} />
      <Carte fixe reperes={[{ position: spot.position, texte: '●', titre: spot.nom }]} />
      <p className="discret">
        {classe ? `À ${nombre(classe.km)} km de ${criteresPeche?.depart}, à vol d'oiseau` : spot.commune}
      </p>
      {/* Sans recommandation en cours, seules les prévisions sont affichées. */}
      {criteresPeche && (
        <Bloc titre={`Votre créneau, ${creneau(criteresPeche.dureeH).texte}`}>
          {criteresDuSpot(spot, criteresPeche.dureeH, ctx).map((c) => <Critere key={c.texte} critere={c} />)}
        </Bloc>
      )}
      {spot.zone ? (
        <Previsions zones={[spot.zone]} concerne={() => `Spot concerné : ${spot.nom}`} />
      ) : (
        <Message type="avertissement" titre={indisponible ?? ''}>
          Prévisions indisponibles. Aucune valeur n'est estimée ni reprise d'une zone voisine.
        </Message>
      )}
    </Ecran>
  )
}

/** ECR-PECHE-04 : positions des spots seulement, aucun périmètre. */
export function PecheCarte() {
  const { criteresPeche, ctx } = useApp()
  const [, naviguer] = useLocation()
  const [choisi, setChoisi] = useState<string | null>(null)
  if (!criteresPeche) return <SansCreneau />

  const spots = classerSpots(criteresPeche.depart, criteresPeche.dureeH, ctx)
  const depart = trouverLieu(criteresPeche.depart)
  const rang = spots.findIndex((s) => s.spot.id === choisi)
  const selection = rang >= 0 ? spots[rang] : null
  return (
    <div className="plein-ecran">
      <Carte
        reperes={[
          ...(depart ? [{ position: depart.position, texte: 'D', titre: `Départ : ${depart.nom}`, decalage: 44 }] : []),
          ...spots.map(({ spot }, i) => {
            const alerte = alertesDe(spot.id, ctx).length > 0
            return {
              position: spot.position,
              texte: `${i + 1}${alerte ? ' ⚠' : ''}`,
              titre: `${i + 1}. ${spot.nom}${alerte ? ', alerte en cours' : ''}`,
              classe: alerte ? 'sentier inconnu' : 'sentier',
              onClick: () => setChoisi(spot.id),
            }
          }),
        ]}
      />
      <div className="commandes-carte gauche">
        <BoutonIcone icone={X} libelle="Fermer la carte" onClick={() => naviguer(ROUTES.pecheSpots)} />
      </div>
      <div className="panneau-carte pile serre">
        {selection ? (
          <>
            <strong>{rang + 1}. {selection.spot.nom} · {nombre(selection.km)} km</strong>
            <AlertesSpot id={selection.spot.id} />
            <LienBouton href={lienSpot(selection.spot.id)}>Voir le spot</LienBouton>
          </>
        ) : (
          <p>Touchez un numéro pour voir le spot. Le signe ⚠ indique une alerte en cours.</p>
        )}
      </div>
    </div>
  )
}
