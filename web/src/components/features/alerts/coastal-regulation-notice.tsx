/**
 * [WEB-FT-031] Invitation réglementaire permanente du littoral (`REQ-027`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";

/** Propriétés du composant {@link CoastalRegulationNotice}. */
export interface CoastalRegulationNoticeProps {
  /** Classe CSS additionnelle optionnelle. */
  readonly className?: string;
}

/**
 * Affiche l'invitation à consulter la réglementation locale du littoral et
 * de la pêche avant toute sortie.
 *
 * @param props Propriétés de la notice réglementaire.
 * @returns Bandeau d'information réglementaire JSX.
 */
export function CoastalRegulationNotice(
  props: CoastalRegulationNoticeProps = {},
): JSX.Element {
  return (
    <AlertBanner
      tone="info"
      title="Réglementation du littoral"
      className={props.className}
    >
      Avant toute sortie de pêche, consultez la réglementation locale du
      littoral (réserve naturelle marine, périodes de fermeture, tailles
      minimales et arrêtés préfectoraux en vigueur).
    </AlertBanner>
  );
}
