# CASE-METEO-22 — Historique des pluies absent des réponses aux écrans

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'historique des pluies sert seulement aux calculs. Les écrans ne doivent afficher
ni ses valeurs par heure ni ses cumuls (`R-10`, hors périmètre du CDC §6). Pour
l'éviter, aucune réponse du serveur ne les contient. L'application peut toutefois
signaler une pluie récente ou afficher la clarté estimée. Si cette règle casse,
l'application affiche un historique que le client a exclu.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et un historique complet de la zone « Z1 » sur les 48 dernières heures terminées
Et ces pluies reconnaissables, et 0 mm à toutes les autres heures :
  | heure         | pluie    |
  | 13/01 à 12h00 | 71,37 mm |
  | 13/01 à 13h00 | 83,67 mm |
  | 15/01 à 03h00 | 64,29 mm |
Et un sentier du panel dans « Z1 », avec une règle « pluies récentes » déclenchée
Et un spot dont le secteur de pluie est « Z1 », avec une clarté « mauvaise »
Et un utilisateur connecté et un administrateur connecté

# L'historique est utilisé
Quand l'utilisateur recherche un itinéraire sur ce sentier
Alors la règle « pluies récentes » est signalée, sans sa valeur
Quand il demande une recommandation pour ce spot
Alors la clarté « mauvaise » est présentée comme une estimation, sans sa valeur de pluie

# Aucune réponse ne contient l'historique
Quand chaque route du registre est appelée avec une demande valide et un compte autorisé
Alors toutes les demandes réussissent
Et aucune réponse ne contient une des trois pluies, leur cumul ou une partie de ce cumul
Et aucune réponse ne contient de liste de pluies passées
Et aucune réponse ne contient de date du 13/01/2027
Et aucune route du registre ne permet de lire l'historique ou un cumul de pluie
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Période du cumul | 48 h, du 13/01 à 08h00 inclus au 15/01 à 08h00 exclu |
| Cumul sur 48 heures | 219,33 mm |
| Date de mise à jour de chaque pluie | heure de début de cette pluie ; âge maximal de 6 h |
| Règle « pluies récentes » | marquée comme validée, déclenchée au-delà de 50 mm en 48 h |
| Clarté « mauvaise » | cumul supérieur à 30 mm en 48 h (valeur de test) |
| Prévisions affichées | de 08h00 le 15/01 à 23h00 le 17/01, avec 1 mm à chaque heure |
| Autres données du test | complètes, à jour, sans les nombres recherchés ni date du 13/01 |
| Routes vérifiées | toutes celles du registre, y compris les routes publiques et d'administration |
| Demandes valides | un exemple par route, préparé dans le test avec ses données de départ |
| Valeurs recherchées | 71,37 ; 83,67 ; 64,29 ; 155,04 ; 135,66 ; 147,96 et 219,33, aussi avec un point, arrondies à une décimale ou dans un texte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Cumul sur 48 h | 219,33 mm | 71,37 + 83,67 + 64,29 |
| Cumuls de deux pluies | 155,04 ; 135,66 et 147,96 mm | 71,37 + 83,67 ; 71,37 + 64,29 ; 83,67 + 64,29 |
| Règle « pluies récentes » | déclenchée | 219,33 > 50 |
| Clarté | mauvaise | 219,33 > 30 |
| Routes vérifiées | toutes | une demande réussie par route du registre |
| Valeurs recherchées trouvées | 0 | dans toutes les réponses, y compris les textes et les fichiers |
| Dates du 13/01/2027 trouvées | 0 | aucune autre donnée du test ne porte cette date |
| Routes qui permettent de lire l'historique | 0 | il sert seulement aux calculs internes |

## Ce que ce cas ne vérifie pas

- l'enregistrement et le calcul des pluies, couverts par `CASE-METEO-19` et `CASE-METEO-20` ;
- l'évaluation des règles, couverte par `CASE-TRAIL-20`, et le verdict, couvert par `CASE-CALC-26` ;
- le calcul de la clarté, couvert par `CASE-PECHE-02` ;
- la dernière prévision gardée pour un passage déjà terminé, qui n'est pas un historique et est couverte par `CASE-METEO-32` ;
- les droits d'accès aux routes, couverts par `CASE-AUTH-11` et `CASE-ADMIN-01` ;
- les journaux du serveur, qui ne sont pas destinés aux écrans.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_22_historique_des_pluies_jamais_expose`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-22.test.ts

## Revue du test automatisé

- [ ] Le test parcourt le registre des routes ; une nouvelle route sans demande valide le fait échouer.
- [ ] Chaque demande a son compte et ses données de départ, et le test vérifie qu'elle réussit.
- [ ] Les pluies sont bien utilisées : la règle est déclenchée et la clarté est calculée.
- [ ] Le test cherche dans toute la réponse, y compris les textes, les en-têtes et le fichier GPX.
- [ ] Les nombres sont recherchés avec une virgule ou un point, et arrondis à une décimale.
- [ ] Les dates sont recherchées dans les formats français et ISO, après conversion en heure de La Réunion.
- [ ] Le test vérifie d'abord que sa recherche trouve ces pluies et ces dates dans une réponse fabriquée pour le test.
- [ ] Les valeurs recherchées n'apparaissent dans aucune autre donnée du test.
- [ ] Le test échoue si une pluie ou un cumul est volontairement ajouté à une réponse, même dans un texte.
- [ ] Le test échoue si les pluies passées sont volontairement ajoutées aux prévisions.
- [ ] Le test échoue si une route qui permet de lire l'historique est volontairement ajoutée.
- [ ] Le nom du test contient `CASE_METEO_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
