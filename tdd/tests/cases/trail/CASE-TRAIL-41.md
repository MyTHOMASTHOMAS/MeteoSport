# CASE-TRAIL-41 — Plage de distance incomplète ou invalide refusée

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-6` ; cas limites 2 et 3
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Pour suggérer une trace par distance, le serveur a besoin d'un minimum et d'un
maximum valides (`REQ-010`). Si cette règle casse, l'application peut inventer la
limite manquante et suggérer une trace beaucoup trop longue.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et « S1 », un sentier de 5 km qui part de « A »
Et une demande valide par distance depuis « A », de 4 à 6 km, acceptée avec « S1 »

# Plages refusées
Quand il renvoie cette demande avec chacune de ces plages :
  | n° | minimum  | maximum  |
  | 1  | absent   | 6        |
  | 2  | 4        | absent   |
  | 3  | absent   | absent   |
  | 4  | 0        | 6        |
  | 5  | 4        | 0        |
  | 6  | -1       | 6        |
  | 7  | 4        | -1       |
  | 8  | « long » | 6        |
  | 9  | 4        | « long » |
  | 10 | 6        | 4        |
Alors chaque demande est refusée avec un message sur la plage de distance
Et aucune réponse ne contient de trace

# Minimum égal au maximum
Quand il renvoie cette demande avec un minimum et un maximum de 5 km
Alors elle est acceptée et « S1 » est suggéré
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h30 (La Réunion, UTC+4) |
| Demande valide | depuis `A`, 08h00 (heure modifiée), aller simple, mode distance, de 4 à 6 km, sans filtre |
| `S1` | 5 km, 0 m de dénivelé, « facile », ouvert |
| Unité des valeurs du tableau | kilomètres |
| Autres champs dans les 11 essais | ceux de la demande valide |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Plages refusées | 10 | 3 incomplètes + 2 avec 0 + 2 négatives + 2 non numériques + 1 inversée |
| Réponses contenant une trace parmi les refus | 0 sur 10 | aucune recherche après un refus |
| Plage inversée | refusée | 6 > 4 |
| Maximum de 0 ou de −1 | refusé | il n'est pas positif ; il est aussi inférieur au minimum de 4 |
| Plage de 5 à 5 km | acceptée, avec `S1` | 5 n'est pas supérieur à 5, et `S1` mesure exactement 5 km |

## Ce que ce cas ne vérifie pas

- les autres critères de la suggestion, couverts par `CASE-TRAIL-33` ;
- la distance et le niveau envoyés ensemble, couverts par `CASE-TRAIL-52` ;
- l'absence de trace dans une plage valide, couverte par `CASE-TRAIL-17` ;
- la longueur de la trace suggérée, couverte par `CASE-TRAIL-14` ;
- l'affichage des erreurs dans le formulaire, couvert par `CASE-TRAIL-78` ;
- une distance maximale autorisée, que la spec ne fixe pas ;
- la formulation exacte des messages, la route et les codes de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_41_plage_de_distance_invalide_refusee`
**Fichier :** server/tests/tests-integration/trail/case-trail-41.test.ts

## Revue du test automatisé

- [ ] La demande valide est d'abord acceptée avec `S1` : les refus ne viennent donc pas d'un autre problème.
- [ ] Le test effectue les 10 essais refusés et garde les autres champs valides.
- [ ] « Absent » signifie que la valeur n'est pas envoyée ; elle n'est pas remplacée par 0.
- [ ] Le test vérifie que chaque message n'est pas vide et concerne la plage de distance.
- [ ] Le test vérifie qu'aucun refus ne contient de trace, même proche.
- [ ] Le test vérifie que `S1` est une suggestion valide pour la plage de 5 à 5 km, et non une trace proche.
- [ ] Le test échoue si le contrôle d'une limite absente ou non numérique, d'un minimum nul ou négatif, ou d'une plage inversée est volontairement supprimé.
- [ ] Le test échoue si une limite absente est volontairement remplacée par une valeur par défaut.
- [ ] Le test échoue si une plage inversée est volontairement remise dans l'ordre.
- [ ] Le test échoue si un minimum égal au maximum est volontairement refusé.
- [ ] Le nom du test contient `CASE_TRAIL_41`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
