/**
 * [WEB-PG-014] Profil, classement des sports, consentement, mot de passe,
 * accès aux CGU et à la politique de confidentialité (`WEB-FT-040`), entrée
 * « Administration » visible avec le rôle (`ECR-CPT-05`), export, déconnexion
 * et suppression du compte ; mode « bienvenue » après inscription (`ECR-CPT-04`).
 *
 * @packageDocumentation
 */
import { ROLE_ADMINISTRATEUR } from '@meteosport/shared/constants/role.constants.js';
import type { Consentement, Profil } from '@meteosport/shared/types/profile.types.js';
import { versFuseauReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { type JSX, useEffect, useState } from 'react';
import { useInRouterContext, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { InstallButton } from '../components/features/app-shell/install-button.js';
import { ConsentForm } from '../components/features/auth/consent-form.js';
import {
  LegalDocuments,
  type TypeDocumentLegal,
} from '../components/features/auth/legal-documents.js';
import { PasswordChangeForm } from '../components/features/auth/password-change-form.js';
import { AccountDataActions } from '../components/features/profile/account-data-actions.js';
import { FavoriteSportsRanking } from '../components/features/profile/favorite-sports-ranking.js';
import { ProfileForm } from '../components/features/profile/profile-form.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Card } from '../components/ui/card.js';
import {
  PARAM_BIENVENUE,
  ROUTE_ACCUEIL,
  ROUTE_ADMIN_SENTIERS,
  ROUTE_CONNEXION,
} from '../constants/routes.constants.js';
import { useProfile } from '../hooks/use-profile.hook.js';
import { useSession } from '../hooks/use-session.hook.js';
import styles from './pages.module.css';

interface ObjetConsentementPartiel {
  readonly accorde?: boolean;
  readonly consentement?: boolean;
  readonly consentementActif?: boolean;
}

function lireBooleenConsentement(
  valeur: unknown,
  cle: keyof ObjetConsentementPartiel,
): boolean | null {
  if (typeof valeur !== 'object' || valeur === null) {
    return null;
  }
  const brut = (valeur as ObjetConsentementPartiel)[cle];
  return typeof brut === 'boolean' ? brut : null;
}

function lireConsentementActif(
  consentement: Consentement | null,
  profil: Profil | null,
  isModeBienvenue: boolean,
): boolean {
  const depuisConsentement =
    lireBooleenConsentement(consentement, 'accorde') ??
    lireBooleenConsentement(consentement, 'consentement');
  if (depuisConsentement !== null) return depuisConsentement;
  const depuisProfil =
    lireBooleenConsentement(profil, 'consentementActif') ??
    lireBooleenConsentement(profil, 'consentement');
  if (depuisProfil !== null) return depuisProfil;
  return isModeBienvenue;
}

function normaliserProfil(profil: Profil | null, isConsentementActif: boolean): Profil | null {
  if (!profil) return null;
  return {
    age: profil.age ?? null,
    poids: profil.poids ?? null,
    taille: profil.taille ?? null,
    vma: profil.vma ?? null,
    consentementActif: isConsentementActif,
    defautsAppliques: Array.isArray(profil.defautsAppliques) ? profil.defautsAppliques : [],
    classementSports: Array.isArray(profil.classementSports)
      ? profil.classementSports
      : ['trail', 'peche'],
    plages: profil.plages,
    niveauDeduit: profil.niveauDeduit,
  };
}

/** Jour (Réunion) du dernier accord enregistré, `JJ/MM/AAAA`. */
function jourDernierAccord(consentement: Consentement | null): string | null {
  const accord = consentement?.historique?.filter((e) => e.type === 'accord').at(-1);
  if (!accord) return null;
  const c = versFuseauReunion(new Date(accord.date));
  return `${String(c.jour).padStart(2, '0')}/${String(c.mois).padStart(2, '0')}/${c.annee}`;
}

interface ProfilePageContenuProps {
  readonly modeBienvenueUrl: boolean;
  readonly cleNavigation?: string;
  readonly onNaviguer?: (chemin: string) => void;
}

function ProfilePageContenu(props: ProfilePageContenuProps): JSX.Element {
  const { session, deconnecter } = useSession();
  const {
    profil,
    consentement,
    modeBienvenue: modeBienvenueStore,
    isEnregistrement,
    erreur,
    chargerProfil,
    chargerConsentement,
    enregistrerProfil,
    enregistrerClassement,
    accorderConsentement,
    revoquerConsentement,
    quitterModeBienvenue,
  } = useProfile();

  const [documentLegalOuvert, setDocumentLegalOuvert] = useState<TypeDocumentLegal | null>(null);

  useEffect(() => {
    if (!session.connecte) {
      return;
    }
    void chargerProfil();
    void chargerConsentement();
  }, [session.connecte, props.cleNavigation, chargerProfil, chargerConsentement]);

  const modeBienvenue = modeBienvenueStore || props.modeBienvenueUrl;
  const consentementActif = lireConsentementActif(consentement, profil, modeBienvenue);
  const profilNormalise = normaliserProfil(profil, consentementActif);
  const isAdmin = session.roles.includes(ROLE_ADMINISTRATEUR);

  function handlePlusTard(): void {
    quitterModeBienvenue();
    props.onNaviguer?.(ROUTE_ACCUEIL);
  }

  return (
    <section className={styles.page} aria-label="Profil et compte">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>
          {modeBienvenue ? 'Bienvenue sur MeteoSport' : 'Mon profil'}
        </h1>
        <p className={styles.pageSubtitle}>
          Gérez vos données facultatives de forme, vos sports favoris et votre compte.
        </p>
      </header>

      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}
      {modeBienvenue && !consentementActif ? (
        <AlertBanner tone="info">
          Consentement refusé : les valeurs par défaut seront utilisées pour vos calculs.
        </AlertBanner>
      ) : null}
      <Card title="Profil physique (facultatif)">
        <ProfileForm
          profil={profilNormalise}
          identifiant={session.identifiant}
          consentementActif={consentementActif}
          isEnCours={isEnregistrement}
          modeBienvenue={modeBienvenue}
          onEnregistrer={async (corps) => {
            await enregistrerProfil(corps);
          }}
          onPlusTard={handlePlusTard}
        />
      </Card>
      <Card title="Consentement">
        <ConsentForm
          consentementActif={consentementActif}
          dateAccord={jourDernierAccord(consentement)}
          isEnCours={isEnregistrement}
          onAccorder={async () => {
            await accorderConsentement({ consentement: true });
            await chargerProfil();
          }}
          onRetirer={async () => {
            await revoquerConsentement();
            await chargerProfil();
          }}
        />
      </Card>
      <Card title="Sports favoris">
        <FavoriteSportsRanking
          classement={profilNormalise?.classementSports ?? ['trail', 'peche']}
          isEnCours={isEnregistrement}
          onEnregistrer={async (classementSports) => {
            await enregistrerClassement({ classementSports });
          }}
        />
      </Card>
      <Card title="Mot de passe">
        <PasswordChangeForm repliable />
      </Card>
      <Card title="Documents légaux">
        <div className={styles.stack}>
          <div className={styles.actionsRow}>
            <Button variant="secondary" onClick={() => setDocumentLegalOuvert('cgu')}>
              Conditions d&apos;utilisation (CGU)
            </Button>
            <Button variant="secondary" onClick={() => setDocumentLegalOuvert('politique')}>
              Politique de confidentialité
            </Button>
          </div>
          {documentLegalOuvert !== null ? (
            <LegalDocuments
              documentActif={documentLegalOuvert}
              onRetour={() => setDocumentLegalOuvert(null)}
              libelleRetour="Fermer"
            />
          ) : null}
        </div>
      </Card>
      <Card title="Mes données">
        <AccountDataActions
          isAdministrateur={isAdmin}
          onApresSuppression={() => {
            props.onNaviguer?.(ROUTE_CONNEXION);
          }}
        />
      </Card>
      <InstallButton isEntreeProfil />
      {isAdmin ? (
        <Card title="Administration">
          <a
            href={ROUTE_ADMIN_SENTIERS}
            className={styles.inlineLink}
            onClick={(event) => {
              if (props.onNaviguer) {
                event.preventDefault();
                props.onNaviguer(ROUTE_ADMIN_SENTIERS);
              }
            }}
          >
            Administration
          </a>
        </Card>
      ) : null}
      <div className={styles.actionsRow}>
        <Button
          variant="secondary"
          onClick={() => {
            void deconnecter();
          }}
        >
          Se déconnecter
        </Button>
      </div>
    </section>
  );
}

function ProfilePageRouteur(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const paramBienvenue = searchParams.get(PARAM_BIENVENUE);
  const modeBienvenueUrl = paramBienvenue === '1' || paramBienvenue === 'true';

  return (
    <ProfilePageContenu
      modeBienvenueUrl={modeBienvenueUrl}
      cleNavigation={location.key}
      onNaviguer={(chemin) => {
        void navigate(chemin);
      }}
    />
  );
}

/**
 * Page de gestion du profil, du consentement, des sports favoris, des
 * documents légaux, du mot de passe et des données personnelles.
 *
 * @returns Élément page profil JSX.
 */
export function ProfilePage(): JSX.Element {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <ProfilePageRouteur />;
  }
  return <ProfilePageContenu modeBienvenueUrl={false} />;
}
