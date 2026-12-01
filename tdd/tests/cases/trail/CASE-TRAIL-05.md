# CASE-TRAIL-05 — Aller-retour : deux passages distincts par sentier

**Spécification :** `SPEC-TRAIL-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

En aller-retour, chaque sentier est parcouru deux fois (`REQ-002`). Les deux
passages doivent être distincts, car leur météo et leurs règles de sécurité peuvent
être différentes. Si cette règle casse, un danger présent seulement au retour peut
ne pas être détecté. L'équipe suppose que le retour suit le même tracé en sens
inverse.

## Cas

```gherkin
Étant donné un sentier « S1 » de « A » à « B »
Et un sentier « S2 » de « B » à « C », qui passe par la jonction « J »
Et « A » → « S1 » → « B » → « S2 » → « C » comme seul itinéraire possible

# Aller-retour
Quand l'application construit l'itinéraire de « A » à « C » en aller-retour
Alors les passages sont, dans l'ordre :
  | ordre | sentier | sens   |
  | 1     | S1      | aller  |
  | 2     | S2      | aller  |
  | 3     | S2      | retour |
  | 4     | S1      | retour |
Et chaque sentier a exactement un passage aller et un passage retour
Et le tracé du retour est exactement celui de l'aller, en sens inverse

# Aller simple
Quand l'application construit le même itinéraire en aller simple
Alors les passages sont « S1 » aller, puis « S2 » aller
Et aucun passage retour n'est présent
```

## Données

| Élément | Valeur |
|---|---:|
| `S1` | `A` → `B` : 4 km, 300 m de dénivelé positif et 50 m de dénivelé négatif |
| `S2` | `B` → `J` → `C` : deux portions de 1 km et 2 km |
| Dénivelés de `S2` au total | 200 m positifs et 100 m négatifs, de `B` à `C` |
| Jonctions déclarées | `B`, commune à `S1` et `S2`, et `J`, sur `S2` |
| Cotations de `S1` et `S2` | « facile » |
| Dénivelé accepté | 1 000 m |
| Difficulté maximale | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passages en aller-retour | 4 | 2 sentiers × 2 sens |
| Passages de chaque sentier | 1 aller et 1 retour | la jonction `J` ne crée pas un autre passage de `S2` dans le même sens |
| Longueur de l'aller | 7 km | 4 + 1 + 2 |
| Longueur de l'aller-retour | 14 km | 7 × 2 |
| Dénivelé positif de toute la sortie | 650 m | aller : 300 + 200 ; retour : 100 + 50 |
| Respect du dénivelé accepté | oui | 650 m ≤ 1 000 m : il ne bloque pas l'itinéraire |
| Passages en aller simple | 2 aller et 0 retour | 2 sentiers × 1 sens |

## Ce que ce cas ne vérifie pas

- les heures de passage à l'aller et au retour, couvertes par `CASE-CALC-04` ;
- la météo de chaque passage, couverte par `CASE-METEO-17` ;
- une règle de sécurité déclenchée seulement au retour, couverte par `CASE-TRAIL-20` ;
- la limite de dénivelé sur toute la sortie, couverte par `CASE-TRAIL-07` ;
- l'ajustement d'un sentier en aller-retour, couvert par `CASE-TRAIL-09` (décision `P-6` du [sommaire](./sommaire.md)) ;
- un itinéraire en boucle : le retour par le même tracé est une hypothèse de l'équipe.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_05_deux_passages_par_sentier_en_aller_retour`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-05.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit le graphe à partir des deux sentiers et de leurs jonctions déclarées.
- [ ] Le test compare la liste complète et ordonnée des passages, avec leur sens.
- [ ] Le test compare les points du retour à ceux de l'aller pris dans l'ordre inverse.
- [ ] `S2` contient bien deux portions séparées par `J`, mais un seul passage dans chaque sens.
- [ ] Le test vérifie aussi l'aller simple, pour prouver que les passages retour dépendent du type de sortie.
- [ ] Le test échoue si les passages aller et retour d'un même sentier sont volontairement regroupés.
- [ ] Le test échoue si l'ordre des sentiers au retour est volontairement laissé comme à l'aller.
- [ ] Le test échoue si chaque portion de `S2` crée volontairement un passage séparé.
- [ ] Le nom du test contient `CASE_TRAIL_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
