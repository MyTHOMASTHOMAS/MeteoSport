/**
 * [WEB-HK-017] Liste, création, modification et retrait des alertes par
 * l'administration (`SPEC-ADMIN-02`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type {
  AlerteAdmin,
  DemandeAlerte,
  ListeAlertesAdmin,
} from "@meteosport/shared/types/admin.types.js";
import { useCallback, useState } from "react";

import {
  creerAlerteAdmin,
  listerAlertesAdmin,
  modifierAlerteAdmin,
  type ReponseRetraitAlerte,
  retirerAlerteAdmin,
} from "../api/admin.api.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";

/** Interface publique retournée par `useAdminAlerts`. */
export interface EtatHookAlertesAdmin {
  /** Liste des alertes chargées. */
  readonly alertes: readonly AlerteAdmin[];
  /** Indique si le chargement de la liste est en cours. */
  readonly isChargement: boolean;
  /** Indique si une mutation (création, modification, retrait) est en cours. */
  readonly isEnCours: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Charge la liste complète des alertes depuis `/api/admin/alertes`. */
  readonly chargerAlertes: () => Promise<ResultatHttp<ListeAlertesAdmin>>;
  /** Crée une nouvelle alerte et l'ajoute à la liste courante. */
  readonly creerAlerte: (
    corps: DemandeAlerte,
  ) => Promise<ResultatHttp<AlerteAdmin>>;
  /** Modifie une alerte existante et met à jour la liste courante. */
  readonly modifierAlerte: (
    alerteId: string,
    corps: DemandeAlerte,
  ) => Promise<ResultatHttp<AlerteAdmin>>;
  /** Retire une alerte existante et la retire de la liste courante. */
  readonly retirerAlerte: (
    alerteId: string,
  ) => Promise<ResultatHttp<ReponseRetraitAlerte>>;
}

/**
 * Extrait un message utilisateur d'un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message lisible.
 */
function messageEchecAlertes(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook d'administration pour gérer le cycle de vie des alertes.
 *
 * @returns Liste des alertes et actions CRUD associées.
 */
export function useAdminAlerts(): EtatHookAlertesAdmin {
  const [alertes, setAlertes] = useState<readonly AlerteAdmin[]>([]);
  const [isChargement, setIsChargement] = useState(false);
  const [isEnCours, setIsEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerAlertes = useCallback(async (): Promise<
    ResultatHttp<ListeAlertesAdmin>
  > => {
    setIsChargement(true);
    setErreur(null);
    try {
      const resultat = await listerAlertesAdmin();
      if (resultat.ok) {
        setAlertes(resultat.donnees.alertes);
        return resultat;
      }
      setErreur(messageEchecAlertes(resultat));
      return resultat;
    } finally {
      setIsChargement(false);
    }
  }, []);

  const creerAlerte = useCallback(
    async (corps: DemandeAlerte): Promise<ResultatHttp<AlerteAdmin>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await creerAlerteAdmin(corps);
        if (resultat.ok) {
          setAlertes((precedentes) => [...precedentes, resultat.donnees]);
          return resultat;
        }
        setErreur(messageEchecAlertes(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  const modifierAlerte = useCallback(
    async (
      alerteId: string,
      corps: DemandeAlerte,
    ): Promise<ResultatHttp<AlerteAdmin>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await modifierAlerteAdmin(alerteId, corps);
        if (resultat.ok) {
          setAlertes((precedentes) =>
            precedentes.map((alerte) =>
              alerte.id === alerteId ? resultat.donnees : alerte,
            ),
          );
          return resultat;
        }
        setErreur(messageEchecAlertes(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  const retirerAlerte = useCallback(
    async (alerteId: string): Promise<ResultatHttp<ReponseRetraitAlerte>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await retirerAlerteAdmin(alerteId);
        if (resultat.ok) {
          setAlertes((precedentes) =>
            precedentes.filter((alerte) => alerte.id !== alerteId),
          );
          return resultat;
        }
        setErreur(messageEchecAlertes(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  return {
    alertes,
    isChargement,
    isEnCours,
    erreur,
    chargerAlertes,
    creerAlerte,
    modifierAlerte,
    retirerAlerte,
  };
}
