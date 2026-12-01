# CASE-TRAIL-06 — Trajet choisi construit seulement sur le référentiel

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-1` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le trajet choisi n'emprunte que des sentiers officiels balisés du référentiel
(`REQ-003`, `R-01`), qu'ils fassent partie du panel pilote ou non. Si cette règle
casse, l'utilisateur peut quitter les sentiers balisés ou passer de l'un à l'autre
là où aucun passage n'existe. Le trajet affiche les sentiers dans l'ordre du
parcours.

## Cas

```gherkin
Étant donné un référentiel dont les sentiers forment la chaîne « A » → « B » → « C » → « D »
Et « S1 » qui relie « A » à « B », « S2 » qui relie « B » à « C » et « S3 » qui relie « C » à « D »
Et « S2 » enregistré dans l'autre sens, de « C » à « B »
Et « S4 » qui part de « A » et croise « S3 » au point « X », sans jonction déclarée
Et un départ saisi à 40 m de « A », hors de tout sentier

Quand l'application construit le trajet choisi jusqu'à « D », avec <panel pilote>
Alors les sentiers empruntés sont, dans l'ordre, « S1 », « S2 » et « S3 »
Et tous les tronçons appartiennent à l'un de ces trois sentiers
Et « S2 » est parcouru de « B » à « C »
Et le tracé commence en « A », sur « S1 », et se termine en « D »

Exemples :
  | panel pilote                      |
  | aucun des sentiers dans le panel  |
  | tous les sentiers dans le panel   |
```

## Données

| Élément | Valeur |
|---|---:|
| `S1` | de `A` à `B`, 4 km |
| `S2` | enregistré de `C` à `B`, 3 km |
| `S3` | de `C` à `D`, 2 km ; `X` est au milieu |
| `S4` | de `A` à `E`, 3 km ; `X` est à 1 km de `A` |
| Jonctions déclarées | `A` (`S1` et `S4`), `B` (`S1` et `S2`), `C` (`S2` et `S3`) |
| Dénivelés et cotations | 0 m et « facile » pour les quatre sentiers |
| Départ saisi | à 40 m de `A`, qui est le point le plus proche sur un sentier |
| Distance maximale entre un point saisi et un sentier | 200 m (paramètre de test) |
| Critères | aller simple, dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Départ rattaché à | `A` | 40 m ≤ 200 m |
| Longueur du trajet | 9 km | 4 + 3 + 2, sans les 40 m hors sentier |
| Longueur du faux raccourci par `X` | 2 km | 1 km sur `S4` + 1 km sur `S3` : plus court, mais `X` n'est pas une jonction |
| Tronçons hors du référentiel | 0 | les trois portions appartiennent à `S1`, `S2` et `S3` |
| Résultats différents selon le panel | 0 | le panel n'a pas d'effet sur la construction |

## Ce que ce cas ne vérifie pas

- les limites de dénivelé et de difficulté, couvertes par `CASE-TRAIL-07` ;
- le choix entre plusieurs itinéraires valides, couvert par `CASE-TRAIL-57` ;
- un départ ou une arrivée trop éloigné des sentiers, couvert par `CASE-TRAIL-39` ;
- un ajustement hors référentiel, couvert par `CASE-TRAIL-10` ;
- les messages sur le trajet conseillé hors panel, couverts par `CASE-TRAIL-29` et `CASE-TRAIL-30` ;
- le contrôle des jonctions à l'import des sentiers et leur présence dans le référentiel ;
- la façon de saisir le départ, que la spec laisse ouverte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_06_trajet_construit_sur_le_referentiel`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-06.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit le graphe à partir des sentiers et des jonctions déclarées, sans fournir directement les portions attendues.
- [ ] `S3` et `S4` se croisent bien en `X`, mais `X` n'est déclaré sur aucun des deux.
- [ ] Le test vérifie la longueur et la liste ordonnée des sentiers.
- [ ] Le test compare les points du tracé à ceux des sentiers, y compris dans le sens inverse pour `S2`.
- [ ] Le test vérifie que le point saisi hors sentier n'est pas ajouté au tracé.
- [ ] Le test effectue les deux constructions, sans puis avec les sentiers dans le panel.
- [ ] Le test échoue si le croisement en `X` crée volontairement un passage.
- [ ] Le test échoue si une ligne droite relie volontairement le point saisi au sentier.
- [ ] Le test échoue si la construction est volontairement limitée au panel pilote ou au sens d'enregistrement des sentiers.
- [ ] Le nom du test contient `CASE_TRAIL_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
