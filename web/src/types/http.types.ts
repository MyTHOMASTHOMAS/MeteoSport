/**
 * [WEB-TYP-004] Types des issues d'un appel au client HTTP
 * (`SPEC-ARCH-04`, `SPEC-ARCH-06`, `ADR-006`).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */

/** Issue d'échec partagée entre appels JSON et téléchargements de fichiers. */
export type EchecHttp =
  | {
      readonly ok: false;
      readonly type: 'refus';
      readonly statut: number;
      readonly message: string;
      /** Corps JSON du refus, à valider par l'appelant avant usage. */
      readonly donnees?: unknown;
    }
  | {
      readonly ok: false;
      readonly type: 'session_absente';
      readonly statut: 401;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly type: 'hors_connexion';
    }
  | {
      readonly ok: false;
      readonly type: 'service_indisponible';
      readonly statut: number | null;
      readonly message: string;
    };

/** Résultat typé d'un appel JSON vers l'API. */
export type ResultatHttp<T> =
  | {
      readonly ok: true;
      readonly statut: number;
      readonly donnees: T;
    }
  | EchecHttp;

/** Résultat typé d'un téléchargement de fichier binaire ou XML/GPX depuis l'API. */
export type ResultatFichierHttp =
  | {
      readonly ok: true;
      readonly statut: number;
      readonly contenu: Blob;
      readonly nomFichier: string;
    }
  | EchecHttp;
