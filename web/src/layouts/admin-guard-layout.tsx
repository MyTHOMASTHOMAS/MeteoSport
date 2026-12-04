/**
 * [WEB-LAY-005] Garde du rôle administrateur : affiche un refus si le compte
 * n'a pas le rôle et porte la navigation interne de l'espace d'administration
 * (`SPEC-ADMIN-01`, `ADR-004`, `CASE-ADMIN-01`).
 *
 * @packageDocumentation
 */
import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";
import type { JSX, ReactNode } from "react";
import { useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";

import { AlertBanner } from "../components/ui/alert-banner.js";
import { Loader } from "../components/ui/loader.js";
import { LABEL_CHARGEMENT } from "../constants/labels.constants.js";
import {
  ROUTE_ACCUEIL,
  ROUTE_ADMIN_ALERTES,
  ROUTE_ADMIN_PARAMETRES,
  ROUTE_ADMIN_SENTIERS,
  ROUTE_CONNEXION,
} from "../constants/routes.constants.js";
import { useSession } from "../hooks/use-session.hook.js";
import styles from "./layouts.module.css";

/** Propriétés du composant {@link AdminGuardLayout}. */
export interface AdminGuardLayoutProps {
  /** Contenu d'administration (optionnel si utilisé via `<Outlet />`). */
  readonly children?: ReactNode;
}

interface EntreeAdminNav {
  readonly to: string;
  readonly label: string;
}

const ENTREES_ADMIN: readonly EntreeAdminNav[] = Object.freeze([
  Object.freeze({ to: ROUTE_ADMIN_SENTIERS, label: "État des sentiers" }),
  Object.freeze({ to: ROUTE_ADMIN_ALERTES, label: "Alertes" }),
  Object.freeze({ to: ROUTE_ADMIN_PARAMETRES, label: "Paramètres" }),
]);

/**
 * Garde visuelle réservant l'espace d'administration aux comptes portant le
 * rôle `administrateur` et exposant sa navigation interne.
 *
 * @param props Propriétés du garde administrateur.
 * @returns Chargement, redirection, refus d'accès ou espace administrateur JSX.
 */
export function AdminGuardLayout(
  props: AdminGuardLayoutProps = {},
): JSX.Element {
  const { charge, isConnecte, session, chargerSession } = useSession();
  const location = useLocation();

  useEffect(() => {
    if (!charge) {
      void chargerSession();
    }
  }, [charge, chargerSession]);

  if (!charge) {
    return (
      <div className={styles.guardLoader}>
        <Loader label={LABEL_CHARGEMENT} />
      </div>
    );
  }

  if (!isConnecte) {
    return <Navigate to={ROUTE_CONNEXION} replace state={{ from: location }} />;
  }

  const isAdmin = session.roles.includes(ROLE_ADMINISTRATEUR);

  if (!isAdmin) {
    return (
      <section className={styles.deniedBox} aria-label="Accès refusé">
        <AlertBanner tone="danger" title="Accès refusé">
          Cet espace est réservé aux administrateurs.
        </AlertBanner>
        <Link to={ROUTE_ACCUEIL} className={styles.backLink}>
          Retour à l&apos;accueil
        </Link>
      </section>
    );
  }

  return (
    <div className={styles.adminContainer}>
      <nav className={styles.adminNav} aria-label="Navigation administration">
        {ENTREES_ADMIN.map((entree) => (
          <NavLink
            key={entree.to}
            to={entree.to}
            className={({ isActive }) =>
              [
                styles.adminNavLink,
                isActive ? styles.adminNavLinkActive : undefined,
              ]
                .filter((value): value is string => Boolean(value))
                .join(" ")
            }
          >
            {entree.label}
          </NavLink>
        ))}
      </nav>
      {props.children ?? <Outlet />}
    </div>
  );
}
