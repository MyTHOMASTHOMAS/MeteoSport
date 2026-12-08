/**
 * [WEB-PG-007] Écran de recherche trail (départ → arrivée, ou par distance ou
 * niveau) (`SPEC-TRAIL-01`, `SPEC-TRAIL-04`, `ADR-007`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from 'react';
import { Link, useInRouterContext, useNavigate, useSearchParams } from 'react-router-dom';

import { RouteSuggestionForm } from '../components/features/trail/route-suggestion-form.js';
import { TrailSearchForm } from '../components/features/trail/trail-search-form.js';
import { Card } from '../components/ui/card.js';
import { Tabs, type TabItem } from '../components/ui/tabs.js';
import { ROUTE_TRAIL_CONSEILLE, ROUTE_TRAIL_RESULTAT } from '../constants/routes.constants.js';
import { useProfile } from '../hooks/use-profile.hook.js';
import styles from './pages.module.css';

/** Propriétés optionnelles de {@link TrailSearchPage}. */
export interface TrailSearchPageProps {
  /** Ouvre directement l'onglet de suggestion par distance ou niveau. */
  readonly modeSuggestion?: boolean;
  /** Liste des niveaux disponibles pour la suggestion. */
  readonly niveaux?: readonly string[];
  /** Niveau par défaut proposé si la VMA du profil est absente. */
  readonly niveauParDefaut?: string;
}

const ONGLET_RECHERCHE = 'recherche';
const ONGLET_SUGGESTION = 'suggestion';

function TrailSearchPageContenu(
  props: TrailSearchPageProps & { readonly onSucces?: () => void },
): JSX.Element {
  const inRouter = useInRouterContext();
  const { profil } = useProfile();
  const [ongletActif, setOngletActif] = useState<string>(
    props.modeSuggestion ? ONGLET_SUGGESTION : ONGLET_RECHERCHE,
  );

  const onglets: readonly TabItem[] = [
    {
      id: ONGLET_RECHERCHE,
      label: 'Départ → Arrivée',
      content: (
        <Card title="Rechercher un itinéraire">
          <TrailSearchForm onSucces={props.onSucces} />
        </Card>
      ),
    },
    {
      id: ONGLET_SUGGESTION,
      label: 'Suggestion de trace',
      content: (
        <Card title="Suggérer une trace">
          <RouteSuggestionForm
            profil={profil}
            niveaux={props.niveaux}
            niveauParDefaut={props.niveauParDefaut}
            onSucces={props.onSucces}
          />
        </Card>
      ),
    },
  ];

  return (
    <section className={styles.page} aria-label="Recherche trail">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Trail</h1>
        <p className={styles.pageSubtitle}>
          Planifiez votre sortie du jour selon l&apos;état des sentiers et la météo à l&apos;heure
          de passage.
        </p>
      </header>

      <Tabs
        items={onglets}
        activeId={ongletActif}
        onChange={setOngletActif}
        ariaLabel="Mode de recherche trail"
      />

      <div className={styles.actionsRow}>
        {inRouter ? (
          <Link to={ROUTE_TRAIL_CONSEILLE} className={styles.inlineLink}>
            Consulter le trajet conseillé (panel pilote)
          </Link>
        ) : (
          <a href={ROUTE_TRAIL_CONSEILLE} className={styles.inlineLink}>
            Consulter le trajet conseillé (panel pilote)
          </a>
        )}
      </div>
    </section>
  );
}

function TrailSearchPageRouteur(props: TrailSearchPageProps): JSX.Element {
  const navigate = useNavigate();
  const [parametres] = useSearchParams();

  return (
    <TrailSearchPageContenu
      {...props}
      modeSuggestion={props.modeSuggestion || parametres.get('mode') === ONGLET_SUGGESTION}
      onSucces={() => {
        void navigate(ROUTE_TRAIL_RESULTAT);
      }}
    />
  );
}

/**
 * Page de recherche et de suggestion d'itinéraire trail du jour même.
 *
 * @param props Propriétés optionnelles de la page.
 * @returns Élément page de recherche trail JSX.
 */
export function TrailSearchPage(props: TrailSearchPageProps = {}): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <TrailSearchPageRouteur {...props} />;
  }
  return <TrailSearchPageContenu {...props} />;
}
