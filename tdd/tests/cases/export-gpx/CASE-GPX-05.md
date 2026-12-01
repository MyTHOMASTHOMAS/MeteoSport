# CASE-GPX-05 — Un parcours proche se valide comme un trajet choisi

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Quand aucun itinéraire ne respecte les critères, l'application propose un parcours
proche (`SPEC-TRAIL-03`). L'utilisateur doit pouvoir le valider et le télécharger comme
un trajet choisi, avec les mêmes règles : il garde la main sur son parcours, sous
réserve de confirmer si un sentier est fermé ou désactivé. Seul un tracé proposé par la
dernière recherche peut être validé (cas limite 12, décision d'équipe du 01/12/2026) :
sans itinéraire ni parcours proche, rien ne peut donc être validé. Si cette règle casse, l'utilisateur ne peut rien
emporter sur sa montre, ou bien le parcours proche est refusé comme un trajet conseillé.

## Cas

```gherkin
Étant donné Julien connecté
Et une recherche au départ de « Le Brûlé » limitée à 8 km, sans itinéraire valide
Et un parcours proche affiché, de 9,2 km, sur S5 puis S7, ouverts, verdict favorable
Quand Julien valide le parcours proche
Alors le parcours proche est le tracé validé
Et le fichier téléchargé suit S5 puis S7

Étant donné la même recherche, avec S7 désactivé par une règle de sécurité
Quand Julien valide le parcours proche sans confirmer
Alors la réponse est « confirmation requise », comme pour un trajet choisi
Quand il confirme
Alors le parcours proche est validé, sans recalcul

Étant donné une recherche sans itinéraire valide ni parcours proche
Quand Julien envoie une demande de validation reprenant le parcours proche de la première situation
Alors la demande est refusée
Et aucun tracé n'est validé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Critère de distance | 8 km au plus |
| Parcours proche | S5 puis S7, 9,2 km |
| État de S7 dans la deuxième situation | désactivé par une règle de sécurité |
| Troisième recherche | aucun itinéraire, aucun parcours proche |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Type du tracé validé (situation 1) | parcours proche | validé comme un trajet choisi |
| Fichier remis (situation 1) | 1 | tracé validé |
| Réponse sans confirmation (situation 2) | « confirmation requise » | même règle qu'un trajet choisi avec un sentier désactivé |
| Refus avec recalcul (situation 2) | 0 | ce refus ne vaut que pour le trajet conseillé (`CASE-GPX-06`) |
| Tracés validés (situation 3) | 0 | le parcours proche demandé n'appartient pas à la dernière recherche (cas limites 4 et 12) |

## Ce que ce cas ne vérifie pas

- la construction du parcours proche, couverte par le domaine `TRAIL` (`SPEC-TRAIL-03`) ;
- l'affichage « aucun itinéraire » sans parcours proche, couvert par le domaine `TRAIL` ;
- le contenu du rappel des alertes, couvert par `CASE-GPX-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_05_parcours_proche_valide_comme_trajet_choisi`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-05.test.ts

## Revue du test automatisé

- [ ] Le test obtient le parcours proche par la route de recherche, sans le fabriquer.
- [ ] Le test vérifie le type `parcours_proche` dans l'issue de la validation.
- [ ] Pour la situation 3, le test réutilise la description du parcours proche de la situation 1 dans une session dont la recherche n'en propose aucun.
- [ ] Le test échoue si le parcours proche est volontairement traité comme un trajet conseillé (refus et recalcul).
- [ ] Le test échoue si la validation volontairement accepte un tracé absent de la dernière recherche.
- [ ] Le nom du test contient `CASE_GPX_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
