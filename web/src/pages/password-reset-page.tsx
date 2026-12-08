/**
 * [WEB-PG-004] Écran de saisie du nouveau mot de passe à partir du lien de
 * réinitialisation (`SPEC-AUTH-04`, `CASE-AUTH-70`, `CASE-AUTH-78`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { Link, useInRouterContext, useSearchParams } from "react-router-dom";

import { PasswordResetForm } from "../components/features/auth/password-reset-form.js";
import { AlertBanner } from "../components/ui/alert-banner.js";
import { Card } from "../components/ui/card.js";
import {
  ROUTE_CONNEXION,
  ROUTE_REINITIALISATION_DEMANDE,
} from "../constants/routes.constants.js";
import styles from "./pages.module.css";

interface PasswordResetContenuProps {
  readonly jeton: string;
  readonly isDansRouteur: boolean;
}

function PasswordResetContenu(props: PasswordResetContenuProps): JSX.Element {
  return (
    <section className={styles.page} aria-label="Réinitialisation d'accès">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Nouveau mot de passe</h1>
        <p className={styles.pageSubtitle}>
          Définissez un nouveau mot de passe pour votre compte.
        </p>
      </header>
      <Card>
        {props.jeton.length > 0 ? (
          <PasswordResetForm jeton={props.jeton} />
        ) : (
          <div className={styles.stack}>
            <AlertBanner tone="warning">
              Lien de réinitialisation invalide ou incomplet.
            </AlertBanner>
            {props.isDansRouteur ? (
              <Link
                to={ROUTE_REINITIALISATION_DEMANDE}
                className={styles.inlineLink}
              >
                Demander un nouveau lien
              </Link>
            ) : (
              <a
                href={ROUTE_REINITIALISATION_DEMANDE}
                className={styles.inlineLink}
              >
                Demander un nouveau lien
              </a>
            )}
          </div>
        )}
      </Card>
      <div className={styles.actionsRow}>
        {props.isDansRouteur ? (
          <Link to={ROUTE_CONNEXION} className={styles.inlineLink}>
            Retour à la connexion
          </Link>
        ) : (
          <a href={ROUTE_CONNEXION} className={styles.inlineLink}>
            Retour à la connexion
          </a>
        )}
      </div>
    </section>
  );
}

function PasswordResetRouteur(): JSX.Element {
  const [searchParams] = useSearchParams();
  const jeton = searchParams.get("jeton")?.trim() ?? "";
  return <PasswordResetContenu jeton={jeton} isDansRouteur />;
}

/**
 * Écran de définition d'un nouveau mot de passe après ouverture du lien reçu.
 *
 * @returns Élément page de réinitialisation JSX.
 */
export function PasswordResetPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <PasswordResetRouteur />;
  }
  return <PasswordResetContenu jeton="" isDansRouteur={false} />;
}
