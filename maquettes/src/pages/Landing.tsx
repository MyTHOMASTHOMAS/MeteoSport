import { Fish, Mountain, Sun } from 'lucide-react'
import { Link } from 'wouter'
import { Marque } from '../components/layout/Ecran.tsx'
import { LienBouton, Message } from '../components/ui/index.tsx'
import { ROUTES } from '../constants/index.ts'

const ATOUTS = [
  { icone: Mountain, titre: 'Trail', texte: "Météo à l'heure de passage, état des sentiers, trajet conseillé et fichier GPX." },
  { icone: Fish, titre: 'Pêche', texte: 'Les spots aux meilleures conditions pour votre créneau, avec leurs alertes.' },
  { icone: Sun, titre: "Aujourd'hui", texte: 'Trail ou pêche ? Un score comparatif justifié pour décider.' },
]

/** ECR-PUB-01 (grand écran) et ECR-PUB-02 (mobile) : aucune donnée de l'application (R-16). */
export function Landing() {
  return (
    <div className="landing">
      <header className="contenu landing-entete">
        <Marque />
        <Link href={ROUTES.connexion} className="lien mobile-seul">Connexion</Link>
        <div className="large-seul">
          <LienBouton href={ROUTES.connexion} variante="secondaire">Se connecter</LienBouton>
          <LienBouton href={ROUTES.inscription}>Créer un compte</LienBouton>
        </div>
      </header>
      <main>
        <div className="contenu hero">
          <div>
            <h1>Trail ou pêche&nbsp;: décidez où et quand sortir</h1>
            <p>Selon la météo de chaque zone de La Réunion.</p>
            <div className="hero-actions">
              <LienBouton href={ROUTES.inscription}>Créer un compte</LienBouton>
              <Link href={ROUTES.connexion} className="lien centre">Déjà inscrit ? Se connecter</Link>
            </div>
          </div>
          <figure className="illustration">
            <svg viewBox="0 0 328 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <circle cx="66" cy="200" r="118" fill="#c5d9ca" />
              <path d="M0 50Q150 0 328 94" fill="none" stroke="#c5d9ca" strokeWidth="1.5" />
              <path
                d="M98 56c18 26 70 26 72 60-2 14-14 12-9 24 8 18 40 21 62 21"
                fill="none" stroke="#2e8b57" strokeWidth="3" strokeLinecap="round"
              />
            </svg>
            <figcaption>Illustration, sans donnée réelle</figcaption>
          </figure>
        </div>
        <div className="atouts-fond">
          <div className="contenu">
            <h2 className="atouts-titre">Ce que fait l'application</h2>
            <div className="atouts">
              {ATOUTS.map(({ icone: Icone, titre, texte }) => (
                <section className="bloc" key={titre}>
                  <h3><Icone size={24} aria-hidden /> {titre}</h3>
                  <p>{texte}</p>
                </section>
              ))}
            </div>
          </div>
        </div>
        <div className="terrain-fond">
          <div className="contenu">
            <section className="terrain">
              <h2>Sans réseau sur le sentier ?</h2>
              <p>
                Avant de partir, téléchargez votre tracé .gpx sur votre montre ou votre GPS.
                L'application a besoin d'une connexion internet.
              </p>
            </section>
          </div>
        </div>
        <div className="contenu avis">
          <Message type="avertissement" titre="Aide à la décision indicative">
            Ne remplace pas les bulletins officiels.
          </Message>
        </div>
      </main>
      <footer className="contenu">
        <nav aria-label="Documents">
          <Link href="/documents/mentions" className="lien">Mentions légales</Link>
          <Link href="/documents/cgu" className="lien">CGU</Link>
          <Link href="/documents/confidentialite" className="lien">Confidentialité</Link>
        </nav>
      </footer>
    </div>
  )
}
