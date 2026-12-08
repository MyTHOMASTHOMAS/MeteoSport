/**
 * [WEB-HK-015] Validation du tracé (avec confirmation explicite si requise),
 * téléchargement du fichier `.gpx` et annulation à toute modification
 * (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`).
 *
 * @packageDocumentation
 */
import type { TypeTrajet } from '@meteosport/shared/constants/trail.constants.js';
import { schemaIssueValidation } from '@meteosport/shared/schemas/gpx.schema.js';
import type {
  IssueValidation,
  RappelValidation,
  TraceValide,
} from '@meteosport/shared/types/gpx.types.js';
import type { Trajet } from '@meteosport/shared/types/itinerary.types.js';
import { useCallback, useEffect, useState } from 'react';

import { telechargerFichierGpx, validerTraceGpx } from '../api/gpx.api.js';
import { LABEL_HORS_CONNEXION, LABEL_RECONNECTER } from '../constants/labels.constants.js';
import { telechargerFichierBlob } from '../libs/download/file-download.lib.js';
import { trailSearchStore } from '../stores/trail-search.store.js';
import type { EchecHttp, ResultatFichierHttp, ResultatHttp } from '../types/http.types.js';
import { useStore } from './use-store.hook.js';

/** Interface publique retournée par `useGpxExport`. */
export interface EtatHookExportGpx {
  /** Tracé actuellement validé pour l'export, ou `null`. */
  readonly traceValide: TraceValide | null;
  /** Indique si un tracé validé est prêt à être téléchargé. */
  readonly estTraceValide: boolean;
  /** Rappel de sécurité nécessitant une confirmation explicite. */
  readonly rappelConfirmation: RappelValidation | null;
  /** Avertissements non bloquants renvoyés lors de la validation. */
  readonly avertissements: readonly string[];
  /** Trajet conseillé recalculé si la validation est refusée. */
  readonly trajetConseilleRecalcule: Trajet | null;
  /** Indique si une validation de tracé est en cours. */
  readonly isValidationEnCours: boolean;
  /** Indique si le téléchargement du fichier GPX est en cours. */
  readonly isTelechargementEnCours: boolean;
  /** Message d'erreur réseau ou de conformité éventuel. */
  readonly erreur: string | null;
  /** Motif de l'annulation de la validation par le serveur, ou `null`. */
  readonly refus: string | null;
  /** Referme l'écran d'annulation, en gardant le trajet recalculé. */
  readonly fermerRefus: () => void;
  /** Valide le tracé affiché auprès du serveur avant téléchargement. */
  readonly valider: (
    type: TypeTrajet,
    isConfirmation?: boolean,
  ) => Promise<ResultatHttp<IssueValidation>>;
  /** Télécharge le fichier `.gpx` du tracé validé via `WEB-LIB-005`. */
  readonly telecharger: (isConfirmation?: boolean) => Promise<ResultatFichierHttp>;
  /** Annule manuellement la validation et efface les messages d'export. */
  readonly annulerValidation: () => void;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecGpx(echec: EchecHttp): string {
  if (echec.type === 'hors_connexion') {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Lit la décision de sécurité portée par un refus de téléchargement.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Confirmation ou annulation demandée par le serveur, sinon `null`.
 */
function lireDecision(
  echec: EchecHttp,
): Exclude<IssueValidation, { readonly issue: 'valide' }> | null {
  if (echec.type !== 'refus') {
    return null;
  }
  const lecture = schemaIssueValidation.safeParse(echec.donnees);
  if (!lecture.success || lecture.data.issue === 'valide') {
    return null;
  }
  return lecture.data;
}

/**
 * Hook gérant la validation de sécurité d'un tracé trail et son export GPX.
 *
 * @returns État d'export GPX et actions de validation/téléchargement.
 */
export function useGpxExport(): EtatHookExportGpx {
  const etatMagasin = useStore(trailSearchStore);
  const [rappelConfirmation, setRappelConfirmation] = useState<RappelValidation | null>(null);
  const [avertissements, setAvertissements] = useState<readonly string[]>([]);
  const [trajetConseilleRecalcule, setTrajetConseilleRecalcule] = useState<Trajet | null>(null);
  const [isValidationEnCours, setIsValidationEnCours] = useState(false);
  const [isTelechargementEnCours, setIsTelechargementEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);

  useEffect(() => {
    setRappelConfirmation(null);
    setAvertissements([]);
    setTrajetConseilleRecalcule(null);
    setErreur(null);
    setRefus(null);
  }, [etatMagasin.criteres, etatMagasin.resultat, etatMagasin.trajetChoisiIndex]);

  const appliquerIssueValidation = useCallback((issueValidation: IssueValidation): void => {
    switch (issueValidation.issue) {
      case 'valide':
        trailSearchStore.definirTraceValide(issueValidation.traceValide);
        setAvertissements(issueValidation.avertissements);
        return;
      case 'confirmation_requise':
        trailSearchStore.definirTraceValide(null);
        setRappelConfirmation(issueValidation.rappel);
        return;
      case 'refuse':
        trailSearchStore.definirTraceValide(null);
        setRefus(issueValidation.message);
        setTrajetConseilleRecalcule(issueValidation.trajetConseilleRecalcule);
        return;
    }
  }, []);

  const valider = useCallback(
    async (type: TypeTrajet, isConfirmation = false): Promise<ResultatHttp<IssueValidation>> => {
      setIsValidationEnCours(true);
      setErreur(null);
      setRappelConfirmation(null);
      setAvertissements([]);
      setTrajetConseilleRecalcule(null);
      setRefus(null);
      try {
        const reponse = await validerTraceGpx({
          type,
          confirmation: isConfirmation,
        });
        if (reponse.ok) {
          appliquerIssueValidation(reponse.donnees);
          return reponse;
        }
        setErreur(messageEchecGpx(reponse));
        return reponse;
      } finally {
        setIsValidationEnCours(false);
      }
    },
    [appliquerIssueValidation],
  );

  const telecharger = useCallback(
    async (isConfirmation?: boolean): Promise<ResultatFichierHttp> => {
      setIsTelechargementEnCours(true);
      setErreur(null);
      setRappelConfirmation(null);
      try {
        const reponse = await telechargerFichierGpx(isConfirmation);
        if (reponse.ok) {
          telechargerFichierBlob(reponse.contenu, reponse.nomFichier);
          return reponse;
        }
        const decision = lireDecision(reponse);
        if (decision === null) {
          setErreur(messageEchecGpx(reponse));
        } else if (decision.issue === 'confirmation_requise') {
          // La validation reste en place : confirmer relance le téléchargement.
          setRappelConfirmation(decision.rappel);
        } else {
          appliquerIssueValidation(decision);
        }
        return reponse;
      } finally {
        setIsTelechargementEnCours(false);
      }
    },
    [appliquerIssueValidation],
  );

  const annulerValidation = useCallback((): void => {
    trailSearchStore.definirTraceValide(null);
    setRappelConfirmation(null);
    setAvertissements([]);
    setTrajetConseilleRecalcule(null);
    setErreur(null);
    setRefus(null);
  }, []);

  const fermerRefus = useCallback((): void => setRefus(null), []);

  return {
    traceValide: etatMagasin.traceValide,
    estTraceValide: etatMagasin.traceValide !== null,
    rappelConfirmation,
    avertissements,
    trajetConseilleRecalcule,
    isValidationEnCours,
    isTelechargementEnCours,
    erreur,
    refus,
    fermerRefus,
    valider,
    telecharger,
    annulerValidation,
  };
}
