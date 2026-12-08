/**
 * [WEB-FT-039] Navigation principale mobile sans entrée d'administration
 * (`SPEC-ADMIN-01`, `ECR-CPT-05`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';
import { NavLink } from 'react-router-dom';

import {
  ROUTE_ACCUEIL,
  ROUTE_PECHE,
  ROUTE_PROFIL,
  ROUTE_TRAIL,
} from '../../../constants/routes.constants.js';
import styles from './app-shell.module.css';
import { NavigationIcon, type NomIconeNavigation } from './navigation-icon.js';

/** Propriétés du composant {@link MainNavigation}. */
export interface MainNavigationProps {
  /** Libellé ARIA de la barre de navigation. */
  readonly ariaLabel?: string;
}

interface EntreeNavigation {
  readonly to: string;
  readonly label: string;
  readonly icone: NomIconeNavigation;
  readonly end?: boolean;
  /** Nom accessible, s'il précise le libellé visible. */
  readonly nomAccessible?: string;
}

const ENTREES_NAVIGATION: readonly EntreeNavigation[] = Object.freeze([
  Object.freeze({ to: ROUTE_ACCUEIL, label: "Aujourd'hui", icone: 'accueil', end: true }),
  Object.freeze({ to: ROUTE_TRAIL, label: 'Trail', icone: 'trail' }),
  Object.freeze({ to: ROUTE_PECHE, label: 'Pêche', icone: 'peche' }),
  Object.freeze({
    to: ROUTE_PROFIL,
    label: 'Compte',
    icone: 'compte',
    nomAccessible: 'Compte et profil',
  }),
]);

/**
 * Barre de navigation principale mobile-first vers l'accueil, les activités et le compte.
 *
 * @param props Propriétés de la navigation principale.
 * @returns Élément navigation JSX.
 */
export function MainNavigation(props: MainNavigationProps = {}): JSX.Element {
  return (
    <nav className={styles.nav} aria-label={props.ariaLabel ?? 'Navigation principale'}>
      {ENTREES_NAVIGATION.map((entree) => (
        <NavLink
          key={entree.to}
          to={entree.to}
          end={entree.end ?? false}
          aria-label={entree.nomAccessible}
          className={({ isActive }) =>
            [styles.navLink, isActive ? styles.navLinkActive : undefined]
              .filter((value): value is string => Boolean(value))
              .join(' ')
          }
        >
          <NavigationIcon nom={entree.icone} />
          {entree.label}
        </NavLink>
      ))}
    </nav>
  );
}
