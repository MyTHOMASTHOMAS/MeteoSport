import { useState } from 'react'
import { useLocation } from 'wouter'
import { Classement } from '../components/Classement.tsx'
import { FormulaireForme } from '../components/FormulaireForme.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import {
  Bloc, Bouton, BoutonTexte, ChampMotDePasse, Choix, LigneMenu, Message, Modale,
} from '../components/ui/index.tsx'
import { MESSAGE_CONNEXION, PARAMS, PLAGES, ROUTES, SPORTS } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'
import { controlerMotDePasse, focaliserErreur, telecharger } from '../lib/saisie.ts'
import { dateCourte, dateIso, maintenant, nombre } from '../lib/temps.ts'
import { palier } from '../lib/trail.ts'
import type { Compte, DonneeForme, Sport } from '../types/index.ts'

type Panneau = 'forme' | 'retrait' | 'accord' | 'classement' | 'mot-de-passe' | 'export' | 'suppression'

/** Le mot de passe n'est jamais exporté ; une donnée absente est marquée comme telle. */
function exporter(compte: Compte) {
  const forme = Object.fromEntries(
    Object.entries(compte.forme).map(([donnee, valeur]) => [donnee, valeur ?? 'non renseigné']),
  )
  const contenu = {
    identifiant: compte.email,
    attestation15ansOuPlus: true,
    consentementDonneesDeForme: {
      accorde: compte.consentement.accorde,
      date: compte.consentement.date.toISOString(),
    },
    donneesDeForme: forme,
    classementDesSports: compte.classement.map((s) => SPORTS[s]),
  }
  telecharger(`meteosport_mes-donnees_${dateIso(maintenant())}.json`, JSON.stringify(contenu, null, 2), 'application/json')
}

/** ECR-CPT-05 */
export function MonCompte() {
  const { compte, majCompte, fermerSession } = useApp()
  const [, naviguer] = useLocation()
  const [panneau, setPanneau] = useState<Panneau | null>(null)
  const [avis, setAvis] = useState<string | null>(null)
  if (!compte) return null

  const fermer = () => setPanneau(null)
  const terminer = (texte: string) => {
    fermer()
    setAvis(texte)
  }
  const { accorde, date } = compte.consentement

  return (
    <Ecran titre="Compte">
      {avis && <Message type="succes" titre={avis} annonce />}
      <Bloc>
        <strong>{compte.email}</strong>
        <span className="discret">Identifiant non modifiable</span>
      </Bloc>

      <Bloc titre="Données de forme">
        {accorde ? (
          <>
            <dl className="donnees">
              {(Object.keys(PLAGES) as DonneeForme[]).map((d) => {
                const valeur = compte.forme[d]
                return (
                  <div key={d}>
                    <dt>{PLAGES[d].libelle}</dt>
                    <dd>{valeur === null ? 'Non renseigné' : `${valeur.toLocaleString('fr-FR')} ${PLAGES[d].unite}`}</dd>
                    <dd className="discret">{valeur === null ? 'Par défaut' : 'Saisie'}</dd>
                  </div>
                )
              })}
            </dl>
            <p>
              Niveau déduit{compte.forme.vma === null && ' de la VMA par défaut'} : {palier(compte.forme.vma).nom}
            </p>
            <Bouton variante="secondaire" onClick={() => setPanneau('forme')}>Modifier mes données</Bouton>
            <p className="discret">Consentement accordé le {dateCourte(date)}</p>
            <BoutonTexte onClick={() => setPanneau('retrait')}>Retirer mon consentement</BoutonTexte>
          </>
        ) : (
          <>
            <p>
              Les calculs utilisent des valeurs par défaut : VMA {nombre(PARAMS.vmaDefaut)} km/h, poids{' '}
              {nombre(PARAMS.poidsDefaut)} kg.
            </p>
            <p className="discret">Consentement refusé ou retiré le {dateCourte(date)}</p>
            <Bouton variante="secondaire" onClick={() => setPanneau('accord')}>Donner mon consentement</Bouton>
          </>
        )}
      </Bloc>

      <Bloc titre="Sports favoris">
        <p>1. {SPORTS[compte.classement[0]]} · 2. {SPORTS[compte.classement[1]]}</p>
        <BoutonTexte onClick={() => setPanneau('classement')}>Modifier le classement</BoutonTexte>
      </Bloc>

      {compte.admin && (
        <Bloc><LigneMenu href={ROUTES.admin}><strong>Administration</strong></LigneMenu></Bloc>
      )}

      <Bloc titre="Sécurité et documents">
        <LigneMenu onClick={() => setPanneau('mot-de-passe')}>Changer mon mot de passe</LigneMenu>
        <LigneMenu href="/documents/cgu">Conditions d'utilisation</LigneMenu>
        <LigneMenu href="/documents/confidentialite">Politique de confidentialité</LigneMenu>
      </Bloc>

      <Bloc titre="Mes données">
        <LigneMenu onClick={() => setPanneau('export')}>Télécharger mes données (JSON)</LigneMenu>
        {compte.admin
          ? <p className="discret">Ce compte administrateur ne peut pas être supprimé ici ; contactez l'équipe.</p>
          : <LigneMenu onClick={() => setPanneau('suppression')}>Supprimer mon compte</LigneMenu>}
      </Bloc>

      <Bloc><LigneMenu href={ROUTES.installer}>Installer l'application</LigneMenu></Bloc>

      <Bouton
        variante="secondaire"
        onClick={() => {
          fermerSession()
          naviguer(ROUTES.connexion)
        }}
      >
        Se déconnecter
      </Bouton>

      {panneau === 'forme' && (
        <Modale titre="Modifier mes données" onFermer={fermer}>
          <p>Videz un champ pour effacer la donnée. Votre consentement est conservé.</p>
          <FormulaireForme
            id="forme"
            forme={compte.forme}
            onEnregistrer={(forme) => {
              majCompte({ forme })
              terminer('Données de forme enregistrées')
            }}
          />
          <Bouton type="submit" form="forme">Enregistrer</Bouton>
        </Modale>
      )}
      {panneau === 'retrait' && (
        <Modale titre="Retirer votre consentement ?" onFermer={fermer}>
          <p>
            Votre âge, votre poids, votre taille et votre VMA seront effacés. Les calculs utiliseront les
            valeurs par défaut. Votre compte et votre classement sont conservés.
          </p>
          <div className="deux-colonnes">
            <Bouton variante="secondaire" onClick={fermer}>Annuler</Bouton>
            <Bouton
              variante="danger"
              onClick={() => {
                majCompte({
                  consentement: { accorde: false, date: maintenant() },
                  forme: { age: null, poids: null, taille: null, vma: null },
                })
                terminer('Consentement retiré, données de forme effacées')
              }}
            >
              Retirer
            </Bouton>
          </div>
        </Modale>
      )}
      {panneau === 'accord' && (
        <PanneauAccord
          onFermer={fermer}
          onAccord={() => {
            majCompte({ consentement: { accorde: true, date: maintenant() } })
            terminer('Consentement enregistré')
          }}
        />
      )}
      {panneau === 'classement' && (
        <PanneauClassement
          initial={compte.classement}
          onFermer={fermer}
          onEnregistrer={(classement) => {
            majCompte({ classement })
            terminer('Classement enregistré')
          }}
        />
      )}
      {panneau === 'mot-de-passe' && <PanneauMotDePasse onFermer={fermer} onSucces={() => terminer('Mot de passe modifié')} />}
      {panneau === 'export' && (
        <Modale titre="Télécharger mes données" onFermer={fermer}>
          <p>Le fichier JSON contient vos données de compte. Il ne contient jamais votre mot de passe.</p>
          <Bouton
            onClick={() => {
              exporter(compte)
              terminer('Fichier de vos données préparé')
            }}
          >
            Télécharger le fichier
          </Bouton>
        </Modale>
      )}
      {panneau === 'suppression' && <PanneauSuppression onFermer={fermer} onExporter={() => exporter(compte)} />}
    </Ecran>
  )
}

function PanneauAccord({ onFermer, onAccord }: { onFermer: () => void; onAccord: () => void }) {
  const [coche, setCoche] = useState(false)
  return (
    <Modale titre="Donner mon consentement" onFermer={onFermer}>
      <p>
        Votre âge, votre poids, votre taille et votre VMA servent à personnaliser le temps de parcours, l'eau
        et la nourriture. Vous pourrez retirer votre accord à tout moment.
      </p>
      <Choix type="checkbox" coche={coche} onChange={setCoche}>J'accepte que ces données soient enregistrées</Choix>
      <Bouton disabled={!coche} onClick={onAccord}>Enregistrer</Bouton>
    </Modale>
  )
}

function PanneauClassement({ initial, onFermer, onEnregistrer }: {
  initial: [Sport, Sport]; onFermer: () => void; onEnregistrer: (classement: [Sport, Sport]) => void
}) {
  const [classement, setClassement] = useState(initial)
  return (
    <Modale titre="Modifier le classement" onFermer={onFermer}>
      <Classement valeur={classement} onChange={setClassement} />
      <Bouton onClick={() => onEnregistrer(classement)}>Enregistrer</Bouton>
    </Modale>
  )
}

/** Les erreurs sur le mot de passe actuel comptent pour le blocage (SPEC-AUTH-11). */
function PanneauMotDePasse({ onFermer, onSucces }: { onFermer: () => void; onSucces: () => void }) {
  const { compte, verifier, majCompte } = useApp()
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [refus, setRefus] = useState(false)
  return (
    <Modale titre="Changer mon mot de passe" onFermer={onFermer}>
      <form
        className="pile"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const invalide = controlerMotDePasse(nouveau)
          setErreur(invalide)
          setRefus(false)
          if (invalide) return focaliserErreur()
          if (!compte || !verifier(compte.email, actuel)) {
            setActuel('')
            return setRefus(true)
          }
          majCompte({ motDePasse: nouveau })
          onSucces()
        }}
      >
        <ChampMotDePasse libelle="Mot de passe actuel" autoComplete="current-password" value={actuel} onChange={setActuel} />
        <ChampMotDePasse
          libelle="Nouveau mot de passe"
          autoComplete="new-password"
          value={nouveau}
          erreur={erreur}
          aide={`${PARAMS.longueurMotDePasse} caractères minimum`}
          onChange={setNouveau}
        />
        {refus && <Message type="info" titre="Modification impossible" annonce>{MESSAGE_CONNEXION}</Message>}
        <Bouton type="submit">Enregistrer</Bouton>
      </form>
    </Modale>
  )
}

function PanneauSuppression({ onFermer, onExporter }: { onFermer: () => void; onExporter: () => void }) {
  const { compte, verifier, supprimerCompte } = useApp()
  const [, naviguer] = useLocation()
  const [motDePasse, setMotDePasse] = useState('')
  const [refus, setRefus] = useState(false)
  return (
    <Modale titre="Supprimer définitivement votre compte ?" onFermer={onFermer}>
      <form
        className="pile"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!compte || !verifier(compte.email, motDePasse)) {
            setMotDePasse('')
            return setRefus(true)
          }
          supprimerCompte()
          naviguer(ROUTES.connexion)
        }}
      >
        <p>Toutes vos données seront effacées et vous serez déconnecté de tous vos appareils.</p>
        <BoutonTexte onClick={onExporter}>Télécharger mes données avant</BoutonTexte>
        <ChampMotDePasse libelle="Mot de passe" autoComplete="current-password" value={motDePasse} onChange={setMotDePasse} />
        {refus && <Message type="info" titre="Suppression impossible" annonce>{MESSAGE_CONNEXION}</Message>}
        <div className="deux-colonnes">
          <Bouton variante="secondaire" onClick={onFermer}>Annuler</Bouton>
          <Bouton type="submit" variante="danger">Supprimer</Bouton>
        </div>
      </form>
    </Modale>
  )
}
