import { useLocation } from 'wouter'
import { FormulaireForme } from '../components/FormulaireForme.tsx'
import { Ecran } from '../components/layout/Ecran.tsx'
import { Bouton, LienBouton, Message } from '../components/ui/index.tsx'
import { ROUTES } from '../constants/index.ts'
import { useApp } from '../context/AppContext.tsx'

/** ECR-CPT-04 : profil facultatif, proposé juste après l'inscription. */
export function Bienvenue() {
  const { compte, majCompte } = useApp()
  const [, naviguer] = useLocation()
  if (!compte) return null

  // Sans consentement, les champs ne sont pas affichés : aucune saisie possible.
  if (!compte.consentement.accorde) {
    return (
      <Ecran titre="Bienvenue" pied={<LienBouton href={ROUTES.aujourdhui}>Continuer</LienBouton>}>
        <Message type="info" titre="Valeurs par défaut utilisées">
          Vous avez refusé l'enregistrement des données de forme. Vous pourrez donner votre accord plus tard
          depuis votre compte.
        </Message>
      </Ecran>
    )
  }

  return (
    <Ecran
      titre="Bienvenue"
      pied={
        <>
          <Bouton type="submit" form="bienvenue">Enregistrer</Bouton>
          <LienBouton href={ROUTES.aujourdhui} variante="secondaire">Plus tard</LienBouton>
        </>
      }
    >
      <p className="titre-section">Personnalisez vos calculs</p>
      <p>Tout est facultatif et modifiable dans votre compte.</p>
      <FormulaireForme
        id="bienvenue"
        forme={compte.forme}
        onEnregistrer={(forme) => {
          majCompte({ forme })
          naviguer(ROUTES.aujourdhui)
        }}
      />
    </Ecran>
  )
}
