import { useEffect, useState } from 'react'
import { Link, useLocation, useSearch } from 'wouter'
import { Carte } from '../components/carte/Carte.tsx'
import { reperesTrajet, tracesTrajet } from '../components/carte/reperesTrajet.ts'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Previsions } from '../components/Previsions.tsx'
import {
  BadgeEtat, Bloc, Bouton, BoutonTexte, Choix, LienBouton, Message, Modale, Repliable, Segmente, TitreVerdict,
} from '../components/ui/index.tsx'
import { AVERTISSEMENT_EAU, lienTrajet, PARAMS, ROUTES, ZONES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { useTrajets } from '../context/useTrajets.ts'
import { dateCourte, dateHeure, enDuree, enHeure, maintenant, nombre } from '../lib/temps.ts'
import {
  alertesDe, confirmationRequise, dateDonneeZone, etatEffectif, etatsDuTrajet, expliquer, finAlerte, nomTrajet,
  type Conseil, type Passage, type Trajet,
} from '../lib/trail.ts'
import { DATE_POINTS_EAU, sentier } from '../mocks/trail.ts'
import { DATE_VIGILANCE } from '../mocks/meteo.ts'
import type { Sentier, ZoneId } from '../types/index.ts'

/** Position de défilement à retrouver en revenant de la carte plein écran. */
let defilementMemorise = 0

export function SansRecherche() {
  return (
    <Ecran titre="Itinéraire" retour={ROUTES.trail} pied={<LienBouton href={ROUTES.trail}>Préparer une sortie</LienBouton>}>
      <Message type="info" titre="Aucun itinéraire en cours">Lancez d'abord une recherche.</Message>
    </Ecran>
  )
}

export function MessageVigilance() {
  const { vigilance } = useApp()
  if (!vigilance) return null
  return (
    <Message type="danger" titre="Vigilance officielle majeure" annonce>
      Sur le secteur. Aucune sortie n'est jugée favorable. Information du {dateHeure(DATE_VIGILANCE)}.
    </Message>
  )
}

/** ECR-TRAIL-03 */
export function TrailItineraire() {
  const trajets = useTrajets()
  const { maj } = useApp()
  const [, naviguer] = useLocation()
  const conseilleDemande = new URLSearchParams(useSearch()).get('trajet') === 'conseille'
  const [fiche, setFiche] = useState<string | null>(null)
  const [ajuster, setAjuster] = useState(false)
  const [confirmer, setConfirmer] = useState(false)

  useEffect(() => {
    window.scrollTo(0, window.history.state?.retourCarte ? defilementMemorise : 0)
  }, [])

  if (!trajets) return <SansRecherche />
  const { criteres, choisi, conseil } = trajets
  const conseille = conseilleDemande && conseil.statut === 'trouve'
  const trajet = conseille ? conseil.trajet : choisi
  const modifier = criteres.demande ? ROUTES.trailSuggestion : `${ROUTES.trailRecherche}?modifier`
  const allerRetour = criteres.type === 'aller-retour'
  const afficher = (c: boolean) => naviguer(lienTrajet(ROUTES.trailItineraire, c), { replace: true })

  function valider() {
    maj({
      traceValide: {
        trajet: conseille ? 'conseille' : 'choisi',
        itineraireId: trajet.itineraire.id,
        etats: etatsDuTrajet(trajet),
        prepareLe: maintenant(),
      },
    })
    naviguer(ROUTES.trailExport)
  }

  return (
    <Ecran
      titre={nomTrajet(trajet)}
      retour={modifier}
      pied={
        <Bouton onClick={() => (confirmationRequise(trajet) ? setConfirmer(true) : valider())}>Valider ce tracé</Bouton>
      }
    >
      <p className="discret">
        Aujourd'hui · départ {criteres.heureDepart} · {allerRetour ? 'aller-retour' : 'aller simple'}
        {criteres.demande && ` · demandé : ${criteres.demande}`}
      </p>
      {conseil.statut === 'trouve' && (
        <Segmente
          libelle="Trajet affiché"
          valeur={conseille ? 'conseille' : 'choisi'}
          onChange={(v) => afficher(v === 'conseille')}
          options={[{ valeur: 'choisi', libelle: 'Choisi' }, { valeur: 'conseille', libelle: 'Conseillé' }]}
        />
      )}
      <Link href={modifier} className="lien">Modifier mes critères</Link>

      <MessageVigilance />
      {conseille && <AvertissementConseil trajet={trajet} />}
      <BlocVerdict trajet={trajet} conseil={conseille ? conseil : null} />

      {/* La clé recadre la carte quand le trajet affiché change. */}
      <Carte key={trajet.sentiers.map((s) => s.id).join()} fixe traces={tracesTrajet(trajet)} reperes={reperesTrajet(trajet)} />
      <Bouton
        variante="secondaire"
        onClick={() => {
          defilementMemorise = window.scrollY
          naviguer(lienTrajet(ROUTES.trailCarte, conseille))
        }}
      >
        Voir la carte en plein écran
      </Bouton>

      <Resume trajet={trajet} onAjuster={conseille ? undefined : () => setAjuster(true)} />

      <p className="titre-section">Sentiers</p>
      <Repliable titre="Aller" ouvert>
        {trajet.passages.filter((p) => p.sens === 'aller').map((p) => (
          <BlocPassage key={p.sentier.id} passage={p} onFiche={setFiche} />
        ))}
      </Repliable>
      {allerRetour && (
        <Repliable titre={`Retour, de ${enHeure(trajet.passages[trajet.sentiers.length].debut)} à ${enHeure(trajet.arrivee)}`}>
          {trajet.passages.filter((p) => p.sens === 'retour').map((p) => (
            <BlocPassage key={p.sentier.id} passage={p} onFiche={setFiche} />
          ))}
        </Repliable>
      )}

      {!conseille && <BlocConseil conseil={conseil} onVoir={() => {
        afficher(true)
        window.scrollTo(0, 0)
      }} />}
      <AEmporter trajet={trajet} />
      <PointsEau trajet={trajet} />
      <Previsions
        zones={[...new Set(trajet.sentiers.map((s) => s.zone))]}
        concerne={(zone: ZoneId) =>
          `Sentiers concernés : ${trajet.sentiers.filter((s) => s.zone === zone).map((s) => s.id).join(', ')}`}
      />

      {fiche && <FicheSentier s={sentier(fiche)} onFermer={() => setFiche(null)} />}
      {ajuster && <PanneauAjuster onFermer={() => setAjuster(false)} />}
      {confirmer && (
        <Modale titre="Valider ce tracé ?" onFermer={() => setConfirmer(false)}>
          <MessageVigilance />
          <p className="legende">Verdict</p>
          <TitreVerdict verdict={trajet.verdict} />
          <ul>
            {trajet.criteres.map((c) => <li key={c.texte}>{c.texte}</li>)}
            {trajet.alertes.map((a) => <li key={a.id}>Alerte : {a.titre}</li>)}
          </ul>
          <strong>Vous partez sous votre responsabilité.</strong>
          <div className="deux-colonnes">
            <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>Annuler</Bouton>
            <Bouton variante="danger" onClick={valider}>Je confirme</Bouton>
          </div>
        </Modale>
      )}
    </Ecran>
  )
}

/** Conseillé en dernier recours, toujours avec cet avertissement (SPEC-TRAIL-07 AC-14). */
function AvertissementConseil({ trajet }: { trajet: Trajet }) {
  if (trajet.verdict !== 'a-risque') return null
  return (
    <Message type="danger" titre="Trajet conseillé à risque">
      Aucun trajet favorable ou défavorable n'est disponible. Celui-ci est proposé en dernier recours.
    </Message>
  )
}

function BlocVerdict({ trajet, conseil }: { trajet: Trajet; conseil: Extract<Conseil, { statut: 'trouve' }> | null }) {
  return (
    <Bloc>
      <span className="legende">Verdict</span>
      <TitreVerdict verdict={trajet.verdict} />
      {trajet.incomplet && <span className="badge inconnu">Verdict incomplet</span>}
      {trajet.indicatif && <span className="badge">Indicatif, sentier non calibré</span>}
      {trajet.criteres.length > 0
        ? <ul>{trajet.criteres.map((c) => <li key={c.texte}>{c.texte}</li>)}</ul>
        : <p>Aucun critère ne pose problème aux heures de passage.</p>}
      <Repliable titre="Pourquoi ce verdict ?"><p>{expliquer(trajet, conseil?.evites)}</p></Repliable>
    </Bloc>
  )
}

function Resume({ trajet, onAjuster }: { trajet: Trajet; onAjuster?: () => void }) {
  const { profil } = useApp()
  return (
    <Bloc titre={`${nombre(trajet.km, 1)} km · ${nombre(trajet.dplus)} m de dénivelé positif`}>
      <p>Environ {enDuree(trajet.duree)} · arrivée estimée à {enHeure(trajet.arrivee)}</p>
      <strong>Difficulté : {trajet.cotation}</strong>
      <span className="discret">Déduite de la cotation officielle la plus élevée des sentiers.</span>
      {trajet.apresCoucher && (
        <Message type="avertissement" titre="Arrivée après le coucher du soleil">
          Coucher du soleil vers {PARAMS.coucherSoleil}.
        </Message>
      )}
      {profil.vma === null && (
        <Message type="avertissement" titre="Valeur par défaut utilisée">
          VMA non renseignée : l'allure par défaut est utilisée.
        </Message>
      )}
      {onAjuster && <Bouton variante="secondaire" onClick={onAjuster}>Ajuster le trajet</Bouton>}
    </Bloc>
  )
}

/** Messages liés à l'état : motif d'une désactivation ou invitation à vérifier. */
function AvisEtat({ s, passage }: { s: Sentier; passage?: Passage }) {
  const { ctx } = useApp()
  const { etat, regleNonEvaluable, forcage } = etatEffectif(s, ctx)
  return (
    <>
      {etat === 'desactive' && s.regle && (
        <Message type="danger" titre={`Règle « ${s.regle.nom} » déclenchée`}>
          Motif : {s.regle.motif}{passage && `, passage à ${enHeure(passage.debut)} (${passage.sens})`}.
          Donnée du {dateHeure(dateDonneeZone(s.zone, ctx))}.
        </Message>
      )}
      {etat === 'ferme' && forcage && (
        <Message type="danger" titre="Fermé par l'administrateur">{forcage.motif}</Message>
      )}
      {etat === 'inconnu' && (
        <Message type="avertissement" titre={`État inconnu, secteur ${s.secteur}`}>
          Vérifiez l'état du sentier {s.id} avant de partir.
        </Message>
      )}
      {regleNonEvaluable && s.regle && (
        <Message type="avertissement" titre={`Règle « ${s.regle.nom} » non évaluable`}>
          Donnée indisponible pour la zone {ZONES[s.zone]}. Vérifiez le sentier {s.id} avant de partir.
        </Message>
      )}
    </>
  )
}

function AlertesEnCours({ cible }: { cible: string }) {
  const { ctx } = useApp()
  return alertesDe(cible, ctx).map((a) => (
    <Message key={a.id} type="avertissement" titre={a.titre}>{a.texte} {finAlerte(a)}.</Message>
  ))
}

function BlocPassage({ passage, onFiche }: { passage: Passage; onFiche: (id: string) => void }) {
  const { ctx } = useApp()
  const { sentier: s, etat, previsions } = passage
  return (
    <Bloc>
      <h3>{s.id} · {s.nom}</h3>
      <BadgeEtat etat={etat.etat} />
      <span className="discret">{etat.origine}</span>
      <span className="discret">Cotation : {s.cotation}{!s.panel && ' · indicatif, sentier non calibré'}</span>
      <AvisEtat s={s} passage={passage} />
      <AlertesEnCours cible={s.id} />
      <strong>Passage de {enHeure(passage.debut)} à {enHeure(passage.fin)}</strong>
      {previsions ? (
        <>
          <ul>
            {previsions.map((h) => (
              <li key={h.heure}>{h.heure} h : {h.temperature} °C, vent {h.vent} km/h, {h.pluie} mm</li>
            ))}
          </ul>
          <span className="discret">Zone {ZONES[s.zone]} · prévision du {dateHeure(dateDonneeZone(s.zone, ctx))}</span>
        </>
      ) : (
        <Message type="avertissement" titre={`Prévision indisponible, zone ${ZONES[s.zone]}`}>
          Sentier {s.id}. Dernière mise à jour : {dateHeure(dateDonneeZone(s.zone, ctx))}. Aucune valeur n'est estimée.
        </Message>
      )}
      <BoutonTexte onClick={() => onFiche(s.id)}>Voir la fiche du sentier {s.id}</BoutonTexte>
    </Bloc>
  )
}

/** Tiroir « Fiche sentier » : tient lieu de page de sentier (SPEC-TRAIL-08). */
export function FicheSentier({ s, onFermer }: { s: Sentier; onFermer: () => void }) {
  const { ctx } = useApp()
  const etat = etatEffectif(s, ctx)
  const regle = !s.panel
    ? 'Aucune : sentier non calibré.'
    : !s.regle
      ? 'Aucune règle propre à ce sentier.'
      : `« ${s.regle.nom} » : ${etat.regleNonEvaluable ? 'non évaluable' : s.regle.declenchee ? 'déclenchée' : 'non déclenchée'}.`
  return (
    <Modale tiroir titre={`Fiche sentier ${s.id}`} onFermer={onFermer}>
      <p className="titre-section">{s.nom}</p>
      <BadgeEtat etat={etat.etat} />
      <span className="discret">{etat.origine}</span>
      <AvisEtat s={s} />
      <AlertesEnCours cible={s.id} />
      <Bloc>
        <p><strong>Secteur :</strong> {s.secteur}</p>
        <p><strong>Cotation officielle :</strong> {s.cotation}</p>
        <p><strong>Longueur :</strong> {nombre(s.km, 1)} km</p>
        <p><strong>Règle de sécurité :</strong> {regle}</p>
      </Bloc>
    </Modale>
  )
}

function BlocConseil({ conseil, onVoir }: { conseil: Conseil; onVoir: () => void }) {
  if (conseil.statut === 'sans-objet') return null
  if (conseil.statut !== 'trouve') {
    const titre = conseil.statut === 'aucun'
      ? 'Aucun trajet conseillé disponible'
      : 'Trajet conseillé non disponible pour ce parcours'
    return <Message type="info" titre={titre} />
  }
  return (
    <Bloc titre="Trajet conseillé">
      <strong>{nomTrajet(conseil.trajet)}</strong>
      <TitreVerdict verdict={conseil.trajet.verdict} />
      <AvertissementConseil trajet={conseil.trajet} />
      <p>
        {nombre(conseil.trajet.km, 1)} km · {nombre(conseil.trajet.dplus)} m de dénivelé positif.
        Ce trajet évite {conseil.evites.map((s) => s.id).join(', ')}. Même heure de départ.
      </p>
      <Bouton onClick={onVoir}>Voir le trajet conseillé</Bouton>
    </Bloc>
  )
}

function AEmporter({ trajet }: { trajet: Trajet }) {
  const { profil } = useApp()
  const defauts = [profil.poids === null && 'poids', profil.vma === null && 'VMA'].filter(Boolean)
  return (
    <Bloc titre="À emporter">
      <p>
        Eau : {trajet.eau === null
          ? "quantité non calculable, une prévision de température manque"
          : `${trajet.eau.toLocaleString('fr-FR')} L`}
      </p>
      <p>Nourriture : {nombre(trajet.kcal)} kcal</p>
      {trajet.equipement.length > 0 && <ul>{trajet.equipement.map((e) => <li key={e}>{e}</li>)}</ul>}
      {trajet.eau === null && <p className="discret">La liste d'équipement tient compte des seules prévisions disponibles.</p>}
      {defauts.length > 0 && (
        <Message type="avertissement" titre="Valeur par défaut utilisée">
          Non renseigné : {defauts.join(', ')}. Les quantités ne sont pas personnalisées.
        </Message>
      )}
    </Bloc>
  )
}

function PointsEau({ trajet }: { trajet: Trajet }) {
  return (
    <Bloc titre="Points d'eau, à titre indicatif">
      <Message type="avertissement" titre={AVERTISSEMENT_EAU} />
      {trajet.pointsEau.length === 0 && <p>Aucun point d'eau connu sur ce tracé.</p>}
      {trajet.pointsEau.map((p) => <p key={p.nom}>{p.nom}, km {nombre(p.km, 1)}</p>)}
      <span className="discret">Source du {dateCourte(DATE_POINTS_EAU)}</span>
    </Bloc>
  )
}

/** Forme non définie par SPEC-TRAIL-02 : ici, remplacer un sentier par sa variante. */
function PanneauAjuster({ onFermer }: { onFermer: () => void }) {
  const { choisirTrajet } = useApp()
  const trajets = useTrajets()
  const [remplacements, setRemplacements] = useState(trajets?.criteres.remplacements ?? {})
  if (!trajets) return null
  const variantes = Object.entries(trajets.choisi.itineraire.variantes ?? {})
  return (
    <Modale titre="Ajuster le trajet" onFermer={onFermer}>
      {variantes.length === 0 && <p>Aucun autre sentier officiel ne peut remplacer une partie de ce trajet.</p>}
      {variantes.map(([origine, variante]) => (
        <div className="pile serre" role="radiogroup" aria-label={`Sentier ${origine}`} key={origine}>
          {[origine, variante].map((id) => (
            <Choix
              key={id}
              type="radio"
              nom={origine}
              coche={(remplacements[origine] ?? origine) === id}
              onChange={() => setRemplacements({ ...remplacements, [origine]: id })}
            >
              {id} · {sentier(id).nom} ({nombre(sentier(id).km, 1)} km, {sentier(id).cotation})
            </Choix>
          ))}
        </div>
      ))}
      {variantes.length > 0 && (
        <>
          <p className="aide">Tout est recalculé : état, heures, météo, verdict, trajet conseillé et quantités.</p>
          <Bouton
            onClick={() => {
              choisirTrajet({ ...trajets.criteres, remplacements })
              onFermer()
            }}
          >
            Appliquer
          </Bouton>
        </>
      )}
    </Modale>
  )
}
