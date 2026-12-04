/**
 * @pendingAudit Point d'entrée Service Worker Workbox (`injectManifest`)
 * prévu par `SPEC-ARCH-03` / `SPEC-ARCH-06` hors inventaire `signature-web-*`.
 *
 * Service Worker minimal Workbox (`injectManifest`) limité à la coquille
 * applicative (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 * Aucune règle `runtimeCaching` ni interception de `/api/*` ou des tuiles carte.
 *
 * @packageDocumentation
 */
import type { PrecacheEntry } from "workbox-precaching";
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

interface ServiceWorkerExtendableEvent {
  readonly waitUntil: (promise: Promise<unknown>) => void;
}

interface ServiceWorkerScopeMinimal {
  readonly __WB_MANIFEST: Array<PrecacheEntry | string>;
  readonly clients: {
    readonly claim: () => Promise<void>;
  };
  readonly skipWaiting: () => Promise<void>;
  readonly addEventListener: (
    type: string,
    listener: (event: ServiceWorkerExtendableEvent) => void,
  ) => void;
}

declare const self: ServiceWorkerScopeMinimal;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const navigationRoute = new NavigationRoute(
  createHandlerBoundToURL("/index.html"),
  {
    denylist: [/^\/api\//],
  },
);

registerRoute(navigationRoute);

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
