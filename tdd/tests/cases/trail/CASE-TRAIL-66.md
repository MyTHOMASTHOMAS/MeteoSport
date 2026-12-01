# CASE-TRAIL-66 — Niveau proposé d'après la VMA et modifiable

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-2` (interface) ; scénario « Suggestion par niveau, VMA renseignée »
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Le niveau correspondant à la VMA est déjà sélectionné (`R-20`), mais l'utilisateur
peut demander un autre niveau (`REQ-010`, décision de l'équipe). Si cette règle
casse, il doit retrouver son niveau lui-même, ou ne peut pas choisir une sortie plus
courte ou plus longue. Ce choix ne doit pas modifier son profil (décision `P-1`).

## Cas

```gherkin
Étant donné un utilisateur connecté, avec une VMA de 14 km/h et le niveau « confirmé »

# Niveau proposé gardé
Quand il ouvre la suggestion de trace et choisit le mode par niveau
Alors « confirmé » est sélectionné
Et les niveaux « débutant », « intermédiaire » et « confirmé » peuvent être choisis
Et aucun avertissement de valeur par défaut n'est affiché
Quand il remplit les autres champs sans modifier le niveau et lance la recherche
Alors une seule recherche est envoyée, avec le niveau « confirmé »

# Autre niveau choisi
Étant donné un nouveau formulaire ouvert par le même utilisateur dans le mode par niveau
Alors « confirmé » est sélectionné
Quand il choisit « débutant », remplit les autres champs et lance la recherche
Alors une seule recherche est envoyée, avec le niveau « débutant »
Et aucune demande de modification du profil n'est envoyée
Quand il ouvre de nouveau la suggestion de trace dans le mode par niveau
Alors « confirmé » est sélectionné
```

## Données

| Élément | Valeur |
|---|---:|
| VMA de l'utilisateur | 14 km/h |
| Niveaux de test | « débutant », « intermédiaire » et « confirmé » |
| Niveau correspondant à 14 km/h | « confirmé » |
| Niveau par défaut sans VMA | « débutant », donc différent |
| Autres critères | départ « La Possession », heure non modifiée, aller simple, aucun filtre facultatif |
| Horloge simulée | 15/01/2027 à 07h12 (La Réunion, UTC+4) |
| Réponse du serveur | simulée : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Niveau sélectionné à chaque ouverture | « confirmé » | niveau correspondant à 14 km/h, inchangé après une recherche |
| Avertissements de valeur par défaut | 0 | la VMA est renseignée |
| Niveaux proposés | 3 | tous les niveaux de test |
| Niveaux envoyés | « confirmé », puis « débutant » | niveau gardé, puis niveau modifié |
| Recherches envoyées | 2 | 1 dans chaque essai |
| Demandes de modification du profil | 0 | le choix ne concerne que la recherche |

## Ce que ce cas ne vérifie pas

- le calcul du niveau d'après la VMA, couvert par `CASE-CALC-06` ;
- le niveau proposé sans VMA, couvert par `CASE-TRAIL-16` ;
- la trace suggérée pour le niveau envoyé, couverte par `CASE-TRAIL-15` ;
- l'heure, le type de sortie et les filtres envoyés, couverts par `CASE-TRAIL-67` ;
- l'affichage de la VMA, des plages de durée et des libellés réels, que la spec ne précise pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_66_niveau_propose_selon_vma_et_modifiable`
**Fichier :** web/tests/tests-composants/trail/case-trail-66.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre un nouveau formulaire pour chaque essai, puis une dernière fois après la deuxième recherche.
- [ ] Le test choisit le mode par niveau comme le ferait l'utilisateur.
- [ ] Le niveau correspondant à la VMA est différent du niveau par défaut et n'est pas le premier de la liste.
- [ ] Dans le premier essai, le test n'interagit pas avec le choix du niveau.
- [ ] Le test vérifie les trois niveaux proposés et utilise réellement ce choix dans le second essai.
- [ ] Le test lit le niveau dans chaque recherche envoyée, et pas seulement à l'écran.
- [ ] Le test vérifie qu'aucun avertissement de valeur par défaut n'est affiché et qu'aucune modification du profil n'est envoyée.
- [ ] Le test échoue si le premier niveau de la liste ou le niveau par défaut est volontairement proposé.
- [ ] Le test échoue si le niveau n'est volontairement plus modifiable.
- [ ] Le test échoue si le niveau de la VMA est volontairement envoyé à la place du niveau choisi.
- [ ] Le test échoue si le choix est volontairement enregistré dans le profil.
- [ ] Le nom du test contient `CASE_TRAIL_66`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
