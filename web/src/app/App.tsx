/**
 * [WEB-APP-002] Composant racine de l'application : gabarit de connectivité
 * et routeur (`SPEC-ARCH-04`, `SPEC-ARCH-06`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { type JSX, useMemo } from "react";
import { RouterProvider } from "react-router-dom";

import { ConnectivityLayout } from "../layouts/connectivity-layout.js";
import { creerRouteur } from "./router.js";

/** Propriétés optionnelles du composant racine {@link App}. */
export interface AppProps {
  /** Routeur pré-construit (utile pour l'injection en test ou en rendu isolé). */
  readonly router?: ReturnType<typeof creerRouteur>;
}

/**
 * Composant racine React 19 enveloppant le routeur dans le gabarit de
 * connectivité (`REQ-109`).
 *
 * @param props Propriétés optionnelles du composant racine.
 * @returns Élément racine de l'application JSX.
 */
export function App(props: AppProps = {}): JSX.Element {
  const routeurParDefaut = useMemo(
    () => props.router ?? creerRouteur(),
    [props.router],
  );

  return (
    <ConnectivityLayout>
      <RouterProvider router={routeurParDefaut} />
    </ConnectivityLayout>
  );
}
