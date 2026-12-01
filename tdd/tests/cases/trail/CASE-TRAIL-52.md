# CASE-TRAIL-52 — Distance et niveau envoyés ensemble : demande refusée

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-9` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Une suggestion se fait par distance **ou** par niveau (`REQ-010`). L'équipe a choisi
de refuser une demande qui contient les deux. Si cette règle casse, l'application
peut ignorer l'un des deux critères sans que l'utilisateur le sache.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et « S1 », un sentier de 5 km qui part de « A » et se parcourt en 1 heure
Et une plage de 30 min à 1 h 30 pour le niveau « débutant », et de 6 à 8 h pour le niveau « confirmé »

# Un seul critère
Quand il demande une trace depuis « A », de 4 à 6 km, sans niveau
Alors la demande est acceptée et « S1 » est suggéré
Quand il demande une trace depuis « A », de niveau « débutant », sans distance
Alors la demande est acceptée et « S1 » est suggéré

# Deux critères
Quand il demande une trace depuis « A », de 4 à 6 km et de niveau « débutant »
Alors la demande est refusée avec un message qui invite à choisir la distance ou le niveau
Et la réponse ne contient aucune trace
Quand il demande une trace depuis « A », de 4 à 6 km et de niveau « confirmé »
Alors la demande est refusée avec un message qui invite à choisir la distance ou le niveau
Et la réponse ne contient aucune trace
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h30 (La Réunion, UTC+4) |
| Critères communs | depuis `A`, 08h00 (heure modifiée), aller simple, sans filtre |
| `S1` | 5 km, 0 m de dénivelé, « facile », ouvert |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Plages de durée | paramètres de test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `S1` par distance | suggéré | 4 ≤ 5 ≤ 6 |
| `S1` par niveau « débutant » | suggéré | 5 ÷ 5 = 1 h, entre 30 min et 1 h 30 |
| Distance et niveau « débutant » | refusés | deux critères, même si `S1` respecte les deux |
| Distance et niveau « confirmé » | refusés | deux critères ; `S1` ne respecte que la distance |
| Demandes acceptées et refusées | 2 et 2 | un seul critère, puis deux |

## Ce que ce cas ne vérifie pas

- le choix exclusif dans le formulaire, couvert par `CASE-TRAIL-67` ;
- une plage de distance incomplète ou invalide, couverte par `CASE-TRAIL-41` ;
- une demande sans distance ni niveau dont le mode n'est pas précisé, que la spec ne mentionne pas ;
- la longueur ou la durée de la trace, couvertes par `CASE-TRAIL-14` et `CASE-TRAIL-15` ;
- les champs utilisés pour indiquer le mode de recherche ;
- la formulation exacte du message, la route et le code de réponse.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_52_distance_et_niveau_ensemble_refuses`
**Fichier :** server/tests/tests-integration/trail/case-trail-52.test.ts

## Revue du test automatisé

- [ ] Le test envoie d'abord les deux demandes avec un seul critère et vérifie que `S1` est suggéré.
- [ ] Les quatre demandes ont le même départ, la même heure et le même type de sortie.
- [ ] Les deux demandes refusées contiennent une plage complète et un niveau existant.
- [ ] Si un champ indique le mode, le test essaie chaque demande refusée avec le mode distance, puis avec le mode niveau.
- [ ] Le test vérifie le message et l'absence de toute trace, même proche.
- [ ] La demande avec « débutant » prouve que le refus ne vient pas de critères impossibles à respecter ensemble.
- [ ] Le test échoue si la distance ou le niveau est volontairement ignoré pour accepter la demande.
- [ ] Le test échoue si la demande est volontairement acceptée quand une trace respecte les deux critères.
- [ ] Le test échoue si l'un des deux modes est volontairement refusé quand il est utilisé seul.
- [ ] Le nom du test contient `CASE_TRAIL_52`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
