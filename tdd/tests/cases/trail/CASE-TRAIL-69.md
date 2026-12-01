# CASE-TRAIL-69 — Heure de passage non estimable : règle non évaluable

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** aucun AC dédié ; cas limite 13
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si l'heure de passage ne peut pas être estimée, une règle qui a besoin de cette
heure n'est pas évaluable (`R-07`, décision de l'équipe). Si cette règle casse,
l'application peut choisir une heure au hasard et cacher un danger, ou désactiver
un sentier à tort. Les fermetures et les autres règles restent prises en compte.

## Cas

```gherkin
Étant donné un trajet qui passe par « S1 », puis par un tronçon sans altitude, puis par « S2 » à « S5 »
Et « S1 » parcouru de 08h10 à 08h50
Et l'heure de passage sur « S2 » à « S5 » n'est pas estimable
Et la règle « pluie forte » a besoin de l'heure de passage, mais pas la règle « pluies récentes »
Et ces sentiers du panel pilote :
  | sentier | état reçu | règles                       | cumul de pluie sur 24 h |
  | S1      | ouvert    | pluie forte                  | 24 mm                   |
  | S2      | ouvert    | pluie forte                  | 24 mm                   |
  | S3      | ouvert    | pluie forte, pluies récentes | 72 mm                   |
  | S4      | fermé     | pluie forte                  | 24 mm                   |
  | S5      | ouvert    | pluies récentes              | 24 mm                   |
Et une pluie prévue de 12 mm/h à toutes les heures du 15/01/2027 pour ces sentiers

Quand l'application détermine l'état de chaque sentier
Alors les résultats sont :
  | sentier | état      | désactivé | pluie forte    | pluies récentes |
  | S1      | désactivé | oui       | déclenchée     | sans objet      |
  | S2      | ouvert    | non       | non évaluable  | sans objet      |
  | S3      | désactivé | oui       | non évaluable  | déclenchée      |
  | S4      | fermé     | oui       | non évaluable  | sans objet      |
  | S5      | ouvert    | non       | sans objet     | non déclenchée  |
Et chaque règle non évaluable indique que l'heure de passage n'est pas estimable
Et aucune heure n'est inventée pour « S2 » à « S5 »
Et « S2 » invite à vérifier son état avant de partir
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Signification de « désactivé » dans la colonne « état » | état « désactivé par une règle de sécurité » |
| Passages sur `S2` à `S5` | fournis comme « non estimables », avec le tronçon sans altitude comme motif |
| Règle « pluie forte » | déclenchée au-delà de 10 mm/h à l'heure de passage |
| Règle « pluies récentes » | déclenchée au-delà de 50 mm au cours des dernières 24 heures |
| Règles de test | marquées comme validées |
| États, prévisions et cumuls | complets et à jour ; aucun forçage |
| Type de sortie | aller simple |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `S1` | désactivé | son heure est connue et 12 > 10 mm/h |
| `S2` | non désactivé, règle non évaluable | son heure est inconnue, même si la pluie serait de 12 mm/h à toutes les heures |
| `S3` | désactivé par « pluies récentes » | 72 > 50 mm, sans utiliser l'heure de passage |
| `S4` | fermé et désactivé | la fermeture ne dépend pas de l'heure de passage |
| `S5` | ouvert, aucune règle non évaluable | 24 ≤ 50 mm, sans utiliser l'heure de passage |
| Règles non évaluables | 3 | « pluie forte » pour `S2`, `S3` et `S4` |
| Sentiers désactivés | 3 sur 5 | `S1`, `S3` et `S4` |

## Ce que ce cas ne vérifie pas

- le calcul qui rend une heure non estimable, qui relève de `SPEC-CALC-01` (cas limite 5) ;
- l'effet d'une heure non estimable sur le verdict, couvert par `CASE-CALC-39` ;
- le refus à l'import d'un sentier sans altitude, couvert par `CASE-REF-20` ;
- une prévision ou une zone manquante alors que l'heure est connue, couverte par `CASE-TRAIL-45` ;
- les effets sur le trajet conseillé, couverts par `CASE-TRAIL-36` et `CASE-TRAIL-37` ;
- l'affichage et la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_69_heure_inconnue_regle_non_evaluable`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-69.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit l'heure comme « non estimable », avec son motif ; elle n'est remplacée ni par minuit ni par l'heure de départ.
- [ ] Les prévisions de `S2` sont disponibles et dangereuses à toutes les heures.
- [ ] Le test vérifie l'état, le statut désactivé ou non, et chaque règle des cinq sentiers.
- [ ] `S1` prouve que la même règle fonctionne quand l'heure est connue.
- [ ] `S3` et `S5` prouvent qu'une règle qui n'a pas besoin de l'heure reste évaluable.
- [ ] Le test vérifie le motif de chaque règle non évaluable et l'invitation à vérifier l'état de `S2`.
- [ ] Le résultat ne contient aucune heure pour `S2` à `S5`.
- [ ] Le test échoue si l'heure de départ ou l'heure du calcul remplace volontairement l'heure inconnue.
- [ ] Le test échoue si la valeur la plus élevée de la journée est volontairement utilisée.
- [ ] Le test échoue si toutes les règles sont volontairement rendues non évaluables.
- [ ] Le test échoue si une fermeture ou une autre règle déclenchée est volontairement ignorée.
- [ ] Le nom du test contient `CASE_TRAIL_69`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
