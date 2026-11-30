import { Check, Plus, Search, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useSearch } from 'wouter'
import { Ecran } from '../components/layout/Ecran.tsx'
import {
  BadgeEtat, Bloc, Bouton, BoutonIcone, BoutonTexte, Champ, Choix, Erreur, Filtres, LienBouton, Message, Modale,
  Segmente, Selection,
} from '../components/ui/index.tsx'
import { ETATS, INVITATION_REGLEMENTATION, ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { focaliserErreur } from '../lib/saisie.ts'
import { dateHeure, dateIso, heure, jour, maintenant } from '../lib/temps.ts'
import { alerteEnCours, alertesDe, etatAdministre, finAlerte, forcageEnCours } from '../lib/trail.ts'
import { SPOTS, trouverSpot } from '../mocks/lieux.ts'
import { SENTIERS } from '../mocks/trail.ts'
import type { Alerte, EtatSource, Forcage, ModeleAlerte, Sentier } from '../types/index.ts'

const lienSentier = (id: string) => ROUTES.adminSentier.replace(':id', id)
const lienAlerte = (id: string) => ROUTES.adminAlerte.replace(':id', id)

const nouvelId = () => crypto.randomUUID()

function nomCible(id: string): string {
  const spot = trouverSpot(id)
  return spot ? spot.nom : `Sentier ${id}`
}

/** ECR-ADM-01 : deux fonctions seulement (REQ-023). */
function Espace({ onglet, children }: { onglet: 'sentiers' | 'alertes'; children: ReactNode }) {
  const entree = (actif: boolean, href: string, libelle: string) => (
    <Link href={href} aria-current={actif ? 'page' : undefined}>
      {actif && <Check size={18} aria-hidden />} {libelle}
    </Link>
  )
  return (
    <Ecran large titre="Administration" retour={ROUTES.compte}>
      <div className="admin-corps pile">
        <nav className="admin-nav" aria-label="Administration">
          {entree(onglet === 'sentiers', ROUTES.admin, 'Sentiers')}
          {entree(onglet === 'alertes', ROUTES.adminAlertes, 'Alertes')}
        </nav>
        <div className="pile">{children}</div>
      </div>
    </Ecran>
  )
}

/* ---------- Durée, commune aux forçages et aux alertes ---------- */

interface Duree {
  mode: 'date' | 'sans-limite' | null
  date: string
  heure: string
}

const dureeInitiale = (element?: { jusquau: Date | null }): Duree => {
  if (!element) return { mode: null, date: dateIso(jour(2)), heure: '18:00' }
  const fin = element.jusquau ?? jour(2, '18:00')
  return { mode: element.jusquau ? 'date' : 'sans-limite', date: dateIso(fin), heure: heure(fin) }
}

const finDuree = (d: Duree): Date | null => (d.mode === 'date' ? new Date(`${d.date}T${d.heure}`) : null)

function controlerDuree(d: Duree): string | null {
  if (d.mode === null) return 'Choisissez une durée.'
  if (d.mode === 'sans-limite') return null
  // Une date vide ou incomplète donne NaN : la comparaison échoue et l'erreur s'affiche.
  return Number(finDuree(d)) > maintenant().getTime() ? null : 'Choisissez une date et une heure à venir.'
}

function ChampDuree({ valeur, erreur, onChange }: { valeur: Duree; erreur?: string | null; onChange: (d: Duree) => void }) {
  return (
    <div className="pile serre" role="radiogroup" aria-label="Durée">
      <span className="legende">Durée</span>
      <Choix type="radio" nom="duree" coche={valeur.mode === 'date'} onChange={() => onChange({ ...valeur, mode: 'date' })}>
        Jusqu'à une date
      </Choix>
      {valeur.mode === 'date' && (
        <div className="deux-colonnes">
          <Champ libelle="Date de fin" type="date" value={valeur.date} onChange={(date) => onChange({ ...valeur, date })} />
          <Champ libelle="Heure de fin" type="time" value={valeur.heure} onChange={(h) => onChange({ ...valeur, heure: h })} />
        </div>
      )}
      <Choix
        type="radio"
        nom="duree"
        coche={valeur.mode === 'sans-limite'}
        onChange={() => onChange({ ...valeur, mode: 'sans-limite' })}
      >
        Sans limite, jusqu'au retrait
      </Choix>
      {erreur && <Erreur>{erreur}</Erreur>}
    </div>
  )
}

/* ---------- Sentiers ---------- */

const libelleForce = (f?: Forcage) => (f ? `${ETATS[f.etat]}, ${f.type === 'forcage' ? 'forcé' : 'saisie manuelle'}` : undefined)

/** ECR-ADM-02 */
export function AdminSentiers() {
  const { forcages } = useApp()
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState<'tous' | 'forces' | 'indisponible'>('tous')

  const liste = SENTIERS.map((s) => ({ s, etat: etatAdministre(s, forcages) }))
    .filter(({ s }) => `${s.id} ${s.nom} ${s.secteur}`.toLowerCase().includes(recherche.trim().toLowerCase()))
    .filter(({ s, etat }) =>
      filtre === 'tous' || (filtre === 'forces' ? Boolean(etat.forcage) : Boolean(s.source?.indisponible)))

  return (
    <Espace onglet="sentiers">
      <h2>État des sentiers</h2>
      <Champ
        libelle="Rechercher un sentier"
        type="search"
        value={recherche}
        onChange={setRecherche}
        apres={<span className="unite"><Search size={20} aria-hidden /></span>}
      />
      <Filtres
        libelle="Filtrer"
        valeur={filtre}
        onChange={setFiltre}
        options={[
          { valeur: 'tous', libelle: 'Tous' },
          { valeur: 'forces', libelle: 'Forcés' },
          { valeur: 'indisponible', libelle: 'Source indisponible' },
        ]}
      />
      {liste.length === 0 && (
        <Message type="info" titre={SENTIERS.length === 0 ? 'Aucun sentier dans le référentiel' : 'Aucun sentier ne correspond'} />
      )}
      <div className="admin-liste">
        {liste.map(({ s, etat }) => (
          <Bloc key={s.id} className="ligne">
            <div>
              <h3>{s.id}{s.panel && ' · panel pilote'}</h3>
              <span className="discret">{s.nom}</span>
            </div>
            <BadgeEtat etat={etat.etat} libelle={libelleForce(etat.forcage ?? etat.saisie)} />
            <div className="discret">
              <p>{etat.origine}</p>
              {etat.forcage && <p>{finAlerte(etat.forcage)} · {etat.forcage.auteur}</p>}
              {etat.forcage && <p>« {etat.forcage.motif} »</p>}
            </div>
            <Link href={lienSentier(s.id)} className="lien">Voir {s.id}</Link>
          </Bloc>
        ))}
      </div>
    </Espace>
  )
}

/** ECR-ADM-03 : aucune donnée du référentiel n'est modifiable. */
export function AdminSentier({ id }: { id: string }) {
  const { forcages, ctx, maj } = useApp()
  const [panneau, setPanneau] = useState<'forcer' | 'retirer' | null>(null)
  const s = SENTIERS.find((x) => x.id === id)
  if (!s) {
    return (
      <Ecran titre="Sentier introuvable" retour={ROUTES.admin}>
        <Message type="info" titre="Ce sentier n'est pas dans le référentiel" />
      </Ecran>
    )
  }
  const etat = etatAdministre(s, forcages)
  const forcage = forcageEnCours(id, forcages)
  const historique = forcages.filter((f) => f.sentierId === id).toSorted((a, b) => b.date.getTime() - a.date.getTime())

  return (
    <Ecran titre={`Sentier ${s.id}`} retour={ROUTES.admin}>
      <p className="titre-section">{s.nom}</p>
      <p className="discret">Panel pilote : {s.panel ? 'oui' : 'non'} · cotation : {s.cotation}</p>
      <Bloc titre="État effectif">
        <BadgeEtat etat={etat.etat} libelle={libelleForce(etat.forcage ?? etat.saisie)} />
        <span className="discret">{etat.origine}</span>
        {forcage && <p>{finAlerte(forcage)}. Motif : {forcage.motif}</p>}
        {s.source ? (
          <p>
            Dernier état reçu : {ETATS[s.source.etat].toLowerCase()} ({s.source.nom}, {dateHeure(s.source.date)})
            {s.source.indisponible && '. Source indisponible depuis.'}
          </p>
        ) : (
          <p>Aucune source automatique.</p>
        )}
        <Bouton onClick={() => setPanneau('forcer')}>
          {!s.source ? "Saisir l'état" : forcage ? 'Modifier le forçage' : "Forcer l'état"}
        </Bouton>
        {forcage && <Bouton variante="danger" onClick={() => setPanneau('retirer')}>Retirer le forçage</Bouton>}
      </Bloc>

      <Bloc titre="Alertes en cours">
        {alertesDe(id, ctx).map((a) => (
          <Link key={a.id} href={lienAlerte(a.id)} className="lien">{a.titre} · {finAlerte(a)}</Link>
        ))}
        {alertesDe(id, ctx).length === 0 && <p>Aucune alerte en cours.</p>}
        <LienBouton variante="secondaire" href={`${lienAlerte('nouvelle')}?cible=${id}`}>
          <Plus size={20} aria-hidden /> Nouvelle alerte
        </LienBouton>
      </Bloc>

      <Bloc titre={s.source ? 'Historique des forçages' : 'Historique des saisies'}>
        {historique.length === 0 && <p>Aucune entrée.</p>}
        {historique.map((f) => (
          <div key={f.id}>
            <p className="discret">{dateHeure(f.date)} · {f.auteur}</p>
            <p>{ETATS[f.etat]}{f.type === 'forcage' && ` · ${finAlerte(f).toLowerCase()}`}</p>
            {f.motif && <p>« {f.motif} »</p>}
            {f.retireLe && <p>Retiré le {dateHeure(f.retireLe)}</p>}
          </div>
        ))}
      </Bloc>

      {panneau === 'forcer' && <PanneauEtat s={s} actuel={forcage} onFermer={() => setPanneau(null)} />}
      {panneau === 'retirer' && forcage && (
        <Modale titre="Retirer le forçage ?" onFermer={() => setPanneau(null)}>
          <p>L'état reçu de la source s'appliquera de nouveau. Le forçage reste dans l'historique.</p>
          <div className="deux-colonnes">
            <Bouton variante="secondaire" onClick={() => setPanneau(null)}>Annuler</Bouton>
            <Bouton
              variante="danger"
              onClick={() => {
                maj({ forcages: forcages.map((f) => (f.id === forcage.id ? { ...f, retireLe: maintenant() } : f)) })
                setPanneau(null)
              }}
            >
              Retirer
            </Bouton>
          </div>
        </Modale>
      )}
    </Ecran>
  )
}

/** Forçage (motif et durée obligatoires, R-08) ou saisie manuelle pour un sentier sans source. */
function PanneauEtat({ s, actuel, onFermer }: { s: Sentier; actuel?: Forcage; onFermer: () => void }) {
  const { compte, forcages, maj } = useApp()
  const saisie = !s.source
  const [etat, setEtat] = useState<EtatSource | null>(actuel?.etat ?? null)
  const [motif, setMotif] = useState(actuel?.motif ?? '')
  const [duree, setDuree] = useState<Duree>(dureeInitiale(actuel))
  const [erreurs, setErreurs] = useState<{ etat?: string | null; motif?: string | null; duree?: string | null }>({})

  function enregistrer() {
    const trouvees = {
      etat: etat ? null : 'Choisissez un état.',
      motif: saisie || motif.trim() ? null : 'Indiquez un motif.',
      duree: saisie ? null : controlerDuree(duree),
    }
    setErreurs(trouvees)
    if (Object.values(trouvees).some(Boolean) || !etat || !compte) return focaliserErreur()
    const nouveau: Forcage = {
      id: nouvelId(), type: saisie ? 'saisie' : 'forcage', sentierId: s.id, etat,
      jusquau: saisie ? null : finDuree(duree), motif: motif.trim(), auteur: compte.email, date: maintenant(),
    }
    // Modifier crée une entrée et clôt la précédente : l'historique garde les deux.
    const precedents = forcages.map((f) => (f.id === actuel?.id ? { ...f, retireLe: maintenant() } : f))
    maj({ forcages: [nouveau, ...precedents] })
    onFermer()
  }

  return (
    <Modale titre={`${saisie ? "Saisir l'état" : "Forcer l'état"} de ${s.id}`} onFermer={onFermer}>
      <p className="discret">
        {s.source
          ? `État reçu : ${ETATS[s.source.etat].toLowerCase()} (${s.source.nom}, ${dateHeure(s.source.date)})`
          : 'Aucune source automatique'}
      </p>
      <div className="pile serre" role="radiogroup" aria-label="État">
        <span className="legende">{saisie ? 'État' : 'Nouvel état'}</span>
        <Choix type="radio" nom="etat" coche={etat === 'ouvert'} onChange={() => setEtat('ouvert')}>Ouvert</Choix>
        <Choix type="radio" nom="etat" coche={etat === 'ferme'} onChange={() => setEtat('ferme')}>Fermé</Choix>
        {erreurs.etat && <Erreur>{erreurs.etat}</Erreur>}
      </div>
      {!saisie && <ChampDuree valeur={duree} erreur={erreurs.duree} onChange={setDuree} />}
      <Champ libelle={saisie ? 'Commentaire (facultatif)' : 'Motif'} value={motif} erreur={erreurs.motif} onChange={setMotif} />
      {!saisie && (
        <Message type="info" titre="Règles de sécurité">
          Un forçage « ouvert » ne lève pas une désactivation par une règle de sécurité.
        </Message>
      )}
      <div className="deux-colonnes">
        <Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton>
        <Bouton onClick={enregistrer}>Enregistrer</Bouton>
      </div>
    </Modale>
  )
}

/* ---------- Alertes ---------- */

/** ECR-ADM-04, liste */
export function AdminAlertes() {
  const { alertes } = useApp()
  const [vue, setVue] = useState<'en-cours' | 'terminees'>('en-cours')
  const [cible, setCible] = useState<'toutes' | 'sentiers' | 'spots'>('toutes')
  const liste = alertes
    .filter((a) => alerteEnCours(a) === (vue === 'en-cours'))
    .filter((a) => cible === 'toutes' || a.cibles.some((id) => Boolean(trouverSpot(id)) === (cible === 'spots')))

  return (
    <Espace onglet="alertes">
      <h2>Alertes</h2>
      <LienBouton href={lienAlerte('nouvelle')}><Plus size={20} aria-hidden /> Créer une alerte</LienBouton>
      <Segmente
        libelle="Période"
        valeur={vue}
        onChange={setVue}
        options={[{ valeur: 'en-cours', libelle: 'En cours' }, { valeur: 'terminees', libelle: 'Terminées' }]}
      />
      <Filtres
        libelle="Rattachement"
        valeur={cible}
        onChange={setCible}
        options={[
          { valeur: 'toutes', libelle: 'Toutes' },
          { valeur: 'sentiers', libelle: 'Sentiers' },
          { valeur: 'spots', libelle: 'Spots (littoral)' },
        ]}
      />
      {liste.length === 0 && (
        <Message type="info" titre={vue === 'en-cours' ? 'Aucune alerte en cours' : 'Aucune alerte terminée'} />
      )}
      <div className="admin-liste">
        {liste.map((a) => (
          <Bloc key={a.id} className="ligne">
            <h3>{a.titre}</h3>
            <span>{a.cibles.map(nomCible).join(', ')}</span>
            <span className="discret">{a.retireeLe ? `Retirée le ${dateHeure(a.retireeLe)}` : finAlerte(a)}</span>
            {vue === 'en-cours' && (
              <Link href={lienAlerte(a.id)} className="lien">Modifier<span className="lecture"> : {a.titre}</span></Link>
            )}
          </Bloc>
        ))}
      </div>
    </Espace>
  )
}

const MODELES: Record<ModeleAlerte, { libelle: string; titre: string }> = {
  libre: { libelle: 'Libre', titre: '' },
  reserve: { libelle: 'Réserve marine', titre: 'Réserve naturelle marine' },
  requin: { libelle: 'Risque requin', titre: 'Risque requin' },
}

/** ECR-ADM-04, création, modification et retrait */
export function AdminAlerte({ id }: { id: string }) {
  const { alertes, maj } = useApp()
  const [, naviguer] = useLocation()
  const cibleInitiale = new URLSearchParams(useSearch()).get('cible')
  const existante = alertes.find((a) => a.id === id && alerteEnCours(a))

  const [modele, setModele] = useState<ModeleAlerte>(existante?.modele ?? 'libre')
  const [titre, setTitre] = useState(existante?.titre ?? '')
  // Pour un modèle du littoral, l'invitation est ajoutée à l'enregistrement : elle ne peut pas être retirée.
  const [texte, setTexte] = useState(existante?.texte.replace(INVITATION_REGLEMENTATION, '').trim() ?? '')
  const [cibles, setCibles] = useState<string[]>(existante?.cibles ?? (cibleInitiale ? [cibleInitiale] : []))
  const [duree, setDuree] = useState<Duree>(dureeInitiale(existante))
  const [erreurs, setErreurs] = useState<{ titre?: string | null; texte?: string | null; cibles?: string | null; duree?: string | null }>({})
  const [panneau, setPanneau] = useState<'cibles' | 'retrait' | null>(null)

  if (id !== 'nouvelle' && !existante) {
    return (
      <Ecran titre="Alerte introuvable" retour={ROUTES.adminAlertes}>
        <Message type="info" titre="Cette alerte n'est plus en cours" />
      </Ecran>
    )
  }

  const littoral = modele !== 'libre'
  const texteFinal = [littoral ? INVITATION_REGLEMENTATION : '', texte.trim()].filter(Boolean).join(' ')

  function retirerCible(cible: string) {
    if (cibles.length === 1 && existante) {
      return setErreurs({ ...erreurs, cibles: 'Une alerte garde au moins un sentier ou un spot. Ajoutez-en un autre, ou retirez l’alerte.' })
    }
    setCibles(cibles.filter((c) => c !== cible))
  }

  function enregistrer() {
    const trouvees = {
      titre: titre.trim() ? null : 'Indiquez un titre.',
      texte: texteFinal ? null : 'Indiquez un texte.',
      cibles: cibles.length > 0 ? null : 'Ajoutez au moins un sentier ou un spot.',
      duree: controlerDuree(duree),
    }
    setErreurs(trouvees)
    if (Object.values(trouvees).some(Boolean)) return focaliserErreur()
    const alerte: Alerte = {
      id: existante?.id ?? nouvelId(), modele, titre: titre.trim(), texte: texteFinal, cibles, jusquau: finDuree(duree),
    }
    maj({ alertes: existante ? alertes.map((a) => (a.id === alerte.id ? alerte : a)) : [alerte, ...alertes] })
    naviguer(ROUTES.adminAlertes)
  }

  return (
    <Ecran
      titre={existante ? "Modifier l'alerte" : 'Nouvelle alerte'}
      retour={ROUTES.adminAlertes}
      pied={
        <>
          <Bouton onClick={enregistrer}>Enregistrer</Bouton>
          {existante && <Bouton variante="danger" onClick={() => setPanneau('retrait')}>Retirer l'alerte</Bouton>}
        </>
      }
    >
      <Selection
        libelle="Modèle"
        valeur={modele}
        options={Object.entries(MODELES).map(([valeur, m]) => ({ valeur, libelle: m.libelle }))}
        onChange={(v) => {
          const choisi = v as ModeleAlerte
          setModele(choisi)
          if (MODELES[choisi].titre) setTitre(MODELES[choisi].titre)
        }}
      />
      <Champ libelle="Titre" value={titre} erreur={erreurs.titre} onChange={setTitre} />
      <Champ
        libelle={littoral ? 'Texte complémentaire (facultatif)' : 'Texte'}
        value={texte}
        erreur={erreurs.texte}
        onChange={setTexte}
      />
      {littoral && <Message type="info" titre="Invitation obligatoire">{INVITATION_REGLEMENTATION}</Message>}

      <div className="pile serre">
        <span className="legende">Rattachée à</span>
        {cibles.map((cible) => (
          <div className="choix entre" key={cible}>
            {nomCible(cible)}
            <BoutonIcone icone={X} libelle={`Détacher ${nomCible(cible)}`} onClick={() => retirerCible(cible)} />
          </div>
        ))}
        <BoutonTexte onClick={() => setPanneau('cibles')}>Ajouter un sentier ou un spot</BoutonTexte>
        {erreurs.cibles && <Erreur>{erreurs.cibles}</Erreur>}
      </div>
      <ChampDuree valeur={duree} erreur={erreurs.duree} onChange={setDuree} />

      <p className="legende">Aperçu pour l'utilisateur</p>
      <Message type="avertissement" titre={titre || 'Titre'}>{texteFinal || 'Texte'}</Message>
      <p className="aide">Une alerte ne ferme pas un sentier et ne retire pas un spot.</p>

      {panneau === 'cibles' && (
        <PanneauCibles
          initiales={cibles}
          onFermer={() => setPanneau(null)}
          onValider={(choisies) => {
            setCibles(choisies)
            setErreurs({ ...erreurs, cibles: null })
            setPanneau(null)
          }}
        />
      )}
      {panneau === 'retrait' && existante && (
        <Modale titre="Retirer l'alerte ?" onFermer={() => setPanneau(null)}>
          <p>Elle ne sera plus affichée aux utilisateurs. Elle restera visible dans « Terminées ».</p>
          <div className="deux-colonnes">
            <Bouton variante="secondaire" onClick={() => setPanneau(null)}>Annuler</Bouton>
            <Bouton
              variante="danger"
              onClick={() => {
                maj({ alertes: alertes.map((a) => (a.id === existante.id ? { ...a, retireeLe: maintenant() } : a)) })
                naviguer(ROUTES.adminAlertes)
              }}
            >
              Retirer
            </Bouton>
          </div>
        </Modale>
      )}
    </Ecran>
  )
}

/** Choix un par un : ni zone dessinée ni sélection groupée. */
function PanneauCibles({ initiales, onFermer, onValider }: {
  initiales: string[]; onFermer: () => void; onValider: (cibles: string[]) => void
}) {
  const [recherche, setRecherche] = useState('')
  const [choisies, setChoisies] = useState(initiales)
  const options = [
    ...SPOTS.map((s) => ({ id: s.id, libelle: `${s.nom} (spot, ${s.commune})` })),
    ...SENTIERS.map((s) => ({ id: s.id, libelle: `Sentier ${s.id}, ${s.nom}` })),
  ].filter((o) => o.libelle.toLowerCase().includes(recherche.trim().toLowerCase()))
  return (
    <Modale titre="Ajouter un rattachement" onFermer={onFermer}>
      <Champ libelle="Nom du sentier ou du spot" type="search" value={recherche} onChange={setRecherche} />
      {options.length === 0 && <p>Aucun résultat.</p>}
      <div className="pile serre">
        {options.map((o) => (
          <Choix
            key={o.id}
            type="checkbox"
            coche={choisies.includes(o.id)}
            onChange={(coche) => setChoisies(coche ? [...choisies, o.id] : choisies.filter((c) => c !== o.id))}
          >
            {o.libelle}
          </Choix>
        ))}
      </div>
      <Bouton disabled={choisies.length === 0} onClick={() => onValider(choisies)}>Valider la sélection</Bouton>
    </Modale>
  )
}
