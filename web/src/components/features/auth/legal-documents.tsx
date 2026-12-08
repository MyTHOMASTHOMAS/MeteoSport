/**
 * [WEB-FT-040] Affichage des CGU et de la politique de confidentialité avec la
 * version en vigueur issue de `shared/`, ouvrable depuis l'inscription sans
 * perte de saisie, la page légale ou le profil (`SPEC-AUTH-01` AC-9, AC-11).
 *
 * @packageDocumentation
 */
import { type JSX, useId } from "react";

import {
  CGU_DOCUMENT,
  POLITIQUE_CONFIDENTIALITE_DOCUMENT,
} from "../../../constants/legal.constants.js";
import { Badge } from "../../ui/badge.js";
import { Button } from "../../ui/button.js";
import styles from "./auth-features.module.css";

/** Type de document légal affichable par {@link LegalDocuments}. */
export type TypeDocumentLegal = "cgu" | "politique";

/** Propriétés du composant {@link LegalDocuments}. */
export interface LegalDocumentsProps {
  /** Document légal à afficher (`cgu` ou `politique`). */
  readonly documentActif: TypeDocumentLegal;
  /** Action de retour optionnelle (ex. « Revenir à l'inscription »). */
  readonly onRetour?: () => void;
  /** Libellé personnalisé du bouton de retour. */
  readonly libelleRetour?: string;
}

/**
 * Affiche le document légal demandé (CGU ou politique de confidentialité) avec
 * sa version en vigueur et un bouton de retour optionnel.
 *
 * @param props Propriétés du composant de documents légaux.
 * @returns Élément document légal JSX.
 */
export function LegalDocuments(props: LegalDocumentsProps): JSX.Element {
  const titleId = useId();
  const doc =
    props.documentActif === "cgu"
      ? CGU_DOCUMENT
      : POLITIQUE_CONFIDENTIALITE_DOCUMENT;
  const testId =
    props.documentActif === "cgu"
      ? "legal-documents-cgu"
      : "legal-documents-politique";

  return (
    <section
      role="region"
      aria-labelledby={titleId}
      data-testid={testId}
      className={styles.legalDocument}
    >
      <header className={styles.legalHeader}>
        <h2 id={titleId} className={styles.legalTitle}>
          {doc.titre}
        </h2>
        <Badge tone="neutral">Version {doc.version}</Badge>
      </header>
      {doc.sections.map((section) => (
        <article key={section.titre}>
          <h3 className={styles.legalSectionTitle}>{section.titre}</h3>
          {section.paragraphes.map((paragraphe) => (
            <p key={paragraphe} className={styles.legalParagraph}>
              {paragraphe}
            </p>
          ))}
        </article>
      ))}
      {props.onRetour ? (
        <div className={styles.actions}>
          <Button variant="secondary" onClick={props.onRetour}>
            {props.libelleRetour ?? "Revenir à l'inscription"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
