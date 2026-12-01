import { useState, type ReactNode } from 'react'
import { Link, useLocation, useSearch } from 'wouter'
import { ChampLieu } from '../components/ChampLieu.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bloc, Bouton, Champ, Message, Repliable, Segmente, Selection } from '../components/ui/index.tsx'
import { COTATIONS, PARAMS, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { focaliserErreur, lireNombre } from '../lib/saisie.ts'
import { enDuree, enMinutes, HEURE_DEMO, jour, jourSemaine, nombre } from '../lib/temps.ts'
import { calculerTrajet, nomTrajet, palier, rechercher, suggerer, type Recherche } from '../lib/trail.ts'
import { trouverLieu } from '../mocks/lieux.ts'
import { ITINERAIRES, itineraire, PANEL_PILOTE } from '../mocks/trail.ts'
import type { Cotation, CriteresTrail, TypeSortie } from '../types/index.ts'

const DELAI_SIMULE = 600

/** ECR-TRAIL-01 */
export function TrailAccueil() {
  const { profil, ctx } = useApp()
  return (
    <Ecran titre="Trail" droite={<span className="discret">Aujourd'hui, {jourSemaine(jour(0))}</span>}>
      <p className="titre-section">Préparer ma sortie du jour</p>
      <Link href={ROUTES.trailRecherche} className="bloc carte-action">
        <strong>Départ → arrivée</strong>
        <span>Je sais où je vais.</span>
      </Link>
      <Link href={ROUTES.trailSuggestion} className="bloc carte-action">
        <strong>Par distance ou niveau</strong>
        <span>Par exemple, de 40 à 50 km depuis La Possession.</span>
      </Link>

      <p className="titre-section">Parcours pilotes</p>
      <p className="discret">Leurs règles de sécurité sont calibrées.</p>
      {ITINERAIRES.length === 0 && <Message type="info" titre="Aucun parcours chargé" />}
      {PANEL_PILOTE.map((id) => {
        // Ni météo ni verdict ici : ils dépendent de l'heure de départ (R-03, R-19).
        const t = calculerTrajet(itineraire(id), { heureDepart: HEURE_DEMO, type: 'aller', remplacements: {} }, profil, ctx)
        return (
          <Link key={id} href={`${ROUTES.trailRecherche}?parcours=${id}`} className="bloc carte-action">
            <strong>{nomTrajet(t)}</strong>
            <span>Cotation officielle la plus élevée : {t.cotation}</span>
          </Link>
        )
      })}
      <Message type="info" titre="Sans réseau sur le terrain">
        Exportez votre tracé .gpx avant de partir.
      </Message>
    </Ecran>
  )
}

/* ---------- Champs communs aux deux modes ---------- */

interface Sortie {
  depart: string
  heure: string
  type: TypeSortie
  denivele: string
  cotation: Cotation | ''
}

type Erreurs = Partial<Record<'depart' | 'arrivee' | 'heure' | 'denivele' | 'min' | 'max', string | null>>

const HORS_REUNION = 'Choisissez un lieu de La Réunion proposé dans la liste.'

const controlerLieu = (texte: string, vide: string) =>
  texte.trim() === '' ? vide : trouverLieu(texte) ? null : HORS_REUNION

function controlerSortie(s: Sortie, deniveleObligatoire: boolean): Erreurs {
  const denivele = lireNombre(s.denivele)
  const absent = s.denivele.trim() === ''
  return {
    depart: controlerLieu(s.depart, 'Indiquez un lieu de départ.'),
    heure: !s.heure
      ? 'Indiquez une heure de départ.'
      : enMinutes(s.heure) < enMinutes(HEURE_DEMO) ? `Cette heure est déjà passée : il est ${HEURE_DEMO}.` : null,
    denivele: (absent && !deniveleObligatoire) || (denivele !== null && denivele > 0)
      ? null
      : 'Saisissez un dénivelé supérieur à 0.',
  }
}

const enCriteres = (s: Sortie) => ({
  heureDepart: s.heure,
  type: s.type,
  denivele: lireNombre(s.denivele),
  cotationMax: s.cotation || null,
  remplacements: {},
})

function HeureEtType({ sortie, erreurs, changer }: { sortie: Sortie; erreurs: Erreurs; changer: (c: Partial<Sortie>) => void }) {
  return (
    <>
      <Champ libelle="Heure de départ" type="time" value={sortie.heure} erreur={erreurs.heure} onChange={(heure) => changer({ heure })} />
      <p className="legende">Type de sortie</p>
      <Segmente
        libelle="Type de sortie"
        valeur={sortie.type}
        onChange={(type) => changer({ type })}
        options={[{ valeur: 'aller', libelle: 'Aller simple' }, { valeur: 'aller-retour', libelle: 'Aller-retour' }]}
      />
    </>
  )
}

function DeniveleEtDifficulte({ sortie, erreurs, facultatif, changer }: {
  sortie: Sortie; erreurs: Erreurs; facultatif: boolean; changer: (c: Partial<Sortie>) => void
}) {
  return (
    <>
      <Champ
        libelle={`Dénivelé positif accepté${facultatif ? ' (facultatif)' : ''}`}
        inputMode="numeric"
        unite="m"
        aide="Pour toute la sortie, retour compris"
        value={sortie.denivele}
        erreur={erreurs.denivele}
        onChange={(denivele) => changer({ denivele })}
      />
      <Selection
        libelle="Difficulté maximale (facultatif)"
        valeur={sortie.cotation}
        onChange={(v) => changer({ cotation: v as Sortie['cotation'] })}
        options={[{ valeur: '', libelle: 'Toutes' }, ...COTATIONS.map((c) => ({ valeur: c, libelle: c }))]}
      />
    </>
  )
}

/** Aucun résultat : toutes les contraintes sont nommées, et aucun tracé n'est inventé. */
function Blocage({ resultat, titre, libelleProche, onModifier, onVoir }: {
  resultat: Extract<Recherche, { statut: 'bloque' }>
  titre: string
  libelleProche: string
  onModifier: () => void
  onVoir: (id: string) => void
}) {
  const { proche } = resultat
  return (
    <Ecran
      titre="Aucun résultat"
      retour={onModifier}
      pied={<Bouton variante="secondaire" onClick={onModifier}>Modifier mes critères</Bouton>}
    >
      <Message type="avertissement" titre={titre} annonce>
        <ul>{resultat.contraintes.map((c) => <li key={c}>{c}</li>)}</ul>
      </Message>
      {proche ? (
        <Bloc titre={libelleProche}>
          <strong>{nomTrajet(proche)}</strong>
          <span>{nombre(proche.km, 1)} km · {nombre(proche.dplus)} m de dénivelé positif · {enDuree(proche.duree)}</span>
          <Bouton onClick={() => onVoir(proche.itineraire.id)}>Voir ce parcours</Bouton>
        </Bloc>
      ) : (
        <Message type="info" titre="Aucun parcours proche trouvé">Aucun tracé n'est proposé.</Message>
      )}
    </Ecran>
  )
}

/** Attente, résultat bloqué et ouverture de l'itinéraire, communs aux deux modes. */
function useRecherche() {
  const { choisirTrajet } = useApp()
  const [, naviguer] = useLocation()
  const [enCours, setEnCours] = useState(false)
  const [resultat, setResultat] = useState<Recherche | null>(null)
  const ouvrir = (criteres: CriteresTrail) => {
    choisirTrajet(criteres)
    naviguer(ROUTES.trailItineraire)
  }
  const lancer = (calculer: () => Recherche, base: Omit<CriteresTrail, 'itineraireId'>) => {
    setEnCours(true)
    setTimeout(() => {
      setEnCours(false)
      const trouve = calculer()
      if (trouve.statut === 'trouve') ouvrir({ ...base, itineraireId: trouve.id })
      else setResultat(trouve)
    }, DELAI_SIMULE)
  }
  return { enCours, bloque: resultat?.statut === 'bloque' ? resultat : null, effacer: () => setResultat(null), ouvrir, lancer }
}

function Formulaire({ children, onEnvoi }: { children: ReactNode; onEnvoi: () => void }) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onEnvoi()
      }}
    >
      {children}
    </form>
  )
}

/** ECR-TRAIL-02 */
export function TrailRecherche() {
  const { criteresTrail, profil, ctx } = useApp()
  const parametres = new URLSearchParams(useSearch())
  const [initial] = useState(() => {
    const precedent = parametres.has('modifier') ? criteresTrail : null
    const id = parametres.get('parcours') ?? precedent?.itineraireId
    return { precedent, parcours: ITINERAIRES.find((i) => i.id === id) }
  })
  const [arrivee, setArrivee] = useState(initial.parcours?.arrivee ?? '')
  const [sortie, setSortie] = useState<Sortie>({
    depart: initial.parcours?.depart ?? '',
    heure: initial.precedent?.heureDepart ?? HEURE_DEMO,
    type: initial.precedent?.type ?? 'aller-retour',
    denivele: String(initial.precedent?.denivele ?? 2500),
    cotation: initial.precedent?.cotationMax ?? '',
  })
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const { enCours, bloque, effacer, ouvrir, lancer } = useRecherche()
  const changer = (c: Partial<Sortie>) => setSortie({ ...sortie, ...c })

  if (bloque) {
    return (
      <Blocage
        resultat={bloque}
        titre="Aucun itinéraire ne respecte vos critères"
        libelleProche="Parcours proche réalisable"
        onModifier={effacer}
        onVoir={(itineraireId) => ouvrir({ ...enCriteres(sortie), itineraireId })}
      />
    )
  }

  function envoyer() {
    const depart = trouverLieu(sortie.depart)
    const destination = trouverLieu(arrivee)
    const trouvees: Erreurs = {
      ...controlerSortie(sortie, true),
      arrivee: controlerLieu(arrivee, "Indiquez un lieu d'arrivée."),
    }
    if (depart && depart === destination) {
      trouvees.arrivee = sortie.type === 'aller'
        ? "Le départ et l'arrivée sont identiques : choisissez l'aller-retour ou une autre arrivée."
        : "Le départ et l'arrivée sont identiques : choisissez une autre arrivée ou la suggestion de trace."
    }
    setErreurs(trouvees)
    if (Object.values(trouvees).some(Boolean) || !depart || !destination) return focaliserErreur()
    const criteres = enCriteres(sortie)
    lancer(() => rechercher(depart.nom, destination.nom, criteres, profil, ctx), criteres)
  }

  return (
    <Formulaire onEnvoi={envoyer}>
      <Ecran
        titre="Départ → arrivée"
        retour={ROUTES.trail}
        pied={
          <Bouton type="submit" enCours={enCours}>
            {enCours ? "Construction de l'itinéraire…" : "Construire l'itinéraire"}
          </Bouton>
        }
      >
        <p className="discret">Aujourd'hui, {jourSemaine(jour(0))}</p>
        <ChampLieu libelle="Départ" valeur={sortie.depart} erreur={erreurs.depart} onChange={(depart) => changer({ depart })} />
        <ChampLieu libelle="Arrivée" valeur={arrivee} erreur={erreurs.arrivee} onChange={setArrivee} />
        <HeureEtType sortie={sortie} erreurs={erreurs} changer={changer} />
        <DeniveleEtDifficulte sortie={sortie} erreurs={erreurs} facultatif={false} changer={changer} />
      </Ecran>
    </Formulaire>
  )
}

/** ECR-TRAIL-07 : par distance ou par niveau, jamais les deux. Le niveau proposé vient de la VMA et reste modifiable. */
export function TrailSuggestion() {
  const { profil, ctx } = useApp()
  const [mode, setMode] = useState<'distance' | 'niveau'>('distance')
  const [min, setMin] = useState('40')
  const [max, setMax] = useState('50')
  const [sortie, setSortie] = useState<Sortie>({
    depart: 'La Possession', heure: HEURE_DEMO, type: 'aller-retour', denivele: '', cotation: '',
  })
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const { enCours, bloque, effacer, ouvrir, lancer } = useRecherche()
  const changer = (c: Partial<Sortie>) => setSortie({ ...sortie, ...c })
  const [nomNiveau, setNomNiveau] = useState<string>(palier(profil.vma).nom)
  const niveau = PARAMS.paliers.find((p) => p.nom === nomNiveau) ?? palier(profil.vma)
  const demande = mode === 'distance' ? `${min} à ${max} km` : `niveau ${niveau.nom}`

  if (bloque) {
    return (
      <Blocage
        resultat={bloque}
        titre="Aucune trace ne correspond"
        libelleProche="Trace la plus proche"
        onModifier={effacer}
        onVoir={(itineraireId) => ouvrir({ ...enCriteres(sortie), itineraireId, demande })}
      />
    )
  }

  function envoyer() {
    const depart = trouverLieu(sortie.depart)
    const [bas, haut] = [lireNombre(min), lireNombre(max)]
    const trouvees = controlerSortie(sortie, false)
    if (mode === 'distance') {
      if (bas === null || bas <= 0) trouvees.min = 'Saisissez une distance supérieure à 0.'
      if (haut === null || haut <= 0) trouvees.max = 'Saisissez une distance supérieure à 0.'
      else if (bas !== null && bas > haut) trouvees.max = 'Le maximum doit être supérieur ou égal au minimum.'
    }
    setErreurs(trouvees)
    if (Object.values(trouvees).some(Boolean) || !depart) return focaliserErreur()
    const criteres = enCriteres(sortie)
    const objectif = mode === 'distance' && bas !== null && haut !== null
      ? { mode: 'distance' as const, min: bas, max: haut }
      : { mode: 'niveau' as const, niveau: niveau.nom }
    lancer(() => suggerer(depart.nom, objectif, criteres, profil, ctx), { ...criteres, demande })
  }

  return (
    <Formulaire onEnvoi={envoyer}>
      <Ecran
        titre="Suggestion de trace"
        retour={ROUTES.trail}
        pied={<Bouton type="submit" enCours={enCours}>{enCours ? 'Recherche en cours…' : 'Suggérer une trace'}</Bouton>}
      >
        <p className="discret">Aujourd'hui, {jourSemaine(jour(0))}</p>
        <ChampLieu libelle="Départ" valeur={sortie.depart} erreur={erreurs.depart} onChange={(depart) => changer({ depart })} />
        <HeureEtType sortie={sortie} erreurs={erreurs} changer={changer} />
        <p className="legende">Je cherche</p>
        <Segmente
          libelle="Je cherche"
          valeur={mode}
          onChange={setMode}
          options={[{ valeur: 'distance', libelle: 'Une distance' }, { valeur: 'niveau', libelle: 'Un niveau' }]}
        />
        {mode === 'distance' ? (
          <div className="pile serre">
            <div className="deux-colonnes">
              <Champ libelle="Minimum" unite="km" inputMode="decimal" value={min} erreur={erreurs.min} onChange={setMin} />
              <Champ libelle="Maximum" unite="km" inputMode="decimal" value={max} erreur={erreurs.max} onChange={setMax} />
            </div>
            <p className="aide">Pour toute la sortie, retour compris</p>
          </div>
        ) : (
          <>
            <Selection
              libelle="Niveau souhaité"
              valeur={niveau.nom}
              onChange={setNomNiveau}
              options={PARAMS.paliers.map((p) => ({ valeur: p.nom, libelle: p.nom }))}
            />
            <p className="aide">
              Durée visée : de {enDuree(niveau.dureeMin)} à {enDuree(niveau.dureeMax)}, pour toute la sortie.
              {profil.vma !== null && ` Niveau proposé d'après votre VMA (${nombre(profil.vma, profil.vma % 1 ? 1 : 0)} km/h) : ${palier(profil.vma).nom}.`}
            </p>
            {profil.vma === null && (
              <Message type="avertissement" titre="Niveau par défaut proposé">
                VMA non renseignée : le niveau proposé ({palier(null).nom}) vient de la VMA par défaut ({PARAMS.vmaDefaut} km/h). Vous pouvez en choisir un autre.
              </Message>
            )}
          </>
        )}
        <Repliable titre="Options (facultatif)" ouvert={Boolean(erreurs.denivele)}>
          <DeniveleEtDifficulte sortie={sortie} erreurs={erreurs} facultatif changer={changer} />
        </Repliable>
      </Ecran>
    </Formulaire>
  )
}
