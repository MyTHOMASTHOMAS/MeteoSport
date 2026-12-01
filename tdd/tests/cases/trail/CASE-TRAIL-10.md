# CASE-TRAIL-10 — Ajustement hors référentiel ou discontinu refusé

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-5` ; cas limites 1 et 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un trajet ajusté reste sur les sentiers du référentiel (`REQ-003`, `R-01`) et relie
toujours le départ à l'arrivée. Si cette règle casse, l'utilisateur peut suivre un
tracé non balisé ou interrompu. Après un refus, le trajet choisi ne doit pas avoir
changé, même en partie.

## Cas

```gherkin
Étant donné un trajet choisi de « A » à « C », par « S1 », puis « S2 »
Et « S1 » qui relie « A » à « B », et « S2 » qui relie « B » à « C »
Et ce trajet rétabli avant chaque essai

# Ajustements refusés
Quand l'utilisateur fait séparément chacun de ces remplacements :
  | n° | sentier remplacé | nouveau sentier | problème                                                    |
  | 1  | S2               | S99             | S99 ne fait pas partie du référentiel                        |
  | 2  | S2               | S4              | S4 va de B à D : le trajet n'arrive plus en C                |
  | 3  | S1               | S5              | S5 va de D à B : le trajet ne part plus de A                 |
  | 4  | S2               | S6              | S6 part de E, à 20 m de B, sans jonction commune avec S1      |
Alors chaque ajustement est refusé
Et le motif est « hors référentiel » pour l'essai 1
Et le motif est « trajet discontinu » pour les essais 2 à 4
Et le trajet choisi est identique à celui de départ

# Ajustement valide
Quand l'utilisateur remplace « S2 » par « S3 », qui relie « B » à « C »
Alors l'ajustement est accepté
Et le nouveau trajet emprunte « S1 », puis « S3 »
```

## Données

| Élément | Valeur |
|---|---:|
| Trajet de départ | `S1` (3 km), puis `S2` (2 km), en aller simple |
| `S3` | de `B` à `C`, 4 km |
| `S4` | de `B` à `D`, 2 km |
| `S5` | de `D` à `B`, 3 km |
| `S6` | de `E` à `C`, 2 km ; `E` est à 20 m de `B` |
| `S99` | identifiant absent du référentiel |
| Jonctions déclarées | `B` (`S1` à `S5`), `C` (`S2`, `S3` et `S6`), `D` (`S4` et `S5`) |
| Extrémité `E` | seulement sur `S6`, sans jonction déclarée |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Critères | dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Ajustements refusés | 4 | 1 hors référentiel + 3 discontinus |
| Longueur du trajet après chaque refus | 5 km | 3 + 2 : trajet inchangé |
| Écart entre `B` et `E` | 20 m, trajet discontinu | aucune jonction commune : la proximité ne crée pas de passage |
| Ajustement par `S3` | accepté, 7 km | 3 + 4, et `S1` et `S3` sont reliés en `B` |

## Ce que ce cas ne vérifie pas

- les calculs refaits après un ajustement valide, couverts par `CASE-TRAIL-09` ;
- un dépassement du dénivelé ou de la difficulté, couvert par `CASE-TRAIL-56` ;
- le trajet conservé et le message à l'écran après un refus, couverts par `CASE-TRAIL-63` ;
- l'ajustement des deux passages en aller-retour, couvert par `CASE-TRAIL-09` ;
- un ajustement qui remplace plusieurs sentiers à la fois ou ajoute un point de passage, que la spec laisse ouvert ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_10_ajustement_invalide_refuse`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-10.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit le graphe à partir des sentiers et des jonctions déclarées.
- [ ] Le test vérifie que seul `S99` est absent du référentiel : les essais 2 à 4 sont refusés seulement parce que le trajet est discontinu.
- [ ] Le test repart du même trajet avant chaque essai.
- [ ] Le test rend ce trajet non modifiable et compare tout son contenu après chaque refus, pas seulement sa longueur.
- [ ] Le test distingue les deux motifs de refus, sans comparer la phrase exacte.
- [ ] L'ajustement par `S3` est accepté : le moteur ne refuse donc pas tout.
- [ ] Le test échoue si le contrôle du référentiel est volontairement supprimé.
- [ ] Le test échoue si le contrôle du départ, de l'arrivée ou d'une jonction est volontairement supprimé.
- [ ] Le test échoue si `B` et `E` sont volontairement reliés parce qu'ils sont proches.
- [ ] Le test échoue si le trajet de départ est volontairement modifié avant le refus.
- [ ] Le nom du test contient `CASE_TRAIL_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
