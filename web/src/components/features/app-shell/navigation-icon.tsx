/**
 * @pendingAudit Icônes au trait des quatre onglets de la navigation.
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';

const TRACES = Object.freeze({
  accueil:
    'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 ' +
    'M5 5l1.5 1.5 M17.5 17.5L19 19 M19 5l-1.5 1.5 M6.5 17.5L5 19',
  trail: 'M3 19L9 8l4 6l3-4l5 9z',
  peche: 'M3 12c3-5 11-5 15 0c-4 5-12 5-15 0z M18 12l3-4v8z M7 11h.01',
  compte: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M4 20c1-4 4-6 8-6s7 2 8 6',
});

/** Nom d'une icône d'onglet. */
export type NomIconeNavigation = keyof typeof TRACES;

/**
 * Icône décorative d'un onglet ; le libellé reste le seul texte lu.
 *
 * @param props Nom de l'icône.
 * @returns Image vectorielle.
 */
export function NavigationIcon(props: { readonly nom: NomIconeNavigation }): JSX.Element {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[props.nom]} />
    </svg>
  );
}
