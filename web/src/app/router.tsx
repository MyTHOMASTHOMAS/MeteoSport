/**
 * [WEB-APP-001] Table des routes de l'application et application des gabarits
 * et gardes (`SPEC-ARCH-04`, `SPEC-ARCH-06`, `SPEC-AUTH-01`, `ADR-001`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { createBrowserRouter, type RouteObject } from 'react-router-dom';

import {
  ROUTE_ACCUEIL,
  ROUTE_ADMIN_ALERTES,
  ROUTE_ADMIN_PARAMETRES,
  ROUTE_ADMIN_SENTIERS,
  ROUTE_COMPARATEUR,
  ROUTE_CONNEXION,
  ROUTE_INSCRIPTION,
  ROUTE_MENTIONS_LEGALES,
  ROUTE_PECHE,
  ROUTE_PROFIL,
  ROUTE_REINITIALISATION,
  ROUTE_REINITIALISATION_DEMANDE,
  ROUTE_SENTIER,
  ROUTE_SPOT,
  ROUTE_TRAIL_CONSEILLE,
  ROUTE_TRAIL,
  ROUTE_TRAIL_RECHERCHE,
  ROUTE_TRAIL_RESULTAT,
} from '../constants/routes.constants.js';
import { AdminGuardLayout } from '../layouts/admin-guard-layout.js';
import { AuthGuardLayout } from '../layouts/auth-guard-layout.js';
import { MainLayout } from '../layouts/main-layout.js';
import { PublicLayout } from '../layouts/public-layout.js';
import { AdminAlertsPage } from '../pages/admin-alerts-page.js';
import { AdminParametersPage } from '../pages/admin-parameters-page.js';
import { AdminTrailStatusPage } from '../pages/admin-trail-status-page.js';
import { AdvisedRoutePage } from '../pages/advised-route-page.js';
import { ComparatorPage } from '../pages/comparator-page.js';
import { HomePage } from '../pages/home-page.js';
import { FishingPage } from '../pages/fishing-page.js';
import { LegalPage } from '../pages/legal-page.js';
import { LoginPage } from '../pages/login-page.js';
import { NotFoundPage } from '../pages/not-found-page.js';
import { PasswordResetPage } from '../pages/password-reset-page.js';
import { PasswordResetRequestPage } from '../pages/password-reset-request-page.js';
import { ProfilePage } from '../pages/profile-page.js';
import { RegistrationPage } from '../pages/registration-page.js';
import { SpotPage } from '../pages/spot-page.js';
import { TrailHomePage } from '../pages/trail-home-page.js';
import { TrailPage } from '../pages/trail-page.js';
import { TrailResultPage } from '../pages/trail-result-page.js';
import { TrailSearchPage } from '../pages/trail-search-page.js';

/**
 * Construit la table des routes de l'application avec les gabarits publics,
 * les gardes d'authentification et d'administration, et la route de repli.
 *
 * @returns Liste des définitions de routes React Router.
 */
export function construireRoutesApplication(): RouteObject[] {
  return [
    {
      element: <PublicLayout />,
      children: [
        { path: ROUTE_CONNEXION, element: <LoginPage /> },
        { path: ROUTE_INSCRIPTION, element: <RegistrationPage /> },
        {
          path: ROUTE_REINITIALISATION_DEMANDE,
          element: <PasswordResetRequestPage />,
        },
        { path: ROUTE_REINITIALISATION, element: <PasswordResetPage /> },
        { path: ROUTE_MENTIONS_LEGALES, element: <LegalPage /> },
      ],
    },
    {
      element: <AuthGuardLayout />,
      children: [
        {
          element: <MainLayout />,
          children: [
            { path: ROUTE_ACCUEIL, element: <HomePage /> },
            { path: ROUTE_TRAIL, element: <TrailHomePage /> },
            { path: ROUTE_TRAIL_RECHERCHE, element: <TrailSearchPage /> },
            { path: ROUTE_TRAIL_RESULTAT, element: <TrailResultPage /> },
            { path: ROUTE_TRAIL_CONSEILLE, element: <AdvisedRoutePage /> },
            { path: ROUTE_SENTIER, element: <TrailPage /> },
            { path: ROUTE_PECHE, element: <FishingPage /> },
            { path: ROUTE_SPOT, element: <SpotPage /> },
            { path: ROUTE_COMPARATEUR, element: <ComparatorPage /> },
            { path: ROUTE_PROFIL, element: <ProfilePage /> },
            {
              element: <AdminGuardLayout />,
              children: [
                {
                  path: ROUTE_ADMIN_SENTIERS,
                  element: <AdminTrailStatusPage />,
                },
                { path: ROUTE_ADMIN_ALERTES, element: <AdminAlertsPage /> },
                {
                  path: ROUTE_ADMIN_PARAMETRES,
                  element: <AdminParametersPage />,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      element: <PublicLayout />,
      children: [{ path: '*', element: <NotFoundPage /> }],
    },
  ];
}

/**
 * Instancie le routeur navigateur de l'application.
 *
 * @returns Instance de routeur prête pour `RouterProvider`.
 */
export function creerRouteur(): ReturnType<typeof createBrowserRouter> {
  return createBrowserRouter(construireRoutesApplication());
}
