/**
 * [WEB-PG-002] Écran d'inscription ; une inscription réussie redirige vers
 * `WEB-PG-014` en mode « bienvenue » (`SPEC-AUTH-01`, `ECR-CPT-04`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";
import { Link, useInRouterContext, useNavigate } from "react-router-dom";

import { RegistrationForm } from "../components/features/auth/registration-form.js";
import { Card } from "../components/ui/card.js";
import {
  PARAM_BIENVENUE,
  ROUTE_CONNEXION,
  ROUTE_PROFIL,
} from "../constants/routes.constants.js";
import styles from "./pages.module.css";

interface RegistrationPageContenuProps {
  readonly isDansRouteur: boolean;
  readonly onSucces?: () => void;
}

function RegistrationPageContenu(
  props: RegistrationPageContenuProps,
): JSX.Element {
  return (
    <section className={styles.page} aria-label="Inscription">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Créer un compte</h1>
        <p className={styles.pageSubtitle}>
          Suivez les étapes pour configurer votre compte MeteoSport.
        </p>
      </header>
      <Card>
        <RegistrationForm onSucces={props.onSucces} />
      </Card>
      <div className={styles.actionsRow}>
        {props.isDansRouteur ? (
          <Link to={ROUTE_CONNEXION} className={styles.inlineLink}>
            Déjà inscrit ? Se connecter
          </Link>
        ) : (
          <a href={ROUTE_CONNEXION} className={styles.inlineLink}>
            Déjà inscrit ? Se connecter
          </a>
        )}
      </div>
    </section>
  );
}

function RegistrationPageRouteur(): JSX.Element {
  const navigate = useNavigate();

  return (
    <RegistrationPageContenu
      isDansRouteur
      onSucces={() => {
        void navigate(`${ROUTE_PROFIL}?${PARAM_BIENVENUE}=1`, {
          replace: true,
        });
      }}
    />
  );
}

/**
 * Écran d'inscription guidée en quatre étapes.
 *
 * @returns Élément page d'inscription JSX.
 */
export function RegistrationPage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RegistrationPageRouteur />;
  }
  return <RegistrationPageContenu isDansRouteur={false} />;
}
