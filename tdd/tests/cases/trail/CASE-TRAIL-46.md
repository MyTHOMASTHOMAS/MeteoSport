# CASE-TRAIL-46 — Toutes les alertes en cours sur la page d'un sentier

**Spécification :** `SPEC-TRAIL-08`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

La page de chaque sentier contient toutes ses alertes en cours, et seulement les
siennes (`REQ-026`, `R-11`). Si cette règle casse, l'utilisateur peut ignorer un
danger signalé, ou croire qu'une alerte d'un autre sentier le concerne.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et « S4 » et « S5 » dans le panel pilote, et « S6 » hors panel
Et ces alertes créées par l'administrateur à 08h00 :
  | alerte             | sentiers concernés | fin prévue             |
  | éboulement signalé | S4                 | le 16/01/2027 à 18h00  |
  | travaux            | S4                 | sans limite            |
  | chute de pierres   | S4 et S5           | le 15/01/2027 à 20h00  |
  | pont fragile       | S5                 | sans limite            |
  | arbre tombé        | S6                 | le 17/01/2027 à 08h00  |
Et un utilisateur connecté, qui n'a fait aucune recherche

Quand il consulte directement la page de chaque sentier
Alors les alertes de chaque page sont :
  | page | alertes                                           |
  | S4   | éboulement signalé, travaux et chute de pierres   |
  | S5   | chute de pierres et pont fragile                  |
  | S6   | arbre tombé                                       |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| `S4` | sur le parcours « La Possession → Mafate » |
| `S5` | sur le parcours « Piton des Neiges » |
| `S6` | sentier du référentiel qui n'est sur aucun parcours pilote |
| Rattachements | chaque alerte est rattachée un par un aux sentiers indiqués |
| États | « ouvert » pour les trois sentiers, à jour |
| Utilisateur | `julien@exemple.re`, rôle utilisateur seulement |
| Administrateur | `paul@exemple.re`, rôles utilisateur et administrateur |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Alertes en cours à 10h00 | 5 sur 5 | aucune n'est retirée ; toutes les fins prévues sont après 10h00 |
| Alertes sur `S4`, `S5` et `S6` | 3, 2 et 1 | « chute de pierres » est comptée sur les deux pages concernées |
| Alertes d'un autre sentier | 0 sur les trois pages | seuls les rattachements du tableau comptent |
| Recherches de trajet nécessaires | 0 | chaque page est consultée directement |

## Ce que ce cas ne vérifie pas

- une alerte terminée, retirée ou sans limite jusqu'à son retrait, couverte par `CASE-TRAIL-47` ;
- l'effet d'une alerte sur l'état du sentier, couvert par `CASE-TRAIL-48` ;
- une page sans alerte, couverte par `CASE-TRAIL-49` ;
- les alertes affichées à l'écran, couvertes par `CASE-TRAIL-74` ;
- les alertes sur les trajets choisi et conseillé, couvertes par `CASE-TRAIL-34` ;
- la création et le rattachement des alertes, couverts par `CASE-ADMIN-03` ;
- l'accès sans compte, couvert par `CASE-AUTH-11` ;
- les autres informations de la page et les détails de chaque alerte, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_46_alertes_en_cours_sur_la_page_du_sentier`
**Fichier :** server/tests/tests-integration/trail/case-trail-46.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et enregistre les cinq alertes en base avec leurs rattachements.
- [ ] Le test consulte les trois pages avec le compte de Julien, sans lancer de recherche.
- [ ] Le test compare la liste complète des alertes de chaque page, sans dépendre de leur ordre.
- [ ] « chute de pierres » est une seule alerte rattachée à deux sentiers, et non deux alertes différentes.
- [ ] `S6` prouve qu'une page existe aussi pour un sentier hors panel.
- [ ] Le test échoue si une seule des alertes d'un sentier est volontairement renvoyée.
- [ ] Le test échoue si une alerte rattachée à plusieurs sentiers n'est volontairement renvoyée que pour le premier.
- [ ] Le test échoue si toutes les alertes sont volontairement renvoyées, sans filtrer par sentier.
- [ ] Le test échoue si les pages sont volontairement limitées au panel ou à un trajet recherché.
- [ ] Le nom du test contient `CASE_TRAIL_46`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
