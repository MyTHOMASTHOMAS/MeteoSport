# Prototype interactif Figma — conception

**Date :** 30/11/2026 · **Statut :** validé par Ivan le 30/11/2026 · **Fichier :** [MeteoSport — Wireframes](https://www.figma.com/design/iCNdczdR8hG9BgCFyWRndc)

## Intention

La hiérarchie exige un prototype dans Figma. Aucune consigne de scénario, de nombre d'écrans ou de format n'a été communiquée. Le prototype part des maquettes existantes et se parcourt en mode Présentation. Le prototype React (`maquettes/`) ne le remplace pas.

## Objectifs

- Parcourir l'application à partir de trois points de départ : visiteur, connexion, administrateur.
- Suivre la navigation décrite dans `tdd/docs/maquette/`.
- Ne pas afficher de météo contradictoire entre le comparateur, le trail et la pêche.
- Garder l'en-tête, les boutons du bas et les onglets visibles pendant le défilement.

## Hors périmètre

- Saisie réelle, calculs et téléchargement réel d'un fichier.
- Pannes et catalogue d'erreurs (`ECR-TRANS-05`), landing desktop (`ECR-PUB-01`), carte des spots (`ECR-PECHE-04`, sans maquette).
- Toute modification des wireframes, des composants, des ADR, des specs, des fiches ou du prototype React.

## À éviter absolument

- Modifier un écran de la page « Maquettes ».
- Relier un bouton à un écran qui parle d'un autre sentier, spot ou alerte. Dans ce cas, le bouton reste inactif.

## Contraintes

- Le compte Figma connecté est administrateur de l'équipe, avec un siège « View ». Le droit d'écriture n'est pas vérifié : la première écriture sert de test. En cas de refus, on s'arrête et on demande un accès en modification.
- Données fictives. Nom de marque provisoire.
- Les liens sont communs à tous les points de départ : la cohérence doit tenir quel que soit le chemin suivi.

## Approches étudiées

| Approche                                  | Avantage                                            | Inconvénient                                           |
| ----------------------------------------- | --------------------------------------------------- | ------------------------------------------------------ |
| A. Relier les maquettes sur place         | Un seul jeu d'écrans                                | Contradictions météo, onglets en bas des pages longues |
| B. Relier les 141 écrans ou états         | Tout est accessible                                 | Menu de démo à ajouter, parcours difficile à suivre    |
| **C. Page « Prototype » avec des copies** | Maquettes intactes, scénario corrigé, onglets fixes | Changements des maquettes à reporter dans les copies   |

**Approche choisie par Ivan : C.** A avait été recommandée, sauf si la démo devait raconter une histoire sans contradiction.

## Écrans

Page « Prototype » : 61 copies et 3 écrans d'inscription remplis, soit **64 écrans**. Ils couvrent 22 des 24 fiches maquettées. Chaque copie garde le nom de son écran d'origine, sauf le résultat du comparateur, renommé « TRANS-01 · Pêche plus propice ». Les trois ajouts portent le suffixe « (rempli) ». Les écrans sont rangés par section.

| Section               | Écrans sources (identifiants Figma)                                                                                                                                            | Total              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Visiteur et connexion | `43:4512`, `17:3`, `17:117`, `17:228`, `17:269`, `17:343`, `19:260`, `19:290`, `19:466`, `38:4585`, `38:4650`, `38:4713`, `38:4764`                                            | 13, plus 3 remplis |
| Aujourd'hui           | `19:651`, `19:714`                                                                                                                                                             | 2                  |
| Trail                 | `43:4588`, `24:666`, `24:1571`, `24:1865`, `45:4896`, `45:5234`, `45:5380`, `45:5962`, `45:6143`, `45:6219`, `28:1867`, `28:2001`, `28:2087`, `28:2744`, `28:2980`, `28:3039`  | 16                 |
| Pêche                 | `43:4680`, `24:2566`, `43:4890`, `43:5059`                                                                                                                                     | 4                  |
| Compte                | `38:3680`, `38:4073`, `38:4229`, `38:3947`, `38:4047`, `38:4259`, `38:4314`, `38:4461`, `38:4490`, `38:5252`                                                                   | 10                 |
| Administration        | `38:3811`, `33:2504`, `33:2756`, `33:2887`, `33:2986`, `33:3242`, `33:3550`, `34:3061`, `34:3163`, `34:3276`, `34:3368`, `34:3451`, `34:3526`, `34:3637`, `34:3831`, `34:4191` | 16                 |

Les trois écrans remplis :

- **Étape 2 :** les deux cases sont cochées et « Continuer » est actif.
- **Étape 3 :** « J'accepte » est choisi et « Continuer » est actif. Le refus n'est pas relié.
- **Étape 4 :** le classement est confirmé et « Créer mon compte » est actif.

### Défilement

Chaque copie mesure 360 × 780 px. Seul le calque « Contenu » défile verticalement. « Haut », « Bas » et la barre d'onglets restent en place. Les trois cartes plein écran (`TRAIL-04`) ne défilent pas.

## Corrections de contenu (dans les copies seulement)

**Principe : il n'y a pas de vigilance majeure.** Le trajet choisi reste « à risque » à cause du radier de S2 (`SPEC-CALC-06`). Aucun critère défavorable n'apparaît sur le trajet conseillé : il devient « favorable » et se valide sans confirmation (`SPEC-GPX-01` AC-3).

| Copie de                                  | Correction                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `19:714` Comparateur                      | Message : « La pêche est la plus propice ». Scores inversés, jauges comprises : trail 48, pêche 72. Trail : « Pluie 12 mm/h, zone Cirque de Mafate, à 10 h. Un sentier pilote proche est désactivé. » Pêche : « Vent faible, zone Saint-Paul, à 10 h. » Bouton principal « Trouver un spot », bouton secondaire « Préparer une sortie trail ». |
| `45:4896` Trajet choisi                   | Retirer la vigilance de l'alerte, des critères et de l'explication. Le reste ne change pas.                                                                                                                                                                                                                                                    |
| `45:5380` Trajet conseillé                | Retirer l'alerte. Reprendre le bloc « Favorable » de `45:5597`. Dans l'explication, remplacer la phrase sur la vigilance par « Aucun critère ne pose problème sur ce trajet. »                                                                                                                                                                 |
| `28:2744` Confirmation du trajet choisi   | Retirer la vigilance de l'alerte et des critères.                                                                                                                                                                                                                                                                                              |
| `45:5962` Trace suggérée                  | Remplacer « Cirque de Mafate » par « Cirque de Salazie », car la prévision de Mafate est disponible sur le trajet choisi. Ce nom est fictif et ne tranche pas le découpage des zones.                                                                                                                                                          |
| `38:4047` Donner mon consentement         | Case cochée et bouton actif (demandé par Ivan après la relecture finale).                                                                                                                                                                                                                                                                      |
| Écrans hors administration affichant 9:41 | Afficher 07:12.                                                                                                                                                                                                                                                                                                                                |

Le créneau de pêche reste à 10:15, car ses prévisions en dépendent.

## Liens

Déclencheur : clic. Affichage instantané, sans animation. Les flèches de retour et les boutons « Annuler » ramènent à l'écran précédent, sauf exception indiquée ci-dessous. Sur les écrans utilisateur, les quatre onglets mènent à `TRANS-01` Saisie, `TRAIL-01`, `PECHE-01` et `CPT-05`.

### Visiteur et connexion

| Depuis                         | Action → destination                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing                        | « Créer un compte » → étape 1 ; liens de connexion → connexion ; liens du pied de page → documents (CGU : version « depuis le compte »)                                                                                                                                                                                                            |
| Inscription                    | Étape 1, « Continuer » → étape 2. Aux étapes 2 à 4, toucher une case ou un choix à cocher (« J'accepte » à l'étape 3) → version remplie. Le bouton de la version remplie → étape suivante, puis profil facultatif. Le bouton grisé reste inactif. Flèche de retour : étape précédente, ou landing depuis l'étape 1. « Déjà inscrit ? » → connexion |
| Documents depuis l'inscription | Lien des CGU (étape 2) → CGU « depuis l'inscription » ; lien de confidentialité (étape 3) → politique de confidentialité ; « Revenir à l'inscription » → étape 2 remplie                                                                                                                                                                           |
| Filtres des documents          | CGU (version « depuis le compte »), confidentialité, mentions. La flèche de retour ramène à l'écran vu juste avant. Sur « CGU, depuis l'inscription », les filtres sont inactifs pour ne pas quitter l'inscription                                                                                                                                 |
| Connexion                      | « Se connecter » → `TRANS-01` Saisie ; mot de passe oublié → demande, puis réponse, puis connexion ; « Créer un compte » → étape 1                                                                                                                                                                                                                 |
| Profil facultatif              | « Enregistrer » ou « Plus tard » → `TRANS-01` Saisie                                                                                                                                                                                                                                                                                               |

### Aujourd'hui, trail et pêche

| Depuis                       | Action → destination                                                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comparateur                  | « Comparer » → résultat. « Trouver un spot » → `PECHE-01`. « Préparer une sortie trail » → `TRAIL-01`                                                                                                                                   |
| Accueil trail                | Départ → arrivée ou « Préparer La Possession → Mafate » → `TRAIL-02` ; suggestion → `TRAIL-07` Par distance. Roche Écrite et Piton des Neiges : inactifs                                                                                |
| Formulaires trail            | « Construire l'itinéraire » → trajet choisi. `TRAIL-07` : « Mon niveau » et « Une distance » changent d'écran. Par distance, « Suggérer une trace » → trace suggérée ; par niveau, inactif (aucun résultat correspondant)               |
| Trajet choisi                | Onglet ou bouton « Conseillé » → trajet conseillé ; retour des sentiers → sentiers du retour ; S2 → fiche sentier ; « Par jour » → prévisions ; carte → carte, légende ouverte ; « Modifier » → `TRAIL-02` ; « Valider » → confirmation |
| Écrans liés au trajet choisi | Sentiers du retour : « Aller » → trajet choisi, S2 → fiche sentier. Prévisions : « Par heure » → trajet choisi                                                                                                                          |
| Trajet conseillé             | « Choisi » → trajet choisi ; « Modifier » → `TRAIL-02` ; « Valider » → tracé conseillé validé ; carte inactive                                                                                                                          |
| Trace suggérée               | « Modifier » → `TRAIL-07` Par distance ; carte et « Valider » inactifs                                                                                                                                                                  |
| Cartes                       | Légende : ouverte ↔ repliée. « Afficher le trajet conseillé » : visible ↔ masqué. « Fermer » → trajet choisi                                                                                                                            |
| Confirmation et export       | « Je confirme » → tracé choisi validé ; « Retour à l'itinéraire » → trajet correspondant. « Télécharger » et l'aide pour la montre : inactifs                                                                                           |
| Pêche                        | « Trouver un spot » → `PECHE-02` ; « Modifier » → `PECHE-01` ; Spot A → `PECHE-03` ; « Par jour » ↔ « Par heure ». Carte, Spots B et C : inactifs                                                                                       |

### Compte et administration

| Depuis                                     | Action → destination                                                                                                                                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compte, avec ou sans consentement          | Boutons et liens → sous-écran correspondant ; CGU → version « depuis le compte » ; confidentialité → politique ; installation → aide à l'installation directe ; « Se déconnecter » → connexion                                                                            |
| Sous-écrans du compte                      | « Enregistrer » ramène à l'écran précédent. Retirer le consentement → compte sans consentement ; le donner → compte avec consentement. Supprimer le compte → landing. « Télécharger mes données avant » → téléchargement. Téléchargement JSON et « Installer » : inactifs |
| Compte administrateur                      | « Administration » → `ADM-01` ; « Se déconnecter » → connexion. Les autres lignes sont inactives, car elles mèneraient au compte utilisateur                                                                                                                              |
| Onglets côté administration                | « Compte » → compte administrateur. Les trois autres sont inactifs pour la même raison                                                                                                                                                                                    |
| Navigation de l'administration             | « Sentiers » → `ADM-02` Liste ; « Alertes » → alertes en cours. Les filtres des sentiers mènent aux listes correspondantes ; S1, S3, S6 et S9 à leur propre fiche                                                                                                         |
| Fiche S3 (avant ou après l'enregistrement) | « Modifier le forçage » → forçage, « Enregistrer » → forçage enregistré. « Retirer le forçage » → confirmation : seul « Annuler » y est actif. « Nouvelle alerte » → création. « Modifier l'alerte » : inactif                                                            |
| Fiches S1, S6 et S9                        | Seules les flèches de retour et la navigation sont actives : les formulaires portent sur S3                                                                                                                                                                               |
| Alertes                                    | En cours ↔ terminées. « Créer » → création, « Enregistrer » → alertes en cours. Alerte « Risque requin » → modification, « Enregistrer » → alertes en cours. Les autres alertes, les filtres par type et « Retirer l'alerte » sont inactifs                               |

Tout contrôle non cité reste inactif.

## Points de départ

1. **Visiteur :** landing mobile.
2. **Connexion :** `CPT-02` Nominal.
3. **Administrateur :** compte administrateur. Cela évite de donner deux destinations au bouton « Se connecter ».

## Limites connues

- Le prototype affiche des données fixes : les champs ne se remplissent pas et les modifications ne sont pas conservées. Par exemple, une alerte modifiée réapparaît telle quelle.
- L'accueil pêche affiche Saint-Paul et 1 h à 10:15, au lieu de reprendre La Possession et 3 h du comparateur.
- Les « … » des maquettes restent en place : aucune valeur n'est inventée pour les remplacer.
- Les sources de données affichées dans les maquettes ne sont pas revues, y compris pour la houle.

## Réalisation et contrôles

1. Créer la page et une copie, puis lui ajouter un lien. Cette étape vérifie le droit d'écriture et les liens posés sur des calques à l'intérieur de composants.
2. Créer les autres copies, régler le défilement, puis faire les corrections et poser les liens section par section.
3. Vérifier automatiquement :
   - la page contient 64 écrans ;
   - il y a 3 points de départ ;
   - toutes les destinations se trouvent dans la page « Prototype » ;
   - chaque lien prévu existe ;
   - chaque écran est accessible depuis au moins un point de départ ;
   - le mot « vigilance » n'apparaît dans aucune météo, aucun verdict ni aucune explication ;
   - les pages « Maquettes », « Wireframes » et « Composants » ont le même nombre de calques et les mêmes textes qu'avant, et toujours aucun lien.
4. Contrôler par captures les écrans corrigés, les écrans remplis et un écran long par section.
5. Faire un essai manuel en mode Présentation depuis les trois points de départ. Si cet essai n'est pas possible avec les outils disponibles, le demander à Ivan et l'indiquer comme non vérifié.

## Laissé au réalisateur

La disposition des sections sur la page, l'ordre des lots et le choix du calque qui porte chaque lien. La zone cliquable doit couvrir tout le contrôle, sans calque invisible ajouté quand le calque existant suffit.
