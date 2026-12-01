# CASE-TRAIL-02 — Type de sortie, dénivelé et difficulté envoyés

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur choisit un aller simple ou un aller-retour et le dénivelé qu'il
accepte (`REQ-002`). Il peut aussi limiter la difficulté : ce filtre facultatif est
une décision de l'équipe, tirée de `REQ-008`. Si cette règle casse, l'itinéraire
est construit avec d'autres critères que les siens et peut être trop difficile
pour lui.

## Cas

```gherkin
Étant donné un utilisateur connecté sur un formulaire départ → arrivée vierge
Et un départ « La Possession » et une arrivée « Mafate » déjà saisis

# Aller simple, sans difficulté maximale
Quand il choisit « aller simple » et un dénivelé accepté de 2 500 m
Et qu'il ne choisit aucune difficulté maximale
Et qu'il lance la recherche
Alors une seule recherche est envoyée, de « La Possession » à « Mafate »
Et elle contient le type « aller simple » et un dénivelé accepté de 2 500 m
Et elle ne contient aucun filtre de difficulté

# Aller-retour, avec une difficulté maximale
Étant donné un nouveau formulaire, avec le même départ et la même arrivée
Quand il choisit « aller-retour », un dénivelé accepté de 1 800 m et la difficulté maximale « moyen »
Et qu'il lance la recherche
Alors une seule recherche est envoyée, de « La Possession » à « Mafate »
Et elle contient le type « aller-retour », un dénivelé accepté de 1 800 m et la difficulté maximale « moyen »
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge simulée | 15/01/2027 à 07h12 (La Réunion, UTC+4) |
| Heure de départ | pré-remplie, non modifiée |
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Premier essai | aller simple, 2 500 m, aucune difficulté maximale |
| Second essai | aller-retour, 1 800 m, difficulté maximale « moyen » |
| Réponse du serveur | simulée : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recherches envoyées | 2 | 1 par essai |
| Type envoyé | aller simple, puis aller-retour | choix de chaque essai |
| Dénivelé envoyé | 2 500 m, puis 1 800 m | valeurs saisies, sans conversion ni multiplication : elles concernent toute la sortie |
| Difficulté maximale envoyée | aucune, puis « moyen » | filtre facultatif : absent s'il n'est pas choisi |

## Ce que ce cas ne vérifie pas

- l'application des limites de dénivelé et de difficulté à l'itinéraire, couverte par `CASE-TRAIL-07` ;
- les deux passages d'un aller-retour, couverts par `CASE-TRAIL-05` ;
- l'heure de départ envoyée, couverte par `CASE-TRAIL-01` ;
- la date utilisée pour la recherche, couverte par `CASE-TRAIL-03` ;
- les saisies incomplètes ou invalides, couvertes par `CASE-TRAIL-04` (serveur) et `CASE-TRAIL-62` (formulaire) ;
- les filtres du formulaire de suggestion, couverts par `CASE-TRAIL-67` ;
- les libellés de l'échelle officielle de cotation et la façon de saisir un lieu, que la spec laisse ouverts.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_02_criteres_envoyes_avec_la_recherche`
**Fichier :** web/tests/tests-composants/trail/case-trail-02.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre un nouveau formulaire pour chaque essai.
- [ ] Le test choisit le type de sortie dans les deux essais, sans dépendre du choix affiché par défaut.
- [ ] Le test remplit le formulaire comme le ferait l'utilisateur, sans changer directement son état.
- [ ] Le test lit tous les critères dans la recherche envoyée, et pas seulement à l'écran.
- [ ] Le test vérifie que le dénivelé envoyé est un nombre.
- [ ] Dans le premier essai, le test vérifie qu'aucune difficulté n'est choisie à la place de l'utilisateur.
- [ ] Le test vérifie qu'une seule recherche est envoyée par essai.
- [ ] Le test échoue si l'un des trois critères est volontairement retiré de la recherche envoyée.
- [ ] Le test échoue si la difficulté maximale est volontairement rendue obligatoire.
- [ ] Le test échoue si le dénivelé est volontairement divisé ou multiplié par deux en aller-retour.
- [ ] Le nom du test contient `CASE_TRAIL_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
