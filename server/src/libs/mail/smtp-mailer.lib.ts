/**
 * [SRV-LIB-024] Envoi de courriel par SMTP via Nodemailer (`SPEC-ARCH-03`,
 * `SPEC-AUTH-03`, `SPEC-ARCH-11`, `ADR-004`). En démonstration, le serveur
 * cible est Mailpit. Expose un hook de synchronisation déterministe pour les
 * tests (`ADR-011` point 13) afin d'attendre la fin des envois en cours.
 *
 * @packageDocumentation
 */
import { createTransport, type Transporter } from "nodemailer";

import type { Courriel, TransportCourriel } from "../../types/mailer.types.js";

/** Réglages SMTP injectés (issus de la configuration validée). */
export interface OptionsTransportSmtp {
  /** Hôte SMTP. */
  readonly hote: string;
  /** Port SMTP. */
  readonly port: number;
  /** Adresse d'expédition. */
  readonly expediteur: string;
}

/**
 * Transport SMTP avec hook de synchronisation pour les tests d'intégration.
 */
export interface TransportSmtp extends TransportCourriel {
  /**
   * Attend la fin de tous les envois démarrés (y compris ceux dont l'échec a
   * été capturé). Sans effet s'il n'y a aucun envoi en cours.
   */
  readonly synchroniser: () => Promise<void>;
  /** Alias de `synchroniser` (nom utilisé par certains tests). */
  readonly attendreEnvoi: () => Promise<void>;
}

/**
 * Crée le transport SMTP injecté dans le service de réinitialisation.
 *
 * @param options - Hôte, port et expéditeur validés.
 * @returns Le transport figé, avec hook `synchroniser` / `attendreEnvoi`.
 * @throws {RangeError} Si le port n'est pas un entier dans `[1 ; 65535]`.
 */
export function creerTransportSmtp(
  options: OptionsTransportSmtp,
): TransportSmtp {
  if (
    !Number.isInteger(options.port) ||
    options.port < 1 ||
    options.port > 65_535
  ) {
    throw new RangeError(
      "Port SMTP invalide : entier dans l'intervalle [1 ; 65535] attendu.",
    );
  }

  const transporteur: Transporter = createTransport({
    host: options.hote,
    port: options.port,
    secure: false,
  });

  const enCours = new Set<Promise<void>>();

  const envoyer = async (courriel: Courriel): Promise<void> => {
    const tache = (async (): Promise<void> => {
      await transporteur.sendMail({
        from: options.expediteur,
        to: courriel.destinataire,
        subject: courriel.objet,
        text: courriel.texte,
        html: courriel.html,
      });
    })();
    enCours.add(tache);
    try {
      await tache;
    } finally {
      enCours.delete(tache);
    }
  };

  const synchroniser = async (): Promise<void> => {
    while (enCours.size > 0) {
      await Promise.allSettled([...enCours]);
    }
  };

  return Object.freeze({
    envoyer,
    synchroniser,
    attendreEnvoi: synchroniser,
  });
}
