# CASE-METEO-42 — Historique d'une zone retirée ni complété ni utilisé

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** aucun AC dédié ; cas limite 5
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Quand une zone est retirée du découpage, son historique n'est plus complété ni
utilisé (`R-10`). Si une zone modifiée la remplace, celle-ci reçoit un nouvel
identifiant et son historique repart de zéro (`P-13`). Si cette règle casse, les
pluies d'un ancien territoire peuvent être utilisées pour un autre, et une règle de
sécurité peut se baser sur un cumul faux.

## Cas

```gherkin
Étant donné un premier découpage avec les zones « A-1 » et « B »
Et un historique complet de ces zones, du 14/01/2027 à 10h00 au 15/01/2027 à 09h00
Et une pluie de 0,5 mm par heure pour « A-1 » et de 0,25 mm par heure pour « B »
Et une dernière collecte des deux zones le 15/01 à 10h05, avec des prévisions jusqu'au 17/01
Et l'application redémarrée à 10h30 avec un second découpage, où « A-2 » remplace « A-1 » et « B » ne change pas

# Cumuls
Quand on demande le cumul sur 24 heures de chaque zone
Alors les résultats sont :
  | horloge       | découpage | A-1          | A-2          | B    |
  | 15/01 à 10h20 | premier   | 12 mm        | indisponible | 6 mm |
  | 15/01 à 10h40 | second    | indisponible | indisponible | 6 mm |
  | 15/01 à 11h30 | second    | indisponible | indisponible | 6 mm |
  | 16/01 à 09h59 | second    | indisponible | indisponible | 6 mm |
  | 16/01 à 10h00 | second    | indisponible | 24 mm        | 6 mm |

# Collectes
Quand les collectes passent après le redémarrage
Alors la source reçoit des appels pour « A-2 » et « B », mais aucun pour « A-1 »
Et aucune nouvelle pluie n'est enregistrée pour « A-1 »
Et aucune pluie de « A-1 » n'est copiée vers « A-2 »
```

## Données

| Élément | Valeur |
|---|---:|
| Dates et heures | heure de La Réunion (UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Zones | valides et fictives ; `A-2` a le même nom que `A-1`, mais une emprise plus grande |
| Collectes après le redémarrage | le 15/01 à 10h35 pour `A-2`, qui n'a pas encore de donnée ; puis toutes les heures pour `A-2` et `B`, du 15/01 à 11h05 au 16/01 à 09h05 |
| Contenu de chaque collecte | l'heure de la mise à jour et les suivantes, sans heure passée |
| Date de mise à jour de l'historique de départ | heure de début de chaque pluie |
| Mise à jour des prévisions | dernière heure exacte avant la collecte, par exemple 10h00 pour celles de 10h05 et de 10h35 |
| Pluie des nouvelles collectes | 1 mm par heure pour `A-2` et 0,25 mm pour `B` |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Durée de conservation | 72 h (paramètre de test) ; aucune suppression pendant le test |
| Base de données | la même avant et après le redémarrage |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| `A-1` à 10h20 | 12 mm | 24 × 0,5 ; la zone est encore dans le découpage |
| `A-1` après le redémarrage | indisponible | la zone n'est plus dans le découpage, même si ses pluies sont encore enregistrées |
| `B` à chaque lecture | 6 mm | 24 × 0,25 ; son historique continue |
| Première heure de `A-2` | 15/01 à 10h00 | fournie par la collecte de 10h35 |
| `A-2`, le 16/01 à 09h59 | indisponible | la période commence le 15/01 à 09h00, qui manque |
| `A-2`, le 16/01 à 10h00 | 24 mm | du 15/01 à 10h00 au 16/01 à 09h00 : 24 × 1 |
| Pluies de `A-1` utilisées pour `A-2` | 0 | sinon, le cumul de `A-2` serait de 12,5 mm le 15/01 à 11h30 : (23 × 0,5) + 1 |
| Appels pour `A-1` après 10h30 | 0 | la zone n'est plus dans le découpage |

## Ce que ce cas ne vérifie pas

- une zone modifiée sans nouvel identifiant : l'application ne contrôle pas cette erreur de déploiement (`P-13`) ;
- le nouveau découpage appliqué aux sentiers et aux spots, couvert par `CASE-METEO-08` ;
- la liste des spots et critères qui désignent encore `A-1`, couverte par `CASE-METEO-33` ;
- l'effet sur la clarté de l'eau, couvert par `CASE-PECHE-02`, et sur un critère de sécurité, couvert par `CASE-REF-29` ;
- la suppression des anciennes pluies, couverte par `CASE-METEO-24` ;
- une zone retirée, puis remise dans le découpage avec le même identifiant.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_42_historique_d_une_zone_retiree`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-42.test.ts

## Revue du test automatisé

- [ ] Le test garde la même base, change le fichier du découpage et recrée l'application à 10h30.
- [ ] Les collectes passent par le service normal, avec une source simulée et l'horloge injectée.
- [ ] Le test vérifie les trois cumuls à chaque lecture et les zones demandées à la source.
- [ ] Après le redémarrage, les pluies de `A-1` sont encore dans la base : son cumul est indisponible, même sans suppression.
- [ ] Le nombre de pluies de `A-1` et leurs dates de mise à jour ne changent pas après le redémarrage.
- [ ] Le test échoue si le cumul de `A-1` est volontairement calculé après le redémarrage.
- [ ] Le test échoue si les prévisions de `A-1` reçues à 10h05 complètent volontairement son historique après 10h30.
- [ ] Le test échoue si la collecte continue volontairement pour `A-1`.
- [ ] Le test échoue si l'historique de `A-1` est volontairement utilisé pour `A-2` à cause de leur nom commun.
- [ ] Le test échoue si l'historique de `B` est volontairement supprimé ou interrompu.
- [ ] Le test échoue si le cumul de `A-2` est volontairement disponible avant le 16/01 à 10h00.
- [ ] Le nom du test contient `CASE_METEO_42`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
