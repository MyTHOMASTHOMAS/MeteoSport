/**
 * [WEB-PG-005] Conditions d'utilisation et politique de confidentialité
 * (`SPEC-AUTH-01` AC-9, `ECR-PUB-03`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from "react";
import { Link, useInRouterContext, useSearchParams } from "react-router-dom";

import {
  LegalDocuments,
  type TypeDocumentLegal,
} from "../components/features/auth/legal-documents.js";
import { Card } from "../components/ui/card.js";
import { Tabs, type TabItem } from "../components/ui/tabs.js";
import { ROUTE_ACCUEIL } from "../constants/routes.constants.js";
import styles from "./pages.module.css";

const ONGLETS_LEGAUX: readonly TabItem[] = Object.freeze([
  Object.freeze({
    id: "cgu",
    label: "Conditions d'utilisation",
    content: (
      <Card>
        <LegalDocuments documentActif="cgu" />
      </Card>
    ),
  }),
  Object.freeze({
    id: "politique",
    label: "Politique de confidentialité",
    content: (
      <Card>
        <LegalDocuments documentActif="politique" />
      </Card>
    ),
  }),
]);

interface LegalPageContenuProps {
  readonly documentInitial: TypeDocumentLegal;
  readonly isDansRouteur: boolean;
}

function LegalPageContenu(props: LegalPageContenuProps): JSX.Element {
  const [documentActif, setDocumentActif] = useState<TypeDocumentLegal>(
    props.documentInitial,
  );

  return (
    <section className={styles.page} aria-label="Mentions légales">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>
          CGU et politique de confidentialité
        </h1>
        <p className={styles.pageSubtitle}>
          Consultez les conditions générales d&apos;utilisation et la politique
          de confidentialité en vigueur.
        </p>
      </header>
      <Tabs
        items={ONGLETS_LEGAUX}
        activeId={documentActif}
        ariaLabel="Documents légaux"
        onChange={(id) => {
          setDocumentActif(id === "politique" ? "politique" : "cgu");
        }}
      />
      <div className={styles.actionsRow}>
        {props.isDansRouteur ? (
          <Link to={ROUTE_ACCUEIL} className={styles.inlineLink}>
            Retour à l&apos;accueil
          </Link>
        ) : (
          <a href={ROUTE_ACCUEIL} className={styles.inlineLink}>
            Retour à l&apos;accueil
          </a>
        )}
      </div>
    </section>
  );
}

function LegalPageRouteur(): JSX.Element {
  const [searchParams] = useSearchParams();
  const docParam = searchParams.get("doc");
  const documentInitial: TypeDocumentLegal =
    docParam === "politique" ? "politique" : "cgu";
  return <LegalPageContenu documentInitial={documentInitial} isDansRouteur />;
}

/**
 * Page publique présentant les CGU et la politique de confidentialité.
 *
 * @returns Élément page légale JSX.
 */
export function LegalPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <LegalPageRouteur />;
  }
  return <LegalPageContenu documentInitial="cgu" isDansRouteur={false} />;
}
