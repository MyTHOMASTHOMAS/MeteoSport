/**
 * [WEB-HK-018] Consultation et modification des paramètres métier par
 * l'administration (`SPEC-ADMIN-03`, `SPEC-ARCH-05`, `ADR-003`).
 *
 * @packageDocumentation
 */
import type {
  DemandeModificationParametre,
  ListeParametres,
  Parametre,
} from "@meteosport/shared/types/admin.types.js";
import { useCallback, useState } from "react";

import {
  listerParametresAdmin,
  modifierParametreAdmin,
} from "../api/admin.api.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";

/** Interface publique retournée par `useAdminParameters`. */
export interface EtatHookParametresAdmin {
  /** Catalogue des paramètres métier chargés. */
  readonly parametres: readonly Parametre[];
  /** Indique si le chargement initial est en cours. */
  readonly isChargement: boolean;
  /** Indique si une modification de paramètre est en cours. */
  readonly isEnCours: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Charge les paramètres depuis `/api/admin/parametres`. */
  readonly chargerParametres: () => Promise<ResultatHttp<ListeParametres>>;
  /** Modifie la valeur d'un paramètre et met à jour la liste locale. */
  readonly modifierParametre: (
    corps: DemandeModificationParametre,
  ) => Promise<ResultatHttp<Parametre>>;
}

/**
 * Extrait un message lisible d'un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecParametres(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook d'administration pour consulter et modifier les paramètres métier.
 *
 * @returns Catalogue des paramètres et actions associées.
 */
export function useAdminParameters(): EtatHookParametresAdmin {
  const [parametres, setParametres] = useState<readonly Parametre[]>([]);
  const [isChargement, setIsChargement] = useState(false);
  const [isEnCours, setIsEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerParametres = useCallback(async (): Promise<
    ResultatHttp<ListeParametres>
  > => {
    setIsChargement(true);
    setErreur(null);
    try {
      const resultat = await listerParametresAdmin();
      if (resultat.ok) {
        setParametres(resultat.donnees.parametres);
        return resultat;
      }
      setErreur(messageEchecParametres(resultat));
      return resultat;
    } finally {
      setIsChargement(false);
    }
  }, []);

  const modifierParametre = useCallback(
    async (
      corps: DemandeModificationParametre,
    ): Promise<ResultatHttp<Parametre>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await modifierParametreAdmin(corps);
        if (resultat.ok) {
          setParametres((precedents) =>
            precedents.map((parametre) =>
              parametre.cle === resultat.donnees.cle
                ? resultat.donnees
                : parametre,
            ),
          );
          return resultat;
        }
        setErreur(messageEchecParametres(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  return {
    parametres,
    isChargement,
    isEnCours,
    erreur,
    chargerParametres,
    modifierParametre,
  };
}
