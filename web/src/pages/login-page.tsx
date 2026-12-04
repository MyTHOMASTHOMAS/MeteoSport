/**
 * [WEB-PG-001] Écran de connexion (`SPEC-AUTH-02`, `ADR-004`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import {
  useInRouterContext,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import { LoginForm } from "../components/features/auth/login-form.js";
import { Card } from "../components/ui/card.js";
import {
  PARAM_MOTIF_REDIRECTION,
  ROUTE_ACCUEIL,
  ROUTE_INSCRIPTION,
  ROUTE_REINITIALISATION_DEMANDE,
} from "../constants/routes.constants.js";
import styles from "./pages.module.css";

interface LoginPageContenuProps {
  readonly motifRedirection: string | null;
  readonly onSucces?: () => void;
  readonly onDemanderReinitialisation?: () => void;
  readonly onAllerInscription?: () => void;
}

function LoginPageContenu(props: LoginPageContenuProps): JSX.Element {
  return (
    <section className={styles.page} aria-label="Connexion">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Connexion</h1>
        <p className={styles.pageSubtitle}>
          Accédez à vos prévisions trail, pêche et comparateur.
        </p>
      </header>
      <Card>
        <LoginForm
          motifRedirection={props.motifRedirection}
          onSucces={props.onSucces}
          onDemanderReinitialisation={props.onDemanderReinitialisation}
          onAllerInscription={props.onAllerInscription}
        />
      </Card>
    </section>
  );
}

function LoginPageRouteur(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const motifRedirection = searchParams.get(PARAM_MOTIF_REDIRECTION);

  return (
    <LoginPageContenu
      motifRedirection={motifRedirection}
      onSucces={() => {
        void navigate(ROUTE_ACCUEIL, { replace: true });
      }}
      onDemanderReinitialisation={() => {
        void navigate(ROUTE_REINITIALISATION_DEMANDE);
      }}
      onAllerInscription={() => {
        void navigate(ROUTE_INSCRIPTION);
      }}
    />
  );
}

/**
 * Écran de connexion à l'application.
 *
 * @returns Élément page de connexion JSX.
 */
export function LoginPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <LoginPageRouteur />;
  }
  return <LoginPageContenu motifRedirection={null} />;
}
