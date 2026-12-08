/**
 * [WEB-PG-013] Ancien chemin du comparateur : le comparateur est devenu
 * l'accueil « Aujourd'hui » (`ECR-TRANS-01`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';
import { Navigate } from 'react-router-dom';

import { ROUTE_ACCUEIL } from '../constants/routes.constants.js';

/**
 * Renvoie `/comparateur` vers l'accueil, sans l'ajouter à l'historique.
 *
 * @returns Redirection JSX.
 */
export function ComparatorPage(): JSX.Element {
  return <Navigate to={ROUTE_ACCUEIL} replace />;
}
