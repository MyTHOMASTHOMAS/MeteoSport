/**
 * [WEB-LAY-003] Coque mobile de l'application connectée : en-tête, bouton
 * d'installation, contenu, pied de page avec mentions des sources, navigation
 * principale en bas (`SPEC-ARCH-06` AC-1, `REQ-101`, `SPEC-METEO-01`, `ADR-005`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { MentionSource } from '@meteosport/shared/types/public-settings.types.js';
import type { JSX, ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';

import { InstallButton } from '../components/features/app-shell/install-button.js';
import { MainNavigation } from '../components/features/app-shell/main-navigation.js';
import { ROUTE_ACCUEIL, ROUTE_MENTIONS_LEGALES } from '../constants/routes.constants.js';
import { useDisplaySettings } from '../hooks/use-display-settings.hook.js';
import { BrandMark } from '../components/ui/brand-mark.js';
import styles from './layouts.module.css';

/** Propriétés du composant {@link MainLayout}. */
export interface MainLayoutProps {
  /** Contenu de la page connectée (optionnel si utilisé via `<Outlet />`). */
  readonly children?: ReactNode;
}

/**
 * Formate l'affichage d'une mention de source de données en pied de page.
 *
 * @param props Mention de source à afficher.
 * @returns Élément de liste JSX.
 */
function SourceAttributionItem(props: { readonly mention: MentionSource }): JSX.Element {
  const { mention } = props;
  const texte = `${mention.libelle} (${mention.licence})`;

  if (mention.url) {
    return (
      <li className={styles.sourceItem}>
        <a
          href={mention.url}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.sourceLink}
        >
          {texte}
        </a>
      </li>
    );
  }

  return <li className={styles.sourceItem}>{texte}</li>;
}

/**
 * Coque mobile-first de l'application connectée incluant la navigation
 * principale, le bouton d'installation et les mentions de sources.
 *
 * @param props Propriétés de la coque principale.
 * @returns Élément de mise en page principale JSX.
 */
export function MainLayout(props: MainLayoutProps = {}): JSX.Element {
  const { reglages } = useDisplaySettings();
  const mentions = reglages?.mentionsSources ?? [];

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link to={ROUTE_ACCUEIL} className={styles.brand}>
          <BrandMark />
          MeteoSport
        </Link>
        <InstallButton />
      </header>

      <main className={styles.main}>{props.children ?? <Outlet />}</main>

      <footer className={styles.footer}>
        <div className={styles.footerLinks}>
          <Link to={ROUTE_MENTIONS_LEGALES} className={styles.footerLink}>
            CGU et politique de confidentialité
          </Link>
        </div>
        {mentions.length > 0 ? (
          <ul className={styles.sourcesList} aria-label="Sources des données">
            {mentions.map((mention) => (
              <SourceAttributionItem key={mention.source} mention={mention} />
            ))}
          </ul>
        ) : null}
      </footer>

      {/* En dernier : collée au bas de l'écran, elle ne laisse rien dessous. */}
      <MainNavigation />
    </div>
  );
}
