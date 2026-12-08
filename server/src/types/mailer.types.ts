/**
 * [SRV-TYP-009] Port du transport de courriel : envoi du lien de
 * réinitialisation du mot de passe (`SPEC-AUTH-03`, `ADR-004`). Implémenté par
 * `libs/mail/` (SMTP local Mailpit) ; aucun type de `nodemailer` ici.
 *
 * @packageDocumentation
 */

/** Courriel texte à envoyer. */
export interface Courriel {
  /** Adresse du destinataire. */
  readonly destinataire: string;
  /** Objet du message. */
  readonly objet: string;
  /** Corps en texte brut. */
  readonly texte: string;
  /** Corps HTML facultatif. */
  readonly html?: string;
}

/** Transport de courriel injecté dans le service de réinitialisation. */
export interface TransportCourriel {
  /** Envoie le courriel ; rejette la promesse si le serveur SMTP refuse. */
  readonly envoyer: (courriel: Courriel) => Promise<void>;
}
