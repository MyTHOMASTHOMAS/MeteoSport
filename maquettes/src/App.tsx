import { useEffect } from 'react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { DemoToolbar } from './components/layout/DemoToolbar.tsx'
import { ROUTES, ROUTES_PUBLIQUES } from './constants/index.ts'
import { AppProvider, useApp } from './context/AppContext.tsx'
import { AdminAlerte, AdminAlertes, AdminSentier, AdminSentiers } from './pages/Admin.tsx'
import { Aujourdhui } from './pages/Aujourdhui.tsx'
import { Bienvenue } from './pages/Bienvenue.tsx'
import { Connexion } from './pages/Connexion.tsx'
import { Documents } from './pages/Documents.tsx'
import { Inscription } from './pages/Inscription.tsx'
import { Landing } from './pages/Landing.tsx'
import { MonCompte } from './pages/MonCompte.tsx'
import { MotDePasseOublie, NouveauMotDePasse } from './pages/MotDePasse.tsx'
import { PecheAccueil, PecheCarte, PecheSpot, PecheSpots } from './pages/Peche.tsx'
import { TrailCarte } from './pages/TrailCarte.tsx'
import { TrailExport } from './pages/TrailExport.tsx'
import { TrailItineraire } from './pages/TrailItineraire.tsx'
import { TrailAccueil, TrailRecherche, TrailSuggestion } from './pages/TrailRecherche.tsx'
import { AccesRefuse, EcranPanne, Etats, Installer, PageInconnue } from './pages/Transverse.tsx'

function Pages() {
  const { compte, reseau } = useApp()
  const [chemin] = useLocation()

  useEffect(() => {
    // L'itinéraire gère lui-même son défilement, pour retrouver sa position au retour de la carte.
    if (chemin !== ROUTES.trailItineraire) window.scrollTo(0, 0)
  }, [chemin])

  if (reseau === 'hors-ligne' || reseau === 'serveur-502') return <EcranPanne key={reseau} cause={reseau} />

  // Toute page fonctionnelle exige un compte connecté (R-16).
  const publique = ROUTES_PUBLIQUES.includes(chemin) || chemin.startsWith('/documents/')
  if (!compte && !publique) return <Redirect to={ROUTES.connexion} />
  if (compte && (chemin === ROUTES.accueil || chemin === ROUTES.connexion)) return <Redirect to={ROUTES.aujourdhui} />
  if (compte && !compte.admin && chemin.startsWith(ROUTES.admin)) return <AccesRefuse />

  return (
    <Switch>
      <Route path={ROUTES.accueil} component={Landing} />
      <Route path={ROUTES.documents}>{({ onglet }) => <Documents onglet={onglet} />}</Route>
      <Route path={ROUTES.inscription} component={Inscription} />
      <Route path={ROUTES.connexion} component={Connexion} />
      <Route path={ROUTES.motDePasseOublie} component={MotDePasseOublie} />
      <Route path={ROUTES.nouveauMotDePasse} component={NouveauMotDePasse} />
      <Route path={ROUTES.bienvenue} component={Bienvenue} />
      <Route path={ROUTES.aujourdhui} component={Aujourdhui} />
      <Route path={ROUTES.trail} component={TrailAccueil} />
      <Route path={ROUTES.trailRecherche} component={TrailRecherche} />
      <Route path={ROUTES.trailSuggestion} component={TrailSuggestion} />
      <Route path={ROUTES.trailItineraire} component={TrailItineraire} />
      <Route path={ROUTES.trailCarte} component={TrailCarte} />
      <Route path={ROUTES.trailExport} component={TrailExport} />
      <Route path={ROUTES.peche} component={PecheAccueil} />
      <Route path={ROUTES.pecheSpots} component={PecheSpots} />
      <Route path={ROUTES.pecheSpot}>{({ id }) => <PecheSpot id={id} />}</Route>
      <Route path={ROUTES.pecheCarte} component={PecheCarte} />
      <Route path={ROUTES.compte} component={MonCompte} />
      <Route path={ROUTES.installer} component={Installer} />
      <Route path={ROUTES.etats} component={Etats} />
      <Route path={ROUTES.admin} component={AdminSentiers} />
      <Route path={ROUTES.adminSentier}>{({ id }) => <AdminSentier key={id} id={id} />}</Route>
      <Route path={ROUTES.adminAlertes} component={AdminAlertes} />
      <Route path={ROUTES.adminAlerte}>{({ id }) => <AdminAlerte key={id} id={id} />}</Route>
      <Route component={PageInconnue} />
    </Switch>
  )
}

export default function App() {
  return (
    <AppProvider>
      <DemoToolbar />
      <Pages />
    </AppProvider>
  )
}
