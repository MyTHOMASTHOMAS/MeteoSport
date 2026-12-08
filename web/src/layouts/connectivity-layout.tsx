/**
 * [WEB-LAY-001] Gabarit racine qui remplace l'écran courant par l'écran hors
 * connexion ou « service indisponible » selon la connectivité
 * (`SPEC-ARCH-06` AC-2, `REQ-109`, `CASE-ARCH-21`).
 *
 * @packageDocumentation
 */
import type { JSX, ReactNode } from "react";
import { Outlet } from "react-router-dom";

import { OfflineScreen } from "../components/features/app-shell/offline-screen.js";
import { ServiceUnavailableScreen } from "../components/features/app-shell/service-unavailable-screen.js";
import { useConnectivity } from "../hooks/use-connectivity.hook.js";

/** Propriétés du composant {@link ConnectivityLayout}. */
export interface ConnectivityLayoutProps {
  /** Contenu applicatif affiché lorsque la connectivité est nominale. */
  readonly children?: ReactNode;
}

/**
 * Enveloppe racine surveillant l'état réseau et affichant l'écran dédié
 * en cas de perte de connexion ou d'indisponibilité du serveur backend.
 *
 * @param props Propriétés du gabarit de connectivité.
 * @returns Écran hors connexion, écran service indisponible ou contenu enfant.
 */
export function ConnectivityLayout(
  props: ConnectivityLayoutProps = {},
): JSX.Element {
  const { isHorsConnexion, isServiceIndisponible } = useConnectivity();

  if (isHorsConnexion) {
    return <OfflineScreen />;
  }

  if (isServiceIndisponible) {
    return <ServiceUnavailableScreen />;
  }

  return <>{props.children ?? <Outlet />}</>;
}
