/**
 * [WEB-FT-039] Navigation principale mobile sans entrée d'administration
 * (`SPEC-ADMIN-01`, `ECR-CPT-05`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { NavLink } from "react-router-dom";

import {
  ROUTE_ACCUEIL,
  ROUTE_COMPARATEUR,
  ROUTE_PECHE,
  ROUTE_PROFIL,
  ROUTE_TRAIL_RECHERCHE,
} from "../../../constants/routes.constants.js";
import styles from "./app-shell.module.css";

/** Propriétés du composant {@link MainNavigation}. */
export interface MainNavigationProps {
  /** Libellé ARIA de la barre de navigation. */
  readonly ariaLabel?: string;
}

interface EntreeNavigation {
  readonly to: string;
  readonly label: string;
  readonly end?: boolean;
}

const ENTREES_NAVIGATION: readonly EntreeNavigation[] = Object.freeze([
  Object.freeze({ to: ROUTE_ACCUEIL, label: "Aujourd'hui", end: true }),
  Object.freeze({ to: ROUTE_TRAIL_RECHERCHE, label: "Trail" }),
  Object.freeze({ to: ROUTE_PECHE, label: "Pêche" }),
  Object.freeze({ to: ROUTE_COMPARATEUR, label: "Comparer" }),
  Object.freeze({ to: ROUTE_PROFIL, label: "Profil" }),
]);

/**
 * Barre de navigation principale mobile-first vers les activités et le profil.
 *
 * @param props Propriétés de la navigation principale.
 * @returns Élément navigation JSX.
 */
export function MainNavigation(props: MainNavigationProps = {}): JSX.Element {
  return (
    <nav
      className={styles.nav}
      aria-label={props.ariaLabel ?? "Navigation principale"}
    >
      {ENTREES_NAVIGATION.map((entree) => (
        <NavLink
          key={entree.to}
          to={entree.to}
          end={entree.end ?? false}
          className={({ isActive }) =>
            [styles.navLink, isActive ? styles.navLinkActive : undefined]
              .filter((value): value is string => Boolean(value))
              .join(" ")
          }
        >
          {entree.label}
        </NavLink>
      ))}
    </nav>
  );
}
