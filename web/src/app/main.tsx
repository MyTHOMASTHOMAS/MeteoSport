/**
 * [WEB-APP-003] Point d'entrée unique du frontend : validation de la
 * configuration, enregistrement du Service Worker, surveillance réseau et
 * montage de React 19 (`SPEC-ARCH-04`, `SPEC-ARCH-06`, `ADR-006`).
 * Seul fichier applicatif du frontend autorisé à exécuter des effets au chargement.
 *
 * @packageDocumentation
 */
import "leaflet/dist/leaflet.css";
import "./app.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { chargerConfigWeb } from "../services/config.service.js";
import { initialiserSurveillanceReseau } from "../services/connectivity.service.js";
import { initialiserInstallationPwa } from "../services/installation.service.js";
import { App } from "./App.js";

/**
 * Démarre l'application frontend MeteoSport dans le nœud DOM `#root`.
 */
function demarrerApplication(): void {
  chargerConfigWeb();
  initialiserInstallationPwa();
  initialiserSurveillanceReseau();

  const racine = document.getElementById("root");
  if (!racine) {
    throw new Error("Élément racine #root introuvable dans index.html.");
  }

  createRoot(racine).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

demarrerApplication();
