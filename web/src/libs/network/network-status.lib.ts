/**
 * [WEB-LIB-004] Connecteur d'état réseau navigateur (`SPEC-ARCH-03` AC-4,
 * `SPEC-ARCH-06` AC-2, `REQ-109`, `ADR-006`).
 * Seul module du frontend autorisé à lire `navigator.onLine`.
 *
 * @packageDocumentation
 */

/**
 * Indique si le navigateur estime disposer d'une interface réseau active.
 * Simple indice complémentaire (un Wi-Fi sans internet renvoie `true`).
 *
 * @returns `true` si `navigator.onLine` est vrai ou indisponible hors navigateur.
 */
export function estNavigateurEnLigne(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  return navigator.onLine;
}

/**
 * Abonne un observateur aux évènements `online` et `offline` du navigateur.
 *
 * @param surChangement - Fonction appelée avec le nouvel état booléen estimé.
 * @returns Fonction de désabonnement à appeler au nettoyage.
 */
export function abonnerChangementReseau(
  surChangement: (isEnLigne: boolean) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const gererEnLigne = (): void => {
    surChangement(true);
  };
  const gererHorsLigne = (): void => {
    surChangement(false);
  };

  window.addEventListener("online", gererEnLigne);
  window.addEventListener("offline", gererHorsLigne);

  return () => {
    window.removeEventListener("online", gererEnLigne);
    window.removeEventListener("offline", gererHorsLigne);
  };
}
