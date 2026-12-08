/**
 * [WEB-LAY-002] Gabarit des écrans accessibles sans session (connexion,
 * inscription, réinitialisation, mentions légales)
 * (`SPEC-ARCH-06` AC-1, `REQ-101`, `CASE-ARCH-20`).
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';

import { ROUTE_CONNEXION, ROUTE_MENTIONS_LEGALES } from '../constants/routes.constants.js';
import { BrandMark } from '../components/ui/brand-mark.js';
import styles from './layouts.module.css';

/** Propriétés du composant {@link PublicLayout}. */
export interface PublicLayoutProps {
  /** Contenu de la page publique (optionnel si utilisé via `<Outlet />`). */
  readonly children?: ReactNode;
}

/**
 * Gabarit mobile-first dédié aux écrans publics sans session ouverte.
 *
 * @param props Propriétés du gabarit public.
 * @returns Élément de mise en page publique JSX.
 */
export function PublicLayout(props: PublicLayoutProps = {}): JSX.Element {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to={ROUTE_CONNEXION} className={styles.brand}>
          <BrandMark />
          MeteoSport
        </Link>
      </header>

      <main className={styles.publicMain}>{props.children ?? <Outlet />}</main>

      <footer className={styles.footer}>
        <div className={styles.footerLinks}>
          <Link to={ROUTE_MENTIONS_LEGALES} className={styles.footerLink}>
            CGU et politique de confidentialité
          </Link>
        </div>
      </footer>
    </div>
  );
}
