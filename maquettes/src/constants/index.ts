import type { Cotation, DonneeForme, EtatSentier, Reseau, Role, Sport, Verdict, ZoneId } from '../types/index.ts'

/** Nom de marque provisoire. */
export const MARQUE = 'Sentier & Marée'

export const ROUTES = {
  accueil: '/',
  documents: '/documents/:onglet',
  inscription: '/inscription',
  connexion: '/connexion',
  motDePasseOublie: '/mot-de-passe-oublie',
  nouveauMotDePasse: '/nouveau-mot-de-passe',
  bienvenue: '/bienvenue',
  aujourdhui: '/aujourdhui',
  trail: '/trail',
  trailRecherche: '/trail/recherche',
  trailSuggestion: '/trail/suggestion',
  trailItineraire: '/trail/itineraire',
  trailCarte: '/trail/carte',
  trailExport: '/trail/export',
  peche: '/peche',
  pecheSpots: '/peche/spots',
  pecheSpot: '/peche/spots/:id',
  pecheCarte: '/peche/carte',
  compte: '/compte',
  installer: '/installer',
  etats: '/etats',
  admin: '/administration',
  adminSentier: '/administration/sentiers/:id',
  adminAlertes: '/administration/alertes',
  adminAlerte: '/administration/alertes/:id',
} as const

export const lienTrajet = (route: string, conseille: boolean) => (conseille ? `${route}?trajet=conseille` : route)
export const lienSpot = (id: string) => ROUTES.pecheSpot.replace(':id', id)

/** Temps disponibles proposés, en heures. */
export const DUREES = [1, 2, 3, 4, 6, 8].map((h) => ({ valeur: String(h), libelle: `${h} h` }))

/** Pages accessibles sans session, avec les documents (hypothèse de ECR-PUB-01 à valider). */
export const ROUTES_PUBLIQUES: string[] = [
  ROUTES.accueil,
  ROUTES.inscription,
  ROUTES.connexion,
  ROUTES.motDePasseOublie,
  ROUTES.nouveauMotDePasse,
]

export const ROLES: Record<Role, string> = {
  visiteur: 'Visiteur non connecté',
  sportif: 'Sportif connecté',
  admin: 'Administrateur',
}

export const RESEAUX: Record<Reseau, string> = {
  'en-ligne': 'En ligne',
  'hors-ligne': 'Hors ligne',
  'serveur-502': 'Erreur serveur 502',
  'meteo-panne': 'Source météo en panne',
}

export const ZONES: Record<ZoneId, string> = {
  cirques: 'Cirques',
  'littoral-ouest': 'Littoral Ouest',
  plaines: 'Plaines',
  sommets: 'Sommets',
}

export const SPORTS: Record<Sport, string> = { trail: 'Trail', peche: 'Pêche' }

/** Échelle de cotation, de la plus facile à la plus difficile. */
export const COTATIONS: Cotation[] = ['facile', 'moyen', 'difficile']

export const ETATS: Record<EtatSentier, string> = {
  ouvert: 'Ouvert',
  ferme: 'Fermé',
  desactive: 'Désactivé (règle de sécurité)',
  inconnu: 'Inconnu, source indisponible',
}

export const VERDICTS: Record<Verdict, string> = {
  favorable: 'Favorable',
  defavorable: 'Défavorable',
  'a-risque': 'À risque',
}

/** Plages proposées par l'équipe, à valider à la recette (SPEC-AUTH-06). */
export const PLAGES: Record<
  DonneeForme,
  { libelle: string; unite: string; min: number; max: number; entier: boolean }
> = {
  age: { libelle: 'Âge', unite: 'ans', min: 15, max: 100, entier: true },
  poids: { libelle: 'Poids', unite: 'kg', min: 30, max: 250, entier: false },
  taille: { libelle: 'Taille', unite: 'cm', min: 120, max: 230, entier: false },
  vma: { libelle: 'VMA', unite: 'km/h', min: 6, max: 25, entier: false },
}

/** Valeurs de démonstration : les valeurs réelles seront arrêtées à la recette. */
export const PARAMS = {
  vmaDefaut: 10,
  poidsDefaut: 70,
  /** Borne basse incluse (SPEC-CALC-02). `allure` : part de la VMA tenue en km-effort/h. */
  paliers: [
    { nom: 'débutant', min: 0, allure: 0.66, dureeMin: 60, dureeMax: 360 },
    { nom: 'intermédiaire', min: 11, allure: 0.68, dureeMin: 120, dureeMax: 420 },
    { nom: 'confirmé', min: 14, allure: 0.7, dureeMin: 180, dureeMax: 540 },
  ],
  pluie: { inconfort: 2, danger: 10 },
  vent: { inconfort: 40, danger: 60 },
  chaleur: { inconfort: 32, danger: 38 },
  coucherSoleil: '18:35',
  seuilEquivalence: 5,
  scoreDefavorable: 40,
  rayonProcheKm: 15,
  longueurMotDePasse: 8,
  echecsAvantBlocage: 5,
  dureeLienMin: 30,
} as const

export const MESSAGE_CONNEXION =
  'Identifiant ou mot de passe incorrect, ou accès temporairement indisponible. Réessayez plus tard ou réinitialisez votre mot de passe.'
export const INVITATION_REGLEMENTATION = 'Vérifiez la réglementation locale sur place.'
export const AVERTISSEMENT_EAU = "Disponibilité variable : emportez toute votre réserve d'eau."
