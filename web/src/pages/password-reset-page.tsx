/**
 * [WEB-PG-004] Écran de saisie du nouveau mot de passe à partir du lien de
 * réinitialisation (`SPEC-AUTH-04`, `CASE-AUTH-70`, `CASE-AUTH-78`).
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';
import { Link, useInRouterContext, useNavigate, useSearchParams } from 'react-router-dom';

import { InvalidResetLink } from '../components/features/auth/invalid-reset-link.js';
import { PasswordResetForm } from '../components/features/auth/password-reset-form.js';
import { Card } from '../components/ui/card.js';
import {
  MOTIF_MOT_DE_PASSE_MODIFIE,
  PARAM_MOTIF_REDIRECTION,
  ROUTE_CONNEXION,
} from '../constants/routes.constants.js';
import styles from './pages.module.css';

interface PasswordResetContenuProps {
  readonly jeton: string;
  readonly isDansRouteur: boolean;
  readonly onSucces?: () => void;
}

function PasswordResetContenu(props: PasswordResetContenuProps): JSX.Element {
  return (
    <section className={styles.page} aria-label="Réinitialisation d'accès">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Nouveau mot de passe</h1>
        <p className={styles.pageSubtitle}>Définissez un nouveau mot de passe pour votre compte.</p>
      </header>
      <Card>
        {props.jeton.length > 0 ? (
          <PasswordResetForm jeton={props.jeton} onSucces={props.onSucces} />
        ) : (
          <InvalidResetLink />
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
  const jeton = searchParams.get('jeton')?.trim() ?? '';
  const navigate = useNavigate();
  return (
    <PasswordResetContenu
      jeton={jeton}
      isDansRouteur
      onSucces={() => {
        void navigate(
          `${ROUTE_CONNEXION}?${PARAM_MOTIF_REDIRECTION}=${MOTIF_MOT_DE_PASSE_MODIFIE}`,
          {
            replace: true,
          },
        );
      }}
    />
  );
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
