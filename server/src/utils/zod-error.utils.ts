/**
 * @pendingAudit Sous-module extrait de `request-validation.middleware.ts`
 * pour respecter le micro-DAG `N0–N6` (`SPEC-ARCH-01`, `CASE-ARCH-04`) : les
 * contrôleurs peuvent formater une erreur Zod sans importer un middleware.
 *
 * @packageDocumentation
 */
import type { ZodError } from "zod";

import { MESSAGE_REQUETE_INVALIDE } from "./app-error.utils.js";

/**
 * Extrait un message utilisateur sûr depuis une erreur Zod.
 *
 * @param erreur - Erreur de validation Zod.
 * @returns Le premier motif non vide ou le message générique `400`.
 */
export function formaterMotifZod(erreur: ZodError): string {
  const premier = erreur.issues[0];
  if (premier !== undefined && premier.message.trim().length > 0) {
    const champ = premier.path.length > 0 ? String(premier.path[0] ?? "") : "";
    if (
      champ.length > 0 &&
      !premier.message.toLowerCase().includes(champ.toLowerCase())
    ) {
      return `${champ} : ${premier.message}`;
    }
    return premier.message;
  }
  return MESSAGE_REQUETE_INVALIDE;
}
