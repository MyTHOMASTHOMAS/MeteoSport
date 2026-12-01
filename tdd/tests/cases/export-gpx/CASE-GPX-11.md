# CASE-GPX-11 — Points d'eau indicatifs avec l'avertissement R-09, source relue au téléchargement

**Spécification :** `SPEC-GPX-02`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le fichier contient les mêmes points d'eau que l'application affiche (`SPEC-CALC-05`),
chacun marqué « indicatif » et accompagné de l'avertissement de `R-09` : leur
disponibilité peut varier, il faut emporter toute sa réserve (décision du 30/11/2026).
Si leur source est indisponible ou périmée au moment du téléchargement, aucun point
d'eau n'est supposé et la mention le dit (`R-07`, `REQ-103`). Si cette règle casse, un
randonneur compte sur une source tarie ou sur un point d'eau que l'application ne
connaît plus.

## Cas

```gherkin
Étant donné Julien connecté avec un tracé validé sur S1 puis S2
Et une distance maximale de 100 m entre un point d'eau et le tracé, lue dans les paramètres du test
Et les points d'eau du référentiel :
  | point | position                                  |
  | E1    | sur S1                                    |
  | E2    | à 40 m du tracé                           |
  | E3    | à 250 m du tracé                          |
  | E4    | à la jonction J1, rattaché à S1 et à S2   |
Et la source des points d'eau à jour
Quand Julien télécharge le fichier
Alors le fichier contient 3 points de passage : E1, E2 et E4, chacun à sa position
Et le nom de chacun contient « indicatif »
Et la description de chacun reprend l'avertissement de R-09

Étant donné un tracé validé en aller-retour sur S5, avec le point d'eau E5 sur S5
Quand Julien télécharge le fichier
Alors le fichier contient un seul point de passage, E5, bien que le tracé passe deux fois devant

Étant donné la première situation
Et l'horloge avancée au-delà de l'âge maximal de la source des points d'eau
Quand Julien télécharge le fichier
Alors le fichier ne contient aucun point de passage
Et la mention indique que les points d'eau ne sont pas disponibles et reprend l'avertissement de R-09

Étant donné la première situation avec la source des points d'eau indisponible
Quand Julien télécharge le fichier
Alors le fichier ne contient aucun point de passage
Et la mention indique que les points d'eau ne sont pas disponibles et reprend l'avertissement de R-09

Étant donné un tracé validé sur S8, sans aucun point d'eau à moins de 100 m
Quand Julien télécharge le fichier
Alors le fichier ne contient aucun point de passage
Et la mention rappelle d'emporter toute sa réserve d'eau
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Distance maximale point d'eau – tracé | 100 m (paramètre du test, `SPEC-ARCH-05`) |
| E1 | sur S1 |
| E2 | à 40 m du tracé |
| E3 | à 250 m du tracé |
| E4 | à la jonction J1, rattaché aux deux sentiers |
| E5 | sur S5, emprunté à l'aller et au retour |
| Âge maximal de la source | lu dans les paramètres du test |
| Dernière mise à jour de la source | 10/01/2027 à 08h00 (La Réunion) |
| Téléchargement « périmé » | dernière mise à jour + âge maximal + 1 minute |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Points de passage, source à jour | 3 | E1 (sur le tracé) + E2 (40 m ≤ 100 m) + E4 (compté une fois) ; E3 exclu (250 m > 100 m) |
| Occurrences de E4 | 1 | dédoublonné comme à l'affichage (`SPEC-CALC-05` cas limite 5) |
| Points de passage, aller-retour sur S5 | 1 | E5 compté une fois malgré deux passages (`SPEC-CALC-05` cas limite 5) |
| Noms contenant « indicatif » | 3 sur 3 | décision du 30/11/2026 |
| Descriptions avec l'avertissement `R-09` | 3 sur 3 | gabarit fixe versionné |
| Positions modifiées | 0 | même position que dans le référentiel |
| Points de passage, source périmée | 0 | aucun point d'eau supposé (`R-07`) |
| Points de passage, source indisponible | 0 | aucun point d'eau supposé (`R-07`) |
| Points de passage, tracé sans point d'eau | 0 | rien à exporter (cas limite 5) |

## Ce que ce cas ne vérifie pas

- la sélection des points d'eau affichés à l'écran, couverte par le domaine `CALC` (`SPEC-CALC-05`) ;
- les points d'eau non modifiés par la simplification, couverts par `CASE-GPX-19` ;
- la troncature du nom sur certaines montres, vérifiée à la recette sur appareils (`CASE-GPX-18`) ;
- le texte exact de l'avertissement `R-09`, arrêté à la recette ;
- la quantité d'eau calculée, couverte par le domaine `CALC`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_11_points_eau_indicatifs_source_relue`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-11.test.ts

## Revue du test automatisé

- [ ] Le test charge les points d'eau dans le référentiel de `db-test` et passe par la route de téléchargement.
- [ ] Le test rend la source périmée en avançant l'horloge (`ADR-011`, point 10), sans fabriquer une date ancienne.
- [ ] Le test lit l'âge maximal et la distance maximale dans les paramètres, sans les écrire en dur.
- [ ] Le test vérifie les noms et descriptions à partir des gabarits versionnés.
- [ ] Le test vérifie que la validation a eu lieu source à jour, et que seule l'horloge change avant le téléchargement « périmé ».
- [ ] Le test échoue si l'état de la source est volontairement pris au moment de la validation au lieu du téléchargement.
- [ ] Le test échoue si le dédoublonnage de E4 ou de E5 est volontairement retiré.
- [ ] Le nom du test contient `CASE_GPX_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
