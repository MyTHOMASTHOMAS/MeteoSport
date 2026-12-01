# CASE-TRAIL-56 — Dépassement après un ajustement : avertissement non bloquant

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-6` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur garde le contrôle de son trajet quand il l'ajuste (`REQ-003`). Un
trajet au-delà du dénivelé accepté ou de la difficulté maximale (`REQ-008`) est
accepté avec un avertissement, par décision de l'équipe. Si cette règle casse, son
choix est bloqué, ou il ne sait pas que le nouveau trajet dépasse ses limites.

## Cas

```gherkin
Étant donné un trajet choisi de « A » à « C », par « S1 », puis « S2 »
Et ces sentiers du référentiel :
  | sentier | de  | à   | dénivelé positif | dénivelé négatif | cotation  |
  | S1      | A   | B   | 300 m            | 100 m            | facile    |
  | S2      | B   | C   | 200 m            | 50 m             | moyen     |
  | S3      | B   | C   | 500 m            | 150 m            | moyen     |
  | S4      | B   | C   | 200 m            | 100 m            | difficile |
  | S5      | B   | C   | 600 m            | 150 m            | difficile |
  | S6      | B   | C   | 400 m            | 50 m             | moyen     |
Et ce trajet rétabli avant chaque essai

Quand l'utilisateur remplace « S2 » avec les critères de chaque essai :
  | n° | type         | dénivelé accepté | difficulté maximale | nouveau sentier |
  | 1  | aller simple | 700 m            | moyen               | S3              |
  | 2  | aller simple | 700 m            | moyen               | S4              |
  | 3  | aller simple | 700 m            | moyen               | S5              |
  | 4  | aller simple | 700 m            | moyen               | S6              |
  | 5  | aller simple | 700 m            | aucune              | S4              |
  | 6  | aller-retour | 900 m            | moyen               | S3              |
Alors chaque ajustement est accepté et le nouveau sentier remplace « S2 »
Et les avertissements sont :
  | n° | avertissement de dénivelé | avertissement de difficulté |
  | 1  | oui                       | non                         |
  | 2  | non                       | oui                         |
  | 3  | oui                       | oui                         |
  | 4  | non                       | non                         |
  | 5  | non                       | non                         |
  | 6  | oui                       | non                         |
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Dénivelés du tableau | donnés dans le sens de l'aller |
| Longueurs | 3 km pour chacun des six sentiers |
| Jonctions déclarées | `B` (les six sentiers) et `C` (`S2` à `S6`) |
| Trajet de départ en aller simple | 500 m de dénivelé positif, « moyen » : dans les limites |
| Trajet de départ en aller-retour | 650 m de dénivelé positif, « moyen » : dans les limites |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Dénivelé de départ | 500 m en aller simple, 650 m en aller-retour | 300 + 200 ; 500 + (100 + 50) |
| Essai 1 | 800 m : avertissement de dénivelé | 300 + 500 > 700 |
| Essai 2 | 500 m : avertissement de difficulté | 300 + 200 ≤ 700 ; « difficile » > « moyen » |
| Essai 3 | 900 m : deux avertissements | 300 + 600 > 700 ; « difficile » > « moyen » |
| Essai 4 | 700 m : aucun avertissement | 300 + 400 = 700 ; « moyen » = « moyen » |
| Essai 5 | 500 m : aucun avertissement | 500 ≤ 700 et aucun filtre de difficulté |
| Essai 6 | 1 050 m : avertissement de dénivelé | aller : 300 + 500 ; retour : 100 + 150 ; 1 050 > 900 |
| Ajustements refusés | 0 sur 6 | les avertissements ne bloquent pas |

## Ce que ce cas ne vérifie pas

- les limites appliquées à la construction, couvertes par `CASE-TRAIL-07` ;
- un ajustement hors référentiel ou discontinu, couvert par `CASE-TRAIL-10` ;
- les calculs refaits après l'ajustement, couverts par `CASE-TRAIL-09` ;
- l'affichage des avertissements, couvert par `CASE-TRAIL-63` ;
- le calcul de la difficulté globale, couvert par `CASE-TRAIL-23` ;
- un nouveau sentier sans cotation, que la spec ne définit pas pour ce filtre ;
- la formulation exacte des avertissements.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_56_depassement_signale_sans_bloquer`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-56.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test repart du trajet par `S1` et `S2` avant chacun des six essais.
- [ ] Le test vérifie que l'ajustement est accepté, même quand il y a un avertissement.
- [ ] Le test vérifie les nouveaux sentiers et leur dénivelé, pas seulement les avertissements.
- [ ] Le test distingue les deux types d'avertissement et en vérifie la présence et l'absence.
- [ ] À l'essai 6, l'aller seul reste sous la limite (800 m ≤ 900 m) : seul le calcul sur toute la sortie déclenche l'avertissement.
- [ ] Le test échoue si un dépassement bloque volontairement l'ajustement.
- [ ] Le test échoue si l'un des deux avertissements est volontairement supprimé.
- [ ] Le test échoue si une valeur égale à la limite déclenche volontairement un avertissement.
- [ ] Le test échoue si le dénivelé positif du retour est volontairement ignoré.
- [ ] Le test échoue si un filtre de difficulté absent est volontairement remplacé par une valeur par défaut.
- [ ] Le nom du test contient `CASE_TRAIL_56`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
