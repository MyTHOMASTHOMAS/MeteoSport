# CASE-TRAIL-67 — Critères envoyés par le formulaire de suggestion

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-5` et `AC-9` (interface) ; cas limites 4 et 6
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le formulaire de suggestion envoie l'heure, le type de sortie et les filtres
choisis (`REQ-001`, `REQ-002`), avec une distance **ou** un niveau, jamais les deux
(`REQ-010`). Si cette règle casse, la trace peut être calculée avec une ancienne
saisie que l'utilisateur ne voit plus. Reprendre les règles de l'heure, du type et
des filtres est une décision de l'équipe.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et un nouveau formulaire de suggestion ouvert à 07h12 le 15/01/2027 avant chaque essai
Et le départ « La Possession » saisi dans chaque formulaire

# Distance, sans filtre
Alors l'heure affichée est 07h12, la date est le 15/01/2027 et aucun champ ne permet de la changer
Quand l'utilisateur choisit « aller-retour » et une distance de 40 à 50 km
Et qu'il lance la recherche à 07h15 sans modifier l'heure ni remplir les filtres
Alors une seule recherche est envoyée avec ces critères et l'heure 07h15, indiquée comme non modifiée
Et elle ne contient ni niveau, ni dénivelé accepté, ni difficulté maximale

# De la distance au niveau, avec les filtres
Quand l'utilisateur saisit une distance de 40 à 50 km, puis passe au mode par niveau
Et qu'il choisit « intermédiaire », « aller simple », 08h00, un dénivelé de 1 800 m et la difficulté « moyen »
Et qu'il lance la recherche à 07h15
Alors une seule recherche est envoyée avec ces critères et l'heure 08h00, indiquée comme modifiée
Et elle ne contient aucune distance

# Du niveau à la distance
Quand l'utilisateur choisit le niveau « intermédiaire », puis passe au mode par distance
Et qu'il saisit une distance de 10 à 15 km, choisit « aller simple » et lance la recherche à 07h15
Alors une seule recherche est envoyée, avec une distance de 10 à 15 km et « aller simple »
Et elle ne contient aucun niveau
```

## Données

| Élément | Valeur |
|---|---:|
| Fuseau des heures du cas | La Réunion (UTC+4) ; test exécuté en UTC |
| Départ dans les trois essais | « La Possession » |
| Niveaux de test | « débutant », proposé par défaut, « intermédiaire » et « confirmé » |
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Heure dans le troisième essai | non modifiée |
| Filtres dans le troisième essai | non remplis |
| Réponse du serveur | simulée : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recherches envoyées | 3 | 1 par essai |
| Heures envoyées | 07h15, 08h00 et 07h15 | heure du lancement, heure choisie, puis heure du lancement |
| Types envoyés | aller-retour, aller simple, aller simple | choix de chaque essai |
| Distances envoyées | 40 à 50 km, aucune, 10 à 15 km | seulement dans les essais 1 et 3 |
| Niveaux envoyés | aucun, « intermédiaire », aucun | seulement dans l'essai 2 |
| Filtres envoyés | 0, 2 et 0 | dénivelé de 1 800 m et difficulté « moyen » dans l'essai 2 |
| Recherches contenant une distance et un niveau | 0 sur 3 | un seul mode à chaque envoi |

## Ce que ce cas ne vérifie pas

- les critères envoyés par le formulaire départ → arrivée, couverts par `CASE-TRAIL-01` et `CASE-TRAIL-02` ;
- l'utilisation de ces critères par le serveur, couverte par `CASE-TRAIL-33` ;
- le refus de la distance et du niveau ensemble par le serveur, couvert par `CASE-TRAIL-52` ;
- le niveau pré-rempli et son avertissement, couverts par `CASE-TRAIL-16` et `CASE-TRAIL-66` ;
- le contrôle des saisies invalides par le serveur, couvert par `CASE-TRAIL-33` et `CASE-TRAIL-41` ;
- l'affichage des erreurs dans ce formulaire, couvert par `CASE-TRAIL-78` ;
- la distance ou le niveau retrouvé quand l'utilisateur revient au premier mode, que la spec ne précise pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_67_criteres_envoyes_par_la_suggestion`
**Fichier :** web/tests/tests-composants/trail/case-trail-67.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avec une horloge simulée qu'il fait avancer sans attente réelle.
- [ ] Le test ouvre un nouveau formulaire pour chaque essai et le remplit comme le ferait l'utilisateur.
- [ ] Le test choisit le type de sortie dans chaque essai, sans dépendre du choix affiché par défaut.
- [ ] Le test lit tous les critères dans la recherche envoyée, et pas seulement à l'écran.
- [ ] Dans les essais 2 et 3, le test remplit vraiment le premier mode avant d'en changer.
- [ ] Le test vérifie que l'ancienne distance ou l'ancien niveau n'est pas envoyé, même si son champ est masqué.
- [ ] Le test vérifie que les distances et le dénivelé envoyés sont des nombres.
- [ ] Le test vérifie que les filtres non remplis ne sont pas remplacés par des valeurs par défaut.
- [ ] Le test échoue si l'heure d'ouverture est volontairement envoyée à la place de celle du lancement.
- [ ] Le test échoue si la distance et le niveau sont volontairement envoyés ensemble.
- [ ] Le test échoue si le type de sortie ou un filtre saisi est volontairement retiré de la recherche.
- [ ] Le test échoue si l'un des filtres est volontairement rendu obligatoire.
- [ ] Le nom du test contient `CASE_TRAIL_67`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
