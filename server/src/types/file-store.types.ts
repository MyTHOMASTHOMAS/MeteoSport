/**
 * [SRV-TYP-013] Port de lecture des données de démarrage (`SPEC-ARCH-05`,
 * `SPEC-REF-04`, `ADR-003`, `ADR-007`, `ADR-008`) : variables
 * d'environnement brutes, fichiers de données (découpage météo, tables de
 * règles, fichiers d'import, schéma XSD GPX) et écriture des rapports.
 * `libs/env/env-reader.lib.ts` en implémente la partie environnement,
 * `libs/fs/` la partie fichiers. Les valeurs lues ne sont pas validées ici :
 * la validation se fait par les schémas de `config/`.
 *
 * @packageDocumentation
 */

/** Variables d'environnement brutes, non validées. */
export type EnvironnementBrut = Readonly<Record<string, string | undefined>>;

/** Contenu d'un rapport : texte écrit tel quel, autre valeur sérialisée en JSON. */
export type ContenuRapport =
  string | Readonly<Record<string, unknown>> | readonly unknown[];

/** Lecteur des données de démarrage et écrivain des rapports. */
export interface LecteurDonneesDemarrage {
  /** Renvoie une copie des variables d'environnement brutes. */
  readonly lireEnvironnementBrut: () => EnvironnementBrut;
  /** Lit un fichier texte UTF-8 ; rejette si le fichier est absent ou illisible. */
  readonly lireFichierTexte: (chemin: string) => Promise<string>;
  /** Lit et analyse un fichier JSON ; rejette si absent ou si le JSON est invalide. */
  readonly lireFichierJson: (chemin: string) => Promise<unknown>;
  /** Écrit un rapport (zones absentes, compte rendu d'import), en créant le dossier. */
  readonly ecrireRapport: (
    chemin: string,
    contenu: ContenuRapport,
  ) => Promise<void>;
}
