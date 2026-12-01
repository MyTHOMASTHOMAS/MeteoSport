# CASE-TRAIL-48 — Une alerte sur la page ne désactive pas le sentier

**Spécification :** `SPEC-TRAIL-08`
**Critère d'acceptation :** `AC-3` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une alerte de l'administrateur informe l'utilisateur, mais ne désactive pas le
sentier (`R-02`, `R-11`). Seule une fermeture ou une règle de sécurité le fait. Si
cette règle casse, signaler de simples travaux peut désactiver un sentier ouvert et
déclencher un trajet conseillé à tort.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et « S4 », un sentier du panel sans règle de sécurité déclenchée
Et une alerte « éboulement signalé » en cours sur « S4 »
Et « Roche Écrite », un parcours pilote disponible et conforme aux critères
Et un utilisateur connecté

# Sentier ouvert
Étant donné « S4 » ouvert selon sa source
Quand l'utilisateur consulte la page de « S4 »
Alors la page contient « éboulement signalé »
Quand il recherche ensuite un trajet par « S4 »
Alors « S4 » est ouvert et n'est pas désactivé
Et aucun trajet conseillé n'est ajouté

# Sentier fermé
Étant donné les mêmes données, mais avec « S4 » fermé selon sa source
Quand l'utilisateur consulte la page de « S4 »
Alors la page contient « éboulement signalé »
Quand il recherche ensuite un trajet par « S4 »
Alors « S4 » est fermé et désactivé
Et « Roche Écrite » est ajouté comme trajet conseillé
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| `S4` | 5 km, sur le parcours « La Possession → Mafate » |
| « Roche Écrite » | `S7`, 6 km, ouvert |
| « Piton des Neiges » | fermé dans les deux essais |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Alerte | jusqu'au 16/01/2027 à 18h00 |
| État de `S4` | reçu le 15/01/2027 à 06h00, à jour ; aucun forçage |
| Autres données | à jour et favorables ; aucune vigilance ni autre alerte |
| Critères de recherche | 12h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Alertes sur la page dans les deux essais | 1, puis 1 | l'alerte est en cours, quel que soit l'état du sentier |
| État dans le trajet | ouvert, puis fermé | seul l'état reçu change entre les essais |
| Sentier désactivé | non, puis oui | seule la fermeture désactive `S4` |
| Trajets conseillés | 0, puis 1 | « Roche Écrite » seulement quand `S4` est fermé |

## Ce que ce cas ne vérifie pas

- l'état affiché sur la page du sentier, que la spec ne demande pas ;
- la liste complète des alertes de la page, couverte par `CASE-TRAIL-46` ;
- les alertes sur les trajets, couvertes par `CASE-TRAIL-34` ;
- l'effet d'une alerte sur le classement des candidats, couvert par `CASE-TRAIL-43` ;
- les règles de sécurité, couvertes par `CASE-TRAIL-20` ;
- l'affichage des alertes à l'écran, couvert par `CASE-TRAIL-74`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_48_alerte_sur_la_page_sans_desactivation`
**Fichier :** server/tests/tests-integration/trail/case-trail-48.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque essai.
- [ ] Entre les deux essais, seul l'état reçu de `S4` change.
- [ ] Le test consulte la page avant la recherche : cette consultation ne doit pas changer l'état du sentier.
- [ ] Le test vérifie l'alerte sur la page, puis l'état et le statut désactivé ou non dans le trajet.
- [ ] Si le trajet conseillé demande un second appel, le test le fait dans les deux essais.
- [ ] Le second essai prouve que `S4` peut être désactivé et qu'un trajet conseillé peut être ajouté.
- [ ] Le test vérifie que l'alerte existe toujours en base après chaque consultation et chaque recherche.
- [ ] Le test échoue si l'alerte désactive volontairement `S4` ou déclenche un trajet conseillé.
- [ ] Le test échoue si l'alerte est volontairement absente de la page d'un sentier ouvert ou fermé.
- [ ] Le test échoue si l'alerte empêche volontairement la fermeture d'être prise en compte.
- [ ] Le nom du test contient `CASE_TRAIL_48`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
