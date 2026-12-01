# CASE-TRAIL-16 — Sans VMA : niveau par défaut signalé et modifiable

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Sans VMA, le niveau par défaut est déjà sélectionné et l'utilisateur en est averti
(`R-17`). Il peut le garder ou en choisir un autre (`REQ-010`, décision de
l'équipe). Si cette règle casse, il peut croire que ce niveau correspond à son
profil, ou ne pas pouvoir demander le niveau souhaité.

## Cas

```gherkin
Étant donné un utilisateur connecté, sans VMA dans son profil
Et « débutant » comme niveau par défaut

# Niveau par défaut gardé
Quand il ouvre la suggestion de trace et choisit le mode par niveau
Alors « débutant » est sélectionné
Et un avertissement indique qu'une valeur par défaut est utilisée parce que la VMA n'est pas renseignée
Et les niveaux « débutant », « intermédiaire » et « confirmé » peuvent être choisis
Quand il remplit les autres champs sans modifier le niveau et lance la recherche
Alors une seule recherche est envoyée, avec le niveau « débutant »

# Autre niveau choisi
Étant donné un nouveau formulaire ouvert par le même utilisateur dans le mode par niveau
Alors « débutant » est sélectionné et l'avertissement est affiché
Quand il choisit « confirmé », remplit les autres champs et lance la recherche
Alors une seule recherche est envoyée, avec le niveau « confirmé »
Et aucune demande de modification du profil n'est envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| VMA de l'utilisateur | non renseignée |
| VMA par défaut | 10 km/h (paramètre de test) |
| Niveaux de test | « débutant », « intermédiaire » et « confirmé » |
| Niveau par défaut | « débutant », déduit de la VMA par défaut |
| Autres critères | départ « La Possession », heure non modifiée, aller simple, aucun filtre facultatif |
| Horloge simulée | 15/01/2027 à 07h12 (La Réunion, UTC+4) |
| Réponse du serveur | simulée : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Niveau sélectionné à chaque ouverture | « débutant » | niveau déduit de la VMA par défaut de 10 km/h |
| Avertissements à l'ouverture | 1 par formulaire | VMA absente |
| Niveaux proposés | 3 | tous les niveaux de test |
| Niveaux envoyés | « débutant », puis « confirmé » | niveau gardé, puis niveau modifié |
| Recherches envoyées | 2 | 1 par formulaire |
| Demandes de modification du profil | 0 | le choix ne concerne que la recherche |

## Ce que ce cas ne vérifie pas

- le calcul du niveau par défaut, couvert par `CASE-CALC-07` ;
- le niveau pré-rempli avec une VMA renseignée, couvert par `CASE-TRAIL-66` ;
- la trace suggérée pour le niveau envoyé, couverte par `CASE-TRAIL-15` ;
- l'heure, le type de sortie et les filtres envoyés, couverts par `CASE-TRAIL-67` ;
- l'avertissement sur les temps calculés avec la VMA par défaut, couvert par `CASE-CALC-03` ;
- l'affichage de l'avertissement après le choix d'un autre niveau, que la spec ne précise pas ;
- les niveaux réels et la formulation exacte de l'avertissement.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_16_niveau_par_defaut_signale_et_modifiable`
**Fichier :** web/tests/tests-composants/trail/case-trail-16.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre un nouveau formulaire pour chaque essai.
- [ ] Le test choisit le mode par niveau comme le ferait l'utilisateur.
- [ ] Le profil fourni ne contient pas de VMA et le niveau par défaut vient des données du test.
- [ ] Le test vérifie que l'avertissement parle de la valeur par défaut et de la VMA absente.
- [ ] Dans le premier essai, le test n'interagit pas avec le choix du niveau.
- [ ] Le test vérifie les trois niveaux proposés et utilise réellement ce choix dans le second essai.
- [ ] Le test lit le niveau dans chaque recherche envoyée, et pas seulement à l'écran.
- [ ] Le test vérifie qu'aucune demande de modification du profil n'est envoyée.
- [ ] Le test échoue si l'avertissement est volontairement supprimé.
- [ ] Le test échoue si l'utilisateur doit volontairement confirmer le niveau par défaut, ou ne peut plus le changer.
- [ ] Le test échoue si le niveau par défaut est volontairement envoyé à la place du niveau choisi.
- [ ] Le nom du test contient `CASE_TRAIL_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
