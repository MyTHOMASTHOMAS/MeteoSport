/**
 * Transport de courriel en mémoire, pilotable (`ADR-004`, `ADR-011` point 13) :
 * mémorise les courriels remis, permet de suspendre les envois et de décider
 * de leur issue (succès ou échec SMTP) pour tester les envois asynchrones.
 */
import { setImmediate as tourSuivant } from "node:timers/promises";

import type {
  Courriel,
  TransportCourriel,
} from "../../src/types/mailer.types.js";

/** Courriel remis, avec l'alias `sujet` de l'objet. */
export type MessageCourrielMemoire = Courriel & { readonly sujet: string };

/** Tentative d'envoi et son statut. */
export interface TentativeEnvoi {
  readonly destinataire: string;
  statut: "en_attente" | "succes" | "echec";
}

/** Transport mémoire exposé aux tests. */
export interface TransportCourrielMemoire extends TransportCourriel {
  /** Courriels effectivement remis (vidable par `length = 0`). */
  readonly messages: MessageCourrielMemoire[];
  /** Toutes les tentatives, dans l'ordre. */
  readonly tentatives: TentativeEnvoi[];
  /** Suspend les prochains envois jusqu'à `terminerEnvoi`. */
  readonly bloquerEnvois: () => void;
  /** Termine l'envoi suspendu le plus ancien vers `destinataire`. */
  readonly terminerEnvoi: (
    destinataire: string,
    resultat: "succes" | "echec",
  ) => Promise<void>;
  /** Nombre d'envois suspendus. */
  readonly nombreEnAttente: () => number;
  /** Attend la fin des envois non suspendus. */
  readonly attendreEnvoi: () => Promise<void>;
  /** Alias de `attendreEnvoi`. */
  readonly synchroniser: () => Promise<void>;
  /** Alias de `attendreEnvoi`. */
  readonly attendreFinEnvois: () => Promise<void>;
}

interface EnvoiSuspendu {
  readonly tentative: TentativeEnvoi;
  readonly conclure: (resultat: "succes" | "echec") => void;
}

/**
 * Crée un transport de courriel en mémoire.
 *
 * @returns Le transport pilotable.
 */
export function creerTransportCourrielMemoire(): TransportCourrielMemoire {
  const messages: MessageCourrielMemoire[] = [];
  const tentatives: TentativeEnvoi[] = [];
  const suspendus: EnvoiSuspendu[] = [];
  const enCours = new Set<Promise<void>>();
  let bloque = false;

  const remettre = (courriel: Courriel, tentative: TentativeEnvoi): void => {
    tentative.statut = "succes";
    messages.push({ ...courriel, sujet: courriel.objet });
  };

  const envoyer = (courriel: Courriel): Promise<void> => {
    const tentative: TentativeEnvoi = {
      destinataire: courriel.destinataire,
      statut: "en_attente",
    };
    tentatives.push(tentative);
    if (!bloque) {
      remettre(courriel, tentative);
      return Promise.resolve();
    }
    const envoi = new Promise<void>((resolve, reject) => {
      suspendus.push({
        tentative,
        conclure: (resultat) => {
          if (resultat === "succes") {
            remettre(courriel, tentative);
            resolve();
          } else {
            tentative.statut = "echec";
            reject(new Error("Envoi SMTP refusé (double de test)."));
          }
        },
      });
    });
    const suivi = envoi.catch(() => undefined);
    enCours.add(suivi);
    void suivi.finally(() => enCours.delete(suivi));
    return envoi;
  };

  const attendreEnvoi = async (): Promise<void> => {
    // Laisse les envois « fire-and-forget » démarrer avant d'attendre.
    // node:timers/promises : non remplacé par vi.useFakeTimers (global seul).
    await tourSuivant();
    const actifs = [...enCours].filter(() => suspendus.length === 0);
    await Promise.all(actifs);
  };

  return {
    envoyer,
    messages,
    tentatives,
    bloquerEnvois: () => {
      bloque = true;
    },
    terminerEnvoi: async (destinataire, resultat) => {
      const index = suspendus.findIndex(
        (s) => s.tentative.destinataire === destinataire,
      );
      const [envoi] = index >= 0 ? suspendus.splice(index, 1) : [];
      envoi?.conclure(resultat);
      await tourSuivant();
    },
    nombreEnAttente: () => suspendus.length,
    attendreEnvoi,
    synchroniser: attendreEnvoi,
    attendreFinEnvois: attendreEnvoi,
  };
}
