/**
 * [WEB-LAY-004] Garde de session : renvoie vers la connexion si aucun compte
 * n'est connecté (`SPEC-AUTH-02`, `R-16`, `ADR-004`, `CASE-AUTH-09..14`).
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from 'react';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { Loader } from '../components/ui/loader.js';
import { LABEL_CHARGEMENT } from '../constants/labels.constants.js';
import { ROUTE_CONNEXION } from '../constants/routes.constants.js';
import { useSession } from '../hooks/use-session.hook.js';
import styles from './layouts.module.css';

/** Propriétés du composant {@link AuthGuardLayout}. */
export interface AuthGuardLayoutProps {
  /** Contenu protégé (optionnel si utilisé via `<Outlet />`). */
  readonly children?: ReactNode;
}

/**
 * Garde visuelle vérifiant l'existence d'une session active avant d'afficher
 * les écrans réservés aux comptes connectés.
 *
 * @param props Propriétés du garde de session.
 * @returns Indicateur de chargement, redirection vers connexion ou contenu enfant.
 */
export function AuthGuardLayout(props: AuthGuardLayoutProps = {}): JSX.Element {
  const { charge, isConnecte, chargerSession } = useSession();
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

  return <>{props.children ?? <Outlet />}</>;
}
