# CASE-TRAIL-01 — Heure pré-remplie et date du jour non modifiable

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

La recherche porte sur le jour même et propose l'heure courante (`REQ-001`,
`R-18`). Si l'utilisateur ne modifie pas cette heure, elle est remise à jour au
lancement, par décision de l'équipe. Si cette règle casse, l'application peut
refuser l'heure qu'elle a elle-même proposée, ou calculer la météo et l'état des
sentiers pour une mauvaise heure.

## Cas

```gherkin
Étant donné un utilisateur connecté

# Heure non modifiée
Étant donné le formulaire départ → arrivée ouvert le 15/01/2027 à 07h12
Alors l'heure de départ affichée est 07h12
Et la date affichée est le 15/01/2027
Et aucun champ ne permet de choisir une autre date
Quand l'utilisateur remplit les autres champs sans modifier l'heure
Et qu'il lance la recherche à 07h15
Alors une seule recherche est envoyée, avec l'heure de départ 07h15
Et elle indique que l'utilisateur n'a pas modifié l'heure

# Heure modifiée
Étant donné un nouveau formulaire ouvert le 15/01/2027 à 07h12
Quand l'utilisateur remplit les autres champs et choisit 08h00
Et qu'il lance la recherche à 07h15
Alors une seule recherche est envoyée, avec l'heure de départ 08h00
Et elle indique que l'utilisateur a modifié l'heure

# Date différente en UTC
Étant donné un nouveau formulaire ouvert le 15/01/2027 à 02h30
Alors l'heure de départ affichée est 02h30
Et la date affichée est le 15/01/2027
```

## Données

| Élément | Valeur |
|---|---:|
| Fuseau des heures du cas | La Réunion (UTC+4) |
| Fuseau du test | UTC |
| Ouverture du formulaire, puis lancement | 07h12, puis 07h15 |
| Heure choisie dans le deuxième essai | 08h00 |
| Ouverture du troisième formulaire | 02h30 |
| Autres critères | « La Possession » → « Mafate », aller simple, dénivelé accepté de 2 500 m, sans difficulté maximale |
| Réponse du serveur | simulée : recherche acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| 07h12 en UTC | 03h12, le 15/01/2027 | 07h12 − 4 h |
| 02h30 en UTC | 22h30, le 14/01/2027 | 02h30 − 4 h : la date UTC est celle de la veille |
| Heure envoyée sans modification | 07h15 | heure du lancement, 3 minutes après l'ouverture |
| Heure envoyée après modification | 08h00 | choix de l'utilisateur conservé |
| Date affichée | 15/01/2027 dans les trois essais | date à La Réunion |

## Ce que ce cas ne vérifie pas

- le contrôle de l'heure par le serveur, couvert par `CASE-TRAIL-04` ;
- la date utilisée par le serveur, couverte par `CASE-TRAIL-03` ;
- le type de sortie, le dénivelé et la difficulté envoyés, couverts par `CASE-TRAIL-02` ;
- l'heure pré-remplie du formulaire de suggestion, couverte par `CASE-TRAIL-67` ;
- le cas où l'utilisateur change l'heure puis rétablit celle proposée, que la spec ne définit pas ;
- le nom du champ qui indique si l'heure a été modifiée : seule l'information est exigée (décision `P-2` du [sommaire](./sommaire.md)).

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_01_heure_preremplie_et_date_du_jour`
**Fichier :** web/tests/tests-composants/trail/case-trail-01.test.tsx

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, avec une horloge simulée qu'il fait avancer sans attente réelle.
- [ ] Le test ouvre un nouveau formulaire pour chacun des trois essais.
- [ ] Dans le premier essai, le test ne modifie pas le champ de l'heure.
- [ ] Le test modifie l'heure dans le formulaire, sans changer directement son état.
- [ ] Le test lit l'heure et l'indication de modification dans la recherche envoyée, et pas seulement à l'écran.
- [ ] Le test vérifie qu'une seule recherche est envoyée dans chacun des deux premiers essais.
- [ ] Le test vérifie qu'aucun champ ni bouton ne permet de choisir une autre date.
- [ ] Le test échoue si l'heure d'ouverture est volontairement envoyée à la place de celle du lancement.
- [ ] Le test échoue si l'heure choisie par l'utilisateur est volontairement remplacée au lancement.
- [ ] Le test échoue si la date affichée est volontairement calculée en UTC.
- [ ] Le nom du test contient `CASE_TRAIL_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
