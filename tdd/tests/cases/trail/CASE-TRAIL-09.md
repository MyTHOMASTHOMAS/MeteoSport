# CASE-TRAIL-09 — Tous les résultats recalculés après un ajustement

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Quand l'utilisateur ajuste son trajet (`REQ-003`), tous les résultats doivent
correspondre au nouveau tracé, y compris les alertes de l'administrateur
(`REQ-026`, `R-11`). Si cette règle casse, un ancien verdict, une ancienne heure de
passage ou une ancienne quantité d'eau peut le mettre en danger. En aller-retour,
l'ajustement s'applique aux deux passages (décision `P-6`, à confirmer à la
recette).

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et « S2 » et « S3 », deux sentiers du référentiel qui relient « B » à « C »
Et un utilisateur connecté, avec un trajet choisi de « A » à « C » par « S1 », puis « S2 »
Et un départ à 08h00 et « Roche Écrite » comme trajet conseillé

# Aller simple
Quand il remplace « S2 » par « S3 »
Alors le trajet choisi emprunte « S1 », puis « S3 »
Et tous les résultats sont ceux du nouveau trajet :
  | résultat                         | avant, par S2            | après, par S3                 |
  | état du sentier entre B et C     | fermé                    | ouvert                        |
  | alerte de l'administrateur       | « travaux », sur S2      | « éboulement signalé », sur S3 |
  | difficulté du parcours           | moyen                    | difficile                     |
  | passage entre B et C             | 09h00 à 10h00            | 09h00 à 11h00                 |
  | pluie prévue entre B et C        | 1 mm/h, zone 1           | 6 mm/h, zone 2                |
  | verdict                          | à risque                 | défavorable                   |
  | explication du verdict           | fermeture de S2          | pluie dans la zone 2          |
  | trajet conseillé                 | « Roche Écrite »         | aucun                         |
  | eau et nourriture                | 1 L et 400 kcal          | 1,5 L et 600 kcal             |
  | veste de pluie                   | absente                  | présente, à cause de la zone 2 |
  | points d'eau                     | « E2 », sur S2           | « E3 », sur S3                |
Et les informations propres à « S2 » ne figurent plus dans les résultats

# Aller-retour, avec une nouvelle recherche
Étant donné le même trajet choisi en aller-retour, par « S1 », « S2 », « S2 », puis « S1 »
Quand l'utilisateur remplace « S2 » par « S3 »
Alors les passages sont « S1 » et « S3 » à l'aller, puis « S3 » et « S1 » au retour
Et l'arrivée est estimée à 14h00
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` | de `A` à `B`, 5 km, « facile », ouvert, zone 1 |
| `S2` | de `B` à `C`, 5 km, « moyen », fermé, dans le panel pilote, zone 1 |
| `S3` | de `B` à `C`, 10 km, « difficile », ouvert, hors panel pilote, zone 2 |
| Parcours « Roche Écrite » | 5 km, « facile », plat, ouvert, zone 1, sans lien avec `S1`, `S2` ou `S3` |
| Autres parcours du panel | non disponibles : chacun contient un sentier fermé |
| Dénivelés | 0 m pour tous les sentiers |
| Critères | de `A` à `C`, 08h00 (heure modifiée), dénivelé accepté de 500 m, sans difficulté maximale |
| Vitesse de test | 5 km/h (VMA du profil de 10 km/h × 50 %) |
| Pluie prévue | 1 mm/h dans la zone 1 et 6 mm/h dans la zone 2, de 08h00 à 14h59 |
| Autres prévisions | 22 °C et vent faible dans les deux zones, sans effet sur les résultats |
| Règles de test | verdict « à risque » si un sentier est fermé ; « défavorable » et veste de pluie dès 5 mm/h |
| Quantités de test pour ce profil, à 22 °C | 0,5 L d'eau et 200 kcal par heure |
| Points d'eau | `E2` sur `S2` et `E3` sur `S3`, loin des autres sentiers |
| Données externes et alertes | données à jour ; aucune vigilance ; alertes en cours jusqu'au 16/01/2027 |
| Explications | textes types, IA désactivée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée avant l'ajustement | 2 h, arrivée à 10h00 | (5 + 5) ÷ 5 |
| Durée après l'ajustement | 3 h, arrivée à 11h00 | (5 + 10) ÷ 5 |
| Eau après l'ajustement | 1,5 L | 3 h × 0,5 L |
| Nourriture après l'ajustement | 600 kcal | 3 h × 200 kcal |
| Difficulté après l'ajustement | « difficile » | plus haute cotation entre « facile » et « difficile » |
| Verdict après l'ajustement | « défavorable » | 6 ≥ 5 mm/h et aucun sentier fermé |
| Lignes du tableau qui ont changé | 11 sur 11 | chaque valeur est différente avec `S3` |
| Passages sur `S3` en aller-retour | 09h00 à 11h00, puis 11h00 à 13h00 | 2 h dans chaque sens |
| Arrivée en aller-retour | 14h00 | 08h00 + 2 × 3 h |

## Ce que ce cas ne vérifie pas

- les ajustements refusés, couverts par `CASE-TRAIL-10` ;
- un dépassement du dénivelé ou de la difficulté, couvert par `CASE-TRAIL-56` ;
- les règles de calcul de chaque résultat, couvertes par les autres cas `TRAIL` et les cas `CALC` ;
- l'avertissement affiché avec les points d'eau, couvert par `CASE-CALC-19` ;
- l'annulation d'une validation GPX, couverte par `CASE-GPX-04` ;
- un ajustement d'un seul passage en aller-retour, exclu par la décision `P-6` du [sommaire](./sommaire.md) ;
- l'affichage du nouveau trajet, couvert par `CASE-TRAIL-63` ;
- les autres façons d'ajuster un trajet, que la spec laisse ouvertes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_09_resultats_recalcules_apres_ajustement`
**Fichier :** server/tests/tests-integration/trail/case-trail-09.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et des données externes simulées.
- [ ] Le test vérifie les 11 résultats avant l'ajustement : un résultat toujours vide ne suffit pas.
- [ ] Après l'ajustement, le test vérifie les 11 nouvelles valeurs et l'absence des informations propres à `S2`.
- [ ] Si le trajet conseillé demande un second appel, le test le fait avant et après l'ajustement.
- [ ] Le test vérifie que la météo, l'équipement et l'explication concernent la zone 2 après l'ajustement.
- [ ] Le test ne modifie ni les données externes ni l'horloge entre les deux calculs.
- [ ] Le test lance une nouvelle recherche avant l'essai en aller-retour et vérifie ses quatre passages dans l'ordre.
- [ ] Le test échoue si l'un des 11 résultats garde volontairement son ancienne valeur.
- [ ] Le test échoue si un seul des deux passages en aller-retour est volontairement ajusté.
- [ ] Le nom du test contient `CASE_TRAIL_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
