# Prototype interactif Figma — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Créer dans Figma une page « Prototype » de 64 écrans reliés, avec trois points de départ et une météo cohérente.

**Architecture:** Les écrans de la page « Maquettes » sont clonés, puis déplacés dans la page « Prototype ». Les corrections et les liens ne portent que sur les clones. Un registre local associe chaque écran source à son clone, et un audit en lecture seule compare les liens posés à ceux de la conception.

**Tech Stack:** outil MCP `use_figma` (API Plugin Figma : `clone`, `setReactionsAsync`, `flowStartingPoints`) et captures Figma.

**Spec:** `docs/superpowers/specs/2026-11-30-prototype-figma-design.md`

## Global Constraints

- Fichier : `iCNdczdR8hG9BgCFyWRndc`. Pages sources : « Maquettes » `15:2`, « Wireframes » `0:1`, « Composants » `15:3`. Elles sont en lecture seule.
- Charger `figma-use` et `figma-generate-design` avant la première écriture. Citer les deux dans `skillNames` à chaque écriture et réutiliser la session Figma en cours.
- Changer de page une seule fois au plus par script. Charger les polices avant tout changement de texte. Renvoyer les identifiants des calques créés ou modifiés.
- Après une erreur, suivre `safeToRetryWithoutCanvasRead`. Si la valeur est `false`, relire la page avant de réessayer, pour ne pas créer de doublons.
- Écrans de 360 × 780 px. Seul « Contenu » défile, sauf sur les trois écrans `TRAIL-04`, qui ne défilent pas.
- Liens : clic, affichage instantané, sans animation. Tout contrôle non cité dans la conception reste inactif.
- Données fictives : n'ajouter aucune valeur absente de la conception et garder les « … ».
- Ne modifier ni les ADR, ni les specs dans `tdd/`, ni les fiches, ni le prototype React. Aucun commit ni push sans demande d'Ivan ; s'il en demande un, ne pas ajouter de ligne Co-Authored-By.

## Review Focus

- Retour depuis un écran accessible par plusieurs chemins : on revient à l'écran vu juste avant (tâches 3 à 5).
- Document ouvert pendant l'inscription : on revient à l'inscription sans en sortir (tâche 3).
- Contenu plus haut que l'écran : le dernier élément reste accessible et n'est pas caché par les boutons ou les onglets (tâche 2).
- Boutons placés dans un composant : toute leur surface est cliquable et le composant principal reste sans lien (tâches 1 et 6).
- Navigation de l'administrateur : elle ne mène jamais au compte utilisateur, sauf après déconnexion puis reconnexion (tâche 5).

## Fichiers de travail

Dans le dossier temporaire de la session, jamais dans le dépôt :

- `registre.json` : `{ pageId, sections: {nom: id}, ecrans: {cle: cloneId} }`. La clé est l'identifiant source. Les écrans remplis utilisent `17:117-rempli`, `17:228-rempli` et `17:269-rempli`.
- `liens.json` : liste de `{ de, controle, noeudId, action, vers }`. `de` et `vers` sont des clés du registre ; `action` vaut `NAVIGATE` ou `BACK` ; `vers` vaut `null` pour `BACK`.
- `reference.json` : pour chaque page source, `{ pageId, calques, empreinteTextes, liens, flux }`. `empreinteTextes` est calculée à partir des identifiants et des textes, dans l'ordre des calques.

Les états intermédiaires de la page sont gardés dans ces fichiers, car un script Figma ne conserve rien d'un appel à l'autre.

---

### Task 1: Tester l'écriture et les liens

**Files:** créer `reference.json`, `registre.json` et `liens.json` ; dans Figma, créer la page « Prototype ».

**Interfaces:**

- Consumes: les identifiants de la conception.
- Produces: `pageId`, les clones `19:651` et `43:4588`, et la méthode retenue pour poser un lien sur un calque d'instance.

- [ ] **Step 1: Enregistrer la référence.** Lancer un script de lecture par page source. Attendu : `liens = 0`, `flux = []` et 141 écrans sur « Maquettes ».
- [ ] **Step 2: Vérifier que la page n'existe pas encore.** Attendu : aucune page « Prototype ». S'il y en a une, s'arrêter et demander à Ivan, sans la modifier.
- [ ] **Step 3: Créer la page « Prototype ».** Si l'écriture est refusée pour une raison de droits, s'arrêter, donner l'erreur exacte et demander un accès en modification. Ne pas tenter de contournement.
- [ ] **Step 4: Cloner `19:651` et `43:4588`.** Se placer sur « Maquettes », cloner les écrans, puis les ajouter à la nouvelle page. Attendu : les deux clones sont sur « Prototype » et le nombre de calques de « Maquettes » n'a pas changé.
- [ ] **Step 5: Poser un lien sur l'onglet « Trail » du clone `19:651`, vers le clone `43:4588`.** Attendu après relecture : un lien `ON_CLICK` / `NAVIGATE` vers ce clone, aucun lien sur le composant « Barre d'onglets », et une zone d'environ 86 × 52 px. Si un calque d'instance refuse le lien, le signaler avant de poursuivre : changer de méthode modifierait la structure des clones.
- [ ] **Step 6: Comparer les pages sources à `reference.json`.** Attendu : aucune différence.

### Task 2: Créer les 64 écrans et régler le défilement

**Files:** compléter `registre.json` ; dans Figma, compléter la page « Prototype ».

**Interfaces:**

- Consumes: `pageId` et les deux clones de la tâche 1, à réutiliser.
- Produces: `registre.json` complet, avec 64 clés uniques.

- [ ] **Step 1: Écrire le contrôle en lecture seule.** Il vérifie 64 écrans, 64 clés uniques, une taille de 360 × 780 px et les totaux par section : visiteur 16, Aujourd'hui 2, Trail 16, Pêche 4, Compte 10, Administration 16. Le lancer. Attendu : échec, avec 2 écrans.
- [ ] **Step 2: Cloner les 59 autres écrans sources**, section par section. Les ranger dans six sections sans chevauchement et compléter le registre après chaque appel.
- [ ] **Step 3: Créer les trois écrans remplis** à partir des clones `17:117`, `17:228` et `17:269`. Utiliser les variantes existantes : « Coché=Oui » et bouton « Type=Principal ». À l'étape 3, cocher seulement « J'accepte ». Attendu : les textes sont conservés.
- [ ] **Step 4: Régler le défilement.** Hauteur de 780 px, « Contenu » en `FILL`, `clipsContent = true`, `overflowDirection = 'VERTICAL'`. Ne pas régler de défilement sur les clones `28:1867`, `28:2001` et `28:2087`.
- [ ] **Step 5: Relancer le contrôle et vérifier les hauteurs.** Attendu : 64 écrans. « Contenu » a une hauteur positive et les blocs fixes tiennent dans l'écran sans se chevaucher. Les éléments de « Contenu » gardent leur hauteur d'origine : le contenu défile sans être compressé.
- [ ] **Step 6: Contrôler par captures** les trois écrans remplis et un écran long par section. Pour les sections sans écran long, prendre l'écran le plus haut dans « Maquettes ». Attendu : rien de coupé dans les blocs fixes.

### Task 3: Relier le parcours visiteur, la connexion et le compte

**Files:** compléter `liens.json` ; dans Figma, modifier les clones des sections Visiteur et Compte, ainsi que les onglets des écrans utilisateur.

**Interfaces:**

- Consumes: `registre.json` et la méthode de lien de la tâche 1.
- Produces: les liens de ces sections et tous les onglets utilisateur.

- [ ] **Step 1: Ajouter les liens attendus à `liens.json`.** Reprendre le tableau « Visiteur et connexion » de la conception, les lignes du compte utilisateur et les onglets. Les flèches de retour utilisent `BACK`, sauf celles de l'inscription, qui utilisent `NAVIGATE` vers l'étape précédente ou la landing. Retrouver les calques par leur libellé ou leur rôle dans chaque clone. Attendu : chaque contrôle correspond à un seul calque.
- [ ] **Step 2: Écrire l'audit des liens et le lancer.** Il compare le déclencheur, l'action, la destination et l'absence d'animation, et signale tout lien en trop. Attendu : échec, car les liens manquent ; celui de la tâche 1 est reconnu comme un lien prévu.
- [ ] **Step 3: Poser les liens sur le contrôle entier**, pas seulement sur son texte. Pour les cases de l'inscription, utiliser l'instance « Choix ». Le choix « Je refuse » et les boutons grisés restent inactifs.
- [ ] **Step 4: Relancer l'audit.** Attendu : aucun lien manquant, en trop ou mal dirigé. Sur « CGU, depuis l'inscription », les filtres sont inactifs et « Revenir à l'inscription » mène à `17:117-rempli`. La politique ouverte depuis l'étape 3 utilise `BACK`.

### Task 4: Corriger la météo et relier Aujourd'hui, Trail et Pêche

**Files:** compléter `liens.json` ; dans Figma, modifier les clones de ces sections et les clones hors administration qui affichent 9:41.

**Interfaces:**

- Consumes: `registre.json`, l'audit et les onglets de la tâche 3.
- Produces: le scénario corrigé et les liens des trois sections.

- [ ] **Step 1: Écrire le contrôle des textes et le lancer.** Attendu : échec. Il vérifie que :
  - « vigilance » n'apparaît pas dans ces trois sections ;
  - le comparateur affiche « La pêche est la plus propice », trail 48, pêche 72, les deux justifications de la conception et ses deux nouveaux boutons ;
  - le trajet choisi affiche « À risque » et garde les critères sur la pluie et le radier ;
  - le trajet conseillé affiche « Favorable », « Aucun critère ne pose problème » et la phrase prévue dans la conception ;
  - « Cirque de Salazie » remplace toutes les mentions de « Cirque de Mafate » sur la trace suggérée ;
  - aucun écran hors administration n'affiche 9:41.
- [ ] **Step 2: Corriger les clones indiqués dans le tableau « Corrections de contenu ».** Renommer le comparateur « TRANS-01 · Pêche plus propice ». Ajuster les jauges à 48 % et 72 % et inverser les styles qui distinguent le meilleur score. Pour le trajet conseillé, cloner le bloc « Favorable » de `45:5597` dans la copie, sans modifier la source. Supprimer ou masquer l'alerte et les critères sur la vigilance, sans laisser d'espace vide.
- [ ] **Step 3: Relancer le contrôle des textes et prendre des captures** du comparateur, du trajet choisi, du trajet conseillé, de la confirmation et de la trace suggérée. Attendu : contrôle réussi et mise en page correcte.
- [ ] **Step 4: Ajouter les liens du tableau « Aujourd'hui, trail et pêche » à `liens.json`.** Lancer l'audit, qui doit échouer car ces liens manquent. Poser les liens, puis relancer l'audit. Attendu : réussite.
- [ ] **Step 5: Vérifier les contrôles inactifs.** Attendu : aucun lien sur Roche Écrite et Piton des Neiges depuis l'accueil, la suggestion par niveau, la carte et la validation de la trace suggérée, la carte du trajet conseillé, la carte des spots, les Spots B et C, et le téléchargement du `.gpx`.

### Task 5: Relier l'administration et ajouter les points de départ

**Files:** compléter `liens.json` ; dans Figma, modifier les clones de la section Administration et les points de départ de la page.

**Interfaces:**

- Consumes: `registre.json` et l'audit.
- Produces: les liens de l'administration et les trois points de départ.

- [ ] **Step 1: Ajouter à `liens.json` les liens d'administration de la conception.** Lancer l'audit. Attendu : échec, car ces liens manquent.
- [ ] **Step 2: Poser les liens et relancer l'audit.** Attendu : réussite. L'onglet « Compte » mène au clone `38:3811`, et les trois autres onglets sont inactifs. Sur les 16 écrans d'administration, seul « Se déconnecter » mène hors de la section.
- [ ] **Step 3: Régler `flowStartingPoints`.** « Visiteur » → clone `43:4512` ; « Connexion » → clone `17:343` ; « Administrateur » → clone `38:3811`. Attendu après relecture : exactement ces trois points de départ.

### Task 6: Contrôler l'ensemble et livrer

**Files:** lire les trois fichiers de travail ; dans Figma, corriger seulement les clones en écart avec la conception.

**Interfaces:**

- Consumes: tous les résultats précédents.
- Produces: le lien de la page, les résultats des contrôles et les points non vérifiés.

- [ ] **Step 1: Lancer l'audit complet.** Attendu : 64 écrans, 3 points de départ, tous les liens prévus et aucun autre. Toutes les destinations sont sur la page « Prototype ».
- [ ] **Step 2: Parcourir les liens depuis les trois points de départ.** Suivre les liens `NAVIGATE`. Pour `BACK`, vérifier que l'écran s'ouvre depuis au moins un autre écran. Attendu : les 64 écrans sont accessibles.
- [ ] **Step 3: Comparer les trois pages sources à `reference.json`.** Attendu : mêmes calques, mêmes textes, aucun lien et aucun point de départ.
- [ ] **Step 4: Prendre de nouvelles captures**, seulement pour les écrans modifiés depuis leur dernier contrôle.
- [ ] **Step 5: Essayer le mode Présentation** si un navigateur connecté à Figma est disponible. Pour chaque point de départ, tester un parcours complet, un retour et le défilement jusqu'au dernier élément. Pour le visiteur, aller aussi dans un document puis en revenir. Sinon, donner cette liste à Ivan et indiquer que ces points ne sont pas vérifiés.
- [ ] **Step 6: Livrer** le lien de la page, les trois points de départ, les contrôles effectués, les limites et tout écart. Ne rien ajouter au dépôt.
