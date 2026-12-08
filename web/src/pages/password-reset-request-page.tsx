/**
 * [WEB-PG-003] Écran de demande du lien de réinitialisation du mot de passe
 * (`SPEC-AUTH-04`, `ECR-CPT-03`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import {
  Navigate,
  useInRouterContext,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { PasswordResetRequestForm } from "../components/features/auth/password-reset-request-form.js";
import { Card } from "../components/ui/card.js";
import {
  ROUTE_CONNEXION,
  ROUTE_REINITIALISATION,
} from "../constants/routes.constants.js";
import styles from "./pages.module.css";

interface PasswordResetRequestContenuProps {
  readonly onRetourConnexion?: () => void;
}

function PasswordResetRequestContenu(
  props: PasswordResetRequestContenuProps,
): JSX.Element {
  return (
    <section
      className={styles.page}
      aria-label="Demande de réinitialisation du mot de passe"
    >
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Mot de passe oublié</h1>
        <p className={styles.pageSubtitle}>
          Saisissez votre adresse e-mail pour recevoir un lien de
          réinitialisation.
        </p>
      </header>
      <Card>
        <PasswordResetRequestForm onRetourConnexion={props.onRetourConnexion} />
      </Card>
    </section>
  );
}

function PasswordResetRequestRouteur(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const jeton = searchParams.get("jeton")?.trim() ?? "";

  if (jeton.length > 0) {
    return (
      <Navigate
        to={`${ROUTE_REINITIALISATION}?${searchParams.toString()}`}
        replace
      />
    );
  }

  return (
    <PasswordResetRequestContenu
      onRetourConnexion={() => {
        void navigate(ROUTE_CONNEXION);
      }}
    />
  );
}

/**
 * Écran de demande de lien de réinitialisation du mot de passe.
 *
 * @returns Élément page de demande de réinitialisation JSX.
 */
export function PasswordResetRequestPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <PasswordResetRequestRouteur />;
  }
  return <PasswordResetRequestContenu />;
}
