import { useState } from 'react'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Message, Segmente } from '../components/ui/index.tsx'
import { dateLongue, jour } from '../lib/temps.ts'

export type Onglet = 'cgu' | 'confidentialite' | 'mentions'

const TITRES: Record<Onglet, string> = {
  cgu: "Conditions d'utilisation",
  confidentialite: 'Politique de confidentialité',
  mentions: 'Mentions légales',
}

const CGU: [string, string][] = [
  ['Objet', "L'application aide à choisir où et quand pratiquer le trail ou la pêche à La Réunion, pour le jour même."],
  ['Accès au service', "L'accès demande un compte. Il est réservé aux personnes de 15 ans ou plus, qui l'attestent à l'inscription."],
  ['Responsabilité', "Les informations sont indicatives. L'éditeur n'est pas responsable en cas d'accident : chacun reste responsable de sa décision de sortir, de son équipement et du respect des arrêtés en vigueur."],
  ['Réglementation', "Avant de pêcher, vérifiez la réglementation locale sur place. L'application ne trace aucune zone réglementée."],
]

const CONFIDENTIALITE: [string, string][] = [
  ['Données collectées', "Votre adresse électronique (identifiant), votre attestation d'âge, votre choix de consentement, le classement de vos sports et, si vous l'acceptez, votre âge, votre poids, votre taille et votre VMA. Aucune position n'est enregistrée."],
  ['Utilisation', "Les données de forme servent seulement à calculer le temps de parcours et les quantités d'eau et de nourriture."],
  ['Consentement et retrait', 'Vous pouvez refuser, ou retirer votre accord à tout moment depuis votre compte. Vos quatre données de forme sont alors effacées ; votre compte et votre classement sont conservés.'],
  ['Export', 'Vous pouvez télécharger vos données au format JSON depuis votre compte. Le mot de passe n’y figure jamais.'],
  ['Suppression', 'Vous pouvez supprimer votre compte. La suppression est immédiate et définitive.'],
  ['Durée de conservation', 'À préciser (point ouvert ZO-26).'],
  ['Qualification des données de forme', 'À préciser (point ouvert ZO-33). Un consentement explicite est demandé en attendant.'],
]

function Articles({ articles, prefixe }: { articles: [string, string][]; prefixe: string }) {
  return (
    <>
      <nav aria-label="Sommaire">
        <ol>
          {articles.map(([titre], i) => (
            <li key={titre}><a className="lien" href={`#${prefixe}-${i + 1}`}>{titre}</a></li>
          ))}
        </ol>
      </nav>
      {articles.map(([titre, texte], i) => (
        <section key={titre}>
          <h2 id={`${prefixe}-${i + 1}`}>{i + 1}. {titre}</h2>
          <p>{texte}</p>
        </section>
      ))}
    </>
  )
}

/** Contenu réutilisé en panneau pendant l'inscription, pour ne pas perdre la saisie. */
export function ContenuDocument({ initial }: { initial: Onglet }) {
  const [onglet, setOnglet] = useState<Onglet>(initial)
  return (
    <>
      <Segmente
        libelle="Document"
        valeur={onglet}
        onChange={setOnglet}
        options={[
          { valeur: 'cgu', libelle: 'CGU' },
          { valeur: 'confidentialite', libelle: 'Données' },
          { valeur: 'mentions', libelle: 'Mentions' },
        ]}
      />
      <article className="document pile">
        <p className="titre-section">{TITRES[onglet]}</p>
        {/* L'avertissement R-14 est toujours en tête des CGU. */}
        {onglet === 'cgu' && (
          <Message type="avertissement" titre="Aide à la décision indicative">
            Ne remplace pas les bulletins officiels.
          </Message>
        )}
        <Message type="info" titre="Modèle en attente de validation">
          Texte fourni par l'équipe, à faire valider par le client.
        </Message>
        {onglet !== 'mentions' && <p className="discret">Version du {dateLongue(jour(-4))}</p>}
        {onglet === 'cgu' && <Articles articles={CGU} prefixe="cgu" />}
        {onglet === 'confidentialite' && <Articles articles={CONFIDENTIALITE} prefixe="donnees" />}
        {onglet === 'mentions' && <p>Éditeur et hébergement : à fournir par le client.</p>}
      </article>
    </>
  )
}

/** ECR-PUB-03 */
export function Documents({ onglet }: { onglet: string }) {
  const initial: Onglet = onglet === 'confidentialite' || onglet === 'mentions' ? onglet : 'cgu'
  return (
    <Ecran titre="Documents" retour={() => window.history.back()}>
      <ContenuDocument key={initial} initial={initial} />
    </Ecran>
  )
}
