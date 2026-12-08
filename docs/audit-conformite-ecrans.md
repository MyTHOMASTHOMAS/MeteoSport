# Audit de conformité des écrans du front

Date : 08/12/2026. Référence : fiches `tdd/docs/maquette/ECR-*.md`. Code audité : `web/` sur `main` (7497015).

## Méthode et limites

- Lecture du code de toutes les pages et des principaux composants.
- Vérification à l'écran (`localhost:8080`, 375 px, compte de démo administrateur) : connexion, accueil, recherche trail et résultat, pêche, détail d'un spot, comparateur, profil, administration.
- **Non vérifié à l'écran :** inscription, mot de passe oublié, suggestion de trace, trajet conseillé, export GPX, hors connexion, service indisponible, desktop. Pour ces écrans, les constats viennent du code seul.
- La version des conteneurs n'a pas été comparée au code du dépôt.

Gravité : **A** règle de fiche non respectée ou écran inutilisable · **B** écran ou bloc prévu absent · **C** présentation, libellés.

Effort : **Front** (`web/` seul) · **API** (il manque une donnée côté serveur).

## Suivi des corrections

- 08/12/2026, petits écarts : rappel `.gpx` hors connexion ; plages acceptées et aide VMA dans le profil ; score retiré des résultats de pêche ; confirmation et annulation de l'export sur leurs écrans (`ECR-TRAIL-05` A et C), et une confirmation demandée au téléchargement permet désormais d'obtenir le fichier (il restait refusé) ; alertes d'administration avec modèles et filtres ; icônes des onglets et logo. Profil vérifié à 375 px ; les écrans d'export et d'alertes sont couverts par des tests, pas contrôlés à l'écran.
- Restent après ces petits écarts : titre d'alerte (champ non défini par `SPEC-ADMIN-03`, absent de la base) ; temps de trajet des résultats de pêche (point ouvert de `ECR-PECHE-02`) ; le bouton de confirmation garde le libellé « Confirmer et valider » (la fiche écrit « Je confirme »).
- 08/12/2026, après le lot 6 : fiche d'un spot (`ECR-PECHE-03`) avec les alertes en tête et datées en clair, la position sur une mini-carte, la distance et les conditions du créneau venu de la recommandation ; icônes de l'application créées (`web/public/icons/`, elles étaient exclues par `*.svg` dans `.gitignore`). Restent : le retour depuis la fiche ne garde pas la position dans la liste (non vérifié) ; l'installation sur un téléphone réel n'a pas été essayée.
- 08/12/2026, lot 6 (hors landing) : carte plein écran (`ECR-TRAIL-04`) avec départ et arrivée, sentiers colorés et repérés selon leur état, trajet conseillé en pointillés masquable, points d'eau avec avertissement et date de la source, zoom, recentrage, légende repliable, fond de secours ; écran « Tracé validé » (`ECR-TRAIL-05`) avec contenu du fichier, rappel hors réseau et aide d'import. Vérifiés à 375 px.
- Restent après le lot 6 : landing (PUB-01 / 02), à valider avec le client ; la confirmation avant validation et le refus restent dans le panneau (écrans A et C de `ECR-TRAIL-05`) ; l'aide d'import est un texte replié, pas une page ; la bascule sur le fond de secours n'a pas de test et n'a pas été provoquée à l'écran.
- 08/12/2026, lot 5 : point de départ choisi parmi les 24 communes ou « ma position » en pêche et sur « Aujourd'hui », durée en liste, reporté vers la pêche (D6) ; accueil Trail (`/trail`) avec les deux modes, les parcours pilotes et leur cotation, le rappel `.gpx` ; points connus suggérés au départ et à l'arrivée, un sentier « A - B » reconnu par ses deux extrémités (D5) ; liste des sentiers avec recherche et filtres, fiche (état effectif, alertes en cours, historique des forçages), aucun état ni durée présélectionné, rappel des règles de sécurité, rattachement des alertes par nom, dates à l'heure de La Réunion (D7). Nouvelles routes : `GET /api/trail/reperes`, `GET /api/admin/activites`, `GET /api/admin/sentiers/:id/forcage`.
- Restent après le lot 5 : coordonnées des communes saisies à la main (approximatives, à vérifier) ; le départ d'« Aujourd'hui » n'est pas reporté vers le trail (une commune n'est pas un point de sentier) ; le filtre « Source indisponible » est remplacé par « Sans état reçu » (le serveur ne distingue pas une source en panne d'un sentier sans source) ; pas de titre, de modèle ni de filtres sur les alertes (`ECR-ADM-04`) ; `ECR-PECHE-01` garde deux cartes imbriquées.
- 08/12/2026, lot 4 : détail trail réordonné (verdict puis « Pourquoi ? », résumé, sentiers avec leurs passages, trajet conseillé, préparation), onglets choisi / conseillé, « Modifier » qui reprend les critères, validation fixée en bas ; retrait du consentement confirmé et daté, « Télécharger mes données avant », compte administrateur non supprimable, aide à l'installation et ordre des blocs dans le profil ; textes des quatre étapes de l'inscription. Restent : plein écran de la carte (lot 6), niveau déduit dans le profil (le serveur ne le fournit pas), fiche sentier en panneau.
- Constats de l'audit laissés tels quels : le libellé « aucune information d'état — disponible par défaut » est fixé par `SPEC-TRAIL-05` ; la case « Je confirme cet ordre » est exigée par `CASE-AUTH-71` et `72`. À l'étape 4, « départage trail et pêche » devient « départage les deux activités » (les mêmes cases cherchent un seul « trail » à l'écran).
- 08/12/2026, lot 3 : « Aujourd'hui » est le comparateur, quatre onglets (le dernier nommé « Compte », nom accessible « Compte et profil » pour les e2e), sorties vers le trail et la pêche sous le résultat, `/comparateur` renvoyé vers `/`. Les trois cartes de l'ancien accueil sont retirées. Restent sur `ECR-TRANS-01` : le report du point de départ et du temps vers la pêche ou le trail, et la saisie d'un lieu (D6, lot 5).
- 08/12/2026, lot 1 : D1, D2, D3, D4 et D9 corrigés à la source, avec tests de non-régression (fichiers `lisibilite*.test.ts[x]`), vérifiés à l'écran en pêche, trail et comparateur. Au passage : les valeurs par défaut du profil étaient toujours envoyées vides (`valeursParDefaut: []`), elles alimentent maintenant l'avertissement des quantités. Restent : l'ensoleillement s'affiche en secondes (`3600 s`) et non en minutes, car les cas `CASE-METEO-40` et `41` attendent le nombre brut ; la météo par passage garde le point décimal (`29.1 °C`) pour la même raison ; les distances de pêche aussi (`16.7 km`).
- 08/12/2026, lot 2 : charte de la maquette (section 3), barre d'onglets fixe (D8), « Plus tard » et mention « connexion requise » sur le bandeau d'installation (D10). Les tableaux ci-dessous décrivent l'état avant correction. Restent sur ces points : icônes des onglets, logo, mise en page propre à la maquette.
- Constaté le 08/12/2026, non corrigé : le manifeste cite `/icons/icon-192.svg` et `icon-512.svg`, mais ces fichiers n'existent pas dans le dépôt (le serveur renvoie la page HTML). L'installation de l'application est probablement impossible.

## 1. Défauts visibles à l'écran (à traiter en premier)

| #   | Grav. | Constat                                                                                                                                            | Fiche              | Effort                         |
| --- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------ |
| D1  | A     | L'explication du verdict est illisible : « au à ; », horodatages `2026-12-08T08:36:00.000Z`, clé interne `pluieRecente` répétée                    | TRAIL-03           | à localiser (serveur probable) |
| D2  | A     | Codes de zone bruts (`Z-OUEST-BAS`, `Z-NORD-BAS`) au lieu du nom, en pêche, comparateur et équipement                                              | TRANS-05 §3        | API probable                   |
| D3  | A     | Référence interne affichée : « Critère clarte provisoirement écarté (…, SPEC-METEO-06) »                                                           | PECHE-02           | à localiser                    |
| D4  | A     | Avertissement de quantités incohérent : « faute de température pour : age absent… », liste de messages concaténés                                  | TRAIL-03, R-17     | à localiser                    |
| D5  | A     | Départ et arrivée n'acceptent que le nom exact d'un sentier ; « La Possession → Mafate » ne donne rien, sans aide à la saisie                      | TRAIL-02           | API                            |
| D6  | A     | Pêche et comparateur demandent latitude et longitude au lieu d'un lieu                                                                             | PECHE-01, TRANS-01 | API (liste de lieux)           |
| D7  | A     | Administration : saisie d'UUID de sentier et d'activité, dates en ISO 8601                                                                         | ADM-02, ADM-04     | API                            |
| D8  | A     | La barre d'onglets n'est pas fixe : elle est en bas d'une page de 11 800 px sur un résultat trail, et passe sur deux lignes à 375 px               | navigation         | Front                          |
| D9  | C     | « Soleil : 3600 » (secondes brutes, sans unité) ; décimales brutes (`34.65/100`, `10.75 km/h`) ; « (estimation) (estimation) » ; date `2026-12-08` | TRAIL-03, PECHE-02 | Front                          |
| D10 | C     | L'aide à l'installation reste en tête de toutes les pages connectées, sans « Plus tard »                                                           | TRANS-06           | Front                          |

## 2. Écarts par écran

### Public et compte

| Écran               | État                      | Écarts                                                                                                                                                                                                                                  |
| ------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUB-01 / 02 Landing | **Absent** (B)            | `/` redirige un visiteur vers la connexion. Page à valider avec le client selon la fiche.                                                                                                                                               |
| PUB-03 Documents    | Partiel                   | Pas d'onglet « Mentions » (hors CDC) ; « Retour à l'accueil » seulement.                                                                                                                                                                |
| CPT-01 Inscription  | Partiel                   | Manquent « ne pourra pas être modifiée », « 8 caractères minimum », l'avertissement « aide indicative » à l'étape 2, le texte explicatif des étapes 3 et 4. Case « Je confirme cet ordre » non prévue.                                  |
| CPT-02 Connexion    | Conforme sur la structure | Libellés et ordre des liens différents ; pas de logo.                                                                                                                                                                                   |
| CPT-03 Mot de passe | Partiel                   | Pas d'écran « lien invalide » dédié pour un lien expiré ; le formulaire reste affiché après l'envoi ; durée de 30 min à vérifier dans le message.                                                                                       |
| CPT-04 Onboarding   | Partiel                   | Fondu dans le profil (`?bienvenue=1`) : tout le profil s'affiche. Plages acceptées et aide VMA absentes.                                                                                                                                |
| CPT-05 Profil       | Partiel                   | Retrait du consentement **sans confirmation** (A). Pas de niveau déduit, pas de date du consentement, pas de « Installer l'application ». Ordre des blocs différent. Pas de lien « Télécharger mes données avant » dans la suppression. |

### Trail

| Écran               | État           | Écarts                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TRAIL-01 Accueil    | **Absent** (B) | L'onglet Trail ouvre la recherche ; pas de parcours pilotes ni de rappel GPX. Parcours pilotes : API.                                                                                                                                                                                                                                                                                                   |
| TRAIL-02 Recherche  | Partiel        | Voir D5. Pas de choix sur carte ni de position.                                                                                                                                                                                                                                                                                                                                                         |
| TRAIL-03 Détail     | Partiel (A)    | Ordre très différent : le verdict arrive après le résumé, le trajet conseillé tout en bas, la validation au milieu de la page et non fixe. Pas d'onglets choisi / conseillé, pas de « Modifier » ni de plein écran. Détail des tronçons « Tronçon 1 (aller) » sans nom de sentier. État affiché « aucune information d'état — disponible par défaut », répété, hors du vocabulaire commun et sans date. |
| TRAIL-04 Carte      | **Absent** (B) | Carte intégrée seulement : tracé d'une seule couleur, sans état des sentiers, ni D/A, ni légende, ni trajet conseillé, ni avertissement points d'eau sur la carte.                                                                                                                                                                                                                                      |
| TRAIL-05 Export     | Partiel        | Panneau dans la page. Pas d'écran « tracé validé » détaillant le contenu du fichier, pas de rappel zone blanche ni d'aide d'import.                                                                                                                                                                                                                                                                     |
| TRAIL-07 Suggestion | Proche         | Onglet de la recherche ; options non repliées.                                                                                                                                                                                                                                                                                                                                                          |
| Hors fiche          | —              | `/trail/trajet-conseille` et `/sentiers/:id` en pages (la fiche prévoit un panneau).                                                                                                                                                                                                                                                                                                                    |

### Pêche et transverse

| Écran                 | État                 | Écarts                                                                                                                                                                                                                                           |
| --------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PECHE-01 Accueil      | Partiel              | Voir D6. Durée en minutes au lieu d'une liste. Deux cartes imbriquées à titres redondants.                                                                                                                                                       |
| PECHE-02 Spots        | Partiel              | Pas de temps de trajet ; formulaire et résultats sur la même page ; cartes très longues ; badge de verdict et score non prévus par la fiche. Voir D2, D3, D9.                                                                                    |
| PECHE-03 Spot         | Partiel (A)          | Pas de mini-carte (coordonnées brutes), pas de distance, pas de bloc « Conditions pour votre créneau ». Alertes après la réglementation générale.                                                                                                |
| PECHE-04 Carte        | Absent               | Facultatif.                                                                                                                                                                                                                                      |
| TRANS-01 Aujourd'hui  | **Non conforme** (A) | Le comparateur devait être l'accueil ; il est sur un onglet « Comparer » et l'accueil montre trois cartes. 5 onglets au lieu de 4 (« Compte » est nommé « Profil »). Pas de boutons « Préparer une sortie trail » / « Voir les spots ». Voir D6. |
| TRANS-05 États        | Partiel              | Rappel `.gpx` absent de l'écran hors connexion ; « Service indisponible » sans « Réessayez dans quelques minutes » (à confirmer à l'écran).                                                                                                      |
| TRANS-06 Installation | Partiel              | Voir D10. Mention « connexion requise » absente.                                                                                                                                                                                                 |

### Administration

| Écran                    | État                 | Écarts                                                                                                                                                             |
| ------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ADM-01 Entrée            | Proche               | Un troisième onglet « Paramètres » alors que la fiche limite l'espace à deux fonctions (REQ-023) ; la route est marquée conditionnelle (A-01) : à arbitrer.        |
| ADM-02 État des sentiers | **Non conforme** (A) | Aucune liste, recherche ni filtre : un formulaire avec UUID. « Fermé » et « permanent » présélectionnés. Pas de rappel « ne lève pas une règle de sécurité ». API. |
| ADM-03 Fiche sentier     | **Absent** (B)       | Pas d'état effectif ni d'historique des forçages. API.                                                                                                             |
| ADM-04 Alertes           | Partiel (A)          | Pas de titre ni de modèle (réserve marine, requin), pas de filtres, rattachement par UUID, liste sous le formulaire. API.                                          |

## 3. Charte graphique (tous les écrans)

La maquette (`maquettes/src/styles.css`, page « Composants » du Figma) utilise un fond sable, un vert de marque et la police Inter. Le front utilise des gris-bleus, un bleu pétrole et la police système, avec des couleurs écrites en dur dans les modules CSS. Les liens de la connexion ont le style par défaut du navigateur.

## 4. Ordre de correction proposé

| Lot | Contenu                                                                                | Effort                                                 |
| --- | -------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 1   | Textes cassés et valeurs brutes : D1 à D4, D9                                          | petit, à localiser côté serveur                        |
| 2   | Charte (jetons de couleurs, police), barre d'onglets, bandeau d'installation : D8, D10 | Front                                                  |
| 3   | Navigation : « Aujourd'hui » = comparateur, 4 onglets                                  | Front, mais touche `signature-web-src.md` et des tests |
| 4   | Réorganisation du détail trail, du profil, de l'inscription                            | Front                                                  |
| 5   | Saisie par lieu et listes d'administration : D5 à D7, TRAIL-01, ADM-02, ADM-03         | API + Front                                            |
| 6   | Écrans absents restants : landing, carte plein écran, écran d'export                   | Front                                                  |

Il n'existe aujourd'hui aucune route pour lister les sentiers, les spots, les lieux ou l'historique des forçages (`api-paths.constants.ts`) : le lot 5 demande du travail serveur.
